import type { Metadata } from "next";
import { PricingPageClient } from "@/components/marketing/pricing/PricingPageClient";

export const metadata: Metadata = {
  title: "Pricing",
  description:
    "Explore CLARIVO's proposed Free, Freelancer, and Agency/Team plans, feature comparison, and live Round 3 access.",
};

export default function PricingPage() {
  return <PricingPageClient />;
}
