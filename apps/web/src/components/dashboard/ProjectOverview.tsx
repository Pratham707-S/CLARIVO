"use client";

import { AlertCircle, CheckCircle2, Clock, HelpCircle } from "lucide-react";
import type { GuestAnalysisResult } from "@/lib/api/endpoints";
import { GlassCard } from "./glass-primitives";

export interface ProjectOverviewProps {
  analysisResult?: GuestAnalysisResult | null;
  projectCount: number;
  previewMode?: boolean;
}

export function ProjectOverview({ analysisResult, projectCount, previewMode = false }: ProjectOverviewProps) {
  const hasAnalysis = Boolean(analysisResult);

  const tiles = [
    {
      label: "Confirmed",
      value: analysisResult ? analysisResult.confirmedRequirements.length : previewMode ? 8 : 0,
      icon: CheckCircle2,
      cardClass: "border-emerald-200/80 bg-emerald-50/75",
      textClass: "text-emerald-700",
    },
    {
      label: "Unclear",
      value: analysisResult ? analysisResult.unclearRequirements.length : previewMode ? 3 : 0,
      icon: HelpCircle,
      cardClass: "border-amber-200/80 bg-amber-50/75",
      textClass: "text-amber-700",
    },
    {
      label: "Missing",
      value: analysisResult ? analysisResult.missingDecisions.length : previewMode ? 2 : 0,
      icon: AlertCircle,
      cardClass: "border-rose-200/80 bg-rose-50/75",
      textClass: "text-rose-700",
    },
    {
      label: "In Progress",
      value: projectCount,
      icon: Clock,
      cardClass: "border-[#DDD6FE] bg-[#EEF2FF]/80",
      textClass: "text-[#7047EB]",
    },
  ];

  return (
    <GlassCard className="rounded-[16px] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-[14px] font-bold text-[#10152E]">Project Overview</h2>
          <p className="text-[11.5px] text-[#526080]">
            {hasAnalysis
              ? "Live counts from your latest analysis"
              : previewMode
                ? "Sample Preview metrics"
                : "Run an analysis for readiness counts"}
          </p>
        </div>

        {!hasAnalysis && previewMode ? (
          <span className="rounded-md border border-[#DDD6FE] bg-white/80 px-2 py-0.5 text-[10px] font-semibold text-[#7047EB]">
            Sample Preview
          </span>
        ) : null}
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2.5">
        {tiles.map((tile) => {
          const Icon = tile.icon;
          return (
            <div key={tile.label} className={`rounded-[12px] border px-3 py-2.5 ${tile.cardClass}`}>
              <div className="flex items-center justify-between">
                <span className={`text-[11.5px] font-semibold ${tile.textClass}`}>{tile.label}</span>
                <Icon className={`h-3.5 w-3.5 ${tile.textClass}`} strokeWidth={2} />
              </div>
              <p className={`mt-1 text-xl font-extrabold tracking-tight ${tile.textClass}`}>{tile.value}</p>
            </div>
          );
        })}
      </div>
    </GlassCard>
  );
}
