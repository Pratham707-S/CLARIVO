"use client";

import Link from "next/link";
import { ArrowRight, Compass, FileText, MessageSquarePlus, Send, Workflow, Zap } from "lucide-react";
import { GlassCard } from "./glass-primitives";

export interface OverviewBottomRowProps {
  onNewDiscovery: () => void;
  onStartInterview: () => void;
  activeTelegramConnections?: number;
  loadingTelegram?: boolean;
}

export function OverviewBottomRow({
  onNewDiscovery,
  onStartInterview,
  activeTelegramConnections = 0,
  loadingTelegram = false,
}: OverviewBottomRowProps) {
  const isConnected = activeTelegramConnections > 0;

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Quick Actions */}
      <GlassCard className="flex flex-col justify-between gap-4 p-5 lg:col-span-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/90 bg-white/75 text-[#7047EB] shadow-2xs">
              <Zap className="h-4.5 w-4.5" />
            </span>
            <div>
              <h3 className="text-[14.5px] font-bold text-[#10152E]">Quick Actions</h3>
              <p className="text-[12px] text-[#526080]">Common actions to keep your projects moving.</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <button
              type="button"
              onClick={onNewDiscovery}
              className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-white/85 bg-white/65 px-3 py-3 text-center transition-all hover:-translate-y-0.5 hover:bg-white hover:shadow-sm"
            >
              <Compass className="h-4 w-4 text-[#2563EB]" />
              <span className="text-[11.5px] font-semibold text-[#10152E]">AI Analysis</span>
            </button>

            <button
              type="button"
              onClick={onStartInterview}
              className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-white/85 bg-white/65 px-3 py-3 text-center transition-all hover:-translate-y-0.5 hover:bg-white hover:shadow-sm"
            >
              <MessageSquarePlus className="h-4 w-4 text-[#7047EB]" />
              <span className="text-[11.5px] font-semibold text-[#10152E]">Create Interview</span>
            </button>

            <Link
              href="/dashboard/blueprint"
              className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-white/85 bg-white/65 px-3 py-3 text-center transition-all hover:-translate-y-0.5 hover:bg-white hover:shadow-sm"
            >
              <Workflow className="h-4 w-4 text-[#2563EB]" />
              <span className="text-[11.5px] font-semibold text-[#10152E]">View Blueprint</span>
            </Link>

            <Link
              href="/dashboard/brief"
              className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-white/85 bg-white/65 px-3 py-3 text-center transition-all hover:-translate-y-0.5 hover:bg-white hover:shadow-sm"
            >
              <FileText className="h-4 w-4 text-[#7047EB]" />
              <span className="text-[11.5px] font-semibold text-[#10152E]">Project Brief</span>
            </Link>
          </div>
        </div>
      </GlassCard>

      {/* Telegram Integration (Active Backend-Backed Status) */}
      <GlassCard className="flex flex-col justify-between p-5 lg:col-span-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/90 bg-white/75 text-[#0EA5E9]">
              <Send className="h-4 w-4" />
            </span>
            <h3 className="text-[14.5px] font-bold text-[#10152E]">Telegram Integration</h3>
          </div>
          {loadingTelegram ? (
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-500">
              Checking...
            </span>
          ) : isConnected ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100/90 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              <span>Connected</span>
            </span>
          ) : (
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
              Not Connected
            </span>
          )}
        </div>

        <div className="mt-3 flex items-end justify-between gap-3">
          <p className="text-[12px] leading-relaxed text-[#526080]">
            {isConnected
              ? `${activeTelegramConnections} active Telegram chat connection${activeTelegramConnections === 1 ? "" : "s"} receiving client requests and interview updates.`
              : "Receive client requests, run AI analysis, and manage interviews directly from Telegram."}
          </p>
          <Link
            href="/dashboard/telegram"
            aria-label="Open Telegram Integration"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/90 bg-white/75 text-[#526080] hover:bg-white hover:text-[#2563EB]"
          >
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </GlassCard>
    </div>
  );
}
