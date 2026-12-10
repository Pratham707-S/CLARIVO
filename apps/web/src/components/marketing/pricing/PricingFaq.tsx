"use client";

import { motion } from "framer-motion";
import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { PRICING_FAQS } from "@/config/pricing";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { cn } from "@/lib/utils/cn";

export function PricingFaq() {
  const [openId, setOpenId] = useState<string | null>(PRICING_FAQS[0]?.id ?? null);
  const reducedMotion = useReducedMotion();

  return (
    <motion.section
      aria-labelledby="pricing-faq-heading"
      id="faq"
      initial={reducedMotion ? false : { opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.12 }}
      transition={reducedMotion ? { duration: 0 } : { duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
      className="mx-auto mt-16 w-full max-w-[840px] sm:mt-24"
    >
      <div className="text-center">
        <span className="inline-flex items-center rounded-full border border-[rgba(170,183,197,0.4)] bg-white/75 px-3 py-1 text-[11.5px] font-semibold uppercase tracking-[0.08em] text-[#527FA8] backdrop-blur-md">
          FAQ
        </span>
        <h2
          id="pricing-faq-heading"
          className="mt-3 text-[1.75rem] font-bold tracking-[-0.025em] text-[#111827] sm:text-[2.25rem]"
        >
          Frequently asked questions
        </h2>
        <p className="mt-2.5 text-[14.5px] leading-relaxed text-[#475569] sm:text-[15.5px]">
          Clear answers on proposed pricing, live Round 3 access, and roadmap features.
        </p>
      </div>

      <div className="mt-8 space-y-3">
        {PRICING_FAQS.map((item) => {
          const isOpen = openId === item.id;
          const buttonId = `faq-btn-${item.id}`;
          const panelId = `faq-panel-${item.id}`;

          return (
            <div
              key={item.id}
              className={cn(
                "overflow-hidden rounded-2xl border transition-colors duration-200 backdrop-blur-xl",
                isOpen
                  ? "border-[#759fc8]/55 bg-white/90 shadow-[0_12px_32px_rgba(36,56,85,0.08)]"
                  : "border-white/85 bg-white/70 shadow-[0_6px_20px_rgba(36,56,85,0.05)] hover:bg-white/85",
              )}
            >
              <button
                id={buttonId}
                type="button"
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => setOpenId(isOpen ? null : item.id)}
                className="flex w-full cursor-pointer items-center justify-between gap-4 px-5 py-4 text-left text-[15px] font-semibold text-[#111827] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#527FA8] sm:px-6 sm:py-5 sm:text-[15.5px]"
              >
                <span>{item.question}</span>
                <ChevronDown
                  className={cn(
                    "h-4 w-4 shrink-0 text-[#475569] transition-transform duration-200",
                    isOpen && "rotate-180 text-[#182332]",
                  )}
                  strokeWidth={2}
                  aria-hidden="true"
                />
              </button>

              <div
                id={panelId}
                role="region"
                aria-labelledby={buttonId}
                hidden={!isOpen}
                className="border-t border-slate-200/60 px-5 py-4 text-[14px] leading-relaxed text-[#475569] sm:px-6 sm:pb-5"
              >
                {item.answer}
              </div>
            </div>
          );
        })}
      </div>
    </motion.section>
  );
}
