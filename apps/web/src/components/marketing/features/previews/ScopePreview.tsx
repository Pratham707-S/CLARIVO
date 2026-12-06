"use client";

import { CheckCircle2, MinusCircle } from "lucide-react";

export function ScopePreview() {
  return (
    <div className="grid grid-cols-2 gap-2">
      <div className="rounded-xl border border-emerald-200/75 bg-emerald-50/70 p-2.5">
        <div className="mb-1.5 flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.06em] text-emerald-800">
          <CheckCircle2 className="h-3 w-3" />
          In Scope
        </div>
        <ul className="space-y-1 text-[11px] font-medium text-[#111B36]">
          <li>• Coach Booking Portal</li>
          <li>• Stripe Deposit Flow</li>
          <li>• Session Recap Notes</li>
        </ul>
      </div>

      <div className="rounded-xl border border-slate-200/80 bg-white/75 p-2.5">
        <div className="mb-1.5 flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.06em] text-[#5B6B8F]">
          <MinusCircle className="h-3 w-3" />
          Phase 2 / Excluded
        </div>
        <ul className="space-y-1 text-[11px] font-medium text-[#4C5C84]">
          <li>• Native iOS App</li>
          <li>• Multi-Currency Tax</li>
          <li>• Custom Video Hosting</li>
        </ul>
      </div>
    </div>
  );
}
