import { afterEach, describe, expect, it, vi } from "vitest";
import { clarivoApi } from "../endpoints";

afterEach(() => vi.unstubAllGlobals());

describe("billing API client", () => {
  it("loads server-authored plan availability", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ plans: [] }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetcher);

    await clarivoApi.billing.plans();

    expect(fetcher.mock.calls[0]?.[0]).toContain("/api/v1/billing/plans");
    expect(fetcher.mock.calls[0]?.[1]).toMatchObject({ method: "GET", credentials: "include" });
  });

  it("sends only plan and cycle with an idempotency key when creating an order", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          orderId: "local-order",
          razorpayOrderId: "order_123",
          amount: 1200,
          currency: "INR",
          keyId: "rzp_public",
          status: "pending",
        }),
        { status: 201, headers: { "content-type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetcher);

    await clarivoApi.billing.createOrder("freelancer", "MONTHLY", "test-idempotency-key-123");

    const [, options] = fetcher.mock.calls[0]!;
    expect(options?.method).toBe("POST");
    expect(options?.headers).toMatchObject({ "Idempotency-Key": "test-idempotency-key-123" });
    expect(JSON.parse(String(options?.body))).toEqual({ planId: "freelancer", billingCycle: "MONTHLY" });
  });

  it("uses the authenticated backend status route for reconciliation", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          orderId: "local order/1",
          status: "pending",
          subscriptionActivated: false,
          retryable: true,
        }),
        { status: 202, headers: { "content-type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetcher);

    await clarivoApi.billing.orderStatus("local order/1");

    expect(fetcher.mock.calls[0]?.[0]).toContain("/api/v1/billing/orders/local%20order%2F1/status");
    expect(fetcher.mock.calls[0]?.[1]).toMatchObject({ method: "GET", credentials: "include" });
  });
});
