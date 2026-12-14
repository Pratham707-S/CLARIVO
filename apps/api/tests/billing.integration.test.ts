import express, { type RequestHandler } from "express";
import request from "supertest";
import { createHmac } from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import type { Env } from "../src/config/env.js";
import { BILLING_PRICE_CATALOG, type BillingPriceCatalog } from "../src/config/billing-catalog.js";
import { AppError, errorHandler } from "../src/http/errors.js";
import { billingRouter } from "../src/http/routes/billing.js";
import {
  createRazorpayGateway,
  type RazorpayGateway,
  type RazorpayOrder,
  type RazorpayPayment,
} from "../src/integrations/razorpay.js";

type Row = Record<string, unknown>;

const TEST_CATALOG: BillingPriceCatalog = {
  freelancer: {
    MONTHLY: { amountSubunits: 12_345, currency: "INR" },
    YEARLY: { amountSubunits: 123_450, currency: "INR" },
  },
  agency: {
    MONTHLY: { amountSubunits: 54_321, currency: "INR" },
    YEARLY: { amountSubunits: 543_210, currency: "INR" },
  },
};

const TEST_ENV = {
  NODE_ENV: "test",
  RAZORPAY_MODE: "test",
  RAZORPAY_KEY_ID: "rzp_test_key",
  RAZORPAY_KEY_SECRET: "test-only-secret",
  RAZORPAY_WEBHOOK_SECRET: "test-webhook-secret",
  RAZORPAY_TEST_CURRENCY: "INR",
  RAZORPAY_TEST_FREELANCER_MONTHLY_AMOUNT_SUBUNITS: 12_345,
  RAZORPAY_TEST_FREELANCER_YEARLY_AMOUNT_SUBUNITS: 123_450,
  RAZORPAY_TEST_AGENCY_MONTHLY_AMOUNT_SUBUNITS: 54_321,
  RAZORPAY_TEST_AGENCY_YEARLY_AMOUNT_SUBUNITS: 543_210,
} as Env;

function fixture(catalog: BillingPriceCatalog = TEST_CATALOG) {
  const now = new Date("2026-01-31T12:00:00.000Z");
  const state = {
    orders: [] as Row[],
    payments: [] as Row[],
    subscriptions: [] as Row[],
    webhookEvents: [] as Row[],
    userId: "user-1",
    role: "DEVELOPER" as "DEVELOPER" | "CLIENT",
    email: "user-1@example.test",
  };
  const findOrder = (where: Row) => {
    if (typeof where.id === "string") return state.orders.find((row) => row.id === where.id);
    if (typeof where.razorpayOrderId === "string")
      return state.orders.find((row) => row.razorpayOrderId === where.razorpayOrderId);
    const unique = where.userId_idempotencyKey as Row | undefined;
    if (unique) {
      return state.orders.find((row) => row.userId === unique.userId && row.idempotencyKey === unique.idempotencyKey);
    }
    return undefined;
  };

  const prisma: Row = {
    billingOrder: {
      findUnique: vi.fn(async ({ where }: { where: Row }) => findOrder(where) ?? null),
      findFirst: vi.fn(
        async ({ where }: { where: Row }) =>
          state.orders.find((row) => row.id === where.id && row.userId === where.userId) ?? null,
      ),
      create: vi.fn(async ({ data }: { data: Row }) => {
        const row = { id: "local-order-" + (state.orders.length + 1), ...data, createdAt: now, updatedAt: now };
        state.orders.push(row);
        return row;
      }),
      update: vi.fn(async ({ where, data }: { where: Row; data: Row }) => {
        const row = findOrder(where);
        if (!row) throw new Error("missing order");
        Object.assign(row, data, { updatedAt: now });
        return row;
      }),
      updateMany: vi.fn(async ({ where, data }: { where: Row; data: Row }) => {
        const row = state.orders.find((entry) => entry.id === where.id && entry.status === where.status);
        if (!row) return { count: 0 };
        Object.assign(row, data, { updatedAt: now });
        return { count: 1 };
      }),
    },
    billingPayment: {
      findUnique: vi.fn(
        async ({ where }: { where: Row }) =>
          state.payments.find((row) => row.razorpayPaymentId === where.razorpayPaymentId) ?? null,
      ),
      upsert: vi.fn(async ({ where, create, update }: { where: Row; create: Row; update: Row }) => {
        let row = state.payments.find((entry) => entry.razorpayPaymentId === where.razorpayPaymentId);
        if (row) Object.assign(row, update, { updatedAt: now });
        else {
          row = { id: "local-payment-" + (state.payments.length + 1), ...create, createdAt: now, updatedAt: now };
          state.payments.push(row);
        }
        return row;
      }),
    },
    subscription: {
      findUnique: vi.fn(
        async ({ where }: { where: Row }) => state.subscriptions.find((row) => row.userId === where.userId) ?? null,
      ),
      upsert: vi.fn(async ({ where, create, update }: { where: Row; create: Row; update: Row }) => {
        let row = state.subscriptions.find((entry) => entry.userId === where.userId);
        if (row) Object.assign(row, update, { updatedAt: now });
        else {
          row = {
            id: "local-subscription-" + (state.subscriptions.length + 1),
            ...create,
            createdAt: now,
            updatedAt: now,
          };
          state.subscriptions.push(row);
        }
        return row;
      }),
      updateMany: vi.fn(async ({ where, data }: { where: Row; data: Row }) => {
        const row = state.subscriptions.find(
          (entry) =>
            entry.userId === where.userId &&
            entry.billingOrderId === where.billingOrderId &&
            entry.status === where.status,
        );
        if (!row) return { count: 0 };
        Object.assign(row, data, { updatedAt: now });
        return { count: 1 };
      }),
    },
    billingWebhookEvent: {
      findUnique: vi.fn(
        async ({ where }: { where: Row }) => state.webhookEvents.find((row) => row.id === where.id) ?? null,
      ),
      create: vi.fn(async ({ data }: { data: Row }) => {
        if (state.webhookEvents.some((row) => row.id === data.id)) throw { code: "P2002" };
        const row = { ...data, receivedAt: now };
        state.webhookEvents.push(row);
        return row;
      }),
    },
  };
  prisma.$transaction = vi.fn(async (callback: (transaction: Row) => Promise<unknown>) => callback(prisma));

  let remoteOrder: RazorpayOrder | undefined;
  let remotePayment: RazorpayPayment = {
    id: "pay_test123",
    order_id: "order_test123",
    amount: 12_345,
    currency: "INR",
    status: "created",
    captured: false,
  };
  let remotePayments: RazorpayPayment[] = [];
  const gateway: RazorpayGateway = {
    createOrder: vi.fn(async (input) => {
      remoteOrder = {
        id: "order_test123",
        amount: input.amount,
        amount_paid: 0,
        amount_due: input.amount,
        currency: input.currency,
        receipt: input.receipt,
        status: "created",
      };
      remotePayment = { ...remotePayment, order_id: remoteOrder.id, amount: input.amount, currency: input.currency };
      return remoteOrder;
    }),
    fetchOrder: vi.fn(async () => {
      if (!remoteOrder) throw new Error("order not created");
      return remoteOrder;
    }),
    fetchPayment: vi.fn(async () => remotePayment),
    fetchOrderPayments: vi.fn(async () => remotePayments),
  };
  const authenticate: RequestHandler = (request, _response, next) => {
    request.user = { id: state.userId, email: state.email, name: null, role: state.role };
    next();
  };
  const noCsrf: RequestHandler = (_request, _response, next) => next();
  const app = express();
  app.use("/api/v1/billing/webhook", express.raw({ type: "application/json", limit: "64kb" }));
  app.use(express.json());
  app.use(
    billingRouter({
      prisma: prisma as unknown as PrismaClient,
      env: TEST_ENV,
      gateway,
      catalog,
      authenticate,
      verifyCsrf: noCsrf,
      now: () => now,
    }),
  );
  app.use(errorHandler);

  function signature(orderId: string, paymentId = "pay_test123") {
    return createHmac("sha256", TEST_ENV.RAZORPAY_KEY_SECRET!)
      .update(orderId + "|" + paymentId)
      .digest("hex");
  }

  function webhookSignature(rawBody: string) {
    return createHmac("sha256", TEST_ENV.RAZORPAY_WEBHOOK_SECRET!).update(Buffer.from(rawBody)).digest("hex");
  }

  async function createCheckout(idempotencyKey = "billing-test-request-0001") {
    return request(app)
      .post("/api/v1/billing/orders")
      .set("Idempotency-Key", idempotencyKey)
      .send({ planId: "freelancer", billingCycle: "MONTHLY", amount: 1, currency: "XXX" });
  }

  function capturePayment() {
    if (!remoteOrder) throw new Error("order not created");
    remoteOrder = { ...remoteOrder, status: "paid", amount_paid: remoteOrder.amount, amount_due: 0 };
    remotePayment = { ...remotePayment, status: "captured", captured: true };
    remotePayments = [remotePayment];
  }

  function failPayment() {
    remotePayment = { ...remotePayment, status: "failed", captured: false, error_code: "PAYMENT_FAILED" };
  }

  return {
    app,
    state,
    prisma,
    gateway,
    signature,
    webhookSignature,
    createCheckout,
    capturePayment,
    failPayment,
    setUser: (id: string) => {
      state.userId = id;
      state.email = `${id}@example.test`;
    },
    setRole: (role: "DEVELOPER" | "CLIENT") => {
      state.role = role;
    },
    setEmail: (email: string) => {
      state.email = email;
    },
  };
}

describe("Razorpay billing lifecycle", () => {
  it("exposes only server catalog availability, never browser-configured prices", async () => {
    const f = fixture(BILLING_PRICE_CATALOG);
    const unavailable = await request(f.app).get("/api/v1/billing/plans");
    expect(unavailable.status).toBe(200);
    expect(unavailable.body.plans).toHaveLength(4);
    expect(
      unavailable.body.plans.every(
        (plan: { available: boolean; amountSubunits: number | null; currency: string | null }) =>
          !plan.available && plan.amountSubunits === null && plan.currency === null,
      ),
    ).toBe(true);

    const configuredTestCatalog = fixture(TEST_CATALOG);
    const configured = await request(configuredTestCatalog.app).get("/api/v1/billing/plans");
    expect(
      configured.body.plans.find(
        (plan: { planId: string; billingCycle: string }) =>
          plan.planId === "freelancer" && plan.billingCycle === "MONTHLY",
      ),
    ).toMatchObject({ available: true, amountSubunits: 12_345, currency: "INR" });
  });

  it("keeps order creation disabled until real catalog amount and currency are approved", async () => {
    const f = fixture(BILLING_PRICE_CATALOG);
    const response = await f.createCheckout();
    expect(response.status).toBe(503);
    expect(response.body.error.code).toBe("BILLING_PLAN_NOT_CONFIGURED");
    expect(f.gateway.createOrder).not.toHaveBeenCalled();
    expect(f.state.orders).toHaveLength(0);
  });

  it("allows paid checkout only for a real Developer account and never for Judge Demo", async () => {
    const client = fixture();
    client.setRole("CLIENT");
    const clientResult = await client.createCheckout();
    expect(clientResult.status).toBe(403);
    expect(client.gateway.createOrder).not.toHaveBeenCalled();

    const demo = fixture();
    demo.setEmail("judge-sandbox@demo.clarivo.invalid");
    const demoResult = await demo.createCheckout();
    expect(demoResult.status).toBe(403);
    expect(demo.gateway.createOrder).not.toHaveBeenCalled();
  });

  it("keeps checkout disabled in production even when test credentials and prices are present", async () => {
    const productionEnv = { ...TEST_ENV, NODE_ENV: "production" } as Env;
    const f = fixture();
    const app = express();
    app.use(express.json());
    app.use(
      billingRouter({
        prisma: f.prisma as unknown as PrismaClient,
        env: productionEnv,
        gateway: f.gateway,
        catalog: TEST_CATALOG,
        authenticate: (request, _response, next) => {
          request.user = { id: "user-production-test", email: "dev@example.test", name: null, role: "DEVELOPER" };
          next();
        },
        verifyCsrf: (_request, _response, next) => next(),
      }),
    );
    app.use(errorHandler);
    const plans = await request(app).get("/api/v1/billing/plans");
    expect(plans.body.plans.every((plan: { available: boolean }) => !plan.available)).toBe(true);
    const order = await request(app)
      .post("/api/v1/billing/orders")
      .send({ planId: "freelancer", billingCycle: "MONTHLY" });
    expect(order.status).toBe(503);
    expect(f.gateway.createOrder).not.toHaveBeenCalled();
  });

  it("creates an order from server catalog data and replays an idempotent request", async () => {
    const f = fixture();
    const first = await f.createCheckout();
    const replay = await f.createCheckout();
    expect(first.status).toBe(201);
    expect(first.body.amount).toBe(12_345);
    expect(first.body.currency).toBe("INR");
    expect(replay.status).toBe(200);
    expect(replay.body.razorpayOrderId).toBe(first.body.razorpayOrderId);
    expect(f.gateway.createOrder).toHaveBeenCalledTimes(1);
    expect(f.state.orders).toHaveLength(1);
  });

  it("persists order creation failure and prevents duplicate retries with the same key", async () => {
    const f = fixture();
    (f.gateway.createOrder as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
      new AppError("RAZORPAY_API_UNAVAILABLE", "Razorpay could not be reached.", 502),
    );
    const first = await f.createCheckout();
    const replay = await f.createCheckout();
    expect(first.status).toBe(502);
    expect(replay.status).toBe(409);
    expect(f.gateway.createOrder).toHaveBeenCalledTimes(1);
    expect(f.state.orders[0].status).toBe("CREATE_FAILED");
    expect(f.state.subscriptions).toHaveLength(0);
  });

  it("does not return an order if Razorpay created it with unexpected amount details", async () => {
    const f = fixture();
    (f.gateway.createOrder as ReturnType<typeof vi.fn>).mockImplementationOnce(async (input) => ({
      id: "order_wrong123",
      amount: input.amount + 1,
      amount_paid: 0,
      amount_due: input.amount + 1,
      currency: input.currency,
      receipt: input.receipt,
      status: "created",
    }));
    const response = await f.createCheckout();
    expect(response.status).toBe(502);
    expect(response.body.error.code).toBe("RAZORPAY_ORDER_MISMATCH");
    expect(f.state.orders[0].status).toBe("CREATE_FAILED");
    expect(f.state.orders[0].razorpayOrderId).toBeUndefined();
    expect(f.state.subscriptions).toHaveLength(0);
  });

  it("records a verified pending payment without activating a subscription, ignoring client status claims", async () => {
    const f = fixture();
    const created = await f.createCheckout();
    const response = await request(f.app)
      .post("/api/v1/billing/verify")
      .send({
        localOrderId: created.body.orderId,
        razorpayOrderId: created.body.razorpayOrderId,
        razorpayPaymentId: "pay_test123",
        razorpaySignature: f.signature(created.body.razorpayOrderId),
        status: "captured",
      });
    expect(response.status).toBe(202);
    expect(response.body.status).toBe("pending");
    expect(response.body.subscriptionActivated).toBe(false);
    expect(f.state.payments[0].status).toBe("PENDING");
    expect(f.state.subscriptions).toHaveLength(0);
  });

  it("records failed attempts as retryable without marking the order paid", async () => {
    const f = fixture();
    const created = await f.createCheckout();
    const failedPayment: RazorpayPayment = {
      id: "pay_test123",
      order_id: created.body.razorpayOrderId,
      amount: 12_345,
      currency: "INR",
      status: "failed",
      captured: false,
      error_code: "PAYMENT_FAILED",
    };
    (f.gateway.fetchPayment as ReturnType<typeof vi.fn>).mockResolvedValueOnce(failedPayment);
    const response = await request(f.app)
      .post("/api/v1/billing/verify")
      .send({
        localOrderId: created.body.orderId,
        razorpayOrderId: created.body.razorpayOrderId,
        razorpayPaymentId: "pay_test123",
        razorpaySignature: f.signature(created.body.razorpayOrderId),
      });
    expect(response.status).toBe(200);
    expect(response.body.status).toBe("failed");
    expect(response.body.retryable).toBe(true);
    expect(f.state.payments[0].status).toBe("FAILED");
    expect(f.state.orders[0].status).toBe("PENDING");
    expect(f.state.subscriptions).toHaveLength(0);
  });

  it("rejects invalid signatures and cross-user order access before gateway reconciliation", async () => {
    const f = fixture();
    const created = await f.createCheckout();
    const invalid = await request(f.app)
      .post("/api/v1/billing/verify")
      .send({
        localOrderId: created.body.orderId,
        razorpayOrderId: created.body.razorpayOrderId,
        razorpayPaymentId: "pay_test123",
        razorpaySignature: "0".repeat(64),
      });
    expect(invalid.status).toBe(400);
    expect(f.gateway.fetchOrder).not.toHaveBeenCalled();

    f.setUser("user-2");
    const stolen = await request(f.app)
      .post("/api/v1/billing/verify")
      .send({
        localOrderId: created.body.orderId,
        razorpayOrderId: created.body.razorpayOrderId,
        razorpayPaymentId: "pay_test123",
        razorpaySignature: f.signature(created.body.razorpayOrderId),
      });
    expect(stolen.status).toBe(404);
    expect(f.gateway.fetchOrder).not.toHaveBeenCalled();
    expect(f.state.subscriptions).toHaveLength(0);
  });

  it.each(["amount", "currency"] as const)("does not activate if Razorpay reports the wrong %s", async (field) => {
    const f = fixture();
    const created = await f.createCheckout();
    f.capturePayment();
    if (field === "amount") {
      // Set the gateway response independently of the local server-owned order amount.
      (f.gateway.fetchPayment as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
        id: "pay_test123",
        order_id: created.body.razorpayOrderId,
        amount: 1,
        currency: "INR",
        status: "captured",
        captured: true,
      });
    } else if (field === "currency") {
      (f.gateway.fetchPayment as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
        id: "pay_test123",
        order_id: created.body.razorpayOrderId,
        amount: 12_345,
        currency: "USD",
        status: "captured",
        captured: true,
      });
    }
    const response = await request(f.app)
      .post("/api/v1/billing/verify")
      .send({
        localOrderId: created.body.orderId,
        razorpayOrderId: created.body.razorpayOrderId,
        razorpayPaymentId: "pay_test123",
        razorpaySignature: f.signature(created.body.razorpayOrderId),
      });
    expect(response.status).toBe(502);
    expect(f.state.subscriptions).toHaveLength(0);
  });

  it("activates once only after both Checkout signature and Razorpay captured order/payment checks pass", async () => {
    const f = fixture();
    const created = await f.createCheckout();
    f.capturePayment();
    const payload = {
      localOrderId: created.body.orderId,
      razorpayOrderId: created.body.razorpayOrderId,
      razorpayPaymentId: "pay_test123",
      razorpaySignature: f.signature(created.body.razorpayOrderId),
    };
    const first = await request(f.app).post("/api/v1/billing/verify").send(payload);
    const replay = await request(f.app).post("/api/v1/billing/verify").send(payload);
    expect(first.status).toBe(200);
    expect(first.body.status).toBe("captured");
    expect(first.body.subscriptionActivated).toBe(true);
    expect(replay.body.status).toBe("captured");
    expect(f.state.orders[0].status).toBe("PAID");
    expect(f.state.payments).toHaveLength(1);
    expect(f.state.payments[0].status).toBe("CAPTURED");
    expect(f.state.subscriptions).toHaveLength(1);
    expect(f.state.subscriptions[0].status).toBe("ACTIVE");
    expect(f.state.subscriptions[0].currentPeriodEnd).toEqual(new Date("2026-02-28T12:00:00.000Z"));
    expect(f.prisma.subscription.upsert).toHaveBeenCalledTimes(1);
  });

  it("reconciles a completed payment from Razorpay's authenticated API without trusting browser status", async () => {
    const f = fixture();
    const created = await f.createCheckout();
    f.capturePayment();
    const response = await request(f.app).get("/api/v1/billing/orders/" + created.body.orderId + "/status");
    expect(response.status).toBe(200);
    expect(response.body.status).toBe("captured");
    expect(f.gateway.fetchOrder).toHaveBeenCalledTimes(1);
    expect(f.gateway.fetchOrderPayments).toHaveBeenCalledTimes(1);
    expect(f.state.subscriptions).toHaveLength(1);
  });

  it("leaves the order and subscription unchanged when Razorpay cannot be reached", async () => {
    const f = fixture();
    const created = await f.createCheckout();
    (f.gateway.fetchOrder as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
      new AppError("RAZORPAY_API_UNAVAILABLE", "Razorpay could not be reached.", 502),
    );
    const response = await request(f.app).get("/api/v1/billing/orders/" + created.body.orderId + "/status");
    expect(response.status).toBe(502);
    expect(f.state.orders[0].status).toBe("PENDING");
    expect(f.state.subscriptions).toHaveLength(0);
  });

  it("uses Basic authentication for server-side Razorpay API reconciliation", async () => {
    const fetcher = vi.fn<typeof fetch>();
    fetcher.mockResolvedValue(
      new Response(
        JSON.stringify({
          id: "pay_test123",
          order_id: "order_test123",
          amount: 12_345,
          currency: "INR",
          status: "captured",
          captured: true,
        }),
        { status: 200 },
      ),
    );
    const gateway = createRazorpayGateway(TEST_ENV, fetcher);
    await gateway.fetchPayment("pay_test123");
    const [url, init] = fetcher.mock.calls[0]!;
    expect(url).toBe("https://api.razorpay.com/v1/payments/pay_test123");
    expect(new Headers(init?.headers).get("authorization")).toBe(
      "Basic " + Buffer.from("rzp_test_key:test-only-secret").toString("base64"),
    );
  });

  it("verifies signed captured-payment webhooks, activates once, and deduplicates event replays", async () => {
    const f = fixture();
    const created = await f.createCheckout();
    f.capturePayment();
    const body = JSON.stringify({
      event: "payment.captured",
      payload: { payment: { entity: { id: "pay_test123", order_id: created.body.razorpayOrderId } } },
    });
    const send = () =>
      request(f.app)
        .post("/api/v1/billing/webhook")
        .set("Content-Type", "application/json")
        .set("x-razorpay-event-id", "evt_captured_001")
        .set("x-razorpay-signature", f.webhookSignature(body))
        .send(body);

    const first = await send();
    const replay = await send();
    expect(first.status).toBe(200);
    expect(first.body.status).toBe("captured");
    expect(replay.status).toBe(200);
    expect(replay.body.duplicate).toBe(true);
    expect(f.state.webhookEvents).toHaveLength(1);
    expect(f.state.orders[0].status).toBe("PAID");
    expect(f.state.payments).toHaveLength(1);
    expect(f.state.subscriptions).toHaveLength(1);
  });

  it("rejects tampered webhook payloads and does not persist or activate them", async () => {
    const f = fixture();
    const created = await f.createCheckout();
    const signed = JSON.stringify({
      event: "payment.captured",
      payload: { payment: { entity: { id: "pay_test123" } } },
    });
    const tampered = signed.replace("payment.captured", "payment.failed");
    const response = await request(f.app)
      .post("/api/v1/billing/webhook")
      .set("Content-Type", "application/json")
      .set("x-razorpay-event-id", "evt_tampered_001")
      .set("x-razorpay-signature", f.webhookSignature(signed))
      .send(tampered);
    expect(response.status).toBe(401);
    expect(f.state.webhookEvents).toHaveLength(0);
    expect(f.state.subscriptions).toHaveLength(0);
    expect(f.state.orders[0].id).toBe(created.body.orderId);
  });

  it("records failed webhook payments without activating a subscription", async () => {
    const f = fixture();
    const created = await f.createCheckout();
    f.failPayment();
    const body = JSON.stringify({
      event: "payment.failed",
      payload: { payment: { entity: { id: "pay_test123", order_id: created.body.razorpayOrderId } } },
    });
    const response = await request(f.app)
      .post("/api/v1/billing/webhook")
      .set("Content-Type", "application/json")
      .set("x-razorpay-event-id", "evt_failed_001")
      .set("x-razorpay-signature", f.webhookSignature(body))
      .send(body);
    expect(response.status).toBe(200);
    expect(response.body.status).toBe("failed");
    expect(f.state.orders[0].status).toBe("PENDING");
    expect(f.state.subscriptions).toHaveLength(0);
  });
});
