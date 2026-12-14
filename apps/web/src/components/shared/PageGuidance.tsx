"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowRight, ChevronDown, Compass, HelpCircle, Send, UserCheck } from "lucide-react";
import { GlassCard } from "@/components/dashboard/glass-primitives";
import { cn } from "@/lib/utils/cn";

export interface PageGuidanceAction {
  href: string;
  label: string;
  externalTab?: boolean;
}

export interface PageGuidanceProps {
  pageTitle?: string;
  purpose: string;
  actionRequired?: string;
  connectionHeading?: string;
  connectionDetail: string;
  nextStep: string;
  badgeLabel?: string;
  badgeTone?: "blue" | "indigo" | "amber" | "emerald";
  primaryAction?: PageGuidanceAction | null;
  secondaryAction?: PageGuidanceAction | null;
  controlledOpen?: boolean;
  onControlledToggle?: () => void;
  hideTrigger?: boolean;
  className?: string;
}

export function PageGuidanceTrigger({
  open,
  onToggle,
  controlsId,
  className,
}: {
  open: boolean;
  onToggle: () => void;
  controlsId?: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      {...(controlsId ? { "aria-controls": controlsId } : {})}
      className={cn(
        "inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-white/90 bg-white/80 px-3 text-[12px] font-semibold text-[#10152E] shadow-2xs backdrop-blur-md transition hover:border-[#2563EB]/40 hover:bg-white hover:text-[#2563EB] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]",
        open && "border-[#2563EB]/40 bg-[#EEF2FF]/90 text-[#2563EB]",
        className,
      )}
    >
      <HelpCircle className="h-3.5 w-3.5 shrink-0 text-[#4F46E5]" />
      <span>How this page works</span>
      <ChevronDown
        className={cn("h-3.5 w-3.5 shrink-0 text-slate-500 transition-transform duration-200", open && "rotate-180 text-[#2563EB]")}
      />
    </button>
  );
}

export function PageGuidance({
  pageTitle,
  purpose,
  actionRequired,
  connectionHeading = "How it connects to the project",
  connectionDetail,
  nextStep,
  badgeLabel,
  badgeTone = "blue",
  primaryAction,
  secondaryAction,
  controlledOpen,
  onControlledToggle,
  hideTrigger = false,
  className,
}: PageGuidanceProps) {
  const [internalOpen, setInternalOpen] = useState(false);
  const prefersReducedMotion = useReducedMotion();
  const panelId = useId();

  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? controlledOpen : internalOpen;
  const handleToggle = () => {
    if (onControlledToggle) onControlledToggle();
    else setInternalOpen((prev) => !prev);
  };

  const badgeClass =
    badgeTone === "emerald"
      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
      : badgeTone === "indigo"
        ? "border-indigo-200 bg-indigo-50 text-indigo-700"
        : badgeTone === "amber"
          ? "border-amber-200 bg-amber-50 text-amber-800"
          : "border-blue-200 bg-blue-50 text-blue-700";

  return (
    <div className={cn("w-full", className)}>
      {!hideTrigger ? (
        <div className="flex justify-end">
          <PageGuidanceTrigger open={open} onToggle={handleToggle} controlsId={panelId} />
        </div>
      ) : null}

      <AnimatePresence initial={false}>
        {open ? (
          <motion.div
            id={panelId}
            initial={prefersReducedMotion ? false : { opacity: 0, height: 0, marginTop: 0 }}
            animate={{ opacity: 1, height: "auto", marginTop: hideTrigger ? 0 : 10 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, height: 0, marginTop: 0 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.2 }}
            className="overflow-hidden"
          >
            <GlassCard className="p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <HelpCircle className="h-4 w-4 shrink-0 text-[#4F46E5]" />
                  <p className="text-[12.5px] font-bold text-[#0f172a]">
                    {pageTitle ? `How ${pageTitle} works` : "How this page works"}
                  </p>
                </div>
                {badgeLabel ? (
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                      badgeClass,
                    )}
                  >
                    <UserCheck className="h-3 w-3" />
                    {badgeLabel}
                  </span>
                ) : null}
              </div>

              <div className="mt-3 grid gap-3 text-[12px] leading-relaxed text-[#475569] md:grid-cols-3">
                <div className="rounded-[12px] border border-white/80 bg-white/65 p-3">
                  <p className="font-semibold text-[#0f172a]">What this page does</p>
                  <p className="mt-1">{purpose}</p>
                  {actionRequired ? <p className="mt-1.5 font-medium text-[#1e293b]">Action here: {actionRequired}</p> : null}
                </div>

                <div className="rounded-[12px] border border-white/80 bg-white/65 p-3">
                  <p className="flex items-center gap-1.5 font-semibold text-[#0f172a]">
                    <Send className="h-3.5 w-3.5 shrink-0 text-[#2563EB]" />
                    <span>{connectionHeading}</span>
                  </p>
                  <p className="mt-1">{connectionDetail}</p>
                </div>

                <div className="rounded-[12px] border border-white/80 bg-white/65 p-3">
                  <p className="flex items-center gap-1.5 font-semibold text-[#0f172a]">
                    <Compass className="h-3.5 w-3.5 shrink-0 text-[#7047EB]" />
                    <span>What happens next</span>
                  </p>
                  <p className="mt-1">{nextStep}</p>
                  {(primaryAction || secondaryAction) ? (
                    <div className="mt-2.5 flex flex-wrap items-center gap-3">
                      {primaryAction ? (
                        <Link
                          href={primaryAction.href}
                          {...(primaryAction.externalTab ? { target: "_blank", rel: "noopener" } : {})}
                          className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[#2563EB] hover:underline"
                        >
                          <span>{primaryAction.label}</span>
                          <ArrowRight className="h-3 w-3" />
                        </Link>
                      ) : null}
                      {secondaryAction ? (
                        <Link
                          href={secondaryAction.href}
                          {...(secondaryAction.externalTab ? { target: "_blank", rel: "noopener" } : {})}
                          className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[#7047EB] hover:underline"
                        >
                          <span>{secondaryAction.label}</span>
                          <ArrowRight className="h-3 w-3" />
                        </Link>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              </div>
            </GlassCard>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
