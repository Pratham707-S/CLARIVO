import type { Metadata } from "next";
import { PricingPageClient } from "@/components/marketing/pricing/PricingPageClient";

export const metadata: Metadata = {
  title: "Pricing | CLARIVO",
  description: "Compare CLARIVO plans and explore local-only Razorpay test checkout.",
};

export default function PricingPage() {
  return <PricingPageClient />;
}
