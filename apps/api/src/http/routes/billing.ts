import { randomBytes } from "node:crypto";
import { Router, type RequestHandler } from "express";
import { z } from "zod";
import type { PrismaClient } from "@prisma/client";
import type { Env } from "../../config/env.js";
import {
  BILLING_PRICE_CATALOG,
  resolveBillingPrice,
  type BillingCycle,
  type BillingPriceCatalog,
  type BillablePlanId,
} from "../../config/billing-catalog.js";
import {
  createRazorpayGateway,
  razorpayKeyId,
  verifyRazorpayPaymentSignature,
  type RazorpayGateway,
  type RazorpayOrder,
  type RazorpayPayment,
} from "../../integrations/razorpay.js";
import { requireAuth, requireCsrf } from "../auth.js";
import { AppError } from "../errors.js";
import { parseBody } from "../validation.js";

const CreateOrderSchema = z.object({
  planId: z.enum(["freelancer", "agency"]),
  billingCycle: z.enum(["MONTHLY", "YEARLY"]),
});
const VerifyPaymentSchema = z.object({
  localOrderId: z.string().min(1).max(64),
  razorpayOrderId: z.string().regex(/^order_[a-zA-Z0-9]+$/),
  razorpayPaymentId: z.string().regex(/^pay_[a-zA-Z0-9]+$/),
  razorpaySignature: z.string().regex(/^[a-f0-9]{64}$/i),
});
const IdempotencyKeySchema = z.string().min(16).max(128).regex(/^[a-zA-Z0-9._:-]+$/);

type PrismaCycle = "MONTHLY" | "YEARLY";
type LocalPaymentStatus = "PENDING" | "AUTHORIZED" | "FAILED" | "CAPTURED" | "REFUNDED";
type ReconcileStatus = "pending" | "authorized" | "failed" | "captured" | "refunded";

export interface BillingRouterDependencies {
  prisma: PrismaClient;
  env: Env;
  gateway?: RazorpayGateway;
  catalog?: BillingPriceCatalog;
  authenticate?: RequestHandler;
  verifyCsrf?: RequestHandler;
  now?: () => Date;
}

function uniqueConstraint(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}

function mapPaymentStatus(payment: RazorpayPayment): LocalPaymentStatus {
  if (payment.status === "captured" && payment.captured === true) return "CAPTURED";
  if (payment.status === "authorized") return "AUTHORIZED";
  if (payment.status === "failed") return "FAILED";
  if (payment.status === "refunded" && (payment.amount_refunded ?? 0) >= payment.amount) return "REFUNDED";
  return "PENDING";
}

function publicStatus(status: LocalPaymentStatus): ReconcileStatus {
  return status.toLowerCase() as ReconcileStatus;
}

function addCycle(start: Date, cycle: PrismaCycle): Date {
  const end = new Date(start);
  const day = end.getUTCDate();
  end.setUTCDate(1);
  if (cycle === "MONTHLY") end.setUTCMonth(end.getUTCMonth() + 1);
  else end.setUTCFullYear(end.getUTCFullYear() + 1);
  const lastDay = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() + 1, 0)).getUTCDate();
  end.setUTCDate(Math.min(day, lastDay));
  return end;
}

function assertRemoteOrderMatches(
  local: { razorpayOrderId: string | null; amount: number; currency: string; receipt: string },
  remote: RazorpayOrder,
): void {
  if (
    !local.razorpayOrderId ||
    remote.id !== local.razorpayOrderId ||
    remote.amount !== local.amount ||
    remote.currency !== local.currency ||
    (remote.receipt != null && remote.receipt !== local.receipt)
  ) {
    throw new AppError("RAZORPAY_ORDER_MISMATCH", "Razorpay order details did not match this checkout.", 502);
  }
}

function assertRemotePaymentMatches(
  local: { razorpayOrderId: string | null; amount: number; currency: string },
  paymentId: string,
  remote: RazorpayPayment,
): void {
  if (
    remote.id !== paymentId ||
    remote.order_id !== local.razorpayOrderId ||
    remote.amount !== local.amount ||
    remote.currency !== local.currency
  ) {
    throw new AppError("RAZORPAY_PAYMENT_MISMATCH", "Razorpay payment details did not match this checkout.", 502);
  }
}

async function persistPaymentState(
  prisma: PrismaClient,
  orderId: string,
  payment: RazorpayPayment,
  status: LocalPaymentStatus,
  now: Date,
): Promise<LocalPaymentStatus> {
  return prisma.$transaction(async (tx) => {
    const order = await tx.billingOrder.findUnique({ where: { id: orderId } });
    if (!order) throw new AppError("BILLING_ORDER_NOT_FOUND", "Billing order was not found.", 404);

    const existingPayment = await tx.billingPayment.findUnique({ where: { razorpayPaymentId: payment.id } });
    if (existingPayment && existingPayment.orderId !== order.id) {
      throw new AppError("RAZORPAY_PAYMENT_ALREADY_USED", "This payment is already associated with another order.", 409);
    }
    if (order.status === "PAID") {
      if (existingPayment?.orderId === order.id && existingPayment.status === "CAPTURED" && status === "CAPTURED") {
        return "CAPTURED";
      }
      if (existingPayment?.orderId === order.id && existingPayment.status === "CAPTURED" && status === "REFUNDED") {
        await tx.billingPayment.update({
          where: { razorpayPaymentId: payment.id },
          data: { status: "REFUNDED", amount: payment.amount, currency: payment.currency },
        });
        await tx.subscription.updateMany({
          where: { userId: order.userId, billingOrderId: order.id, status: "ACTIVE" },
          data: { status: "CANCELED" },
        });
        return "REFUNDED";
      }
      throw new AppError("BILLING_ORDER_ALREADY_PAID", "This order has already been paid with a different payment.", 409);
    }

    await tx.billingPayment.upsert({
      where: { razorpayPaymentId: payment.id },
      create: {
        orderId: order.id,
        razorpayPaymentId: payment.id,
        status,
        amount: payment.amount,
        currency: payment.currency,
        errorCode: payment.error_code ?? null,
      },
      update: {
        status,
        amount: payment.amount,
        currency: payment.currency,
        errorCode: payment.error_code ?? null,
      },
    });

    if (status === "CAPTURED") {
      const paidOrder = await tx.billingOrder.updateMany({
        where: { id: order.id, status: "PENDING" },
        data: { status: "PAID" },
      });
      if (paidOrder.count !== 1) {
        throw new AppError("BILLING_ORDER_ALREADY_PAID", "This order has already been paid with a different payment.", 409);
      }

      const existingSubscription = await tx.subscription.findUnique({ where: { userId: order.userId } });
      const extendsCurrentPeriod =
        existingSubscription?.status === "ACTIVE" &&
        existingSubscription.planId === order.planId &&
        existingSubscription.billingCycle === order.billingCycle &&
        existingSubscription.currentPeriodEnd > now;
      const periodStart = extendsCurrentPeriod ? existingSubscription.currentPeriodEnd : now;

      await tx.subscription.upsert({
        where: { userId: order.userId },
        create: {
          userId: order.userId,
          billingOrderId: order.id,
          planId: order.planId,
          billingCycle: order.billingCycle,
          status: "ACTIVE",
          amount: order.amount,
          currency: order.currency,
          currentPeriodStart: now,
          currentPeriodEnd: addCycle(now, order.billingCycle as PrismaCycle),
        },
        update: {
          billingOrderId: order.id,
          planId: order.planId,
          billingCycle: order.billingCycle,
          status: "ACTIVE",
          amount: order.amount,
          currency: order.currency,
          currentPeriodStart: periodStart,
          currentPeriodEnd: addCycle(periodStart, order.billingCycle as PrismaCycle),
        },
      });
    } else if (status === "REFUNDED") {
      await tx.subscription.updateMany({
        where: { userId: order.userId, billingOrderId: order.id, status: "ACTIVE" },
        data: { status: "CANCELED" },
      });
    }

    return status;
  });
}

async function reconcileOnePayment(
  dependencies: BillingRouterDependencies,
  gateway: RazorpayGateway,
  order: {
    id: string;
    userId: string;
    planId: string;
    billingCycle: PrismaCycle;
    amount: number;
    currency: string;
    receipt: string;
    razorpayOrderId: string | null;
    status: string;
  },
  paymentId: string,
): Promise<ReconcileStatus> {
  if (!order.razorpayOrderId || order.status === "CREATE_FAILED" || order.status === "CREATING") {
    throw new AppError("BILLING_ORDER_NOT_READY", "This billing order is not ready for payment verification.", 409);
  }
  const [remoteOrder, remotePayment] = await Promise.all([
    gateway.fetchOrder(order.razorpayOrderId),
    gateway.fetchPayment(paymentId),
  ]);
  assertRemoteOrderMatches(order, remoteOrder);
  assertRemotePaymentMatches(order, paymentId, remotePayment);

  const mapped = mapPaymentStatus(remotePayment);
  if (
    mapped === "CAPTURED" &&
    (remoteOrder.status !== "paid" || remoteOrder.amount_paid !== order.amount || remoteOrder.amount_due !== 0)
  ) {
    throw new AppError("RAZORPAY_PAYMENT_NOT_SETTLED", "Razorpay has not confirmed full payment for this order.", 409);
  }
  const saved = await persistPaymentState(
    dependencies.prisma,
    order.id,
    remotePayment,
    mapped,
    (dependencies.now ?? (() => new Date()))(),
  );
  return publicStatus(saved);
}

async function reconcileFromRazorpay(
  dependencies: BillingRouterDependencies,
  gateway: RazorpayGateway,
  order: {
    id: string;
    userId: string;
    planId: string;
    billingCycle: PrismaCycle;
    amount: number;
    currency: string;
    receipt: string;
    razorpayOrderId: string | null;
    status: string;
  },
): Promise<ReconcileStatus> {
  if (!order.razorpayOrderId || order.status === "CREATE_FAILED" || order.status === "CREATING") {
    throw new AppError("BILLING_ORDER_NOT_READY", "This billing order is not ready for reconciliation.", 409);
  }
  const remoteOrder = await gateway.fetchOrder(order.razorpayOrderId);
  assertRemoteOrderMatches(order, remoteOrder);
  const payments = await gateway.fetchOrderPayments(order.razorpayOrderId);
  for (const payment of payments) assertRemotePaymentMatches(order, payment.id, payment);

  const captured = payments.filter((payment) => mapPaymentStatus(payment) === "CAPTURED");
  if (captured.length > 1) {
    throw new AppError("RAZORPAY_MULTIPLE_CAPTURED_PAYMENTS", "Razorpay reported multiple captured payments for this order.", 502);
  }
  const capturedPayment = captured[0];
  if (capturedPayment) {
    if (remoteOrder.status !== "paid" || remoteOrder.amount_paid !== order.amount || remoteOrder.amount_due !== 0) {
      throw new AppError("RAZORPAY_PAYMENT_NOT_SETTLED", "Razorpay has not confirmed full payment for this order.", 409);
    }
    return publicStatus(await persistPaymentState(
      dependencies.prisma,
      order.id,
      capturedPayment,
      "CAPTURED",
      (dependencies.now ?? (() => new Date()))(),
    ));
  }

  const latest = payments.at(-1);
  if (!latest) return "pending";
  const mapped = mapPaymentStatus(latest);
  return publicStatus(await persistPaymentState(
    dependencies.prisma,
    order.id,
    latest,
    mapped,
    (dependencies.now ?? (() => new Date()))(),
  ));
}

function responseFor(status: ReconcileStatus, orderId: string) {
  return {
    orderId,
    status,
    subscriptionActivated: status === "captured",
    retryable: status === "failed" || status === "pending" || status === "authorized",
  };
}

export function billingRouter(dependencies: BillingRouterDependencies): Router {
  const router = Router();
  const gateway = dependencies.gateway ?? createRazorpayGateway(dependencies.env);
  const catalog = dependencies.catalog ?? BILLING_PRICE_CATALOG;
  const authenticate = dependencies.authenticate ?? requireAuth();
  const verifyCsrf = dependencies.verifyCsrf ?? requireCsrf;

  router.get("/api/v1/billing/plans", (_request, response) => {
    const catalogEntries = [
      { planId: "freelancer", planName: "Freelancer" },
      { planId: "agency", planName: "Agency / Team" },
    ] as const;
    const billingCycles: BillingCycle[] = ["MONTHLY", "YEARLY"];
    const plans = catalogEntries.flatMap((plan) =>
      billingCycles.map((billingCycle) => {
        const price = resolveBillingPrice(catalog, plan.planId, billingCycle);
        return {
          planId: plan.planId,
          planName: plan.planName,
          billingCycle,
          available: Boolean(price),
          amountSubunits: price?.amountSubunits ?? null,
          currency: price?.currency ?? null,
        };
      }),
    );
    response.setHeader("Cache-Control", "no-store");
    response.json({ plans });
  });

  router.post("/api/v1/billing/orders", authenticate, verifyCsrf, async (request, response, next) => {
    try {
      const user = request.user;
      if (!user) throw new AppError("UNAUTHENTICATED", "Authentication is required.", 401);
      const { planId, billingCycle } = parseBody(CreateOrderSchema, request.body) as {
        planId: BillablePlanId;
        billingCycle: BillingCycle;
      };
      const price = resolveBillingPrice(catalog, planId, billingCycle);
      if (!price) {
        throw new AppError(
          "BILLING_PLAN_NOT_CONFIGURED",
          "This proposed plan has no approved charge amount or currency yet. Checkout is disabled.",
          503,
        );
      }
      const keyId = razorpayKeyId(dependencies.env);
      const parsedKey = IdempotencyKeySchema.safeParse(request.header("Idempotency-Key"));
      if (!parsedKey.success) {
        throw new AppError("IDEMPOTENCY_KEY_REQUIRED", "Send a valid Idempotency-Key to create a billing order.", 400);
      }
      const where = { userId_idempotencyKey: { userId: user.id, idempotencyKey: parsedKey.data } };
      const existing = await dependencies.prisma.billingOrder.findUnique({ where });
      if (existing) {
        if (existing.planId !== planId || existing.billingCycle !== billingCycle) {
          throw new AppError("IDEMPOTENCY_KEY_REUSED", "This Idempotency-Key was already used for a different plan.", 409);
        }
        if (!existing.razorpayOrderId || existing.status === "CREATE_FAILED" || existing.status === "CREATING") {
          throw new AppError("BILLING_ORDER_CREATION_UNCERTAIN", "This request has an unresolved order creation attempt. Use a new key only after confirming no order was created.", 409);
        }
        return response.status(200).json({
          orderId: existing.id,
          razorpayOrderId: existing.razorpayOrderId,
          amount: existing.amount,
          currency: existing.currency,
          keyId,
          status: existing.status.toLowerCase(),
        });
      }

      const receipt = "clv_" + randomBytes(16).toString("hex");
      let localOrder;
      try {
        localOrder = await dependencies.prisma.billingOrder.create({
          data: {
            userId: user.id,
            planId,
            billingCycle,
            amount: price.amountSubunits,
            currency: price.currency,
            receipt,
            idempotencyKey: parsedKey.data,
            status: "CREATING",
          },
        });
      } catch (error) {
        if (!uniqueConstraint(error)) throw error;
        const raced = await dependencies.prisma.billingOrder.findUnique({ where });
        if (raced?.razorpayOrderId && raced.planId === planId && raced.billingCycle === billingCycle) {
          return response.status(200).json({
            orderId: raced.id,
            razorpayOrderId: raced.razorpayOrderId,
            amount: raced.amount,
            currency: raced.currency,
            keyId,
            status: raced.status.toLowerCase(),
          });
        }
        throw new AppError("BILLING_ORDER_CREATION_IN_PROGRESS", "A request with this Idempotency-Key is already being processed.", 409);
      }

      let remoteOrder: RazorpayOrder;
      try {
        remoteOrder = await gateway.createOrder({
          amount: price.amountSubunits,
          currency: price.currency,
          receipt,
          notes: { clarivo_billing_order_id: localOrder.id },
        });
        if (
          remoteOrder.amount !== price.amountSubunits ||
          remoteOrder.currency !== price.currency ||
          remoteOrder.status !== "created" ||
          remoteOrder.amount_paid !== 0 ||
          remoteOrder.amount_due !== price.amountSubunits ||
          (remoteOrder.receipt != null && remoteOrder.receipt !== receipt)
        ) {
          throw new AppError("RAZORPAY_ORDER_MISMATCH", "Razorpay created an order with unexpected checkout details.", 502);
        }
      } catch (error) {
        await dependencies.prisma.billingOrder.update({
          where: { id: localOrder.id },
          data: { status: "CREATE_FAILED" },
        });
        throw error;
      }
      const savedOrder = await dependencies.prisma.billingOrder.update({
        where: { id: localOrder.id },
        data: { razorpayOrderId: remoteOrder.id, status: "PENDING" },
      });
      return response.status(201).json({
        orderId: savedOrder.id,
        razorpayOrderId: remoteOrder.id,
        amount: savedOrder.amount,
        currency: savedOrder.currency,
        keyId,
        status: "pending",
      });
    } catch (error) {
      next(error);
    }
  });

  router.post("/api/v1/billing/verify", authenticate, verifyCsrf, async (request, response, next) => {
    try {
      const user = request.user;
      if (!user) throw new AppError("UNAUTHENTICATED", "Authentication is required.", 401);
      const input = parseBody(VerifyPaymentSchema, request.body);
      const order = await dependencies.prisma.billingOrder.findFirst({
        where: { id: input.localOrderId, userId: user.id },
      });
      if (!order) throw new AppError("BILLING_ORDER_NOT_FOUND", "Billing order was not found.", 404);
      if (order.razorpayOrderId !== input.razorpayOrderId) {
        throw new AppError("RAZORPAY_ORDER_MISMATCH", "Razorpay order does not belong to this checkout.", 409);
      }
      if (!verifyRazorpayPaymentSignature(dependencies.env, {
        orderId: input.razorpayOrderId,
        paymentId: input.razorpayPaymentId,
        signature: input.razorpaySignature,
      })) {
        throw new AppError("INVALID_RAZORPAY_SIGNATURE", "The payment signature is invalid.", 400);
      }
      const status = await reconcileOnePayment(dependencies, gateway, order, input.razorpayPaymentId);
      return response.status(status === "pending" || status === "authorized" ? 202 : 200).json(responseFor(status, order.id));
    } catch (error) {
      next(error);
    }
  });

  router.get("/api/v1/billing/orders/:orderId/status", authenticate, async (request, response, next) => {
    try {
      const user = request.user;
      if (!user) throw new AppError("UNAUTHENTICATED", "Authentication is required.", 401);
      const orderId = z.string().min(1).max(64).parse(request.params.orderId);
      const order = await dependencies.prisma.billingOrder.findFirst({
        where: { id: orderId, userId: user.id },
      });
      if (!order) throw new AppError("BILLING_ORDER_NOT_FOUND", "Billing order was not found.", 404);
      if (order.status === "CREATE_FAILED") {
        throw new AppError("BILLING_ORDER_CREATION_FAILED", "The order could not be created. No payment was activated.", 409);
      }
      if (order.status === "CREATING" || !order.razorpayOrderId) {
        return response.status(202).json(responseFor("pending", order.id));
      }
      const status = await reconcileFromRazorpay(dependencies, gateway, order);
      return response.status(status === "pending" || status === "authorized" ? 202 : 200).json(responseFor(status, order.id));
    } catch (error) {
      next(error);
    }
  });

  return router;
}
