"use client";

import { Quote } from "lucide-react";

export function EvidencePreview() {
  return (
    <div className="space-y-2.5">
      <div className="rounded-xl border border-sky-200/70 bg-white/80 p-3 shadow-[0_4px_14px_rgba(14,165,233,0.08)]">
        <div className="mb-1.5 flex items-center justify-between">
          <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-sky-700">
            <Quote className="h-3 w-3" />
            Source Quote
          </span>
          <span className="text-[10px] font-medium text-[#5D6B8E]">Client Message #2</span>
        </div>
        <p className="text-[11.5px] leading-relaxed text-[#2C3A5E]">
          &ldquo;...every booking must{" "}
          <mark className="rounded bg-sky-100 px-1 py-0.5 font-semibold text-sky-900">
            lock the slot for 15 minutes
          </mark>{" "}
          while the client completes checkout.&rdquo;
        </p>
      </div>

      <div className="rounded-xl border border-white/85 bg-white/70 px-3 py-2.5">
        <div className="flex items-center justify-between">
          <span className="text-[10.5px] font-semibold text-[#111B36]">Linked Requirement</span>
          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
            Evidence Verified
          </span>
        </div>
        <p className="mt-1 text-[11px] text-[#445377]">
          Temporary inventory hold TTL = 900s during Stripe Checkout session.
        </p>
      </div>
    </div>
  );
}
