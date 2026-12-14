"use client";

import { AlertCircle, ChevronRight, FolderKanban, Loader2, MoreHorizontal, Plus } from "lucide-react";
import type { ProjectSummary } from "@/lib/api/endpoints";
import { GlassCard } from "./glass-primitives";

export interface RecentProjectsProps {
  projects: readonly ProjectSummary[];
  loading: boolean;
  error: string | null;
  previewMode?: boolean;
  onSelectProject?: (project: ProjectSummary) => void;
  onViewAll?: () => void;
  onCreateProject?: () => void;
}

function formatRelativeDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Recently";
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function RecentProjects({
  projects,
  loading,
  error,
  previewMode = false,
  onSelectProject,
  onViewAll,
  onCreateProject,
}: RecentProjectsProps) {
  return (
    <GlassCard className="flex flex-col justify-between rounded-[16px] p-4">
      <div>
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-[14px] font-bold text-[#10152E]">Recent Projects</h2>
              {previewMode ? (
                <span className="rounded-md border border-[#DDD6FE] bg-white/80 px-2 py-0.5 text-[10px] font-semibold text-[#7047EB]">
                  Sample Preview
                </span>
              ) : null}
            </div>
            <p className="text-[11.5px] text-[#526080]">Active discovery and scoping workspaces</p>
          </div>

          <button
            type="button"
            onClick={onViewAll}
            className="inline-flex cursor-pointer items-center gap-1 text-[11.5px] font-semibold text-[#2563EB] hover:underline"
          >
            <span>View All</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="mt-3 space-y-1.5">
          {loading ? (
            <div className="flex items-center justify-center gap-2 rounded-2xl border border-white/85 bg-white/60 py-8 text-[12.5px] text-[#526080]">
              <Loader2 className="h-4 w-4 animate-spin text-[#2563EB]" />
              <span>Loading projects...</span>
            </div>
          ) : error ? (
            <div className="flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50/85 p-3.5 text-[12px] text-rose-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          ) : projects.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#2563EB]/25 bg-white/60 p-6 text-center">
              <p className="text-[13px] font-semibold text-[#10152E]">No projects yet</p>
              <p className="mt-1 text-[12px] text-[#526080]">
                Create your first project workspace to save requirements and Telegram threads.
              </p>
              {onCreateProject ? (
                <button
                  type="button"
                  onClick={onCreateProject}
                  className="mt-3 inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#2563EB] px-3.5 py-1.5 text-[12px] font-semibold text-white hover:bg-[#1d4ed8]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>New Project</span>
                </button>
              ) : null}
            </div>
          ) : (
            projects.map((project) => (
              <div
                key={project.id}
                className="flex items-center justify-between gap-3 rounded-[12px] border border-white/85 bg-white/70 px-3 py-2 transition-colors hover:bg-white"
              >
                <button
                  type="button"
                  onClick={() => onSelectProject?.(project)}
                  className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-left"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] bg-gradient-to-br from-[#EEF2FF] to-[#DDD6FE]/70 text-[#2563EB]">
                    <FolderKanban className="h-3.5 w-3.5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12.5px] font-semibold text-[#10152E]">{project.name}</p>
                    <p className="text-[10.5px] text-[#526080]">Updated {formatRelativeDate(project.createdAt)}</p>
                  </div>
                </button>

                <div className="flex items-center gap-2">
                  <span className="rounded-md border border-[#DDD6FE] bg-[#EEF2FF] px-2 py-0.5 text-[10px] font-semibold text-[#7047EB]">
                    {project.role ?? "Active"}
                  </span>
                  <button
                    type="button"
                    onClick={() => onSelectProject?.(project)}
                    aria-label={`Open ${project.name}`}
                    className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-[#526080] hover:bg-[#EEF2FF] hover:text-[#10152E]"
                  >
                    <MoreHorizontal className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </GlassCard>
  );
}
