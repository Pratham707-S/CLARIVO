"use client";

import { AlertTriangle, CheckCircle2, HelpCircle, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils/cn";

export type ClassificationFilter = "ALL" | "CONFIRMED" | "UNCLEAR" | "MISSING" | "SUGGESTED";

export interface ClassificationCardsRowProps {
  counts: {
    CONFIRMED: number;
    UNCLEAR: number;
    MISSING: number;
    SUGGESTED: number;
  };
  activeFilter: ClassificationFilter;
  onSelectFilter: (filter: ClassificationFilter) => void;
  loading?: boolean;
}

export function ClassificationCardsRow({
  counts,
  activeFilter,
  onSelectFilter,
  loading = false,
}: ClassificationCardsRowProps) {
  const cards = [
    {
      id: "CONFIRMED" as const,
      label: "Confirmed",
      count: counts.CONFIRMED,
      subtitle: "Core requirements (clear)",
      icon: CheckCircle2,
      surface:
        "bg-[linear-gradient(145deg,rgba(236,253,245,0.78)_0%,rgba(220,252,231,0.45)_100%)] border-emerald-200/80",
      iconWrap: "bg-emerald-100/90 text-emerald-600",
      labelColor: "text-emerald-700",
      activeRing: "ring-2 ring-emerald-400/80 shadow-[0_14px_30px_-10px_rgba(16,185,129,0.28)]",
    },
    {
      id: "UNCLEAR" as const,
      label: "Unclear",
      count: counts.UNCLEAR,
      subtitle: "Need more information",
      icon: HelpCircle,
      surface: "bg-[linear-gradient(145deg,rgba(255,251,235,0.82)_0%,rgba(254,243,199,0.46)_100%)] border-amber-200/80",
      iconWrap: "bg-amber-100/90 text-amber-600",
      labelColor: "text-amber-700",
      activeRing: "ring-2 ring-amber-400/80 shadow-[0_14px_30px_-10px_rgba(245,158,11,0.28)]",
    },
    {
      id: "MISSING" as const,
      label: "Missing",
      count: counts.MISSING,
      subtitle: "Important but not mentioned",
      icon: AlertTriangle,
      surface: "bg-[linear-gradient(145deg,rgba(255,241,242,0.82)_0%,rgba(254,226,226,0.46)_100%)] border-rose-200/80",
      iconWrap: "bg-rose-100/90 text-rose-600",
      labelColor: "text-rose-700",
      activeRing: "ring-2 ring-rose-400/80 shadow-[0_14px_30px_-10px_rgba(244,63,94,0.26)]",
    },
    {
      id: "SUGGESTED" as const,
      label: "AI Suggested",
      count: counts.SUGGESTED,
      subtitle: "Potentially valuable additions",
      icon: Sparkles,
      surface:
        "bg-[linear-gradient(145deg,rgba(245,243,255,0.84)_0%,rgba(237,233,254,0.48)_100%)] border-violet-200/80",
      iconWrap: "bg-violet-100/90 text-[#7047EB]",
      labelColor: "text-[#6D28D9]",
      activeRing: "ring-2 ring-violet-400/80 shadow-[0_14px_30px_-10px_rgba(112,71,235,0.28)]",
    },
  ];

  return (
    <div
      className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:gap-4"
      role="group"
      aria-label="Filter requirements by classification"
    >
      {cards.map((card) => {
        const Icon = card.icon;
        const isSelected = activeFilter === card.id;
        return (
          <button
            key={card.id}
            type="button"
            aria-pressed={isSelected}
            onClick={() => onSelectFilter(isSelected ? "ALL" : card.id)}
            className={cn(
              "group flex cursor-pointer items-center gap-3.5 rounded-[18px] border p-4 text-left backdrop-blur-xl transition-all duration-200 hover:-translate-y-0.5",
              card.surface,
              isSelected
                ? card.activeRing
                : "shadow-[0_10px_26px_-14px_rgba(37,99,235,0.14),inset_0_1px_0_rgba(255,255,255,0.9)]",
            )}
          >
            <span
              className={cn(
                "flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/90 shadow-2xs",
                card.iconWrap,
              )}
            >
              <Icon className="h-5 w-5" />
            </span>

            <div className="min-w-0 flex-1">
              <p className={cn("text-[12.5px] font-bold", card.labelColor)}>{card.label}</p>
              {loading ? (
                <div className="mt-1 h-6 w-10 animate-pulse rounded bg-white/70" />
              ) : (
                <p className="mt-0.5 text-[24px] font-bold leading-none text-[#10152E] tabular-nums">{card.count}</p>
              )}
              <p className="mt-1 truncate text-[11px] font-medium text-[#526080]">{card.subtitle}</p>
            </div>
          </button>
        );
      })}
    </div>
  );
}
