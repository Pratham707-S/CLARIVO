"use client";

import { ArrowRight, Sparkles } from "lucide-react";

export function AnalysisPreview() {
  return (
    <div className="space-y-2.5">
      <div className="rounded-xl border border-[rgba(170,183,197,0.35)] bg-white/70 px-3 py-2.5 backdrop-blur-sm">
        <div className="mb-1 flex items-center justify-between">
          <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#475569]">Raw Client Note</span>
          <span className="rounded-full bg-[#E6EEF6] px-2 py-0.5 text-[10px] font-medium text-[#34465B]">
            142 words
          </span>
        </div>
        <p className="text-[11.5px] leading-relaxed text-[#2C3A5E]">
          &ldquo;Need a client portal where coaches manage schedules, take Stripe deposits, and send session
          recaps.&rdquo;
        </p>
      </div>

      <div className="flex items-center justify-center gap-1.5 text-[10.5px] font-semibold text-[#527FA8]">
        <Sparkles className="h-3 w-3" />
        <span>Extracted 3 Core Capabilities</span>
        <ArrowRight className="h-3 w-3" />
      </div>

      <div className="grid grid-cols-1 gap-1.5">
        {[
          { label: "Coach & Client Role Access", confidence: "98%" },
          { label: "Booking & Calendar Sync", confidence: "94%" },
          { label: "Stripe Deposit Checkout", confidence: "91%" },
        ].map((item) => (
          <div
            key={item.label}
            className="flex items-center justify-between rounded-lg border border-white/80 bg-white/75 px-3 py-1.5 shadow-[0_2px_8px_rgba(36,56,85,0.05)]"
          >
            <span className="text-[11.5px] font-medium text-[#111827]">{item.label}</span>
            <span className="rounded-full bg-[#E6EEF6] px-2 py-0.5 text-[10px] font-semibold text-[#34465B]">
              {item.confidence}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
