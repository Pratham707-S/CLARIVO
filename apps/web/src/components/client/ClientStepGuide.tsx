"use client";

import Link from "next/link";
import { ArrowRight, HelpCircle, Send, UserCheck } from "lucide-react";
import { GlassCard } from "@/components/dashboard/glass-primitives";
import { cn } from "@/lib/utils/cn";

export interface ClientStepGuideProps {
  pageTitle: string;
  purpose: string;
  actionRequired: string;
  reachesDeveloper: string;
  nextStep: string;
  nextActor: "You (Client)" | "Your Developer" | "Both Parties" | "Complete";
  primaryActionHref?: string;
  primaryActionLabel?: string;
  className?: string;
}

export function ClientStepGuide({
  pageTitle,
  purpose,
  actionRequired,
  reachesDeveloper,
  nextStep,
  nextActor,
  primaryActionHref,
  primaryActionLabel,
  className,
}: ClientStepGuideProps) {
  const actorBadgeClass =
    nextActor === "Complete"
      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
      : nextActor === "Your Developer"
        ? "bg-indigo-50 text-indigo-700 border-indigo-200"
        : nextActor === "Both Parties"
          ? "bg-amber-50 text-amber-800 border-amber-200"
          : "bg-blue-50 text-blue-700 border-blue-200";

  return (
    <GlassCard className={cn("p-4 sm:p-5", className)}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <HelpCircle className="h-4 w-4 shrink-0 text-[#4F46E5]" />
          <p className="text-[12.5px] font-bold text-[#0f172a]">How {pageTitle} works</p>
        </div>
        <span
          className={cn(
            "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
            actorBadgeClass,
          )}
        >
          <UserCheck className="h-3 w-3" />
          Next actor: {nextActor}
        </span>
      </div>

      <div className="mt-3 grid gap-3 text-[12px] leading-relaxed text-[#475569] md:grid-cols-3">
        <div className="rounded-[12px] border border-white/80 bg-white/60 p-3">
          <p className="font-semibold text-[#0f172a]">What this page does</p>
          <p className="mt-1">{purpose}</p>
          <p className="mt-1.5 font-medium text-[#1e293b]">Action here: {actionRequired}</p>
        </div>

        <div className="rounded-[12px] border border-white/80 bg-white/60 p-3">
          <p className="flex items-center gap-1.5 font-semibold text-[#0f172a]">
            <Send className="h-3.5 w-3.5 text-[#2563EB]" />
            What reaches your developer
          </p>
          <p className="mt-1">{reachesDeveloper}</p>
        </div>

        <div className="rounded-[12px] border border-white/80 bg-white/60 p-3">
          <p className="font-semibold text-[#0f172a]">What happens next</p>
          <p className="mt-1">{nextStep}</p>
          {primaryActionHref && primaryActionLabel ? (
            <Link
              href={primaryActionHref}
              className="mt-2 inline-flex items-center gap-1 text-[11.5px] font-semibold text-[#2563EB] hover:underline"
            >
              {primaryActionLabel}
              <ArrowRight className="h-3 w-3" />
            </Link>
          ) : null}
        </div>
      </div>
    </GlassCard>
  );
}
