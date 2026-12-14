"use client";

import { FileCheck2 } from "lucide-react";

export function BriefPreview() {
  return (
    <div className="rounded-xl border border-white/90 bg-white/85 p-3 shadow-[0_4px_16px_rgba(37,99,235,0.06)]">
      <div className="mb-2 flex items-center justify-between border-b border-slate-200/70 pb-1.5">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#111B36]">
          <FileCheck2 className="h-3.5 w-3.5 text-blue-600" />
          Coaching Portal — MVP Brief
        </span>
        <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[9.5px] font-semibold text-blue-700">Editable</span>
      </div>
      <div className="space-y-1.5 text-[10.5px] leading-relaxed text-[#3B4A70]">
        <div>
          <span className="font-semibold text-[#111B36]">Objective:</span> Launch coach scheduling and Stripe deposit
          checkout in 4 weeks.
        </div>
        <div>
          <span className="font-semibold text-[#111B36]">Readiness:</span> 8 Confirmed · 0 Blocking Gaps
        </div>
      </div>
    </div>
  );
}
