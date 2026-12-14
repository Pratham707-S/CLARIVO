"use client";

import { AlertTriangle } from "lucide-react";

export function ClarificationPreview() {
  return (
    <div className="space-y-2">
      <div className="rounded-xl border border-amber-200/80 bg-amber-50/75 px-3 py-2.5">
        <div className="mb-1 flex items-center justify-between">
          <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-amber-800">
            <AlertTriangle className="h-3 w-3" />
            High-Impact Question
          </span>
          <span className="rounded-full bg-amber-200/70 px-2 py-0.5 text-[10px] font-semibold text-amber-900">
            Blocks Billing
          </span>
        </div>
        <p className="text-[11.5px] font-medium leading-snug text-[#111B36]">
          Should recurring coaching packages auto-renew monthly or require client confirmation?
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-lg border border-white/80 bg-white/75 px-2.5 py-2">
          <div className="text-[10px] font-semibold text-[#5B6B8F]">Suggested Option A</div>
          <div className="mt-0.5 text-[11px] font-medium text-[#111B36]">Auto-renew + 48h reminder</div>
        </div>
        <div className="rounded-lg border border-white/80 bg-white/75 px-2.5 py-2">
          <div className="text-[10px] font-semibold text-[#5B6B8F]">Suggested Option B</div>
          <div className="mt-0.5 text-[11px] font-medium text-[#111B36]">Manual invoice approval</div>
        </div>
      </div>
    </div>
  );
}
