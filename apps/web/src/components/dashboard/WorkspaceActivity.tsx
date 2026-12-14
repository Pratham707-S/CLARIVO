"use client";

import { AlertCircle, ArrowRight, History, Loader2, Plus } from "lucide-react";
import type { ProjectSummary } from "@/lib/api/endpoints";
import { ActivityTimeline, buildActivityFromProjects } from "./ActivityTimeline";
import { GlassCard } from "./glass-primitives";

export interface WorkspaceActivityProps {
  projects: readonly ProjectSummary[];
  loading: boolean;
  error: string | null;
  previewMode?: boolean;
  onSelectProject?: () => void;
  onViewAll?: () => void;
  onCreateProject?: () => void;
}

export function WorkspaceActivity({
  projects,
  loading,
  error,
  previewMode = false,
  onSelectProject,
  onViewAll,
  onCreateProject,
}: WorkspaceActivityProps) {
  const activityItems = buildActivityFromProjects(projects, previewMode);

  return (
    <GlassCard className="flex flex-col justify-between rounded-[18px] p-4">
      <div>
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-[9px] border border-white/85 bg-white/65 text-[#7047EB]">
              <History className="h-3.5 w-3.5" strokeWidth={2} />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-[14px] font-bold text-[#10152E]">Workspace Activity</h2>
                {previewMode ? (
                  <span className="rounded-md border border-[#DDD6FE] bg-white/75 px-1.5 py-0.5 text-[9.5px] font-semibold text-[#7047EB]">
                    Sample
                  </span>
                ) : null}
              </div>
              <p className="text-[11.5px] text-[#526080]">Latest project updates and actions.</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onViewAll}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1 text-[11.5px] font-semibold text-[#2563EB] hover:underline"
          >
            <span>View All</span>
            <ArrowRight className="h-3 w-3" />
          </button>
        </div>

        <div className="mt-3">
          {loading ? (
            <div className="flex items-center justify-center gap-2 rounded-[14px] border border-white/80 bg-white/50 py-8 text-[12px] text-[#526080]">
              <Loader2 className="h-4 w-4 animate-spin text-[#2563EB]" />
              <span>Loading workspace activity...</span>
            </div>
          ) : error ? (
            <div className="flex items-start gap-2 rounded-[14px] border border-rose-200 bg-rose-50/85 p-3.5 text-[12px] text-rose-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          ) : activityItems.length === 0 ? (
            <div className="rounded-[14px] border border-dashed border-[#2563EB]/25 bg-white/45 p-5 text-center">
              <p className="text-[13px] font-semibold text-[#10152E]">No workspace activity yet</p>
              <p className="mt-1 text-[11.5px] text-[#526080]">
                Create a project to start tracking requirement analysis and brief updates.
              </p>
              {onCreateProject ? (
                <button
                  type="button"
                  onClick={onCreateProject}
                  className="mt-2.5 inline-flex cursor-pointer items-center gap-1.5 rounded-[10px] bg-[#2563EB] px-3 py-1.5 text-[11.5px] font-semibold text-white hover:bg-[#1d4ed8]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>New Project</span>
                </button>
              ) : null}
            </div>
          ) : (
            <ActivityTimeline items={activityItems} onSelectProject={() => onSelectProject?.()} />
          )}
        </div>
      </div>
    </GlassCard>
  );
}
