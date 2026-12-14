"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { LoaderCircle } from "lucide-react";
import {
  type BillingCycle,
  type BillingOrderResult,
  type BillingPlanId,
  type BillingPlanOption,
  type BillingStatusResult,
  clarivoApi,
} from "@/lib/api/endpoints";
import { ClarivoApiError } from "@/lib/api/errors";
import {
  checkoutOutcome,
  developerLoginPathForCheckout,
  toBillingVerificationInput,
  type CheckoutIntent,
  type RazorpayCheckoutCallback,
} from "@/lib/billing/checkout-state";

interface CheckoutOptions {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  order_id: string;
  handler: (callback: RazorpayCheckoutCallback) => void;
  modal: { ondismiss: () => void };
}
interface CheckoutInstance {
  open(): void;
  on?(event: "payment.failed", callback: () => void): void;
}
type CheckoutConstructor = new (options: CheckoutOptions) => CheckoutInstance;
type CheckoutWindow = Window & { Razorpay?: CheckoutConstructor };

let checkoutScript: Promise<CheckoutConstructor> | undefined;

interface BillingPlansSectionProps {
  checkoutRequest: (CheckoutIntent & { id: string }) | null;
  onPlansLoaded: (plans: BillingPlanOption[]) => void;
  onPlansFailed: () => void;
  cycle: BillingCycle;
  onCycleChange: (cycle: BillingCycle) => void;
}

function loadCheckout(): Promise<CheckoutConstructor> {
  const browser = window as CheckoutWindow;
  if (browser.Razorpay) return Promise.resolve(browser.Razorpay);
  if (!checkoutScript) {
    const loading = new Promise<CheckoutConstructor>((resolve, reject) => {
      let script = document.querySelector<HTMLScriptElement>(
        'script[src="https://checkout.razorpay.com/v1/checkout.js"]',
      );
      if (!script) {
        script = document.createElement("script");
        script.src = "https://checkout.razorpay.com/v1/checkout.js";
        script.async = true;
        document.head.appendChild(script);
      }
      script.addEventListener(
        "load",
        () => {
          if (browser.Razorpay) resolve(browser.Razorpay);
          else reject(new Error("Razorpay Checkout did not initialize."));
        },
        { once: true },
      );
      script.addEventListener("error", () => reject(new Error("Razorpay Checkout could not be loaded.")), {
        once: true,
      });
    });
    checkoutScript = loading.catch((error: unknown) => {
      checkoutScript = undefined;
      throw error;
    });
  }
  return checkoutScript ?? Promise.reject(new Error("Razorpay Checkout could not be loaded."));
}

function formatPrice(plan: BillingPlanOption): string {
  if (!plan.available || plan.amountSubunits === null || !plan.currency) return "Price not finalized";
  try {
    const digits =
      new Intl.NumberFormat("en", { style: "currency", currency: plan.currency }).resolvedOptions()
        .maximumFractionDigits ?? 2;
    return new Intl.NumberFormat(undefined, { style: "currency", currency: plan.currency }).format(
      plan.amountSubunits / 10 ** digits,
    );
  } catch {
    return "Price unavailable";
  }
}

export function BillingPlansSection({
  checkoutRequest,
  onPlansLoaded,
  onPlansFailed,
  cycle,
  onCycleChange,
}: BillingPlansSectionProps) {
  const [plans, setPlans] = useState<BillingPlanOption[]>([]);
  const [selected, setSelected] = useState<BillingPlanId | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [localOrderId, setLocalOrderId] = useState("");
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState<"info" | "success" | "error">("info");
  const [catalogFailed, setCatalogFailed] = useState(false);
  const handledCheckoutRequestId = useRef<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    void clarivoApi.billing
      .plans(controller.signal)
      .then(({ plans: serverPlans }) => {
        setPlans(serverPlans);
        setSelected(serverPlans[0]?.planId ?? null);
        onPlansLoaded(serverPlans);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setCatalogFailed(true);
          onPlansFailed();
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [onPlansFailed, onPlansLoaded]);

  const choices = useMemo(() => {
    const ids = new Set<BillingPlanId>();
    return plans.filter((plan) => {
      if (ids.has(plan.planId)) return false;
      ids.add(plan.planId);
      return true;
    });
  }, [plans]);
  const offer = plans.find((plan) => plan.planId === selected && plan.billingCycle === cycle);
  const available = Boolean(offer?.available && offer.amountSubunits !== null && offer.currency);

  function showResult(result: BillingStatusResult) {
    const state = checkoutOutcome(result);
    setBusy(false);
    setMessageType(state === "success" ? "success" : state === "failed" ? "error" : "info");
    setMessage(
      state === "success"
        ? "Payment verified by CLARIVO. Your subscription is active."
        : state === "failed"
          ? "Razorpay confirmed the payment failed or was refunded. No subscription was activated."
          : "Payment is pending server confirmation. Your subscription is not active yet.",
    );
    return state;
  }

  async function checkStatus(orderId: string, checkoutWasClosed = false) {
    setLocalOrderId(orderId);
    for (let attempt = 0; attempt < 4; attempt += 1) {
      try {
        const result = await clarivoApi.billing.orderStatus(orderId);
        if (showResult(result) !== "pending") return;
        setBusy(true);
      } catch {
        setBusy(false);
        setMessageType("info");
        setMessage("Payment status is not available yet. No subscription was activated.");
        return;
      }
      if (attempt < 3) await new Promise((resolve) => window.setTimeout(resolve, 1200));
    }
    setBusy(false);
    if (checkoutWasClosed) {
      setMessageType("info");
      setMessage("Checkout was closed. Payment is not confirmed yet; no subscription was activated.");
    }
  }

  async function verifyCallback(order: BillingOrderResult, callback: RazorpayCheckoutCallback) {
    const input = toBillingVerificationInput(order.orderId, callback);
    if (!input) {
      await checkStatus(order.orderId);
      return;
    }
    try {
      if (showResult(await clarivoApi.billing.verifyPayment(input)) === "pending") {
        await checkStatus(order.orderId);
      }
    } catch {
      await checkStatus(order.orderId);
    }
  }

  async function startCheckout(planId = selected, billingCycle = cycle) {
    const selectedOffer = plans.find((plan) => plan.planId === planId && plan.billingCycle === billingCycle);
    if (
      !planId ||
      !selectedOffer?.available ||
      selectedOffer.amountSubunits === null ||
      !selectedOffer.currency ||
      busy
    ) {
      return;
    }
    setBusy(true);
    setLocalOrderId("");
    setMessage("");
    try {
      const order = await clarivoApi.billing.createOrder(planId, billingCycle, crypto.randomUUID());
      if (order.amount !== selectedOffer.amountSubunits || order.currency !== selectedOffer.currency) {
        throw new ClarivoApiError({
          code: "BILLING_ORDER_PRICE_MISMATCH",
          message: "The checkout amount changed. No payment was started; reload the plan prices and retry.",
          status: 409,
        });
      }
      setLocalOrderId(order.orderId);
      const Razorpay = await loadCheckout();
      const checkout = new Razorpay({
        key: order.keyId,
        amount: order.amount,
        currency: order.currency,
        name: "CLARIVO",
        description: selectedOffer.planName + " " + billingCycle.toLowerCase() + " plan",
        order_id: order.razorpayOrderId,
        handler: (callback) => {
          void verifyCallback(order, callback);
        },
        modal: { ondismiss: () => void checkStatus(order.orderId, true) },
      });
      checkout.on?.("payment.failed", () => void checkStatus(order.orderId));
      setMessageType("info");
      setMessage("Complete payment in Razorpay Checkout. CLARIVO will verify it before activating your plan.");
      checkout.open();
    } catch (error) {
      setBusy(false);
      if (error instanceof ClarivoApiError && error.status === 401) {
        window.location.assign(developerLoginPathForCheckout(planId, billingCycle));
        return;
      }
      setMessageType("error");
      setMessage(
        error instanceof ClarivoApiError && error.code === "BILLING_ROLE_NOT_ALLOWED"
          ? "Paid plans are for registered Developer accounts. Client accounts stay free, and Judge Demo remains unrestricted."
          : error instanceof ClarivoApiError && error.code === "BILLING_PLAN_NOT_CONFIGURED"
            ? "Checkout is unavailable until test credentials and an explicit test amount are configured. No payment was started."
            : error instanceof ClarivoApiError && error.code === "BILLING_ORDER_PRICE_MISMATCH"
              ? error.message
              : "Checkout could not be started. No subscription was activated.",
      );
    }
  }

  useEffect(() => {
    if (!checkoutRequest || loading || handledCheckoutRequestId.current === checkoutRequest.id) return;
    handledCheckoutRequestId.current = checkoutRequest.id;
    setSelected(checkoutRequest.planId);
    const target = document.getElementById("pricing");
    target?.scrollIntoView({ behavior: "smooth", block: "center" });
    const requestedOffer = plans.find(
      (plan) => plan.planId === checkoutRequest.planId && plan.billingCycle === checkoutRequest.billingCycle,
    );
    if (!requestedOffer?.available || requestedOffer.amountSubunits === null || !requestedOffer.currency) {
      setMessageType("error");
      setMessage(
        catalogFailed
          ? "Plan availability could not be loaded. Test checkout is disabled."
          : "This plan has no configured Razorpay test amount. No payment was started.",
      );
      return;
    }
    void startCheckout(checkoutRequest.planId, checkoutRequest.billingCycle);
  }, [checkoutRequest, loading, plans, catalogFailed]);

  return (
    <section
      id="pricing"
      aria-labelledby="billing-plans-heading"
      className="mx-auto w-full max-w-6xl scroll-mt-24 px-5 py-20 sm:px-8"
    >
      <div className="mx-auto max-w-2xl text-center">
        <h2 id="billing-plans-heading" className="text-3xl font-bold tracking-tight text-slate-900">
          Plans and billing
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-slate-600">
          Local Razorpay test checkout for registered Developer accounts. The proposed prices above are display-only and
          are never charged.
        </p>
        <p className="mt-2 text-xs font-semibold uppercase tracking-wide text-indigo-700">
          Test mode only · no production payments
        </p>
        <div
          className="mt-5 inline-flex rounded-lg border border-slate-200 bg-white p-1"
          role="group"
          aria-label="Billing period"
        >
          {(["MONTHLY", "YEARLY"] as const).map((item) => (
            <button
              key={item}
              type="button"
              aria-pressed={cycle === item}
              onClick={() => onCycleChange(item)}
              className={
                "rounded-md px-4 py-2 text-sm font-semibold " +
                (cycle === item ? "bg-slate-900 text-white" : "text-slate-600")
              }
            >
              {item === "MONTHLY" ? "Monthly" : "Yearly"}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <p role="status" className="mt-8 text-center text-sm text-slate-500">
          Loading plans…
        </p>
      ) : catalogFailed ? (
        <p
          role="status"
          className="mx-auto mt-8 max-w-xl rounded-lg border border-amber-200 bg-amber-50 p-4 text-center text-sm text-amber-900"
        >
          Plan availability could not be loaded. Checkout remains disabled.
        </p>
      ) : (
        <>
          <div className="mx-auto mt-8 grid max-w-3xl gap-4 sm:grid-cols-2">
            {choices.map((plan) => {
              const current = plans.find((entry) => entry.planId === plan.planId && entry.billingCycle === cycle);
              const selectedCard = selected === plan.planId;
              return (
                <button
                  key={plan.planId}
                  type="button"
                  aria-pressed={selectedCard}
                  onClick={() => setSelected(plan.planId)}
                  className={
                    "rounded-2xl border bg-white p-5 text-left shadow-sm transition " +
                    (selectedCard ? "border-slate-500 ring-2 ring-slate-200" : "border-slate-200")
                  }
                >
                  <span className="block text-lg font-semibold text-slate-900">{plan.planName}</span>
                  <span className="mt-3 block text-2xl font-bold text-slate-800">
                    {current ? formatPrice(current) : "Price not finalized"}
                  </span>
                  {current?.available ? (
                    <span className="mt-1 block text-xs text-slate-500">
                      {cycle === "MONTHLY" ? "per month" : "per year"}
                    </span>
                  ) : (
                    <span className="mt-1 block text-xs text-amber-800">
                      Checkout unavailable until approved pricing is set.
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="mx-auto mt-6 flex max-w-xl flex-col items-center gap-3 text-center">
            <button
              type="button"
              onClick={() => void startCheckout()}
              disabled={!available || busy}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:bg-slate-400"
            >
              {busy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
              {available && offer ? `Continue to test checkout · ${formatPrice(offer)}` : "Test checkout unavailable"}
            </button>
            <p className="text-xs text-slate-500">
              Checkout requires an account.{" "}
              <Link href={developerLoginPathForCheckout(selected ?? "freelancer", cycle)} className="underline">
                Sign in
              </Link>
            </p>
            {!plans.some((plan) => plan.available) ? (
              <p
                role="status"
                className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
              >
                Paid plan prices are still being finalized. No payment can be started yet.
              </p>
            ) : null}
          </div>
        </>
      )}
      {message ? (
        <p
          role="status"
          aria-live="polite"
          className={
            "mx-auto mt-4 max-w-xl rounded-lg px-4 py-3 text-center text-sm " +
            (messageType === "success"
              ? "bg-emerald-50 text-emerald-900"
              : messageType === "error"
                ? "bg-rose-50 text-rose-900"
                : "bg-slate-100 text-slate-700")
          }
        >
          {message}
        </p>
      ) : null}
      {localOrderId && messageType === "info" ? (
        <div className="mt-3 text-center">
          <button
            type="button"
            onClick={() => void checkStatus(localOrderId)}
            className="text-xs font-semibold underline"
          >
            Check payment status
          </button>
        </div>
      ) : null}
    </section>
  );
}
