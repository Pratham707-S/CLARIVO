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
        <>
          {/* Desktop / Tablet Frosted Active Projects Table */}
          <div className="mt-3.5 hidden overflow-hidden rounded-[12px] border border-white/85 bg-white/55 sm:block">
            <table className="w-full table-fixed border-collapse text-left text-[12.5px]">
              <thead>
                <tr className="border-b border-[#E2E8F0]/75 text-[11px] font-bold tracking-wider text-[#64748B] uppercase">
                  <th className="w-[33%] px-2.5 py-2.5">Project</th>
                  <th className="w-[21%] px-2 py-2.5">Status</th>
                  <th className="w-[11%] px-1.5 py-2.5 text-right">Reqs</th>
                  <th className="w-[18%] px-2 py-2.5 text-right">Updated</th>
                  <th className="w-[17%] px-2.5 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]/60">
                {projects.slice(0, 5).map((project) => (
                  <tr key={project.id} className="transition-colors hover:bg-white/75">
                    <td className="px-2.5 py-2.5">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span className="truncate font-semibold text-[#0F172A]">{project.name}</span>
                        {project.isDemoProject ? (
                          <span className="shrink-0 rounded-full bg-[#DBEAFE] px-1.5 py-0.5 text-[9.5px] font-semibold text-[#1D4ED8]">
                            Demo
                          </span>
                        ) : null}
                      </div>
                    </td>
                    <td className="px-2 py-2.5">
                      <span
                        className={`inline-flex max-w-full truncate whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${project.statusClass}`}
                      >
                        {project.statusLabel}
                      </span>
                    </td>
                    <td className="px-1.5 py-2.5 text-right font-medium text-[#64748B] tabular-nums">
                      {project.requirementCount}
                    </td>
                    <td className="px-2 py-2.5 text-right text-[11.5px] whitespace-nowrap text-[#64748B] tabular-nums">
                      {new Date(project.updatedAt).toLocaleDateString()}
                    </td>
                    <td className="px-2.5 py-2.5 text-right">
                      <Link
                        href={`/dashboard/discovery?projectId=${encodeURIComponent(project.id)}`}
                        aria-label={`Open project ${project.name}`}
                        className="inline-flex items-center gap-1 whitespace-nowrap rounded-[8px] border border-[#E2E8F0] bg-white/90 px-2 py-1 text-[11.5px] font-semibold text-[#0F172A] transition-colors hover:border-[#2563EB]/35 hover:text-[#2563EB]"
                      >
                        <span>Open</span>
                        <ArrowRight className="h-3 w-3" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Compact Project Cards */}
          <ul className="mt-3.5 space-y-2.5 sm:hidden">
            {projects.slice(0, 4).map((project) => (
              <li
                key={project.id}
                className="flex flex-col justify-between gap-2.5 rounded-[12px] border border-white/85 bg-white/65 p-3.5"
              >
                <div className="flex min-w-0 items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-[13.5px] font-semibold text-[#0F172A]">{project.name}</p>
                    <p className="mt-0.5 text-[11.5px] text-[#64748B]">
                      {project.requirementCount} reqs · {project.interviewCount} interviews ·{" "}
                      {new Date(project.updatedAt).toLocaleDateString()}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${project.statusClass}`}
                  >
                    {project.statusLabel}
                  </span>
                </div>
                <Link
                  href={`/dashboard/discovery?projectId=${encodeURIComponent(project.id)}`}
                  aria-label={`Open project ${project.name}`}
                  className="inline-flex items-center justify-center gap-1 rounded-[9px] border border-[#E2E8F0] bg-white/90 px-3 py-1.5 text-[12px] font-semibold text-[#0F172A]"
                >
                  <span>Open Project</span>
                  <ArrowRight className="h-3 w-3" />
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </GlassCard>
  );
}
