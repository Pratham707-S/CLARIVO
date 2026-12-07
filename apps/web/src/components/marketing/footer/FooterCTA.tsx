"use client";

import { ArrowUpRight } from "lucide-react";
import { StarBorderButton } from "@/components/marketing/navbar/StarBorderButton";
import "@/components/marketing/hero/hero.css";

export function FooterCTA() {
  return (
    <div id="pricing" className="mx-auto flex max-w-2xl scroll-mt-24 flex-col items-center text-center">
      <h2 className="font-display text-[clamp(2.25rem,4.8vw,3.75rem)] font-bold leading-[1.08] tracking-[-0.03em] text-[#111827]">
        Great projects begin
        <br />
        with <span className="clarivo-gradient-accent">clarity.</span>
      </h2>

      <div className="mt-8">
        <StarBorderButton href="/get-started" showArrow={false}>
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span>Get Started</span>
            <ArrowUpRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </span>
        </StarBorderButton>
      </div>
    </div>
  );
}
