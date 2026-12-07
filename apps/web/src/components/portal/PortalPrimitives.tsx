"use client";

import type { ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils/cn";

export interface PortalGlassCardProps {
  children: ReactNode;
  className?: string;
  strong?: boolean;
  interactive?: boolean;
  id?: string;
}

export function PortalGlassCard({
  children,
  className,
  strong = false,
  interactive = false,
  id,
}: PortalGlassCardProps) {
  return (
    <div
      id={id}
      className={cn(
        "min-w-0 rounded-[14px] border backdrop-blur-xl transition-all duration-150",
        strong
          ? "border-white/90 bg-white/80 shadow-[0_12px_32px_-12px_rgba(37,99,235,0.12),inset_0_1px_0_rgba(255,255,255,0.95)]"
          : "border-white/80 bg-white/68 shadow-[0_8px_24px_-10px_rgba(37,99,235,0.09),inset_0_1px_0_rgba(255,255,255,0.9)]",
        interactive ? "hover:border-white hover:bg-white/82 hover:shadow-[0_14px_30px_-10px_rgba(37,99,235,0.14)]" : "",
        className,
      )}
    >
      {children}
    </div>
  );
}

export type PortalTone = "blue" | "violet" | "emerald" | "amber" | "rose" | "slate";

const TONE_CLASSES: Record<PortalTone, string> = {
  blue: "border-[#BFDBFE]/80 bg-[#DBEAFE]/75 text-[#1D4ED8]",
  violet: "border-[#DDD6FE]/80 bg-[#EDE9FE]/80 text-[#6D28D9]",
  emerald: "border-emerald-200/80 bg-emerald-50/85 text-emerald-700",
  amber: "border-amber-200/80 bg-amber-50/85 text-amber-700",
  rose: "border-rose-200/80 bg-rose-50/85 text-rose-700",
  slate: "border-[#E2E8F0] bg-white/80 text-[#475569]",
};

export function PortalStatusPill({
  children,
  tone = "slate",
  dot = false,
  className,
}: {
  children: ReactNode;
  tone?: PortalTone;
  dot?: boolean;
  className?: string;
}) {
  const dotColor =
    tone === "emerald"
      ? "bg-emerald-500"
      : tone === "violet"
        ? "bg-[#7C3AED]"
        : tone === "blue"
          ? "bg-[#2563EB]"
          : tone === "amber"
            ? "bg-amber-500"
            : tone === "rose"
              ? "bg-rose-500"
              : "bg-slate-400";

  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
        TONE_CLASSES[tone],
        className,
      )}
    >
      {dot ? <span className={cn("h-1.5 w-1.5 rounded-full", dotColor)} aria-hidden="true" /> : null}
      {children}
    </span>
  );
}

export function PortalSectionHeader({
  title,
  subtitle,
  icon,
  action,
  className,
}: {
  title: string;
  subtitle?: string;
  icon?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-wrap items-center justify-between gap-2.5", className)}>
      <div className="flex min-w-0 items-center gap-2.5">
        {icon ? (
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] border border-white/90 bg-white/85 text-[#2563EB] shadow-2xs">
            {icon}
          </span>
        ) : null}
        <div className="min-w-0">
          <h2 className="truncate text-[14.5px] font-bold tracking-tight text-[#0F172A]">{title}</h2>
          {subtitle ? <p className="truncate text-[12px] text-[#64748B]">{subtitle}</p> : null}
        </div>
      </div>
      {action ? <div className="flex shrink-0 items-center gap-2">{action}</div> : null}
    </div>
  );
}

export function PortalEmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-[12px] border border-dashed border-[#CBD5E1]/80 bg-white/45 px-4 py-8 text-center">
      <div className="flex h-10 w-10 items-center justify-center rounded-[10px] border border-white/90 bg-white/85 text-[#64748B] shadow-2xs">
        {icon}
      </div>
      <p className="mt-3 text-[13.5px] font-semibold text-[#0F172A]">{title}</p>
      <p className="mt-1 max-w-sm text-[12px] leading-relaxed text-[#64748B]">{description}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function PortalLoadingState({ label = "Loading workspace..." }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2.5 py-10 text-[13px] font-medium text-[#64748B]">
      <Loader2 className="h-4 w-4 animate-spin text-[#2563EB]" />
      <span>{label}</span>
    </div>
  );
}
