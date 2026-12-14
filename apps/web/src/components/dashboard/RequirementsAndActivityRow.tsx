"use client";

import Link from "next/link";
import { ArrowRight, History, Sparkles } from "lucide-react";
import type { ProjectSummary } from "@/lib/api/endpoints";
import type { ProjectOverviewResponse } from "@/lib/api/portal-endpoints";
import { RequirementDonutChart } from "./RequirementDonutChart";
import { GlassCard } from "./glass-primitives";

export interface RequirementChangeItem {
  id: string;
  projectName: string;
  previousDescription: string | null;
  newDescription: string;
  evidenceQuote: string | null;
  approvalStatus: string;
  updatedAt: string;
}

export interface RequirementsAndActivityRowProps {
  projects: ProjectSummary[];
  selectedProjectId: string | null;
  onSelectProject: (id: string) => void;
  selectedOverview: ProjectOverviewResponse | null;
  requirementChanges?: RequirementChangeItem[];
  allActivity: Array<{
    id: string;
    projectName: string;
    action: string;
    createdAt: string;
    isRequirementChange: boolean;
  }>;
  loading?: boolean;
}

const ACTION_LABELS: Record<string, string> = {
  PROJECT_CREATED: "Project created",
  SOURCE_MESSAGE_CREATED: "Client request or message added",
  INTAKE_LINK_CREATED: "Client interview link created",
  INTERVIEW_SESSION_CREATED: "Client interview started",
  INTERVIEW_COMPLETED: "Client interview completed",
  ANALYSIS_COMPLETED: "AI requirement analysis completed",
  REPORT_JOB_SUCCEEDED: "AI report generated",
  REQUIREMENT_REVISED: "Requirement updated (review history)",
  REQUIREMENT_APPROVED: "Requirement approved",
  REQUIREMENT_REJECTED: "Requirement rejected",
  BRIEF_UPDATED: "Project brief updated",
  BRIEF_SNAPSHOT_CREATED: "Project brief shared",
  CLARIFICATION_ANSWERED: "Clarification answered by client",
  CLARIFICATION_RESOLVED: "Clarification resolved",
  TECHNICAL_PLAN_GENERATED: "Technical architecture generated",
  TECHNICAL_PLAN_APPROVED: "Technical architecture approved",
  EXECUTION_PLAN_GENERATED: "Execution plan generated",
  EXECUTION_PLAN_APPROVED: "Execution plan approved",
  AGREEMENT_APPROVED: "Agreement co-signed",
  SCOPE_CHANGE_REQUESTED: "Scope change requested",
  SCOPE_CHANGE_ACCEPTED: "Scope change accepted",
};

const INTERNAL_NOISE_ACTIONS = new Set([
  "DEMO_SANDBOX_PAIRED",
  "DEMO_SANDBOX_CREATED",
  "DEMO_WORKSPACE_CREATED",
]);

export function RequirementsAndActivityRow({
  projects,
  selectedProjectId,
  onSelectProject,
  selectedOverview,
  requirementChanges = [],
  allActivity,
  loading = false,
}: RequirementsAndActivityRowProps) {
  const counts = selectedOverview?.requirementCounts ?? {};
  const confirmed = counts.CONFIRMED ?? 0;
  const unclear = counts.UNCLEAR ?? 0;
  const missing = counts.MISSING ?? 0;
  const suggested = counts.SUGGESTED ?? 0;
  const totalClassified = confirmed + unclear + missing;

  const segments = [
    { id: "confirmed", label: "Confirmed", value: confirmed, color: "#14B8A6" },
    { id: "unclear", label: "Unclear", value: unclear, color: "#F59E0B" },
    { id: "missing", label: "Missing", value: missing, color: "#EC4899" },
  ];

  const businessActivity = allActivity.filter((evt) => !INTERNAL_NOISE_ACTIONS.has(evt.action.toUpperCase()));
  const recentActivityEvents = businessActivity.slice(0, 3);

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {/* Left: Requirements Snapshot */}
      <GlassCard className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-[15px] font-bold text-[#10152E]">Requirements Snapshot</h3>
            <p className="text-[11.5px] text-[#526080]">
              Confirmed, unclear, and missing classifications for the selected project.
            </p>
          </div>

          {projects.length > 0 ? (
            <select
              aria-label="Select project for requirements snapshot"
              value={selectedProjectId ?? projects[0]?.id ?? ""}
              onChange={(e) => onSelectProject(e.target.value)}
              className="max-w-[180px] truncate rounded-lg border border-white/90 bg-white/75 px-2.5 py-1 text-[11.5px] font-semibold text-[#10152E] focus:border-[#2563EB] focus:outline-none"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          ) : null}
        </div>

        {loading && !selectedOverview ? (
          <div className="mt-4 h-36 animate-pulse rounded-xl bg-white/55" />
        ) : totalClassified === 0 && suggested === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-[#2563EB]/25 bg-white/45 p-5 text-center">
            <p className="text-[13px] font-semibold text-[#10152E]">No classified requirements yet</p>
            <p className="mt-1 text-[12px] text-[#526080]">
              Run Analyze Request or complete a client interview to populate Confirmed, Unclear, Missing, and AI
              Suggested counts.
            </p>
          </div>
        ) : (
          <div className="mt-4 flex flex-col items-center gap-5 sm:flex-row">
            <RequirementDonutChart segments={segments} total={totalClassified} />

            <div className="w-full flex-1 space-y-2.5">
              {segments.map((seg) => (
                <div key={seg.id} className="flex items-center justify-between gap-2 text-[13px]">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: seg.color }} />
                    <span className="font-medium text-[#10152E]">{seg.label}</span>
                  </div>
                  <span className="font-bold text-[#10152E] tabular-nums">{seg.value}</span>
                </div>
              ))}

              {/* Separate AI Suggestions indicator (never mixed with Confirmed) */}
              <div className="mt-2 flex items-center justify-between border-t border-white/75 pt-2 text-[12px]">
                <div className="flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-[#7047EB]" />
                  <span className="font-medium text-[#526080]">AI Suggested (Unconfirmed)</span>
                </div>
                <span className="rounded-md bg-[#DDD6FE]/70 px-2 py-0.5 font-bold text-[#7047EB] tabular-nums">
                  {suggested}
                </span>
              </div>
            </div>
          </div>
        )}
      </GlassCard>

      {/* Right: Recent Requirement Changes & Workspace Activity */}
      <GlassCard className="p-5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-[15px] font-bold text-[#10152E]">Recent Requirement Changes &amp; Activity</h3>
            <p className="text-[11.5px] text-[#526080]">
              Audit-backed scope updates, interview milestones, and report events.
            </p>
          </div>
          <Link
            href="/dashboard/version-history"
            className="inline-flex shrink-0 items-center gap-1 text-[12px] font-semibold text-[#2563EB] hover:underline"
          >
            <span>View History</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {loading && allActivity.length === 0 && requirementChanges.length === 0 ? (
          <div className="mt-4 space-y-2.5">
            {[1, 2, 3].map((idx) => (
              <div key={idx} className="h-12 animate-pulse rounded-xl bg-white/55" />
            ))}
          </div>
        ) : requirementChanges.length === 0 && recentActivityEvents.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-[#2563EB]/25 bg-white/45 p-5 text-center">
            <History className="mx-auto h-5 w-5 text-[#526080]" />
            <p className="mt-1.5 text-[13px] font-semibold text-[#10152E]">No workspace activity yet</p>
            <p className="mt-1 text-[12px] text-[#526080]">
              Project creation, client interviews, requirement revisions, and generated reports will be logged here.
            </p>
          </div>
        ) : (
          <div className="mt-3.5 space-y-2.5">
            {requirementChanges.slice(0, 2).map((change) => (
              <div
                key={change.id}
                className="rounded-xl border border-amber-200/80 bg-amber-50/55 px-3.5 py-2.5 text-[12px]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-semibold text-[#10152E]">{change.projectName}</span>
                  <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[10.5px] font-semibold text-amber-800">
                    {change.approvalStatus}
                  </span>
                </div>
                {change.previousDescription ? (
                  <p className="mt-1 truncate text-[11px] text-[#526080]">
                    <span className="font-semibold">Previous:</span> {change.previousDescription}
                  </p>
                ) : null}
                <p className="mt-0.5 truncate text-[11.5px] font-medium text-[#10152E]">
                  <span className="font-semibold">Current:</span> {change.newDescription}
                </p>
                {change.evidenceQuote ? (
                  <p className="mt-0.5 truncate text-[11px] italic text-[#526080]">
                    Evidence: &ldquo;{change.evidenceQuote}&rdquo;
                  </p>
                ) : null}
                <p className="mt-0.5 text-[10.5px] text-[#526080]">
                  Updated {new Date(change.updatedAt).toLocaleString()}
                </p>
              </div>
            ))}

            {recentActivityEvents.length > 0 ? (
              <ul className="space-y-2">
                {recentActivityEvents.map((event) => (
                  <li
                    key={event.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-white/85 bg-white/60 px-3.5 py-2"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-[12.5px] font-semibold text-[#10152E]">
                        {ACTION_LABELS[event.action] ?? event.action.replaceAll("_", " ").toLowerCase()}
                      </p>
                      <p className="truncate text-[11px] text-[#526080]">
                        {event.projectName} · {new Date(event.createdAt).toLocaleString()}
                      </p>
                    </div>

                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                        event.isRequirementChange ? "bg-amber-100 text-amber-800" : "bg-[#EEF2FF] text-[#2563EB]"
                      }`}
                    >
                      {event.isRequirementChange ? "Scope Review" : "Logged"}
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        )}
      </GlassCard>
    </div>
  );
}
