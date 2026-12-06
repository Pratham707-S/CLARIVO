"use client";

import type { ReactNode } from "react";
import { CheckCircle2, HelpCircle, ListChecks, Sparkles } from "lucide-react";

export interface ProjectStatsGridProps {
  totalRequirements: number;
  confirmedRequirements: number;
  pendingDecisions: number;
  aiSuggestions: number;
}

interface StatCardProps {
  label: string;
  value: number;
  icon: ReactNode;
  accentClass: string;
  iconBgClass: string;
}

function ProjectStatCard({ label, value, icon, accentClass, iconBgClass }: StatCardProps) {
  return (
    <div className="rounded-[18px] border border-white/90 bg-white/82 p-5 shadow-[0_10px_28px_-14px_rgba(37,99,235,0.16)] backdrop-blur-xl transition hover:-translate-y-0.5 hover:shadow-[0_14px_32px_-14px_rgba(124,58,237,0.2)]">
      <div className="flex items-center justify-between gap-3">
        <span className="text-[12.5px] font-semibold text-[#64748b]">{label}</span>
        <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${iconBgClass}`}>{icon}</span>
      </div>
      <p className={`mt-3 text-[28px] font-extrabold tracking-tight ${accentClass}`}>{value}</p>
    </div>
  );
}

export function ProjectStatsGrid({
  totalRequirements,
  confirmedRequirements,
  pendingDecisions,
  aiSuggestions,
}: ProjectStatsGridProps) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <ProjectStatCard
        label="Total Requirements"
        value={totalRequirements}
        icon={<ListChecks className="h-4.5 w-4.5 text-[#2563EB]" />}
        accentClass="text-[#0f172a]"
        iconBgClass="bg-blue-50"
      />
      <ProjectStatCard
        label="Confirmed Requirements"
        value={confirmedRequirements}
        icon={<CheckCircle2 className="h-4.5 w-4.5 text-[#16A34A]" />}
        accentClass="text-[#16A34A]"
        iconBgClass="bg-emerald-50"
      />
      <ProjectStatCard
        label="Pending Decisions"
        value={pendingDecisions}
        icon={<HelpCircle className="h-4.5 w-4.5 text-[#D97706]" />}
        accentClass="text-[#D97706]"
        iconBgClass="bg-amber-50"
      />
      <ProjectStatCard
        label="AI Suggestions"
        value={aiSuggestions}
        icon={<Sparkles className="h-4.5 w-4.5 text-[#7C3AED]" />}
        accentClass="text-[#7C3AED]"
        iconBgClass="bg-[#f3efff]"
      />
    </div>
  );
}
