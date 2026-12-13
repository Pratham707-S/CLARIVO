"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  GitBranch,
  Layers,
  Link2,
  Quote,
} from "lucide-react";
import { GlassCard } from "@/components/dashboard/glass-primitives";
import type { ExecutionPlanEditInput, ExecutionPlanView } from "@/lib/api/endpoints";
import {
  type BaselineRequirementRef,
  type ParsedScopeImpact,
  wouldCreateTaskCycle,
} from "./execution-plan-utils";

interface MilestoneRoadmapProps {
  projectId: string;
  plan: ExecutionPlanView;
  editable: boolean;
  editDraft: ExecutionPlanEditInput | null;
  baselineRequirements: BaselineRequirementRef[];
  scopeImpact: ParsedScopeImpact | null;
  onChangeDraft: (updater: (prev: ExecutionPlanEditInput) => ExecutionPlanEditInput) => void;
}

const PRIORITY_STYLES: Record<string, string> = {
  HIGH: "border-rose-200 bg-rose-50 text-rose-700",
  MEDIUM: "border-amber-200 bg-amber-50 text-amber-800",
  LOW: "border-slate-200 bg-slate-100 text-slate-700",
};

const RESPONSIBILITIES = ["FRONTEND", "BACKEND", "FULL_STACK", "QA", "CLIENT", "DEVOPS"] as const;
const PRIORITIES = ["HIGH", "MEDIUM", "LOW"] as const;

export function MilestoneRoadmap({
  projectId,
  plan,
  editable,
  editDraft,
  baselineRequirements,
  scopeImpact,
  onChangeDraft,
}: MilestoneRoadmapProps) {
  const [collapsedMilestones, setCollapsedMilestones] = useState<Record<string, boolean>>({});
  const [expandedTasks, setExpandedTasks] = useState<Record<string, boolean>>({});
  const [expandedEvidence, setExpandedEvidence] = useState<Record<string, boolean>>({});
  const [depError, setDepError] = useState<Record<string, string>>({});

  const affectedKeys = new Set(scopeImpact?.affectedTaskKeys ?? []);
  const affectedIds = new Set(scopeImpact?.affectedTaskIds ?? []);
  const reqById = new Map(plan.requirements.map((r) => [r.id, r]));

  function toggleMilestone(key: string) {
    setCollapsedMilestones((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  function toggleTask(key: string) {
    setExpandedTasks((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  return (
    <div className="space-y-4">
      {plan.milestones
        .slice()
        .sort((a, b) => a.order - b.order)
        .map((milestone, mIdx) => {
          const isCollapsed = Boolean(collapsedMilestones[milestone.key]);
          const draftMilestone = editable && editDraft ? editDraft.milestones[mIdx] : null;
          const milestoneTasks = milestone.tasks;

          return (
            <GlassCard key={milestone.id} className="overflow-hidden p-0">
              <div className="border-b border-white/80 bg-white/60 p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => toggleMilestone(milestone.key)}
                    className="flex min-w-0 flex-1 cursor-pointer items-start gap-2.5 text-left"
                  >
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-[#4F46E5]">
                      {isCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-bold text-[#4F46E5]">
                          Milestone {milestone.order}
                        </span>
                        <span className="font-mono text-[11px] text-[#64748B]">{milestone.key}</span>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                          {milestoneTasks.length} {milestoneTasks.length === 1 ? "task" : "tasks"}
                        </span>
                      </div>
                      <h3 className="mt-1.5 text-[16px] font-bold text-[#0F172A]">
                        {draftMilestone?.title ?? milestone.title}
                      </h3>
                      <p className="mt-0.5 text-[13px] font-medium text-[#4F46E5]">
                        Objective: {draftMilestone?.objective ?? milestone.objective}
                      </p>
                      <p className="mt-1 text-[12.5px] leading-relaxed text-[#526080]">
                        {draftMilestone?.description ?? milestone.description}
                      </p>
                    </div>
                  </button>
                </div>

                {editable && draftMilestone && !isCollapsed ? (
                  <div className="mt-3 grid gap-2.5 rounded-xl border border-indigo-100 bg-white/85 p-3 sm:grid-cols-2">
                    <label className="block text-[11.5px] font-semibold text-[#475569]">
                      Milestone Title
                      <input
                        type="text"
                        value={draftMilestone.title}
                        onChange={(e) => {
                          const value = e.target.value;
                          onChangeDraft((prev) => ({
                            ...prev,
                            milestones: prev.milestones.map((m) =>
                              m.key === milestone.key ? { ...m, title: value } : m,
                            ),
                          }));
                        }}
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[12.5px] text-[#0F172A] focus:border-[#4F46E5] focus:outline-none"
                      />
                    </label>
                    <label className="block text-[11.5px] font-semibold text-[#475569]">
                      Milestone Objective
                      <input
                        type="text"
                        value={draftMilestone.objective}
                        onChange={(e) => {
                          const value = e.target.value;
                          onChangeDraft((prev) => ({
                            ...prev,
                            milestones: prev.milestones.map((m) =>
                              m.key === milestone.key ? { ...m, objective: value } : m,
                            ),
                          }));
                        }}
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[12.5px] text-[#0F172A] focus:border-[#4F46E5] focus:outline-none"
                      />
                    </label>
                    <label className="block text-[11.5px] font-semibold text-[#475569] sm:col-span-2">
                      Milestone Description
                      <textarea
                        rows={2}
                        value={draftMilestone.description}
                        onChange={(e) => {
                          const value = e.target.value;
                          onChangeDraft((prev) => ({
                            ...prev,
                            milestones: prev.milestones.map((m) =>
                              m.key === milestone.key ? { ...m, description: value } : m,
                            ),
                          }));
                        }}
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[12.5px] text-[#0F172A] focus:border-[#4F46E5] focus:outline-none"
                      />
                    </label>
                  </div>
                ) : null}

                {!isCollapsed && milestone.acceptance.length > 0 ? (
                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-bold tracking-wide text-[#64748B] uppercase">
                      Completion criteria:
                    </span>
                    {milestone.acceptance.map((acc, idx) => (
                      <span
                        key={idx}
                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-200/70 bg-emerald-50/70 px-2 py-0.5 text-[11.5px] text-emerald-800"
                      >
                        <CheckCircle2 className="h-3 w-3 shrink-0" />
                        <span>{acc}</span>
                      </span>
                    ))}
                  </div>
                ) : null}
              </div>

              {!isCollapsed ? (
                <div className="divide-y divide-slate-100 bg-white/40">
                  {milestoneTasks.map((task) => {
                    const isTaskExpanded = Boolean(expandedTasks[task.key]);
                    const draftTask =
                      editable && editDraft ? (editDraft.tasks.find((t) => t.key === task.key) ?? null) : null;
                    const isImpacted = affectedKeys.has(task.key) || affectedIds.has(task.id);
                    const effectiveDeps = draftTask ? draftTask.dependencies : task.dependencies;
                    const isIndependent = effectiveDeps.length === 0;

                    return (
                      <div
                        key={task.id}
                        className={`p-4 transition sm:px-5 ${
                          isImpacted ? "bg-amber-50/60" : "hover:bg-white/60"
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <button
                            type="button"
                            onClick={() => toggleTask(task.key)}
                            className="flex min-w-0 flex-1 cursor-pointer items-start gap-2.5 text-left"
                          >
                            <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600">
                              {isTaskExpanded ? (
                                <ChevronDown className="h-3.5 w-3.5" />
                              ) : (
                                <ChevronRight className="h-3.5 w-3.5" />
                              )}
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-mono text-[11px] font-semibold text-[#64748B]">
                                  {task.key}
                                </span>
                                <span
                                  className={`rounded-full border px-2 py-0.5 text-[10.5px] font-bold ${
                                    PRIORITY_STYLES[draftTask?.priority ?? task.priority] ??
                                    "border-slate-200 bg-slate-100 text-slate-700"
                                  }`}
                                >
                                  {draftTask?.priority ?? task.priority}
                                </span>
                                <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10.5px] font-semibold text-[#4F46E5]">
                                  {(draftTask?.responsibility ?? task.responsibility).replaceAll("_", " ")}
                                </span>
                                {isIndependent ? (
                                  <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-700">
                                    Independent · Can start anytime
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10.5px] font-semibold text-blue-700">
                                    <GitBranch className="h-3 w-3" />
                                    <span>
                                      Depends on {effectiveDeps.map((d) => d.taskKey).join(", ")}
                                    </span>
                                  </span>
                                )}
                                {isImpacted ? (
                                  <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-100 px-2 py-0.5 text-[10.5px] font-bold text-amber-900">
                                    <AlertTriangle className="h-3 w-3" />
                                    <span>Affected by scope change</span>
                                  </span>
                                ) : null}
                              </div>
                              <p className="mt-1 text-[14px] font-bold text-[#0F172A]">
                                {draftTask?.title ?? task.title}
                              </p>
                              <p className="mt-0.5 text-[12.5px] leading-relaxed text-[#526080]">
                                {draftTask?.description ?? task.description}
                              </p>
                            </div>
                          </button>

                          <div className="flex shrink-0 items-center gap-1.5 text-[11px] font-semibold text-[#64748B]">
                            <span>{task.requirements.length} reqs</span>
                          </div>
                        </div>

                        {isTaskExpanded ? (
                          <div className="mt-3.5 space-y-3 pl-8.5">
                            <div className="grid gap-3 md:grid-cols-2">
                              <div className="rounded-xl border border-white bg-white/85 p-3 shadow-2xs">
                                <p className="text-[11px] font-bold tracking-wide text-[#64748B] uppercase">
                                  Expected Deliverable
                                </p>
                                <p className="mt-1 text-[12.5px] font-medium text-[#0F172A]">
                                  {draftTask?.deliverable ?? task.deliverable}
                                </p>
                                <p className="mt-2 text-[11px] font-bold tracking-wide text-[#64748B] uppercase">
                                  Rationale
                                </p>
                                <p className="mt-0.5 text-[12px] text-[#526080]">{task.rationale}</p>
                              </div>

                              <div className="rounded-xl border border-white bg-white/85 p-3 shadow-2xs">
                                <p className="text-[11px] font-bold tracking-wide text-[#64748B] uppercase">
                                  Acceptance Criteria
                                </p>
                                <ul className="mt-1 space-y-1">
                                  {(draftTask?.acceptanceCriteria ?? task.acceptanceCriteria).map((crit, idx) => (
                                    <li key={idx} className="flex items-start gap-1.5 text-[12px] text-[#0F172A]">
                                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                                      <span>{crit}</span>
                                    </li>
                                  ))}
                                </ul>
                                {task.constraints.length > 0 ? (
                                  <>
                                    <p className="mt-2.5 text-[11px] font-bold tracking-wide text-[#64748B] uppercase">
                                      Constraints
                                    </p>
                                    <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[12px] text-[#526080]">
                                      {task.constraints.map((c, idx) => (
                                        <li key={idx}>{c}</li>
                                      ))}
                                    </ul>
                                  </>
                                ) : null}
                              </div>
                            </div>

                            {/* Task Dependencies */}
                            <div className="rounded-xl border border-white bg-white/85 p-3 shadow-2xs">
                              <p className="flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-[#64748B] uppercase">
                                <GitBranch className="h-3.5 w-3.5" />
                                <span>Task Dependencies</span>
                              </p>
                              {effectiveDeps.length === 0 ? (
                                <p className="mt-1 text-[12px] text-emerald-700">
                                  No prerequisite tasks — this task can be executed independently.
                                </p>
                              ) : (
                                <ul className="mt-1.5 space-y-1">
                                  {effectiveDeps.map((dep) => {
                                    const targetTask = plan.milestones
                                      .flatMap((m) => m.tasks)
                                      .find((t) => t.key === dep.taskKey);
                                    return (
                                      <li key={dep.taskKey} className="text-[12px] text-[#0F172A]">
                                        <span className="font-mono font-semibold text-[#4F46E5]">{dep.taskKey}</span>
                                        {targetTask ? ` (${targetTask.title})` : ""}:{" "}
                                        <span className="text-[#526080]">{dep.rationale}</span>
                                      </li>
                                    );
                                  })}
                                </ul>
                              )}
                            </div>

                            {/* Linked Requirements & Source Evidence */}
                            <div className="rounded-xl border border-white bg-white/85 p-3 shadow-2xs">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <p className="flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-[#64748B] uppercase">
                                  <Link2 className="h-3.5 w-3.5" />
                                  <span>Requirement Traceability ({task.requirements.length})</span>
                                </p>
                                {task.technicalReferences.length > 0 ? (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#4F46E5]">
                                    <Layers className="h-3 w-3" />
                                    Tech refs: {task.technicalReferences.join(", ")}
                                  </span>
                                ) : null}
                              </div>
                              <div className="mt-2 space-y-2">
                                {task.requirements.map((reqLink) => {
                                  const fullReq = reqById.get(reqLink.id) ?? reqLink;
                                  const evKey = `${task.key}:${reqLink.id}`;
                                  const showEv = Boolean(expandedEvidence[evKey]);
                                  return (
                                    <div
                                      key={reqLink.id}
                                      className="rounded-lg border border-slate-100 bg-slate-50/70 p-2.5"
                                    >
                                      <div className="flex flex-wrap items-start justify-between gap-2">
                                        <div className="min-w-0 flex-1">
                                          <div className="flex flex-wrap items-center gap-1.5">
                                            <span className="font-mono text-[10.5px] font-semibold text-[#64748B]">
                                              {reqLink.id}
                                            </span>
                                            <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-bold text-[#4F46E5]">
                                              v{reqLink.version}
                                            </span>
                                          </div>
                                          <p className="mt-0.5 text-[12.5px] font-medium text-[#0F172A]">
                                            {reqLink.description}
                                          </p>
                                        </div>
                                        <div className="flex items-center gap-2">
                                          {fullReq.evidence.length > 0 ? (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                setExpandedEvidence((prev) => ({ ...prev, [evKey]: !prev[evKey] }))
                                              }
                                              className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-[#475569] hover:text-[#4F46E5]"
                                            >
                                              <Quote className="h-3 w-3" />
                                              <span>{showEv ? "Hide evidence" : `Evidence (${fullReq.evidence.length})`}</span>
                                            </button>
                                          ) : (
                                            <span className="rounded-md bg-amber-50 px-2 py-0.5 text-[10.5px] font-semibold text-amber-800">
                                              No direct quote attached
                                            </span>
                                          )}
                                          <Link
                                            href={`/dashboard/requirements?projectId=${encodeURIComponent(projectId)}&requirementId=${encodeURIComponent(reqLink.id)}`}
                                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#4F46E5] hover:underline"
                                          >
                                            <span>Inspect</span>
                                            <ExternalLink className="h-3 w-3" />
                                          </Link>
                                        </div>
                                      </div>

                                      {showEv && fullReq.evidence.length > 0 ? (
                                        <div className="mt-2 space-y-1.5 border-t border-slate-200/70 pt-2">
                                          {fullReq.evidence.map((ev, idx) => (
                                            <blockquote
                                              key={idx}
                                              className="rounded-md border-l-2 border-[#4F46E5] bg-white px-2.5 py-1.5 text-[11.5px] italic text-[#334155]"
                                            >
                                              &ldquo;{ev.quotation}&rdquo;
                                              <span className="ml-2 not-italic text-[10.5px] text-[#64748B]">
                                                ({ev.channel})
                                              </span>
                                            </blockquote>
                                          ))}
                                        </div>
                                      ) : null}
                                    </div>
                                  );
                                })}
                              </div>
                            </div>

                            {/* Draft Editing Controls */}
                            {editable && draftTask ? (
                              <div className="space-y-3 rounded-xl border border-indigo-200 bg-indigo-50/40 p-3.5">
                                <p className="text-[11.5px] font-bold tracking-wide text-[#4F46E5] uppercase">
                                  Edit Draft Task
                                </p>
                                <div className="grid gap-2.5 sm:grid-cols-2">
                                  <label className="block text-[11.5px] font-semibold text-[#475569]">
                                    Title
                                    <input
                                      type="text"
                                      value={draftTask.title}
                                      onChange={(e) => {
                                        const value = e.target.value;
                                        onChangeDraft((prev) => ({
                                          ...prev,
                                          tasks: prev.tasks.map((t) =>
                                            t.key === task.key ? { ...t, title: value } : t,
                                          ),
                                        }));
                                      }}
                                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[12.5px] text-[#0F172A]"
                                    />
                                  </label>
                                  <label className="block text-[11.5px] font-semibold text-[#475569]">
                                    Deliverable
                                    <input
                                      type="text"
                                      value={draftTask.deliverable}
                                      onChange={(e) => {
                                        const value = e.target.value;
                                        onChangeDraft((prev) => ({
                                          ...prev,
                                          tasks: prev.tasks.map((t) =>
                                            t.key === task.key ? { ...t, deliverable: value } : t,
                                          ),
                                        }));
                                      }}
                                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[12.5px] text-[#0F172A]"
                                    />
                                  </label>
                                  <label className="block text-[11.5px] font-semibold text-[#475569]">
                                    Responsibility
                                    <select
                                      value={draftTask.responsibility}
                                      onChange={(e) => {
                                        const value = e.target.value as ExecutionPlanEditInput["tasks"][number]["responsibility"];
                                        onChangeDraft((prev) => ({
                                          ...prev,
                                          tasks: prev.tasks.map((t) =>
                                            t.key === task.key ? { ...t, responsibility: value } : t,
                                          ),
                                        }));
                                      }}
                                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[12.5px] text-[#0F172A]"
                                    >
                                      {RESPONSIBILITIES.map((r) => (
                                        <option key={r} value={r}>
                                          {r.replaceAll("_", " ")}
                                        </option>
                                      ))}
                                    </select>
                                  </label>
                                  <label className="block text-[11.5px] font-semibold text-[#475569]">
                                    Priority
                                    <select
                                      value={draftTask.priority}
                                      onChange={(e) => {
                                        const value = e.target.value as ExecutionPlanEditInput["tasks"][number]["priority"];
                                        onChangeDraft((prev) => ({
                                          ...prev,
                                          tasks: prev.tasks.map((t) =>
                                            t.key === task.key ? { ...t, priority: value } : t,
                                          ),
                                        }));
                                      }}
                                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[12.5px] text-[#0F172A]"
                                    >
                                      {PRIORITIES.map((p) => (
                                        <option key={p} value={p}>
                                          {p}
                                        </option>
                                      ))}
                                    </select>
                                  </label>
                                  <label className="block text-[11.5px] font-semibold text-[#475569] sm:col-span-2">
                                    Implementation Description
                                    <textarea
                                      rows={2}
                                      value={draftTask.description}
                                      onChange={(e) => {
                                        const value = e.target.value;
                                        onChangeDraft((prev) => ({
                                          ...prev,
                                          tasks: prev.tasks.map((t) =>
                                            t.key === task.key ? { ...t, description: value } : t,
                                          ),
                                        }));
                                      }}
                                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[12.5px] text-[#0F172A]"
                                    />
                                  </label>
                                  <label className="block text-[11.5px] font-semibold text-[#475569] sm:col-span-2">
                                    Acceptance Criteria (one per line)
                                    <textarea
                                      rows={2}
                                      value={draftTask.acceptanceCriteria.join("\n")}
                                      onChange={(e) => {
                                        const lines = e.target.value
                                          .split("\n")
                                          .map((line) => line.trim())
                                          .filter(Boolean);
                                        onChangeDraft((prev) => ({
                                          ...prev,
                                          tasks: prev.tasks.map((t) =>
                                            t.key === task.key
                                              ? {
                                                  ...t,
                                                  acceptanceCriteria: lines.length > 0 ? lines : [e.target.value],
                                                }
                                              : t,
                                          ),
                                        }));
                                      }}
                                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[12.5px] text-[#0F172A]"
                                    />
                                  </label>
                                </div>

                                {/* Requirement references selector (helps cover uncoveredRequirements) */}
                                {baselineRequirements.length > 0 ? (
                                  <div>
                                    <p className="text-[11.5px] font-semibold text-[#475569]">
                                      Linked Baseline Requirements
                                    </p>
                                    <div className="mt-1.5 grid gap-1.5 sm:grid-cols-2">
                                      {baselineRequirements.map((refItem) => {
                                        const checked = draftTask.requirementReferences.includes(refItem.reference);
                                        return (
                                          <label
                                            key={refItem.reference}
                                            className="flex cursor-pointer items-start gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11.5px]"
                                          >
                                            <input
                                              type="checkbox"
                                              checked={checked}
                                              onChange={(e) => {
                                                const isChecked = e.target.checked;
                                                onChangeDraft((prev) => ({
                                                  ...prev,
                                                  tasks: prev.tasks.map((t) => {
                                                    if (t.key !== task.key) return t;
                                                    if (!isChecked && t.requirementReferences.length <= 1) {
                                                      return t;
                                                    }
                                                    const nextRefs = isChecked
                                                      ? [...new Set([...t.requirementReferences, refItem.reference])]
                                                      : t.requirementReferences.filter((r) => r !== refItem.reference);
                                                    return { ...t, requirementReferences: nextRefs };
                                                  }),
                                                }));
                                              }}
                                              className="mt-0.5"
                                            />
                                            <span className="min-w-0">
                                              <span className="font-mono font-semibold text-[#4F46E5]">
                                                {refItem.reference}
                                              </span>{" "}
                                              <span className="text-[#334155]">{refItem.description}</span>
                                            </span>
                                          </label>
                                        );
                                      })}
                                    </div>
                                  </div>
                                ) : null}

                                {/* Task dependency selector with cycle guard */}
                                {editDraft && editDraft.tasks.length > 1 ? (
                                  <div>
                                    <p className="text-[11.5px] font-semibold text-[#475569]">
                                      Prerequisite Tasks
                                    </p>
                                    {depError[task.key] ? (
                                      <p className="mt-1 text-[11px] font-semibold text-rose-700">
                                        {depError[task.key]}
                                      </p>
                                    ) : null}
                                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                                      {editDraft.tasks
                                        .filter((other) => other.key !== task.key)
                                        .map((other) => {
                                          const linked = draftTask.dependencies.some((d) => d.taskKey === other.key);
                                          return (
                                            <button
                                              key={other.key}
                                              type="button"
                                              onClick={() => {
                                                if (!linked && wouldCreateTaskCycle(editDraft.tasks, task.key, other.key)) {
                                                  setDepError((prev) => ({
                                                    ...prev,
                                                    [task.key]: `Cannot depend on ${other.key}: circular dependency detected.`,
                                                  }));
                                                  return;
                                                }
                                                setDepError((prev) => {
                                                  const next = { ...prev };
                                                  delete next[task.key];
                                                  return next;
                                                });
                                                onChangeDraft((prev) => ({
                                                  ...prev,
                                                  tasks: prev.tasks.map((t) => {
                                                    if (t.key !== task.key) return t;
                                                    const nextDeps = linked
                                                      ? t.dependencies.filter((d) => d.taskKey !== other.key)
                                                      : [
                                                          ...t.dependencies,
                                                          {
                                                            taskKey: other.key,
                                                            rationale: `Requires ${other.title} to be completed first.`,
                                                          },
                                                        ];
                                                    return { ...t, dependencies: nextDeps };
                                                  }),
                                                }));
                                              }}
                                              className={`cursor-pointer rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${
                                                linked
                                                  ? "border-[#4F46E5] bg-[#4F46E5] text-white"
                                                  : "border-slate-200 bg-white text-[#475569] hover:border-indigo-300"
                                              }`}
                                            >
                                              {other.key}
                                            </button>
                                          );
                                        })}
                                    </div>
                                  </div>
                                ) : null}
                              </div>
                            ) : null}
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              ) : null}
            </GlassCard>
          );
        })}
    </div>
  );
}
