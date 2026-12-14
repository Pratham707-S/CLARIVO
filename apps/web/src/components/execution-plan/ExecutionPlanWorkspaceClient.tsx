"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  GitCompare,
  History,
  Loader2,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  XCircle,
} from "lucide-react";
import {
  DeveloperProjectShell,
  EmptyProjectState,
  ErrorState,
  LoadingState,
  PageHeader,
  ProjectSelector,
  useDeveloperProjectData,
} from "@/components/developer/DeveloperProjectPage";
import { PageGuidance, PageGuidanceTrigger } from "@/components/shared/PageGuidance";
import { humanizeCode } from "@/lib/utils/humanize";
import { GlassCard, GradientButton } from "@/components/dashboard/glass-primitives";
import {
  clarivoApi,
  type ExecutionPlanEditInput,
  type ExecutionPlanReadiness,
  type ExecutionPlanVersionSummary,
  type ExecutionPlanView,
} from "@/lib/api/endpoints";
import { ClarivoApiError } from "@/lib/api/errors";
import { createIdempotencyKey } from "@/lib/client/intake-session-store";
import { HandoverExportPanel } from "./HandoverExportPanel";
import { MilestoneRoadmap } from "./MilestoneRoadmap";
import {
  buildEditPayloadFromPlan,
  parseBaselineRequirements,
  parseScopeImpact,
  parseUncoveredRequirements,
  statusBadgeMeta,
} from "./execution-plan-utils";

export function ExecutionPlanWorkspaceClient() {
  const searchParams = useSearchParams();
  const requestedPlanId = searchParams.get("planId")?.trim() || null;
  const data = useDeveloperProjectData();
  const [guidanceOpen, setGuidanceOpen] = useState(false);
  const { loading, error: projectError, projects, selectedProjectId, selectProject } = data;
  const selectedProject = useMemo(
    () => projects.find((project) => project.id === selectedProjectId) ?? null,
    [projects, selectedProjectId],
  );

  const [readiness, setReadiness] = useState<ExecutionPlanReadiness | null>(null);
  const [plan, setPlan] = useState<ExecutionPlanView | null>(null);
  const [versions, setVersions] = useState<ExecutionPlanVersionSummary[]>([]);
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(requestedPlanId);
  const [dataLoading, setDataLoading] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);

  const [generating, setGenerating] = useState(false);
  const [generateError, setGenerateError] = useState<string | null>(null);
  const [revising, setRevising] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const [reviewComment, setReviewComment] = useState("");
  const [reviewError, setReviewError] = useState<string | null>(null);

  const [editDraft, setEditDraft] = useState<ExecutionPlanEditInput | null>(null);
  const [dirty, setDirty] = useState(false);
  const generateLockRef = useRef(false);

  const loadExecutionState = useCallback(
    async (projectId: string, targetPlanId?: string | null) => {
      setDataLoading(true);
      setDataError(null);
      try {
        const [readinessRes, versionsRes, planRes] = await Promise.all([
          clarivoApi.executionPlan.readiness(projectId),
          clarivoApi.executionPlan.versions(projectId),
          targetPlanId
            ? clarivoApi.executionPlan.get(projectId, targetPlanId)
            : clarivoApi.executionPlan.latest(projectId),
        ]);
        setReadiness(readinessRes.readiness);
        setVersions(versionsRes.versions);
        setPlan(planRes.plan);
        setSelectedPlanId(planRes.plan?.id ?? null);
        setEditDraft(planRes.plan ? buildEditPayloadFromPlan(planRes.plan) : null);
        setDirty(false);
        setSaveError(null);
        setReviewError(null);
      } catch (err) {
        setDataError(err instanceof Error ? err.message : "Unable to load execution plan state.");
      } finally {
        setDataLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    if (!selectedProjectId) return;
    void loadExecutionState(selectedProjectId, requestedPlanId);
  }, [selectedProjectId, requestedPlanId, loadExecutionState]);

  async function handleGenerate() {
    if (!selectedProjectId || generateLockRef.current) return;
    generateLockRef.current = true;
    setGenerating(true);
    setGenerateError(null);
    setSaveSuccess(null);
    try {
      const { plan: created } = await clarivoApi.executionPlan.generate(
        selectedProjectId,
        createIdempotencyKey("execution-plan-generate"),
      );
      setPlan(created);
      setSelectedPlanId(created.id);
      setEditDraft(buildEditPayloadFromPlan(created));
      setDirty(false);
      const [readinessRes, versionsRes] = await Promise.all([
        clarivoApi.executionPlan.readiness(selectedProjectId),
        clarivoApi.executionPlan.versions(selectedProjectId),
      ]);
      setReadiness(readinessRes.readiness);
      setVersions(versionsRes.versions);
    } catch (err) {
      setGenerateError(
        err instanceof ClarivoApiError
          ? err.message
          : "Unable to generate execution plan right now. Any existing plan has been preserved.",
      );
    } finally {
      generateLockRef.current = false;
      setGenerating(false);
    }
  }

  async function handleRevise() {
    if (!selectedProjectId || !plan || revising) return;
    setRevising(true);
    setGenerateError(null);
    setSaveSuccess(null);
    try {
      const { plan: revised } = await clarivoApi.executionPlan.revise(
        selectedProjectId,
        plan.id,
        createIdempotencyKey("execution-plan-revise"),
      );
      setPlan(revised);
      setSelectedPlanId(revised.id);
      setEditDraft(buildEditPayloadFromPlan(revised));
      setDirty(false);
      const [readinessRes, versionsRes] = await Promise.all([
        clarivoApi.executionPlan.readiness(selectedProjectId),
        clarivoApi.executionPlan.versions(selectedProjectId),
      ]);
      setReadiness(readinessRes.readiness);
      setVersions(versionsRes.versions);
      setSaveSuccess(`Generated revised execution plan v${revised.version} from updated project inputs.`);
    } catch (err) {
      setGenerateError(
        err instanceof ClarivoApiError ? err.message : "Unable to generate a revised execution plan.",
      );
    } finally {
      setRevising(false);
    }
  }

  async function handleSaveDraft() {
    if (!selectedProjectId || !plan || !editDraft || saving) return;
    setSaving(true);
    setSaveError(null);
    setSaveSuccess(null);
    try {
      const { plan: updated } = await clarivoApi.executionPlan.edit(selectedProjectId, plan.id, editDraft);
      setPlan(updated);
      setEditDraft(buildEditPayloadFromPlan(updated));
      setDirty(false);
      setSaveSuccess(`Saved draft changes (revision ${updated.revision}).`);
      const versionsRes = await clarivoApi.executionPlan.versions(selectedProjectId);
      setVersions(versionsRes.versions);
    } catch (err) {
      setSaveError(
        err instanceof ClarivoApiError
          ? err.message
          : "Failed to save draft changes. Your local edits are still preserved below.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleReview(decision: "APPROVE" | "REJECT") {
    if (!selectedProjectId || !plan || reviewing) return;
    setReviewing(true);
    setReviewError(null);
    setSaveSuccess(null);
    try {
      const { plan: updated } = await clarivoApi.executionPlan.review(
        selectedProjectId,
        plan.id,
        { decision, ...(reviewComment.trim() ? { comment: reviewComment.trim() } : {}) },
        createIdempotencyKey(`execution-plan-${decision.toLowerCase()}`),
      );
      setPlan(updated);
      setEditDraft(buildEditPayloadFromPlan(updated));
      setDirty(false);
      setReviewComment("");
      const [readinessRes, versionsRes] = await Promise.all([
        clarivoApi.executionPlan.readiness(selectedProjectId),
        clarivoApi.executionPlan.versions(selectedProjectId),
      ]);
      setReadiness(readinessRes.readiness);
      setVersions(versionsRes.versions);
      setSaveSuccess(
        decision === "APPROVE"
          ? `Execution plan v${updated.version} approved and ready for handover export.`
          : `Execution plan v${updated.version} marked as rejected.`,
      );
    } catch (err) {
      setReviewError(
        err instanceof ClarivoApiError ? err.message : "Unable to record review decision.",
      );
    } finally {
      setReviewing(false);
    }
  }

  const baselineRequirements = useMemo(() => (plan ? parseBaselineRequirements(plan) : []), [plan]);
  const uncoveredRequirements = useMemo(() => (plan ? parseUncoveredRequirements(plan) : []), [plan]);
  const scopeImpact = useMemo(() => (plan ? parseScopeImpact(plan) : null), [plan]);

  const isDraftEditable = Boolean(plan && (plan.status === "DRAFT" || plan.status === "DRAFT_INCOMPLETE"));
  const totalTasks = useMemo(
    () => (plan ? plan.milestones.reduce((sum, m) => sum + m.tasks.length, 0) : 0),
    [plan],
  );
  const badge = plan ? statusBadgeMeta(plan.status, plan.current) : null;
  const canApprove = Boolean(
    plan &&
      plan.status === "DRAFT" &&
      uncoveredRequirements.length === 0 &&
      !dirty &&
      !reviewing,
  );

  return (
    <DeveloperProjectShell activeNav="execution-plan" data={data}>
      <div data-tour-target="dev-execution-plan-panel" className="space-y-4">
        <PageHeader
          icon={<ClipboardList className="h-6 w-6" />}
          title="Execution Plan & Handover"
          subtitle="Generate, review, refine, and approve a development-ready execution plan grounded in approved requirements and technical architecture."
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <ProjectSelector
                projects={projects}
                selectedProjectId={selectedProjectId}
                onChange={(id: string) => {
                  setSelectedPlanId(null);
                  selectProject(id);
                }}
              />
              <PageGuidanceTrigger open={guidanceOpen} onToggle={() => setGuidanceOpen((prev) => !prev)} />
              {selectedProjectId ? (
                <button
                  type="button"
                  onClick={() => void loadExecutionState(selectedProjectId, selectedPlanId)}
                  disabled={dataLoading}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/90 bg-white/80 px-3 py-2 text-[12.5px] font-semibold text-[#334155] shadow-2xs hover:bg-white disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${dataLoading ? "animate-spin" : ""}`} />
                  <span>Refresh</span>
                </button>
              ) : null}
            </div>
          }
        />

        <PageGuidance
          controlledOpen={guidanceOpen}
          onControlledToggle={() => setGuidanceOpen((prev) => !prev)}
          hideTrigger
          pageTitle="Execution Plan & Handover"
          purpose="Convert approved requirements and technical architecture into development-ready milestones, tasks, dependencies, and acceptance criteria."
          connectionHeading="Why this matters"
          connectionDetail="Each task links directly to its underlying requirement and technical architecture so nothing is missed during implementation."
          nextStep={
            !selectedProjectId
              ? "Select or create a project in Overview first."
              : plan?.status === "STALE"
                ? "A scope or architecture change made this plan outdated. Review Technical Architecture or regenerate Execution Plan V2."
                : plan?.status === "APPROVED"
                  ? "Plan is approved and ready. Export your Markdown/JSON handover or visit AI Reports."
                  : plan?.status === "DRAFT"
                    ? "Review or edit draft milestones and tasks, then approve the execution plan."
                    : readiness && !readiness.ready
                      ? "Resolve remaining requirement or technical-plan blockers before generating the execution plan."
                      : "Click Generate Execution Plan to create your development-ready milestones and tasks."
          }
          primaryAction={
            !selectedProjectId
              ? { href: "/dashboard", label: "Go to Overview" }
              : plan?.status === "APPROVED"
                ? { href: `/dashboard/reports?projectId=${encodeURIComponent(selectedProjectId)}`, label: "Open AI Reports" }
                : plan?.status === "STALE" || (readiness && !readiness.ready)
                  ? { href: `/dashboard/blueprint?projectId=${encodeURIComponent(selectedProjectId)}`, label: "Review Blueprint & Architecture" }
                  : null
          }
        />

        {loading || (selectedProjectId && dataLoading && !readiness && !plan) ? (
          <LoadingState text="Loading execution readiness and saved plans..." />
        ) : projectError ? (
          <ErrorState message={projectError} onRetry={() => window.location.reload()} />
        ) : !selectedProjectId ? (
          <EmptyProjectState />
        ) : dataError ? (
          <ErrorState message={dataError} onRetry={() => void loadExecutionState(selectedProjectId, selectedPlanId)} />
        ) : (
          <div className="space-y-4">
            {/* Readiness & Generation Card */}
            <GlassCard className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-[16px] font-bold text-[#0F172A]">
                      {selectedProject?.name ?? "Project"} · Execution Readiness
                    </h2>
                    {readiness ? (
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                          readiness.ready
                            ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                            : "border-amber-200 bg-amber-50 text-amber-800"
                        }`}
                      >
                        {readiness.ready ? (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        ) : (
                          <ShieldAlert className="h-3.5 w-3.5" />
                        )}
                        <span>{readiness.ready ? "Ready to generate" : "Prerequisites incomplete"}</span>
                      </span>
                    ) : null}
                  </div>

                  {readiness ? (
                    <div className="flex flex-wrap gap-2 text-[12px] text-[#526080]">
                      <span className="rounded-lg bg-white/80 px-2.5 py-1 font-medium">
                        Approved requirements: <strong className="text-[#0F172A]">{readiness.approvedRequirementCount}</strong>
                      </span>
                      <span className="rounded-lg bg-white/80 px-2.5 py-1 font-medium">
                        Unresolved requirements:{" "}
                        <strong className="text-[#0F172A]">{readiness.unresolvedRequirementCount}</strong>
                      </span>
                      <span className="rounded-lg bg-white/80 px-2.5 py-1 font-medium">
                        Technical plan: <strong className="text-[#0F172A]">{humanizeCode(readiness.technicalPlanStatus)}</strong>
                      </span>
                      <span className="rounded-lg bg-white/80 px-2.5 py-1 font-medium">
                        Agreement: <strong className="text-[#0F172A]">{humanizeCode(readiness.agreementStatus)}</strong>
                      </span>
                    </div>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <GradientButton
                    data-tour-target="dev-execution-generate"
                    disabled={!readiness?.ready || generating}
                    onClick={() => void handleGenerate()}
                  >
                    {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                    <span>
                      {generating
                        ? "Generating Execution Plan..."
                        : plan
                          ? "Generate New Plan Version"
                          : "Generate Execution Plan"}
                    </span>
                  </GradientButton>
                </div>
              </div>

              {readiness && readiness.blockers.length > 0 ? (
                <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/80 p-3.5">
                  <p className="text-[12px] font-bold text-amber-900">
                    Resolve these prerequisites before generating an execution plan:
                  </p>
                  <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[12.5px] text-amber-900">
                    {readiness.blockers.map((blocker, idx) => (
                      <li key={idx} className="break-words [overflow-wrap:anywhere]">
                        {humanizeCode(blocker)}
                      </li>
                    ))}
                  </ul>
                  <div className="mt-2.5 flex flex-wrap gap-3 text-[12px] font-semibold">
                    <Link
                      href={`/dashboard/requirements?projectId=${encodeURIComponent(selectedProjectId)}`}
                      className="inline-flex items-center gap-1 text-[#4F46E5] hover:underline"
                    >
                      Review Requirements <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                    <Link
                      href={`/dashboard/blueprint?projectId=${encodeURIComponent(selectedProjectId)}`}
                      className="inline-flex items-center gap-1 text-[#4F46E5] hover:underline"
                    >
                      Open Living Blueprint &amp; Tech Plan <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                    <Link
                      href={`/dashboard/readiness?projectId=${encodeURIComponent(selectedProjectId)}`}
                      className="inline-flex items-center gap-1 text-[#4F46E5] hover:underline"
                    >
                      Inspect Readiness <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              ) : null}

              {generateError ? (
                <div
                  role="alert"
                  className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[12.5px] text-rose-800"
                >
                  <span>{generateError}</span>
                  <button
                    type="button"
                    onClick={() => void handleGenerate()}
                    disabled={!readiness?.ready || generating}
                    className="cursor-pointer font-bold underline"
                  >
                    Retry
                  </button>
                </div>
              ) : null}
            </GlassCard>

            {/* Version Switcher */}
            {versions.length > 0 ? (
              <GlassCard className="flex flex-wrap items-center justify-between gap-3 p-3.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[12px] font-bold text-[#475569]">
                    <History className="h-4 w-4 text-[#4F46E5]" />
                    <span>Plan Versions:</span>
                  </span>
                  {versions.map((v) => {
                    const active = v.id === plan?.id;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => void loadExecutionState(selectedProjectId, v.id)}
                        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-2.5 py-1 text-[11.5px] font-semibold transition ${
                          active
                            ? "border-[#4F46E5] bg-[#4F46E5] text-white"
                            : "border-slate-200 bg-white text-[#334155] hover:border-indigo-300"
                        }`}
                      >
                        <span>
                          v{v.version} (rev {v.revision})
                        </span>
                        <span className="opacity-85">· {v.status.replaceAll("_", " ")}</span>
                      </button>
                    );
                  })}
                </div>
                <Link
                  href={`/dashboard/version-history?projectId=${encodeURIComponent(selectedProjectId)}`}
                  className="text-[12px] font-semibold text-[#4F46E5] hover:underline"
                >
                  Open Version History
                </Link>
              </GlassCard>
            ) : null}

            {/* Empty state when no plan has been generated yet */}
            {!plan ? (
              <GlassCard className="p-8 text-center">
                <ClipboardList className="mx-auto h-9 w-9 text-[#4F46E5]" />
                <h3 className="mt-3 text-[17px] font-bold text-[#0F172A]">No Execution Plan Generated Yet</h3>
                <p className="mx-auto mt-1.5 max-w-xl text-[13px] leading-relaxed text-[#526080]">
                  {readiness?.ready
                    ? "Your approved requirements and technical plan are ready. Click Generate Execution Plan above to build milestones, implementation tasks, acceptance criteria, and dependency order."
                    : "Complete the prerequisites listed above, then generate an evidence-backed execution plan for developer review and handover."}
                </p>
              </GlassCard>
            ) : (
              <>
                {/* Stale Plan & Scope Impact Banner */}
                {(plan.status === "STALE" || !plan.current) && (
                  <GlassCard className="border-amber-300 bg-amber-50/75 p-5">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-2 text-amber-900">
                          <AlertTriangle className="h-5 w-5 shrink-0" />
                          <h3 className="text-[15px] font-bold">
                            {plan.status === "STALE"
                              ? `Plan v${plan.version} is stale after upstream project changes`
                              : `Viewing historical version v${plan.version}`}
                          </h3>
                        </div>
                        <p className="text-[12.5px] text-amber-900/90">
                          Approved requirements, accepted scope changes, or technical architecture changed since this
                          plan was generated. Review the affected items below and generate a revised plan version.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleRevise()}
                        disabled={revising || !readiness?.ready}
                        className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-amber-700 px-4 py-2 text-[12.5px] font-semibold text-white shadow-xs transition hover:bg-amber-800 disabled:opacity-50"
                      >
                        {revising ? <Loader2 className="h-4 w-4 animate-spin" /> : <GitCompare className="h-4 w-4" />}
                        <span>{revising ? "Revising Plan..." : "Generate Revised Plan"}</span>
                      </button>
                    </div>

                    {scopeImpact ? (
                      <div className="mt-3.5 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                        <div className="rounded-xl border border-amber-200 bg-white/85 p-3 text-[12px]">
                          <p className="font-bold text-amber-900">Changed / New Requirements</p>
                          <p className="mt-1 text-[#334155]">
                            Changed: {scopeImpact.changedRequirementIds.length} · New approved:{" "}
                            {scopeImpact.newApprovedRequirementIds.length}
                          </p>
                        </div>
                        <div className="rounded-xl border border-amber-200 bg-white/85 p-3 text-[12px]">
                          <p className="font-bold text-amber-900">Affected Tasks</p>
                          <p className="mt-1 font-mono text-[11.5px] text-[#334155]">
                            {scopeImpact.affectedTaskKeys.length > 0
                              ? scopeImpact.affectedTaskKeys.join(", ")
                              : `${scopeImpact.affectedTaskIds.length} task(s)`}
                          </p>
                        </div>
                        <div className="rounded-xl border border-amber-200 bg-white/85 p-3 text-[12px]">
                          <p className="font-bold text-amber-900">Affected Modules / Tech</p>
                          <p className="mt-1 text-[#334155]">
                            {[...scopeImpact.affectedModules, ...scopeImpact.affectedTechnicalAreas].join(", ") ||
                              (scopeImpact.technicalPlanChanged ? "Technical plan updated" : "Plan-level review")}
                          </p>
                        </div>
                        <div className="rounded-xl border border-amber-200 bg-white/85 p-3 text-[12px]">
                          <p className="font-bold text-amber-900">Accepted Scope Changes</p>
                          <p className="mt-1 text-[#334155]">
                            {scopeImpact.newlyAcceptedScopeChangeIds.length} accepted change(s) · Brief changed:{" "}
                            {scopeImpact.briefChanged ? "Yes" : "No"}
                          </p>
                        </div>
                      </div>
                    ) : null}
                  </GlassCard>
                )}

                {/* Incomplete Coverage Warning */}
                {uncoveredRequirements.length > 0 ? (
                  <GlassCard className="border-amber-200 bg-amber-50/75 p-4">
                    <div className="flex items-start gap-2.5 text-amber-900">
                      <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
                      <div>
                        <p className="text-[13.5px] font-bold">
                          Incomplete Requirement Coverage ({uncoveredRequirements.length} uncovered)
                        </p>
                        <p className="mt-0.5 text-[12px]">
                          Approval is blocked until every approved requirement is linked to at least one task. Expand a
                          task below and attach these requirements, then save the draft:
                        </p>
                        <ul className="mt-2 list-disc space-y-1 pl-5 text-[12px]">
                          {uncoveredRequirements.map((req) => (
                            <li key={req.id}>
                              <span className="font-mono text-[11px]">{req.id}</span> — {req.description}
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </GlassCard>
                ) : null}

                {/* Execution Plan Overview */}
                <GlassCard className="p-5">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-[17px] font-extrabold text-[#0F172A]">
                          Execution Plan v{plan.version}
                        </h2>
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                          Revision {plan.revision}
                        </span>
                        {badge ? (
                          <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${badge.classes}`}>
                            {badge.label}
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-1 font-mono text-[11px] text-[#64748B]">
                        Baseline fingerprint: {plan.inputFingerprint.slice(0, 16)}… · Baseline reqs:{" "}
                        {baselineRequirements.length}
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      <div className="rounded-xl border border-white bg-white/85 px-3 py-2 text-center">
                        <p className="text-[10.5px] font-bold text-[#64748B] uppercase">Coverage</p>
                        <p className="text-[15px] font-extrabold text-[#0F172A]">
                          {plan.requirements.length}/{plan.requirements.length + uncoveredRequirements.length}
                        </p>
                      </div>
                      <div className="rounded-xl border border-white bg-white/85 px-3 py-2 text-center">
                        <p className="text-[10.5px] font-bold text-[#64748B] uppercase">Milestones</p>
                        <p className="text-[15px] font-extrabold text-[#0F172A]">{plan.milestones.length}</p>
                      </div>
                      <div className="rounded-xl border border-white bg-white/85 px-3 py-2 text-center">
                        <p className="text-[10.5px] font-bold text-[#64748B] uppercase">Tasks</p>
                        <p className="text-[15px] font-extrabold text-[#0F172A]">{totalTasks}</p>
                      </div>
                      <div className="rounded-xl border border-white bg-white/85 px-3 py-2 text-center">
                        <p className="text-[10.5px] font-bold text-[#64748B] uppercase">Warnings</p>
                        <p className="text-[15px] font-extrabold text-amber-700">
                          {uncoveredRequirements.length + (plan.status === "STALE" ? 1 : 0)}
                        </p>
                      </div>
                    </div>
                  </div>

                  {isDraftEditable && editDraft ? (
                    <div className="mt-4 grid gap-3">
                      <label className="block text-[12px] font-semibold text-[#475569]">
                        Executive Summary
                        <textarea
                          rows={2}
                          value={editDraft.summary}
                          onChange={(e) => {
                            setEditDraft((prev) => (prev ? { ...prev, summary: e.target.value } : prev));
                            setDirty(true);
                          }}
                          className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-[13px] text-[#0F172A]"
                        />
                      </label>
                      <label className="block text-[12px] font-semibold text-[#475569]">
                        Implementation Strategy
                        <textarea
                          rows={3}
                          value={editDraft.implementationSummary}
                          onChange={(e) => {
                            setEditDraft((prev) => (prev ? { ...prev, implementationSummary: e.target.value } : prev));
                            setDirty(true);
                          }}
                          className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-[13px] text-[#0F172A]"
                        />
                      </label>
                    </div>
                  ) : (
                    <div className="mt-4 space-y-2">
                      <p className="text-[14px] font-semibold text-[#0F172A]">{plan.summary}</p>
                      <p className="text-[13px] leading-relaxed text-[#526080]">{plan.implementationSummary}</p>
                    </div>
                  )}

                  {/* Handover Lists */}
                  <div className="mt-4 grid gap-3 md:grid-cols-2 lg:grid-cols-4">
                    {[
                      ["Client Deliverables", plan.clientDeliverables],
                      ["Prerequisites", plan.prerequisites],
                      ["Assumptions & Risks", [...plan.assumptions, ...plan.risks]],
                      ["Handover Checklist", plan.handoverChecklist],
                    ].map(([heading, items]) => (
                      <div key={String(heading)} className="rounded-xl border border-white bg-white/80 p-3">
                        <p className="text-[11px] font-bold tracking-wide text-[#64748B] uppercase">{heading}</p>
                        {(items as string[]).length > 0 ? (
                          <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[12px] text-[#334155]">
                            {(items as string[]).map((item, idx) => (
                              <li key={idx}>{item}</li>
                            ))}
                          </ul>
                        ) : (
                          <p className="mt-1 text-[12px] text-[#94A3B8]">None recorded.</p>
                        )}
                      </div>
                    ))}
                  </div>
                </GlassCard>

                {/* Save / Review Controls Bar */}
                <GlassCard className="p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-[13.5px] font-bold text-[#0F172A]">Developer Review &amp; Approval</p>
                      <p className="text-[12px] text-[#526080]">
                        {isDraftEditable
                          ? "AI-generated execution plans require developer verification before handover export."
                          : `Plan v${plan.version} is read-only (${plan.status.replaceAll("_", " ")}).`}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {isDraftEditable && dirty ? (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setEditDraft(buildEditPayloadFromPlan(plan));
                              setDirty(false);
                              setSaveError(null);
                            }}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-[12px] font-semibold text-[#475569] hover:bg-slate-50"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            <span>Discard</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleSaveDraft()}
                            disabled={saving}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#4F46E5] px-3.5 py-2 text-[12px] font-semibold text-white shadow-xs hover:brightness-105 disabled:opacity-50"
                          >
                            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                            <span>{saving ? "Saving..." : "Save Draft Changes"}</span>
                          </button>
                        </>
                      ) : null}

                      {isDraftEditable ? (
                        <>
                          <button
                            type="button"
                            disabled={reviewing || dirty}
                            onClick={() => void handleReview("REJECT")}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-[12px] font-semibold text-rose-700 hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-45"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            <span>Reject</span>
                          </button>
                          <button
                            type="button"
                            disabled={!canApprove}
                            title={
                              dirty
                                ? "Save or discard draft edits before approving."
                                : uncoveredRequirements.length > 0
                                  ? "Cover all approved requirements before approving."
                                  : "Approve this execution plan for handover"
                            }
                            onClick={() => void handleReview("APPROVE")}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-[12px] font-semibold text-white shadow-xs hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-45"
                          >
                            {reviewing ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <ShieldCheck className="h-3.5 w-3.5" />
                            )}
                            <span>Approve Execution Plan</span>
                          </button>
                        </>
                      ) : null}
                    </div>
                  </div>

                  {isDraftEditable ? (
                    <div className="mt-3">
                      <input
                        type="text"
                        value={reviewComment}
                        onChange={(e) => setReviewComment(e.target.value)}
                        placeholder="Optional review note (stored in plan approval history)..."
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-[12.5px] text-[#0F172A] focus:border-[#4F46E5] focus:outline-none"
                      />
                    </div>
                  ) : null}

                  {saveSuccess ? (
                    <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-[12.5px] font-semibold text-emerald-800">
                      {saveSuccess}
                    </div>
                  ) : null}
                  {saveError ? (
                    <div
                      role="alert"
                      className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[12.5px] text-rose-800"
                    >
                      <span>{saveError}</span>
                      <button
                        type="button"
                        onClick={() => void loadExecutionState(selectedProjectId, plan.id)}
                        className="cursor-pointer font-bold underline"
                      >
                        Reload Latest
                      </button>
                    </div>
                  ) : null}
                  {reviewError ? (
                    <div role="alert" className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[12.5px] text-rose-800">
                      {reviewError}
                    </div>
                  ) : null}

                  {plan.reviews.length > 0 ? (
                    <div className="mt-3 border-t border-slate-100 pt-3">
                      <p className="text-[11px] font-bold tracking-wide text-[#64748B] uppercase">Review Audit Log</p>
                      <ul className="mt-1.5 space-y-1 text-[12px] text-[#334155]">
                        {plan.reviews.map((rev) => (
                          <li key={rev.id}>
                            <span className="font-semibold text-[#0F172A]">{rev.decision}</span> ·{" "}
                            {new Date(rev.createdAt).toLocaleString()}
                            {rev.comment ? ` — "${rev.comment}"` : ""}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </GlassCard>

                {/* Milestone Roadmap & Task Traceability */}
                <MilestoneRoadmap
                  projectId={selectedProjectId}
                  plan={plan}
                  editable={isDraftEditable}
                  editDraft={editDraft}
                  baselineRequirements={baselineRequirements}
                  scopeImpact={scopeImpact}
                  onChangeDraft={(updater) => {
                    setEditDraft((prev) => (prev ? updater(prev) : prev));
                    setDirty(true);
                  }}
                />

                {/* Handover Export Panel */}
                <HandoverExportPanel projectId={selectedProjectId} plan={plan} />
              </>
            )}
          </div>
        )}
      </div>
    </DeveloperProjectShell>
  );
}
