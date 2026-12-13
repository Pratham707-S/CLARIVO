"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Sparkles } from "lucide-react";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import "@/components/marketing/hero/hero.css";
import { CLARIVO_FEATURES } from "./feature-data";
import { FeatureCardStack } from "./FeatureCardStack";

export function FeaturesSection() {
  const [activeIndex, setActiveIndex] = useState(0);
  const prefersReducedMotion = useReducedMotion();
  const activeFeature = CLARIVO_FEATURES[activeIndex] ?? CLARIVO_FEATURES[0];

  if (!activeFeature) return null;

  const ActiveIcon = activeFeature.icon;

  return (
    <section
      id="features"
      aria-labelledby="features-heading"
      className="relative z-10 mx-auto w-full max-w-[1200px] scroll-mt-24 px-4 py-16 sm:px-6 sm:py-20 lg:px-8 lg:py-24"
    >
      <span id="discovery-studio" className="sr-only" aria-hidden="true" />
      <span id="living-blueprint" className="sr-only" aria-hidden="true" />
      <span id="ai-analyst" className="sr-only" aria-hidden="true" />
      <span id="client-interviews" className="sr-only" aria-hidden="true" />
      <span id="project-readiness" className="sr-only" aria-hidden="true" />
      <span id="project-brief" className="sr-only" aria-hidden="true" />
      <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
        {/* Left column (~40%): Editorial copy + synced active feature explanation */}
        <div className="lg:col-span-5">
          <div className="inline-flex items-center gap-2 rounded-full border border-[rgba(170,183,197,0.38)] bg-[rgba(230,238,246,0.6)] px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#34465B] shadow-[0_4px_14px_rgba(36,56,85,0.06)] backdrop-blur-md">
            <Sparkles className="h-3.5 w-3.5 text-[#527FA8]" />
            <span>Powered by Intelligence</span>
          </div>

          <h2
            id="features-heading"
            className="mt-5 font-display text-[clamp(2rem,3.6vw,3rem)] font-bold leading-[1.1] tracking-[-0.03em] text-[#111827]"
          >
            Everything you need to build with <span className="clarivo-gradient-accent">clarity.</span>
          </h2>

          <p className="mt-4 max-w-[44ch] text-[15.5px] leading-[1.6] text-[#475569]">
            Ten connected intelligence capabilities that turn messy client conversations into verified scope,
            architecture, and build-ready briefs.
          </p>

          {/* Active synced feature explanation */}
          <div className="mt-7 border-t border-[rgba(170,183,197,0.3)] pt-6">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeFeature.id}
                initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 8, filter: "blur(4px)" }}
                animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                exit={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: -6, filter: "blur(4px)" }}
                transition={{ duration: prefersReducedMotion ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] }}
                aria-live="polite"
                data-active-feature={activeFeature.id}
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white shadow-sm"
                    style={{ background: activeFeature.accentGradient }}
                  >
                    <ActiveIcon className="h-3.5 w-3.5" />
                  </span>
                  <h3 className="text-[17px] font-semibold tracking-[-0.015em] text-[#111827]">
                    {activeFeature.title}
                  </h3>
                </div>
                <p className="mt-2.5 max-w-[42ch] text-[14.5px] leading-[1.6] text-[#475569]">
                  {activeFeature.explanation}
                </p>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>

        {/* Right column (~60%): Interactive 3D CardSwap stack */}
        <div className="lg:col-span-7">
          <FeatureCardStack activeIndex={activeIndex} onActiveChange={setActiveIndex} />
        </div>
      </div>
    </section>
  );
}
