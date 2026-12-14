"use client";

import { ChevronDown, FolderKanban, PieChart } from "lucide-react";
import type { GuestAnalysisResult } from "@/lib/api/endpoints";
import { GlassCard } from "./glass-primitives";
import { RequirementDonutChart, type DonutSegment } from "./RequirementDonutChart";

export interface ProjectInsightsProps {
  analysisResult?: GuestAnalysisResult | null;
  projectCount: number;
  previewMode?: boolean;
}

export function ProjectInsights({ analysisResult, projectCount, previewMode = false }: ProjectInsightsProps) {
  const confirmed = analysisResult ? analysisResult.confirmedRequirements.length : previewMode ? 12 : 0;
  const unclear = analysisResult ? analysisResult.unclearRequirements.length : previewMode ? 4 : 0;
  const missing = analysisResult ? analysisResult.missingDecisions.length : previewMode ? 3 : 0;

  const totalRequirements = confirmed + unclear + missing;

  const segments: readonly DonutSegment[] = [
    { id: "confirmed", label: "Confirmed", value: confirmed, color: "#14B8A6" },
    { id: "unclear", label: "Unclear", value: unclear, color: "#F59E0B" },
    { id: "missing", label: "Missing", value: missing, color: "#EC4899" },
  ];

  return (
    <GlassCard className="flex flex-col justify-between rounded-[18px] p-4">
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-[9px] border border-white/85 bg-white/65 text-[#2563EB]">
            <PieChart className="h-3.5 w-3.5" strokeWidth={2} />
          </span>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-[14px] font-bold text-[#10152E]">Project Insights</h2>
              {!analysisResult && previewMode ? (
                <span className="rounded-md border border-[#DDD6FE] bg-white/75 px-1.5 py-0.5 text-[9.5px] font-semibold text-[#7047EB]">
                  Sample
                </span>
              ) : null}
            </div>
            <p className="text-[11.5px] text-[#526080]">Requirements at a glance for this workspace.</p>
          </div>
        </div>

        <span className="inline-flex shrink-0 items-center gap-1 rounded-[9px] border border-white/85 bg-white/65 px-2.5 py-1 text-[11px] font-semibold text-[#10152E]">
          <span>This Workspace</span>
          <ChevronDown className="h-3 w-3 text-[#526080]" />
        </span>
      </div>

      {/* Donut + Legend or Empty State */}
      {totalRequirements === 0 ? (
        <div className="my-4 rounded-[14px] border border-dashed border-[#2563EB]/25 bg-white/45 p-5 text-center">
          <p className="text-[13px] font-semibold text-[#10152E]">No analyzed requirements yet</p>
          <p className="mt-1 text-[11.5px] text-[#526080]">
            Run Analyze Request above to populate Confirmed, Unclear, and Missing insights.
          </p>
        </div>
      ) : (
        <div className="mt-3.5 flex flex-col items-center gap-5 sm:flex-row">
          <RequirementDonutChart segments={segments} total={totalRequirements} />

          <div className="w-full flex-1 space-y-2">
            {segments.map((seg) => {
              const pct = totalRequirements > 0 ? Math.round((seg.value / totalRequirements) * 100) : 0;
              return (
                <div key={seg.id} className="flex items-center justify-between gap-2 text-[12px]">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: seg.color }} />
                    <span className="font-medium text-[#10152E]">{seg.label}</span>
                  </div>
                  <div className="flex items-center gap-3 tabular-nums">
                    <span className="font-bold text-[#10152E]">{seg.value}</span>
                    <span className="w-8 text-right text-[11px] font-medium text-[#526080]">{pct}%</span>
                  </div>
                </div>
              );
            })}

            {/* Separate Project-Level Progress Indicator (kept distinct from requirement classifications) */}
            <div className="mt-2 flex items-center justify-between border-t border-white/75 pt-2 text-[11.5px]">
              <div className="flex items-center gap-2">
                <FolderKanban className="h-3.5 w-3.5 text-[#7047EB]" />
                <span className="font-medium text-[#526080]">In Progress Projects</span>
              </div>
              <span className="rounded-md bg-[#DDD6FE]/65 px-2 py-0.5 font-bold text-[#7047EB]">{projectCount}</span>
            </div>
          </div>
        </div>
      )}
    </GlassCard>
  );
}
