"use client";

import { FileCheck2, FolderKanban, MessageSquareText, ShieldAlert } from "lucide-react";
import { GlassCard } from "./glass-primitives";

export interface OverviewMetricsRowProps {
  totalProjects: number;
  activeInterviews: number;
  reportsReady: number;
  pendingReviews: number;
  loading?: boolean;
}

export function OverviewMetricsRow({
  totalProjects,
  activeInterviews,
  reportsReady,
  pendingReviews,
  loading = false,
}: OverviewMetricsRowProps) {
  const cards = [
    {
      id: "projects",
      label: "Total Projects",
      value: totalProjects,
      badge: totalProjects > 0 ? "Active" : "Empty",
      badgeClass: totalProjects > 0 ? "bg-emerald-100/80 text-emerald-700" : "bg-slate-100 text-slate-600",
      icon: FolderKanban,
    },
    {
      id: "interviews",
      label: "Active Client Interviews",
      value: activeInterviews,
      badge: activeInterviews > 0 ? "In Progress" : "None",
      badgeClass: activeInterviews > 0 ? "bg-[#EDE9FE] text-[#7047EB]" : "bg-slate-100 text-slate-600",
      icon: MessageSquareText,
    },
    {
      id: "reports",
      label: "AI Reports Ready",
      value: reportsReady,
      badge: reportsReady > 0 ? `${reportsReady} Ready` : "None",
      badgeClass: reportsReady > 0 ? "bg-[#DBEAFE] text-[#2563EB]" : "bg-slate-100 text-slate-600",
      icon: FileCheck2,
    },
    {
      id: "reviews",
      label: "Pending Developer Reviews",
      value: pendingReviews,
      badge: pendingReviews > 0 ? "Action Needed" : "Clear",
      badgeClass: pendingReviews > 0 ? "bg-amber-100 text-amber-800" : "bg-emerald-100/80 text-emerald-700",
      icon: ShieldAlert,
    },
  ];

  return (
    <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <GlassCard key={card.id} className="flex items-center gap-3.5 p-4">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/90 bg-white/75 text-[#2563EB] shadow-2xs">
              <Icon className="h-4.5 w-4.5" />
            </span>

            <div className="min-w-0 flex-1">
              <p className="truncate text-[12px] font-medium text-[#526080]">{card.label}</p>
              <div className="mt-1 flex items-center justify-between gap-2">
                {loading ? (
                  <div className="h-6 w-10 animate-pulse rounded bg-slate-200/70" />
                ) : (
                  <p className="text-[22px] font-bold leading-none text-[#10152E] tabular-nums">{card.value}</p>
                )}
                <span
                  className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold ${card.badgeClass}`}
                >
                  {card.badge}
                </span>
              </div>
            </div>
          </GlassCard>
        );
      })}
    </div>
  );
}
