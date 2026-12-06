"use client";

import Link from "next/link";
import { ArrowRight, FolderKanban, Plus } from "lucide-react";
import { GlassCard, GradientButton } from "./glass-primitives";

export interface RecentProjectItem {
  id: string;
  name: string;
  statusLabel: string;
  statusClass: string;
  updatedAt: string;
  interviewCount: number;
  reportCount: number;
  requirementCount: number;
  isDemoProject?: boolean;
}

export interface RecentProjectsCardProps {
  projects: RecentProjectItem[];
  loading?: boolean;
  searchQuery?: string;
  onNewProject: () => void;
}

export function RecentProjectsCard({
  projects,
  loading = false,
  searchQuery = "",
  onNewProject,
}: RecentProjectsCardProps) {
  return (
    <GlassCard className="flex flex-col p-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <FolderKanban className="h-4 w-4 text-[#2563EB]" />
          <h3 className="text-[15px] font-bold text-[#10152E]">Your Projects</h3>
        </div>
        <Link
          href="/dashboard/discovery"
          className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#2563EB] hover:underline"
        >
          <span>View All</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {loading && projects.length === 0 ? (
        <div className="mt-4 space-y-2.5">
          {[1, 2, 3].map((idx) => (
            <div key={idx} className="h-16 animate-pulse rounded-xl bg-white/55" />
          ))}
        </div>
      ) : projects.length === 0 ? (
        <div className="mt-4 flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-[#2563EB]/25 bg-white/45 p-6 text-center">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl border border-white/95 bg-blue-50/90 text-[#2563EB] shadow-2xs">
            <FolderKanban className="h-5 w-5" />
          </span>
          <p className="mt-3 text-[13.5px] font-semibold text-[#10152E]">
            {searchQuery.trim() ? `No projects matching "${searchQuery}"` : "No projects yet"}
          </p>
          <p className="mt-1 max-w-xs text-[12px] text-[#526080]">
            Create your first project to analyze client requests or invite a client to an AI interview.
          </p>
          {!searchQuery.trim() ? (
            <GradientButton size="sm" onClick={onNewProject} className="mt-3.5 rounded-full px-4">
              <Plus className="h-3.5 w-3.5" />
              <span>Create Project</span>
            </GradientButton>
          ) : null}
        </div>
      ) : (
        <ul className="mt-3.5 space-y-2.5">
          {projects.slice(0, 4).map((project) => (
            <li
              key={project.id}
              className="flex flex-col justify-between gap-2.5 rounded-2xl border border-white/85 bg-white/60 p-3.5 transition-colors hover:bg-white/85 sm:flex-row sm:items-center"
            >
              <div className="flex min-w-0 items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/95 bg-gradient-to-br from-blue-50 to-indigo-50 text-[#2563EB] shadow-2xs">
                  <FolderKanban className="h-4.5 w-4.5" />
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-[13.5px] font-semibold text-[#10152E]">{project.name}</p>
                    {project.isDemoProject ? (
                      <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-[#2563EB]">
                        Demo Project
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-0.5 text-[11.5px] text-[#526080]">
                    Updated {new Date(project.updatedAt).toLocaleDateString()} · {project.requirementCount} requirement
                    {project.requirementCount === 1 ? "" : "s"} · {project.interviewCount} interview
                    {project.interviewCount === 1 ? "" : "s"} · {project.reportCount} report
                    {project.reportCount === 1 ? "" : "s"}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center justify-end gap-2">
                <span
                  className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${project.statusClass}`}
                >
                  {project.statusLabel}
                </span>
                <Link
                  href={`/dashboard/discovery?projectId=${encodeURIComponent(project.id)}`}
                  aria-label={`Open project ${project.name}`}
                  className="inline-flex items-center gap-1 rounded-xl border border-white/90 bg-white/85 px-2.5 py-1.5 text-[11.5px] font-semibold text-[#10152E] hover:bg-white hover:text-[#2563EB]"
                >
                  <span>Open</span>
                  <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </GlassCard>
  );
}
