import { createHmac, timingSafeEqual } from "node:crypto";
import type { Env } from "../config/env.js";
import { AppError } from "../http/errors.js";

function requireRazorpay(env: Env) {
  if (!env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET) {
    throw new AppError("RAZORPAY_NOT_CONFIGURED", "Razorpay is not configured.", 503);
  }
  return { keyId: env.RAZORPAY_KEY_ID, secret: env.RAZORPAY_KEY_SECRET };
}

export async function createRazorpayOrder(env: Env, input: { amount: number; receipt: string }) {
  const credentials = requireRazorpay(env);
  const response = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${credentials.keyId}:${credentials.secret}`).toString("base64")}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ amount: input.amount, currency: "INR", receipt: input.receipt }),
  });
  if (!response.ok) throw new AppError("RAZORPAY_ORDER_FAILED", "Unable to create a Razorpay order.", 502);
  const order = (await response.json()) as { id?: string; amount?: number; currency?: string; status?: string };
  if (!order.id || order.amount !== input.amount || order.currency !== "INR") {
    throw new AppError("RAZORPAY_INVALID_RESPONSE", "Razorpay returned an invalid order.", 502);
  }
  return { id: order.id, amount: order.amount, currency: order.currency, keyId: credentials.keyId };
}

export function verifyRazorpayPaymentSignature(
  env: Env,
  input: { orderId: string; paymentId: string; signature: string },
): boolean {
  const { secret } = requireRazorpay(env);
  const expected = createHmac("sha256", secret).update(`${input.orderId}|${input.paymentId}`).digest("hex");
  return constantTimeHexEqual(expected, input.signature);
}

function constantTimeHexEqual(expected: string, received: string): boolean {
  if (!/^[a-f0-9]{64}$/i.test(received)) return false;
  const expectedBuffer = Buffer.from(expected, "hex");
  const receivedBuffer = Buffer.from(received, "hex");
  return expectedBuffer.length === receivedBuffer.length && timingSafeEqual(expectedBuffer, receivedBuffer);
}
