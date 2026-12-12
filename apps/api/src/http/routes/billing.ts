import { Router } from "express";
import { z } from "zod";
import type { Env } from "../../config/env.js";
import { createRazorpayOrder, verifyRazorpayPaymentSignature } from "../../integrations/razorpay.js";
import { requireAuth, requireCsrf } from "../auth.js";
import { AppError } from "../errors.js";
import { parseBody } from "../validation.js";

const CreateOrderSchema = z.object({ planId: z.string().min(1).max(50) });
const VerifyPaymentSchema = z.object({
  orderId: z.string().regex(/^order_[a-zA-Z0-9]+$/),
  paymentId: z.string().regex(/^pay_[a-zA-Z0-9]+$/),
  signature: z.string().regex(/^[a-f0-9]{64}$/i),
});

export function billingRouter(dependencies: { env: Env }): Router {
  const router = Router();
  router.post("/api/v1/billing/orders", requireAuth(), requireCsrf, async (request, response, next) => {
    try {
      const { planId } = parseBody(CreateOrderSchema, request.body);
      throw new AppError("RAZORPAY_PLAN_NOT_CONFIGURED", `Payment plan '${planId}' has no server-defined amount yet.`, 503);
    } catch (error) {
      next(error);
    }
  });
  router.post("/api/v1/billing/verify", requireAuth(), requireCsrf, (request, response, next) => {
    try {
      const input = parseBody(VerifyPaymentSchema, request.body);
      if (!verifyRazorpayPaymentSignature(dependencies.env, input)) {
        throw new AppError("INVALID_RAZORPAY_SIGNATURE", "The payment signature is invalid.", 400);
      }
      response.json({ verified: true });
    } catch (error) {
      next(error);
    }
  });
  return router;
}
