import type { Env } from "./env.js";

export type BillablePlanId = "freelancer" | "agency";
export type BillingCycle = "MONTHLY" | "YEARLY";

export interface BillingPrice {
  amountSubunits: number | null;
  currency: string | null;
}

export type BillingPriceCatalog = Record<BillablePlanId, Record<BillingCycle, BillingPrice>>;

/**
 * The public pricing page labels these rates as proposed and says billing is
 * not live. Keep paid plans disabled until product approves the actual charge
 * amount, currency, and billing terms. Preview prices are never chargeable.
 */
export const BILLING_PRICE_CATALOG: BillingPriceCatalog = {
  freelancer: {
    MONTHLY: { amountSubunits: null, currency: null },
    YEARLY: { amountSubunits: null, currency: null },
  },
  agency: {
    MONTHLY: { amountSubunits: null, currency: null },
    YEARLY: { amountSubunits: null, currency: null },
  },
};

export function isLocalRazorpayTestMode(env: Env): boolean {
  return (
    env.NODE_ENV !== "production" &&
    env.RAZORPAY_MODE === "test" &&
    Boolean(env.RAZORPAY_KEY_ID?.startsWith("rzp_test_")) &&
    Boolean(env.RAZORPAY_KEY_SECRET) &&
    Boolean(env.RAZORPAY_WEBHOOK_SECRET)
  );
}

export function configuredTestBillingCatalog(env: Env): BillingPriceCatalog {
  if (!isLocalRazorpayTestMode(env)) return BILLING_PRICE_CATALOG;
  return {
    freelancer: {
      MONTHLY: {
        amountSubunits: env.RAZORPAY_TEST_FREELANCER_MONTHLY_AMOUNT_SUBUNITS ?? null,
        currency: env.RAZORPAY_TEST_CURRENCY,
      },
      YEARLY: {
        amountSubunits: env.RAZORPAY_TEST_FREELANCER_YEARLY_AMOUNT_SUBUNITS ?? null,
        currency: env.RAZORPAY_TEST_CURRENCY,
      },
    },
    agency: {
      MONTHLY: {
        amountSubunits: env.RAZORPAY_TEST_AGENCY_MONTHLY_AMOUNT_SUBUNITS ?? null,
        currency: env.RAZORPAY_TEST_CURRENCY,
      },
      YEARLY: {
        amountSubunits: env.RAZORPAY_TEST_AGENCY_YEARLY_AMOUNT_SUBUNITS ?? null,
        currency: env.RAZORPAY_TEST_CURRENCY,
      },
    },
  };
}

export function resolveBillingPrice(
  catalog: BillingPriceCatalog,
  planId: BillablePlanId,
  billingCycle: BillingCycle,
): { amountSubunits: number; currency: string } | undefined {
  const price = catalog[planId]?.[billingCycle];
  if (
    !price ||
    typeof price.amountSubunits !== "number" ||
    !Number.isSafeInteger(price.amountSubunits) ||
    price.amountSubunits <= 0 ||
    !price.currency ||
    !/^[A-Z]{3}$/.test(price.currency)
  ) {
    return undefined;
  }
  return { amountSubunits: price.amountSubunits, currency: price.currency };
}
