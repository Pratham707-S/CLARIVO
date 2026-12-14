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
      sublabel: totalProjects > 0 ? "Active workspace" : "No projects yet",
      subClass: totalProjects > 0 ? "text-emerald-700" : "text-[#526080]",
      iconBg: "bg-blue-50/90 text-[#2563EB]",
      icon: FolderKanban,
    },
    {
      id: "interviews",
      label: "Active Interviews",
      value: activeInterviews,
      sublabel: activeInterviews > 0 ? "Running sessions" : "No active sessions",
      subClass: activeInterviews > 0 ? "text-[#7047EB]" : "text-[#526080]",
      iconBg: "bg-violet-50/90 text-[#7047EB]",
      icon: MessageSquareText,
    },
    {
      id: "reports",
      label: "AI Reports Ready",
      value: reportsReady,
      sublabel: reportsReady > 0 ? "Ready for review" : "Reports will appear here",
      subClass: reportsReady > 0 ? "text-emerald-700" : "text-[#526080]",
      iconBg: "bg-emerald-50/90 text-emerald-600",
      icon: FileCheck2,
    },
    {
      id: "reviews",
      label: "Pending Reviews",
      value: pendingReviews,
      sublabel: pendingReviews > 0 ? "Action needed" : "All caught up",
      subClass: pendingReviews > 0 ? "text-amber-700" : "text-emerald-700",
      iconBg: "bg-amber-50/90 text-amber-600",
      icon: ShieldAlert,
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <GlassCard key={card.id} className="flex items-center gap-3 rounded-[14px] p-3.5 sm:gap-3.5 sm:p-4">
            <span
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-white/90 shadow-2xs sm:h-10 sm:w-10 ${card.iconBg}`}
            >
              <Icon className="h-4.5 w-4.5" />
            </span>

            <div className="min-w-0 flex-1">
              <p className="truncate text-[11.5px] font-semibold text-[#64748B]">{card.label}</p>
              {loading ? (
                <div className="mt-1.5 h-6 w-12 animate-pulse rounded bg-slate-200/70" />
              ) : (
                <div className="mt-0.5 flex items-baseline gap-2">
                  <p className="text-[20px] font-bold leading-tight text-[#0F172A] tabular-nums sm:text-[22px]">
                    {card.value}
                  </p>
                  <p className={`hidden truncate text-[11px] font-semibold sm:block ${card.subClass}`}>
                    {card.sublabel}
                  </p>
                </div>
              )}
            </div>
          </GlassCard>
        );
      })}
    </div>
  );
}
