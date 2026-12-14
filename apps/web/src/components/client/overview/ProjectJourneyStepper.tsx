"use client";

import { Check, ChevronRight } from "lucide-react";
import { GlassCard } from "@/components/dashboard/glass-primitives";
import { cn } from "@/lib/utils/cn";

export const PROJECT_STAGES = ["Idea", "Discovery", "Report", "Review", "Agreement"] as const;

export interface ProjectJourneyStepperProps {
  /** 0 = Idea, 1 = Discovery, 2 = Report, 3 = Review, 4 = Agreement, 5 = All completed */
  activeStageIndex: number;
}

export function ProjectJourneyStepper({ activeStageIndex }: ProjectJourneyStepperProps) {
  return (
    <GlassCard className="p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-[15.5px] font-bold text-[#0f172a]">Project Journey</h3>
          <p className="text-[12.5px] text-[#64748b]">Current lifecycle stage from initial idea to agreement</p>
        </div>
        <span className="rounded-full border border-[#ddd6fe] bg-[#f5f3ff] px-3 py-1 text-[11.5px] font-semibold text-[#5b21b6]">
          {activeStageIndex >= PROJECT_STAGES.length
            ? "Agreement Complete"
            : `${PROJECT_STAGES[activeStageIndex] ?? "Discovery"} Stage`}
        </span>
      </div>

      <div className="mt-5 overflow-x-auto pb-1">
        <div className="flex min-w-[520px] items-start justify-between">
          {PROJECT_STAGES.map((stage, idx) => {
            const completed = idx < activeStageIndex;
            const current = idx === activeStageIndex;
            return (
              <div key={stage} className="flex flex-1 items-start last:flex-none">
                <div className="flex flex-col items-center">
                  <span
                    className={cn(
                      "flex h-8 w-8 items-center justify-center rounded-full text-[12px] font-bold transition",
                      completed
                        ? "bg-[#7C3AED] text-white shadow-xs"
                        : current
                          ? "bg-[linear-gradient(135deg,#2563EB_0%,#7C3AED_100%)] text-white ring-4 ring-[#7C3AED]/20"
                          : "border border-slate-300 bg-white text-slate-400",
                    )}
                  >
                    {completed ? (
                      <Check className="h-4 w-4" />
                    ) : current ? (
                      <ChevronRight className="h-4 w-4" />
                    ) : (
                      idx + 1
                    )}
                  </span>
                  <span
                    className={cn(
                      "mt-2 text-[12.5px]",
                      current
                        ? "font-bold text-[#0f172a]"
                        : completed
                          ? "font-semibold text-[#5b21b6]"
                          : "font-medium text-[#64748b]",
                    )}
                  >
                    {stage}
                  </span>
                </div>

                {idx < PROJECT_STAGES.length - 1 ? (
                  <div
                    className={cn(
                      "mx-3 mt-4 h-[2px] flex-1 rounded-full",
                      completed ? "bg-[#7C3AED]/65" : "bg-slate-200",
                    )}
                  />
                ) : null}
              </div>
            );
          })}
        </div>
      </div>
    </GlassCard>
  );
}
