"use client";

import Link from "next/link";
import { ArrowRight, FolderKanban, Plus } from "lucide-react";
import { GlassCard, GradientButton } from "./glass-primitives";

export interface RecentProjectItem {
  id: string;
  name: string;
  statusLabel: string;
  statusClass: string;
  subtitle: string;
  updatedAt: string;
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
        <h3 className="text-[15px] font-bold text-[#10152E]">Recent Projects</h3>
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
            <div key={idx} className="h-14 animate-pulse rounded-xl bg-white/55" />
          ))}
        </div>
      ) : projects.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-[#2563EB]/25 bg-white/45 p-6 text-center">
          <p className="text-[13px] font-semibold text-[#10152E]">
            {searchQuery.trim() ? `No projects matching "${searchQuery}"` : "No projects in your workspace yet"}
          </p>
          <p className="mt-1 text-[12px] text-[#526080]">
            Create your first project to run AI discovery or invite a client to an autonomous interview.
          </p>
          {!searchQuery.trim() ? (
            <GradientButton size="sm" onClick={onNewProject} className="mt-3 rounded-full px-4">
              <Plus className="h-3.5 w-3.5" />
              <span>Create First Project</span>
            </GradientButton>
          ) : null}
        </div>
      ) : (
        <ul className="mt-3.5 space-y-2.5">
          {projects.slice(0, 4).map((project) => (
            <li
              key={project.id}
              className="flex items-center justify-between gap-3 rounded-xl border border-white/85 bg-white/60 px-3.5 py-2.5 transition-colors hover:bg-white/85"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/90 bg-white/80 text-[#2563EB]">
                  <FolderKanban className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-semibold text-[#10152E]">{project.name}</p>
                  <p className="truncate text-[11.5px] text-[#526080]">
                    {project.subtitle} · {new Date(project.updatedAt).toLocaleDateString()}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${project.statusClass}`}>
                  {project.statusLabel}
                </span>
                <Link
                  href={`/dashboard/discovery?projectId=${encodeURIComponent(project.id)}`}
                  aria-label={`Open project ${project.name}`}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-white/90 bg-white/75 text-[#526080] hover:bg-white hover:text-[#2563EB]"
                >
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </GlassCard>
  );
}
