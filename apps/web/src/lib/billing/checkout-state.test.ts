import { describe, expect, it } from "vitest";
import { checkoutOutcome, toBillingVerificationInput } from "./checkout-state";

describe("Razorpay checkout state", () => {
  it("sends only the Checkout identifiers and signature to backend verification", () => {
    expect(toBillingVerificationInput("local-order-1", {
      razorpay_order_id: "order_123",
      razorpay_payment_id: "pay_456",
      razorpay_signature: "a".repeat(64),
      status: "captured",
    })).toEqual({
      localOrderId: "local-order-1",
      razorpayOrderId: "order_123",
      razorpayPaymentId: "pay_456",
      razorpaySignature: "a".repeat(64),
    });
  });

  it("never treats a callback with missing signature fields as success", () => {
    expect(toBillingVerificationInput("local-order-1", {
      razorpay_order_id: "order_123",
      status: "captured",
    })).toBeUndefined();
  });

  it("requires backend activation confirmation before showing success", () => {
    expect(checkoutOutcome({
      orderId: "local-order-1",
      status: "captured",
      subscriptionActivated: false,
      retryable: false,
    })).toBe("pending");
    expect(checkoutOutcome({
      orderId: "local-order-1",
      status: "captured",
      subscriptionActivated: true,
      retryable: false,
    })).toBe("success");
    expect(checkoutOutcome({
      orderId: "local-order-1",
      status: "failed",
      subscriptionActivated: false,
      retryable: true,
    })).toBe("failed");
  });
});
