"use client";

import Link from "next/link";
import { ArrowRight, Send } from "lucide-react";
import { GlassCard } from "./glass-primitives";

export interface OverviewBottomRowProps {
  activeTelegramConnections?: number;
  loadingTelegram?: boolean;
}

export function OverviewBottomRow({ activeTelegramConnections = 0, loadingTelegram = false }: OverviewBottomRowProps) {
  const isConnected = activeTelegramConnections > 0;

  return (
    <GlassCard className="flex flex-col items-start justify-between gap-4 px-5 py-4 sm:flex-row sm:items-center sm:px-6">
      <div className="flex items-center gap-3.5">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/95 bg-sky-50/90 text-[#0EA5E9] shadow-2xs">
          <Send className="h-4.5 w-4.5" />
        </span>
        <div>
          <h3 className="text-[14.5px] font-bold text-[#10152E]">Telegram Integration</h3>
          <p className="text-[12.5px] text-[#526080]">
            {isConnected
              ? `${activeTelegramConnections} active Telegram chat${activeTelegramConnections === 1 ? "" : "s"} connected to your workspace.`
              : "Bring client conversations and interview updates directly into your workspace."}
          </p>
        </div>
      </div>

      <div className="flex w-full items-center justify-between gap-3 sm:w-auto sm:justify-end">
        {loadingTelegram ? (
          <span className="rounded-full bg-slate-100 px-3 py-1 text-[11.5px] font-semibold text-slate-500">
            Checking status...
          </span>
        ) : isConnected ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100/90 px-3 py-1 text-[11.5px] font-semibold text-emerald-700">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            <span>Connected</span>
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100/90 px-3 py-1 text-[11.5px] font-semibold text-slate-600">
            <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
            <span>Not Connected</span>
          </span>
        )}

        <Link
          href="/dashboard/telegram"
          aria-label="Open Telegram Integration"
          className="inline-flex items-center gap-1.5 rounded-full border border-white/95 bg-white/85 px-4 py-2 text-[12.5px] font-semibold text-[#10152E] shadow-2xs transition-all hover:bg-white hover:text-[#2563EB]"
        >
          <span>Open Integration</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </GlassCard>
  );
}
