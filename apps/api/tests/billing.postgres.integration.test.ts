import { createHmac, randomUUID } from "node:crypto";
import express from "express";
import request from "supertest";
import { PrismaClient } from "@prisma/client";
import { afterAll, describe, expect, it } from "vitest";
import { loginOrRegisterGoogleUser, registerUser } from "../src/application/auth.js";
import { loadEnv } from "../src/config/env.js";
import { billingRouter } from "../src/http/routes/billing.js";
import { errorHandler } from "../src/http/errors.js";
import type { RazorpayGateway, RazorpayOrder, RazorpayPayment } from "../src/integrations/razorpay.js";

const databaseUrl = process.env.BILLING_TEST_DATABASE_URL;
const enabled = Boolean(databaseUrl);
const parsedUrl = databaseUrl ? new URL(databaseUrl) : null;
if (
  parsedUrl &&
  !(["localhost", "127.0.0.1", "::1"].includes(parsedUrl.hostname) && /^\/clarivo_billing_/.test(parsedUrl.pathname))
) {
  throw new Error("BILLING_TEST_DATABASE_URL must target a local clarivo_billing_* database.");
}

describe.skipIf(!enabled)("Razorpay billing PostgreSQL integration", () => {
  const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl! } } });
  const createdUserIds: string[] = [];
  const env = loadEnv({
    NODE_ENV: "test",
    DATABASE_URL: databaseUrl!,
    RAZORPAY_MODE: "test",
    RAZORPAY_KEY_ID: "rzp_test_local_only",
    RAZORPAY_KEY_SECRET: "unit-test-key-secret",
    RAZORPAY_WEBHOOK_SECRET: "unit-test-webhook-secret",
    RAZORPAY_TEST_CURRENCY: "INR",
    RAZORPAY_TEST_FREELANCER_MONTHLY_AMOUNT_SUBUNITS: "12500",
    RAZORPAY_TEST_FREELANCER_YEARLY_AMOUNT_SUBUNITS: "125000",
    RAZORPAY_TEST_AGENCY_MONTHLY_AMOUNT_SUBUNITS: "50000",
    RAZORPAY_TEST_AGENCY_YEARLY_AMOUNT_SUBUNITS: "500000",
  });

  afterAll(async () => {
    if (createdUserIds.length) await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    await prisma.$disconnect();
  });

  it("persists exactly one verified subscription for password and Firebase session accounts", async () => {
    const tag = randomUUID();
    const passwordUser = await registerUser(prisma, `billing-password-${tag}@example.test`, "local-only-password", {
      role: "DEVELOPER",
      name: "Billing Password QA",
    });
    const firebaseUser = await loginOrRegisterGoogleUser(
      prisma,
      {
        uid: `billing-google-${tag}`,
        email: `billing-google-${tag}@example.test`,
        name: "Billing Google QA",
        provider: "google.com",
      },
      "DEVELOPER",
    );
    createdUserIds.push(passwordUser.id, firebaseUser.id);

    for (const user of [passwordUser, firebaseUser]) {
      let remoteOrder: RazorpayOrder | undefined;
      const paymentId = `pay_${user.id.replaceAll("-", "")}`;
      let remotePayment: RazorpayPayment | undefined;
      const gateway: RazorpayGateway = {
        async createOrder(input) {
          remoteOrder = {
            id: `order_${user.id.replaceAll("-", "")}`,
            amount: input.amount,
            amount_paid: 0,
            amount_due: input.amount,
            currency: input.currency,
            receipt: input.receipt,
            status: "created",
          };
          remotePayment = {
            id: paymentId,
            order_id: remoteOrder.id,
            amount: input.amount,
            currency: input.currency,
            status: "captured",
            captured: true,
          };
          return remoteOrder;
        },
        async fetchOrder() {
          return { ...remoteOrder!, status: "paid", amount_paid: remoteOrder!.amount, amount_due: 0 };
        },
        async fetchPayment() {
          return remotePayment!;
        },
        async fetchOrderPayments() {
          return [remotePayment!];
        },
      };
      const app = express();
      app.locals.prisma = prisma;
      app.use(express.json());
      app.use(billingRouter({ prisma, env, gateway }));
      app.use(errorHandler);
      const csrf = randomUUID();
      const cookie = `clarivo_developer_session=${user.token}; clarivo_developer_csrf=${csrf}`;
      const idempotencyKey = `billing-${user.id}-${tag}`;
      const orderResponse = await request(app)
        .post("/api/v1/billing/orders")
        .set("X-Clarivo-Portal", "developer")
        .set("Cookie", cookie)
        .set("X-CSRF-Token", csrf)
        .set("Idempotency-Key", idempotencyKey)
        .send({ planId: "freelancer", billingCycle: "MONTHLY" });
      expect(orderResponse.status).toBe(201);

      const duplicate = await request(app)
        .post("/api/v1/billing/orders")
        .set("X-Clarivo-Portal", "developer")
        .set("Cookie", cookie)
        .set("X-CSRF-Token", csrf)
        .set("Idempotency-Key", idempotencyKey)
        .send({ planId: "freelancer", billingCycle: "MONTHLY" });
      expect(duplicate.status).toBe(200);
      expect(duplicate.body.orderId).toBe(orderResponse.body.orderId);

      const signature = createHmac("sha256", env.RAZORPAY_KEY_SECRET!)
        .update(`${orderResponse.body.razorpayOrderId}|${paymentId}`)
        .digest("hex");
      const verified = await request(app)
        .post("/api/v1/billing/verify")
        .set("X-Clarivo-Portal", "developer")
        .set("Cookie", cookie)
        .set("X-CSRF-Token", csrf)
        .send({
          localOrderId: orderResponse.body.orderId,
          razorpayOrderId: orderResponse.body.razorpayOrderId,
          razorpayPaymentId: paymentId,
          razorpaySignature: signature,
        });
      expect(verified.status).toBe(200);
      expect(verified.body).toMatchObject({ status: "captured", subscriptionActivated: true });

      const replay = await request(app)
        .post("/api/v1/billing/verify")
        .set("X-Clarivo-Portal", "developer")
        .set("Cookie", cookie)
        .set("X-CSRF-Token", csrf)
        .send({
          localOrderId: orderResponse.body.orderId,
          razorpayOrderId: orderResponse.body.razorpayOrderId,
          razorpayPaymentId: paymentId,
          razorpaySignature: signature,
        });
      expect(replay.status).toBe(200);
      expect(
        await prisma.billingOrder.count({ where: { id: orderResponse.body.orderId, userId: user.id, status: "PAID" } }),
      ).toBe(1);
      expect(
        await prisma.billingPayment.count({
          where: { razorpayPaymentId: paymentId, orderId: orderResponse.body.orderId, status: "CAPTURED" },
        }),
      ).toBe(1);
      expect(
        await prisma.subscription.count({
          where: { userId: user.id, billingOrderId: orderResponse.body.orderId, status: "ACTIVE" },
        }),
      ).toBe(1);
    }
  });
});
