"use client";

import { Calendar, Clock, FolderKanban, Sparkles } from "lucide-react";
import type { InterviewStatus } from "@/lib/api/client-portal";

export interface ProjectSummaryHeroProps {
  projectName: string;
  description: string | null;
  categoryLabel: string;
  interviewStatus: InterviewStatus | null;
  stageLabel: string;
  createdAt?: string | null | undefined;
  updatedAt?: string | null | undefined;
}

function statusBadge(status: InterviewStatus | null): { label: string; className: string } {
  switch (status) {
    case "COMPLETED":
      return {
        label: "Discovery Complete",
        className: "border-emerald-200 bg-emerald-50/90 text-emerald-800",
      };
    case "PAUSED":
      return {
        label: "Discovery Paused",
        className: "border-amber-200 bg-amber-50/90 text-amber-800",
      };
    case "NEEDS_HUMAN_REVIEW":
      return {
        label: "Needs Developer Review",
        className: "border-rose-200 bg-rose-50/90 text-rose-800",
      };
    case "ACTIVE":
      return {
        label: "Discovery in Progress",
        className: "border-[#ddd6fe] bg-white/85 text-[#5b21b6]",
      };
    default:
      return {
        label: "Initialized",
        className: "border-slate-200 bg-white/85 text-slate-700",
      };
  }
}

export function ProjectSummaryHero({
  projectName,
  description,
  categoryLabel,
  interviewStatus,
  stageLabel,
  createdAt,
  updatedAt,
}: ProjectSummaryHeroProps) {
  const badge = statusBadge(interviewStatus);

  return (
    <section className="relative overflow-hidden rounded-[22px] border border-white/95 bg-[linear-gradient(135deg,rgba(245,243,255,0.92)_0%,rgba(238,242,255,0.88)_55%,rgba(224,231,255,0.82)_100%)] p-6 shadow-[0_20px_50px_-20px_rgba(91,33,182,0.22),inset_0_1px_0_rgba(255,255,255,0.95)] backdrop-blur-xl sm:p-7">
      <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-start">
        <div className="flex items-start gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[linear-gradient(135deg,#2563EB_0%,#7C3AED_100%)] text-white shadow-[0_10px_24px_-8px_rgba(124,58,237,0.5)]">
            <FolderKanban className="h-6 w-6" />
          </div>
          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 text-[11.5px] font-semibold ${badge.className}`}
              >
                <Sparkles className="h-3 w-3" />
                <span>{badge.label}</span>
              </span>
              <span className="rounded-full border border-white/90 bg-white/75 px-3 py-0.5 text-[11.5px] font-medium text-[#475569]">
                {categoryLabel}
              </span>
              <span className="rounded-full border border-[#ddd6fe] bg-[#f5f3ff]/90 px-3 py-0.5 text-[11.5px] font-semibold text-[#5b21b6]">
                Next stage: {stageLabel}
              </span>
            </div>

            <h2 className="text-[22px] font-extrabold tracking-tight text-[#0f172a] sm:text-[26px]">{projectName}</h2>

            <p className="max-w-3xl text-[14px] leading-relaxed text-[#475569]">
              {description ||
                "Your project workspace is initialized. Continue AI Discovery to clarify requirements and prepare your developer brief."}
            </p>
          </div>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-white/75 pt-4 text-[12px] text-[#475569]">
        <span className="inline-flex items-center gap-1.5">
          <Calendar className="h-3.5 w-3.5 text-[#7C3AED]" />
          <span>Created: {createdAt ? new Date(createdAt).toLocaleDateString() : "Not available"}</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Clock className="h-3.5 w-3.5 text-[#2563EB]" />
          <span>
            Last updated:{" "}
            {updatedAt
              ? new Date(updatedAt).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })
              : "Not available"}
          </span>
        </span>
      </div>
    </section>
  );
}
