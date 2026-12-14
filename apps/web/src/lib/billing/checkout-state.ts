import type { BillingCycle, BillingPlanId, BillingStatusResult, BillingVerificationInput } from "@/lib/api/endpoints";

export interface RazorpayCheckoutCallback {
  razorpay_order_id?: unknown;
  razorpay_payment_id?: unknown;
  razorpay_signature?: unknown;
  status?: unknown;
}

export type CheckoutOutcome = "success" | "pending" | "failed";

export interface CheckoutIntent {
  planId: BillingPlanId;
  billingCycle: BillingCycle;
}

export function checkoutIntentFromSearch(search: string): CheckoutIntent | null {
  const params = new URLSearchParams(search);
  const planId = params.get("checkout");
  const billingCycle = params.get("cycle");
  if ((planId !== "freelancer" && planId !== "agency") || (billingCycle !== "MONTHLY" && billingCycle !== "YEARLY")) {
    return null;
  }
  return { planId, billingCycle };
}

export function developerLoginPathForCheckout(planId: BillingPlanId, billingCycle: BillingCycle): string {
  const returnPath = `/pricing?checkout=${planId}&cycle=${billingCycle}`;
  return `/login?role=developer&next=${encodeURIComponent(returnPath)}`;
}

/**
 * Only forward identifiers and signature from Checkout. Never use its
 * client-side status as evidence that a payment succeeded.
 */
export function toBillingVerificationInput(
  localOrderId: string,
  callback: RazorpayCheckoutCallback,
): BillingVerificationInput | undefined {
  if (
    typeof callback.razorpay_order_id !== "string" ||
    typeof callback.razorpay_payment_id !== "string" ||
    typeof callback.razorpay_signature !== "string"
  ) {
    return undefined;
  }
  return {
    localOrderId,
    razorpayOrderId: callback.razorpay_order_id,
    razorpayPaymentId: callback.razorpay_payment_id,
    razorpaySignature: callback.razorpay_signature,
  };
}

export function checkoutOutcome(result: BillingStatusResult): CheckoutOutcome {
  if (result.status === "captured" && result.subscriptionActivated === true) return "success";
  if (result.status === "failed" || result.status === "refunded") return "failed";
  return "pending";
}
