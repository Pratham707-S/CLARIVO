"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight, Check, Clock, Info, Sparkles } from "lucide-react";
import { useState } from "react";
import { CenterLightBeam } from "@/components/backgrounds/CenterLightBeam";
import { ExperimentABackground } from "@/components/backgrounds/ExperimentABackground";
import { FooterSection } from "@/components/marketing/footer/FooterSection";
import { Navbar } from "@/components/marketing/navbar/Navbar";
import { StarBorderButton } from "@/components/marketing/navbar/StarBorderButton";
import { PRICING_CONFIG, PRICING_PLANS, type BillingCycle, type FeatureAvailability } from "@/config/pricing";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { cn } from "@/lib/utils/cn";
import { PricingComparison } from "./PricingComparison";
import { PricingFaq } from "./PricingFaq";
import { BillingPlansSection } from "./BillingPlansSection";
import "@/components/marketing/hero/hero.css";

function FeatureStatusTag({ availability }: { availability: FeatureAvailability }) {
  if (availability === "available") {
    return (
      <span className="shrink-0 rounded-full border border-emerald-200/80 bg-emerald-50/90 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
        Available
      </span>
    );
  }
  return (
    <span className="shrink-0 rounded-full border border-[#a9aec8]/55 bg-[#eef2ff]/90 px-2 py-0.5 text-[10px] font-semibold text-[#4c5c84]">
      Planned
    </span>
  );
}

export function PricingPageClient() {
  const [billingCycle, setBillingCycle] = useState<BillingCycle>("yearly");
  const reducedMotion = useReducedMotion();

  return (
    <div className="relative min-h-dvh w-full overflow-x-hidden">
      <ExperimentABackground paused />
      <CenterLightBeam refined className="top-[240px] sm:top-[280px] lg:top-[300px] z-0" />
      <Navbar />

      <main className="relative z-10 mx-auto w-full max-w-[1200px] px-4 pt-[108px] pb-16 sm:px-8 sm:pt-[124px] lg:px-10">
        {/* Hero Header */}
        <motion.section
          aria-labelledby="pricing-heading"
          initial={reducedMotion ? false : { opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={reducedMotion ? { duration: 0 } : { duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          className="mx-auto max-w-3xl text-center"
        >
          <motion.div
            {...(reducedMotion
              ? {}
              : {
                  animate: { y: [0, -4, 0] },
                  transition: { duration: 4.5, repeat: Infinity, ease: "easeInOut" },
                })}
            className="inline-flex items-center gap-1.5 rounded-full border border-[rgba(170,183,197,0.42)] bg-[rgba(230,238,246,0.68)] px-3.5 py-1.5 shadow-[0_6px_18px_rgba(36,56,85,0.06)] backdrop-blur-md"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#527FA8]" strokeWidth={2} aria-hidden="true" />
            <span className="clarivo-shiny-text text-[12px] font-semibold tracking-tight sm:text-[13px]">
              Transparent SaaS Pricing
            </span>
          </motion.div>

          <h1
            id="pricing-heading"
            className="mt-5 text-[2.1rem] font-bold leading-[1.08] tracking-[-0.03em] text-[#111827] sm:text-[3rem] lg:text-[3.5rem]"
          >
            Clarity that scales with <span className="clarivo-gradient-accent">your projects.</span>
          </h1>

          <p className="mx-auto mt-4 max-w-2xl text-[15px] leading-relaxed text-[#475569] sm:text-[17px]">
            Start with structured AI discovery for free, or preview proposed plans for independent freelancers and
            multi-developer agencies.
          </p>

          {/* Preview Notice Banner */}
          <div className="mx-auto mt-6 flex max-w-2xl items-start gap-3 rounded-2xl border border-[#759fc8]/35 bg-white/75 px-4 py-3 text-left shadow-[0_8px_24px_rgba(36,56,85,0.05)] backdrop-blur-xl">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#527FA8]" aria-hidden="true" />
            <p className="text-[12.5px] leading-relaxed text-[#334155] sm:text-[13px]">
              <span className="font-semibold text-[#111827]">{PRICING_CONFIG.previewNoticeTitle}:</span>{" "}
              {PRICING_CONFIG.previewNoticeDescription}
            </p>
          </div>

          {/* Monthly / Yearly Billing Toggle */}
          <div className="mt-8 flex flex-col items-center gap-3">
            <div
              role="group"
              aria-label="Billing cycle"
              className="inline-flex items-center rounded-2xl border border-white/90 bg-white/80 p-1.5 shadow-[0_8px_24px_rgba(36,56,85,0.07)] backdrop-blur-xl"
            >
              <button
                type="button"
                aria-pressed={billingCycle === "monthly"}
                onClick={() => setBillingCycle("monthly")}
                className={cn(
                  "cursor-pointer rounded-xl px-4 py-2 text-[13.5px] font-semibold transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#527FA8] sm:px-5",
                  billingCycle === "monthly"
                    ? "bg-[#182332] text-white shadow-sm"
                    : "text-[#475569] hover:text-[#111827]",
                )}
              >
                Monthly
              </button>
              <button
                type="button"
                aria-pressed={billingCycle === "yearly"}
                onClick={() => setBillingCycle("yearly")}
                className={cn(
                  "inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2 text-[13.5px] font-semibold transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#527FA8] sm:px-5",
                  billingCycle === "yearly"
                    ? "bg-[#182332] text-white shadow-sm"
                    : "text-[#475569] hover:text-[#111827]",
                )}
              >
                <span>Yearly</span>
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 text-[11px] font-bold",
                    billingCycle === "yearly" ? "bg-[#759fc8]/30 text-[#e6eef6]" : "bg-[#e6eef6] text-[#34547a]",
                  )}
                >
                  {PRICING_CONFIG.annualDiscountLabel}
                </span>
              </button>
            </div>

            {/* Feature Availability Legend */}
            <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[12px] text-[#475569]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden="true" />
                <span>Available now in Round 3</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-[#527FA8]" aria-hidden="true" />
                <span>Planned roadmap capability</span>
              </span>
            </div>
          </div>
        </motion.section>

        {/* Pricing Cards Grid */}
        <section aria-label="Pricing plans" className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {PRICING_PLANS.map((plan, index) => {
            const displayPrice = billingCycle === "yearly" ? plan.yearlyPricePerMonthUsd : plan.monthlyPriceUsd;
            const isHighlighted = Boolean(plan.highlighted);

            return (
              <motion.article
                key={plan.id}
                initial={reducedMotion ? false : { opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.15 }}
                transition={
                  reducedMotion ? { duration: 0 } : { duration: 0.5, delay: index * 0.08, ease: [0.22, 1, 0.36, 1] }
                }
                {...(reducedMotion ? {} : { whileHover: { y: -5 } })}
                className={cn(
                  "relative flex flex-col justify-between rounded-3xl border p-6 backdrop-blur-xl transition-shadow duration-200 sm:p-7",
                  isHighlighted
                    ? "border-[#759fc8]/70 bg-white/88 shadow-[0_22px_50px_rgba(36,56,85,0.12)] ring-1 ring-[#759fc8]/35 md:col-span-2 lg:col-span-1"
                    : "border-white/85 bg-white/75 shadow-[0_14px_36px_rgba(36,56,85,0.07)] hover:shadow-[0_18px_42px_rgba(36,56,85,0.1)]",
                )}
              >
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <h2 className="text-[1.25rem] font-bold tracking-tight text-[#111827]">{plan.name}</h2>
                    {plan.badge ? (
                      <motion.span
                        {...(isHighlighted && !reducedMotion
                          ? {
                              animate: { y: [0, -3, 0] },
                              transition: { duration: 3.6, repeat: Infinity, ease: "easeInOut" },
                            }
                          : {})}
                        className={cn(
                          "rounded-full px-3 py-1 text-[11px] font-semibold tracking-tight",
                          isHighlighted
                            ? "bg-[#182332] text-white shadow-[0_6px_16px_rgba(24,35,50,0.18)]"
                            : "border border-[#a9aec8]/50 bg-[#eef2ff] text-[#4C5C84]",
                        )}
                      >
                        {plan.badge}
                      </motion.span>
                    ) : null}
                  </div>

                  <p className="mt-2.5 min-h-[42px] text-[13.5px] leading-relaxed text-[#475569]">{plan.tagline}</p>

                  <div className="mt-5 flex items-baseline gap-1.5 border-b border-slate-200/70 pb-5">
                    <span className="text-[2.5rem] font-bold leading-none tracking-[-0.03em] text-[#111827] sm:text-[2.75rem]">
                      {PRICING_CONFIG.currencySymbol}
                      {displayPrice}
                    </span>
                    <span className="text-[13.5px] font-medium text-[#64748b]">/ month</span>
                  </div>
                  <p className="mt-2.5 text-[12px] font-medium text-[#527FA8]">
                    {displayPrice === 0
                      ? plan.billingNote
                      : billingCycle === "yearly"
                        ? plan.billingNote
                        : "Proposed monthly rate · Switch to Yearly to save 20%"}
                  </p>

                  <ul className="mt-6 space-y-3">
                    {plan.features.map((item) => (
                      <li key={item.label} className="flex items-start justify-between gap-2.5 text-[13.5px]">
                        <span className="flex items-start gap-2.5 text-[#1e293b]">
                          <span
                            className={cn(
                              "mt-0.5 inline-flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full",
                              item.availability === "available"
                                ? "bg-[#e6eef6] text-[#34547a]"
                                : "bg-[#eef2ff] text-[#64748b]",
                            )}
                            aria-hidden="true"
                          >
                            <Check className="h-3 w-3" strokeWidth={2.4} />
                          </span>
                          <span className="leading-snug">{item.label}</span>
                        </span>
                        <FeatureStatusTag availability={item.availability} />
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-8 pt-2">
                  {isHighlighted ? (
                    <StarBorderButton href={plan.ctaHref} className="w-full justify-center [&>span]:w-full">
                      {plan.ctaLabel}
                    </StarBorderButton>
                  ) : (
                    <Link
                      href={plan.ctaHref}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-300/80 bg-white/85 px-5 py-2.5 text-[13.5px] font-semibold text-[#182332] shadow-xs transition-all hover:border-[#759fc8] hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#527FA8]"
                    >
                      <span>{plan.ctaLabel}</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  )}
                </div>
              </motion.article>
            );
          })}
        </section>

        <section
          aria-label="Local test checkout"
          className="mt-14 rounded-3xl border border-white/85 bg-white/70 shadow-[0_18px_44px_rgba(36,56,85,0.08)] backdrop-blur-xl"
        >
          <BillingPlansSection />
        </section>

        {/* Feature Comparison Matrix */}
        <PricingComparison />

        {/* FAQ Accordion */}
        <PricingFaq />

        {/* Bottom Guidance CTA */}
        <motion.section
          aria-label="Explore CLARIVO"
          initial={reducedMotion ? false : { opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={reducedMotion ? { duration: 0 } : { duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          className="mx-auto mt-16 max-w-3xl rounded-3xl border border-white/85 bg-white/75 p-6 text-center shadow-[0_18px_44px_rgba(36,56,85,0.08)] backdrop-blur-xl sm:mt-20 sm:p-10"
        >
          <h2 className="text-[1.5rem] font-bold tracking-[-0.02em] text-[#111827] sm:text-[1.875rem]">
            Ready to test CLARIVO on a real project?
          </h2>
          <p className="mx-auto mt-2.5 max-w-xl text-[14px] leading-relaxed text-[#475569] sm:text-[15px]">
            Jump straight into the Developer Portal, Client Portal, or Judge Demo—no billing setup required.
          </p>
          <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <StarBorderButton href="/get-started" className="w-full justify-center sm:w-auto [&>span]:w-full">
              Open Get Started
            </StarBorderButton>
            <Link
              href="/login"
              className="inline-flex w-full items-center justify-center rounded-xl border border-slate-300/80 bg-white/80 px-5 py-2.5 text-[13.5px] font-semibold text-[#182332] transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#527FA8] sm:w-auto"
            >
              Sign in to Workspace
            </Link>
          </div>
        </motion.section>
      </main>

      <FooterSection />
    </div>
  );
}
