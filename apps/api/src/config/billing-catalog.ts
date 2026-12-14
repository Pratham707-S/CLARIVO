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
