"use client";

import { Bot, CheckCheck } from "lucide-react";

export function ConversationPreview() {
  return (
    <div className="space-y-2">
      <div className="flex items-start gap-2">
        <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#E6EEF6] text-[#34465B]">
          <Bot className="h-3.5 w-3.5" />
        </div>
        <div className="rounded-xl rounded-tl-sm border border-[rgba(170,183,197,0.35)] bg-white/85 px-3 py-2 text-[11px] leading-snug text-[#111827]">
          Do coaches need individual Stripe Connect accounts, or one central studio payout?
        </div>
      </div>

      <div className="ml-6 rounded-xl rounded-tr-sm border border-white/15 bg-[#182332] px-3 py-2 text-[11px] leading-snug text-white shadow-sm">
        One studio account for MVP, with per-coach payout reports.
      </div>

      <div className="flex items-center justify-between rounded-lg border border-emerald-200/80 bg-emerald-50/85 px-2.5 py-1.5 text-[10.5px] font-semibold text-emerald-800">
        <span className="inline-flex items-center gap-1.5">
          <CheckCheck className="h-3.5 w-3.5" />
          Requirement #4 updated automatically
        </span>
        <span>Confirmed</span>
      </div>
    </div>
  );
}
