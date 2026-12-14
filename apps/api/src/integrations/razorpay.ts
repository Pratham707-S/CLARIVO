import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import type { Env } from "../config/env.js";
import { AppError } from "../http/errors.js";

const OrderSchema = z.object({
  id: z.string().min(1),
  amount: z.number().int().nonnegative(),
  amount_paid: z.number().int().nonnegative().optional(),
  amount_due: z.number().int().nonnegative().optional(),
  currency: z.string().length(3),
  receipt: z.string().nullable().optional(),
  status: z.string().min(1),
});

const PaymentSchema = z.object({
  id: z.string().min(1),
  order_id: z.string().min(1),
  amount: z.number().int().nonnegative(),
  amount_refunded: z.number().int().nonnegative().optional(),
  currency: z.string().length(3),
  status: z.string().min(1),
  captured: z.boolean().optional(),
  error_code: z.string().nullable().optional(),
  error_description: z.string().nullable().optional(),
});

const OrderPaymentsSchema = z.object({ items: z.array(PaymentSchema) });

export type RazorpayOrder = z.infer<typeof OrderSchema>;
export type RazorpayPayment = z.infer<typeof PaymentSchema>;

export interface RazorpayGateway {
  createOrder(input: {
    amount: number;
    currency: string;
    receipt: string;
    notes: Record<string, string>;
  }): Promise<RazorpayOrder>;
  fetchOrder(orderId: string): Promise<RazorpayOrder>;
  fetchPayment(paymentId: string): Promise<RazorpayPayment>;
  fetchOrderPayments(orderId: string): Promise<RazorpayPayment[]>;
}

function credentials(env: Env): { keyId: string; keySecret: string } {
  if (
    env.NODE_ENV === "production" ||
    env.RAZORPAY_MODE !== "test" ||
    !env.RAZORPAY_KEY_ID?.startsWith("rzp_test_") ||
    !env.RAZORPAY_KEY_SECRET ||
    !env.RAZORPAY_WEBHOOK_SECRET
  ) {
    throw new AppError("RAZORPAY_NOT_CONFIGURED", "Razorpay is not configured.", 503);
  }
  return { keyId: env.RAZORPAY_KEY_ID, keySecret: env.RAZORPAY_KEY_SECRET };
}

export function razorpayKeyId(env: Env): string {
  return credentials(env).keyId;
}

export function createRazorpayGateway(env: Env, fetcher: typeof fetch = fetch): RazorpayGateway {
  async function getJson(path: string, init?: RequestInit): Promise<unknown> {
    const configured = credentials(env);
    try {
      const response = await fetcher("https://api.razorpay.com/v1" + path, {
        ...init,
        headers: {
          Authorization: "Basic " + Buffer.from(configured.keyId + ":" + configured.keySecret).toString("base64"),
          "Content-Type": "application/json",
          ...init?.headers,
        },
        signal: AbortSignal.timeout(15_000),
      });
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        throw new AppError("RAZORPAY_API_UNAVAILABLE", "Razorpay could not complete the request.", 502);
      }
      return body;
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError(
        "RAZORPAY_API_UNAVAILABLE",
        "Razorpay could not be reached. Payment state was not changed.",
        502,
      );
    }
  }

  return {
    async createOrder(input) {
      const parsed = OrderSchema.safeParse(
        await getJson("/orders", {
          method: "POST",
          body: JSON.stringify({
            amount: input.amount,
            currency: input.currency,
            receipt: input.receipt,
            notes: input.notes,
          }),
        }),
      );
      if (!parsed.success) throw new AppError("RAZORPAY_INVALID_RESPONSE", "Razorpay returned an invalid order.", 502);
      return parsed.data;
    },
    async fetchOrder(orderId) {
      const parsed = OrderSchema.safeParse(await getJson("/orders/" + encodeURIComponent(orderId)));
      if (!parsed.success) throw new AppError("RAZORPAY_INVALID_RESPONSE", "Razorpay returned an invalid order.", 502);
      return parsed.data;
    },
    async fetchPayment(paymentId) {
      const parsed = PaymentSchema.safeParse(await getJson("/payments/" + encodeURIComponent(paymentId)));
      if (!parsed.success)
        throw new AppError("RAZORPAY_INVALID_RESPONSE", "Razorpay returned an invalid payment.", 502);
      return parsed.data;
    },
    async fetchOrderPayments(orderId) {
      const parsed = OrderPaymentsSchema.safeParse(
        await getJson("/orders/" + encodeURIComponent(orderId) + "/payments"),
      );
      if (!parsed.success)
        throw new AppError("RAZORPAY_INVALID_RESPONSE", "Razorpay returned an invalid payment list.", 502);
      return parsed.data.items;
    },
  };
}

export function verifyRazorpayPaymentSignature(
  env: Env,
  input: { orderId: string; paymentId: string; signature: string },
): boolean {
  const { keySecret } = credentials(env);
  if (!/^[a-f0-9]{64}$/i.test(input.signature)) return false;
  const expected = createHmac("sha256", keySecret)
    .update(input.orderId + "|" + input.paymentId)
    .digest();
  const actual = Buffer.from(input.signature, "hex");
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export function verifyRazorpayWebhookSignature(env: Env, input: { rawBody: Buffer; signature: string }): boolean {
  const secret = env.RAZORPAY_WEBHOOK_SECRET;
  if (
    env.NODE_ENV === "production" ||
    env.RAZORPAY_MODE !== "test" ||
    !env.RAZORPAY_KEY_ID?.startsWith("rzp_test_") ||
    !secret ||
    !/^[a-f0-9]{64}$/i.test(input.signature)
  ) {
    return false;
  }
  const expected = createHmac("sha256", secret).update(input.rawBody).digest();
  const actual = Buffer.from(input.signature, "hex");
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
