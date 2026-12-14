"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { extractRecordedProjectFacts } from "@/lib/client/extract-project-facts";
import { downloadSnapshotBriefPdf, downloadWorkingDraftBriefPdf } from "@/lib/client/download-brief-pdf";
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Layers,
  Loader2,
  RefreshCw,
  Send,
  ShieldCheck,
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
import { GlassCard } from "@/components/dashboard/glass-primitives";
import {
  clarivoApi,
  type BriefSnapshotView,
  type ProjectBriefDraft,
  type ProjectClarificationItem,
  type ProjectConflictItem,
  type ProjectReadiness,
  type ProjectRequirementItem,
  type TechnicalPlanView,
} from "@/lib/api/endpoints";
import { clearStoredIntakeSession } from "@/lib/client/intake-session-store";
import { ClarivoApiError } from "@/lib/api/errors";

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}
function list(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}
function text(value: unknown, fallback = "Not recorded yet"): string {
  return typeof value === "string" && value.trim() ? value : fallback;
}
function makeIdempotencyKey(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

type AgreementView = Awaited<ReturnType<typeof clarivoApi.projects.agreement>>["agreement"];
type BriefTab =
  | "overview"
  | "scope"
  | "requirements"
  | "technical-plan"
  | "delivery"
  | "evidence"
  | "snapshot";

export function BriefWorkspaceClient() {
  const router = useRouter();
  const data = useDeveloperProjectData();
  const [guidanceOpen, setGuidanceOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<BriefTab>("overview");
  const [brief, setBrief] = useState<ProjectBriefDraft | null>(null);
  const [requirements, setRequirements] = useState<ProjectRequirementItem[]>([]);
  const [clarifications, setClarifications] = useState<ProjectClarificationItem[]>([]);
  const [conflicts, setConflicts] = useState<ProjectConflictItem[]>([]);
  const [readiness, setReadiness] = useState<ProjectReadiness | null>(null);
  const [technicalPlan, setTechnicalPlan] = useState<TechnicalPlanView | null>(null);
  const [snapshots, setSnapshots] = useState<BriefSnapshotView[]>([]);
  const [agreement, setAgreement] = useState<AgreementView>(null);
  const [pageError, setPageError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [creatingSnapshot, setCreatingSnapshot] = useState(false);
  const [submittingApproval, setSubmittingApproval] = useState(false);
  const [switchingClient, setSwitchingClient] = useState(false);
  const [rejectionReason, setRejectionReason] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (projectId: string, background = false) => {
    if (background) setRefreshing(true);
    else setPageError(null);
    try {
      const [
        briefResult,
        requirementResult,
        clarificationResult,
        conflictResult,
        readinessResult,
        planResult,
        snapshotsResult,
        agreementResult,
      ] = await Promise.all([
        clarivoApi.projects
          .brief(projectId)
          .catch((err) =>
            err instanceof ClarivoApiError && err.status === 404 ? { brief: null } : Promise.reject(err),
          ),
        clarivoApi.projects.requirements(projectId),
        clarivoApi.projects.clarifications(projectId),
        clarivoApi.projects.conflicts(projectId),
        clarivoApi.projects.readiness(projectId),
        clarivoApi.projects.technicalPlan(projectId),
        clarivoApi.projects.snapshots(projectId),
        clarivoApi.projects.agreement(projectId),
      ]);
      setBrief(briefResult.brief);
      setRequirements(requirementResult.requirements);
      setClarifications(clarificationResult.clarifications);
      setConflicts(conflictResult.conflicts);
      setReadiness(readinessResult.readiness);
      setTechnicalPlan(planResult.plan);
      setSnapshots(snapshotsResult.snapshots);
      setAgreement(agreementResult.agreement);
    } catch (err) {
      setPageError(err instanceof Error ? err.message : "Unable to load the project brief.");
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (data.selectedProjectId) void load(data.selectedProjectId);
  }, [data.selectedProjectId, load]);

  const content = record(brief?.content);
  const grouped = useMemo(
    () => ({
      CONFIRMED: requirements.filter((item) => item.classification === "CONFIRMED"),
      UNCLEAR: requirements.filter((item) => item.classification === "UNCLEAR"),
      MISSING: requirements.filter((item) => item.classification === "MISSING"),
      SUGGESTED: requirements.filter((item) => item.classification === "SUGGESTED"),
    }),
    [requirements],
  );
  const status =
    readiness?.status === "READY" ? "Ready to Build" : readiness?.status === "BLOCKED" ? "Blocked" : "Needs Review";
  const objective = text(content.objective ?? content.projectObjective);
  const scope = list(content.scope ?? content.scopeBoundaries);
  const deliverables = list(content.deliverables ?? content.deliverablesChecklist);
  const audience = list(content.targetAudience ?? content.targetUsers);
  const constraints = list(content.nonFunctionalRequirements ?? content.constraints);

  const blockingChecks = useMemo(
    () => (readiness?.checks ?? []).filter((check) => !check.passed && check.blocking),
    [readiness],
  );
  const latestSnapshot = snapshots[0] ?? null;
  const latestDeveloperDecision = agreement?.decisions.find((d) => d.party === "DEVELOPER") ?? null;
  const latestClientDecision = agreement?.decisions.find((d) => d.party === "CLIENT") ?? null;
  const isDemoDeveloper = Boolean(data.user?.email.endsWith("@demo.clarivo.invalid"));
  const [expandedRiskGroup, setExpandedRiskGroup] = useState<string | null>(null);

  const recordedFacts = useMemo(() => {
    const extracted = extractRecordedProjectFacts({
      briefContent: content,
      requirements,
      messages: data.project?.messages ?? [],
    });
    const corpus = (data.project?.messages ?? []).map((m) => m.content).join(" ");
    const branchMatch = corpus.match(/\b\d+\s+(?:branches|locations|centers|gyms)\b/i);
    const usersMatch = corpus.match(/\b\d[\d,]*\+?\s+(?:users|members|customers|clients|staff|students)\b/i);
    return {
      budget: extracted.budget,
      timeline: extracted.timeline,
      branches: branchMatch?.[0] ?? null,
      users: usersMatch?.[0] ?? null,
      audience: extracted.targetAudience,
      exclusions: extracted.exclusions,
      futureScope: extracted.futureScope,
    };
  }, [content, data.project?.messages, requirements]);
  const effectiveAudience = audience.length > 0 ? audience : recordedFacts.audience;

  const riskGroups = useMemo(() => {
    const awaitingReview = requirements.filter((r) => r.approvalStatus === "PENDING");
    const openQuestions = clarifications.filter((c) => c.status === "OPEN");
    const openConflicts = conflicts.filter((c) => c.status === "OPEN");
    const missingCriteria = requirements.filter(
      (r) => r.classification === "MISSING" || r.classification === "UNCLEAR",
    );
    const techDecisions = technicalPlan?.recommendations.unresolvedTechnicalDecisions ?? [];
    return [
      {
        id: "review",
        title: "Requirements awaiting review",
        count: awaitingReview.length,
        summary: "Requires developer approval or revision before final sign-off.",
        items: awaitingReview.map((r) => r.description),
        href: `/dashboard/requirements?projectId=${encodeURIComponent(data.selectedProjectId ?? "")}`,
      },
      {
        id: "questions",
        title: "Unresolved client questions & conflicts",
        count: openQuestions.length + openConflicts.length,
        summary: "Open clarification questions and detected contradictions waiting for input.",
        items: [...openQuestions.map((c) => c.question), ...openConflicts.map((c) => c.description)],
        href: `/dashboard/interviews?projectId=${encodeURIComponent(data.selectedProjectId ?? "")}`,
      },
      {
        id: "missing",
        title: "Missing acceptance criteria",
        count: missingCriteria.length,
        summary: "Requirements marked Unclear or Missing that need concrete detail.",
        items: missingCriteria.map((r) => r.description),
        href: `/dashboard/requirements?projectId=${encodeURIComponent(data.selectedProjectId ?? "")}`,
      },
      {
        id: "tech",
        title: "Technical decisions",
        count: techDecisions.length,
        summary: "Architecture or stack choices flagged for engineering review.",
        items: techDecisions,
        href: `/dashboard/blueprint?projectId=${encodeURIComponent(data.selectedProjectId ?? "")}`,
      },
    ];
  }, [clarifications, conflicts, data.selectedProjectId, requirements, technicalPlan]);

  async function handleCreateAndShareSnapshot() {
    if (!data.selectedProjectId) return;
    setCreatingSnapshot(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      const { snapshot } = await clarivoApi.projects.createSnapshot(
        data.selectedProjectId,
        makeIdempotencyKey("brief-snapshot"),
      );
      await load(data.selectedProjectId, true);
      setActionSuccess(`Immutable Brief Snapshot v${snapshot.version} created and shared for client review.`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Unable to create brief snapshot.");
    } finally {
      setCreatingSnapshot(false);
    }
  }

  async function handleDeveloperDecision(decision: "APPROVED" | "REJECTED") {
    if (!data.selectedProjectId || !latestSnapshot) return;
    setSubmittingApproval(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      await clarivoApi.projects.developerApproval(
        data.selectedProjectId,
        latestSnapshot.id,
        {
          snapshotVersion: latestSnapshot.version,
          decision,
          ...(rejectionReason.trim() ? { reason: rejectionReason.trim() } : {}),
        },
        makeIdempotencyKey(`dev-approval-${decision.toLowerCase()}`),
      );
      setRejectionReason("");
      await load(data.selectedProjectId, true);
      setActionSuccess(
        decision === "APPROVED"
          ? `Developer approval recorded for Snapshot v${latestSnapshot.version}.`
          : `Requested changes recorded for Snapshot v${latestSnapshot.version}.`,
      );
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Unable to record developer decision.");
    } finally {
      setSubmittingApproval(false);
    }
  }

  async function handleOpenDemoClientAgreement() {
    if (!data.selectedProjectId) return;
    setSwitchingClient(true);
    setActionError(null);
    try {
      await clarivoApi.projects.demoClientSession(data.selectedProjectId);
      clearStoredIntakeSession();
      router.push(`/client/agreement?projectId=${encodeURIComponent(data.selectedProjectId)}`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Unable to open demo client session.");
      setSwitchingClient(false);
    }
  }

  async function copyBrief() {
    const lines = [
      data.project?.name ?? "Project Brief",
      `\nObjective: ${objective}`,
      "\nConfirmed requirements:",
      ...grouped.CONFIRMED.map((item) => `- ${item.description}`),
      "\nDeliverables:",
      ...deliverables.map((item) => `- ${item}`),
    ];
    await navigator.clipboard.writeText(lines.join("\n"));
  }

  function downloadBrief() {
    const blob = new Blob([JSON.stringify({ project: data.project?.name, brief, readiness, requirements }, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${data.project?.name ?? "project"}-brief.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    <DeveloperProjectShell activeNav="brief" data={data}>
      <div className="space-y-4 lg:space-y-5">
        <PageHeader
          icon={<FileText className="h-6 w-6" />}
          title="Project Brief"
          subtitle="Structured summary of the selected project."
          actions={
            <>
              <PageGuidanceTrigger open={guidanceOpen} onToggle={() => setGuidanceOpen((prev) => !prev)} />
              <ProjectSelector
                projects={data.projects}
                selectedProjectId={data.selectedProjectId}
                onChange={data.selectProject}
              />
              <button
                type="button"
                onClick={() => data.selectedProjectId && void load(data.selectedProjectId, true)}
                disabled={!data.selectedProjectId || refreshing}
                className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/90 bg-white/75 px-3 text-sm font-semibold disabled:opacity-50"
              >
                <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} /> Refresh
              </button>
              {brief ? (
                <>
                  <button
                    type="button"
                    onClick={() => void copyBrief()}
                    className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/90 bg-white/75 px-3 text-sm font-semibold"
                  >
                    <Copy className="h-4 w-4" /> Copy
                  </button>
                  <button
                    type="button"
                    onClick={downloadBrief}
                    className="inline-flex h-10 items-center gap-2 rounded-xl bg-[linear-gradient(135deg,#2563EB_0%,#7047EB_100%)] px-3 text-sm font-semibold text-white"
                  >
                    <Download className="h-4 w-4" /> Export
                  </button>
                </>
              ) : null}
            </>
          }
        />

        <PageGuidance
          controlledOpen={guidanceOpen}
          onControlledToggle={() => setGuidanceOpen((prev) => !prev)}
          hideTrigger
          pageTitle="Project Brief"
          purpose="Review the structured executive summary of scope, exclusions, budget, timeline, target users, and open risks."
          connectionHeading="How it connects to the project"
          connectionDetail="Facts are grounded in confirmed requirements and client statements, and stay synchronized with the Client Portal brief."
          nextStep={
            !data.selectedProjectId
              ? "Select a project in Overview first."
              : brief
                ? "Verify readiness and agreement status in Project Readiness, or export reports in AI Reports."
                : "Run requirement analysis in Discovery Studio or monitor Client Interviews to populate the brief."
          }
          primaryAction={
            !data.selectedProjectId
              ? { href: "/dashboard", label: "Go to Overview" }
              : brief
                ? { href: `/dashboard/readiness?projectId=${encodeURIComponent(data.selectedProjectId)}`, label: "Open Project Readiness" }
                : { href: `/dashboard/discovery?projectId=${encodeURIComponent(data.selectedProjectId)}`, label: "Open Discovery Studio" }
          }
        />
        {!data.selectedProjectId ? (
          <EmptyProjectState />
        ) : data.loading ? (
          <LoadingState text="Loading project brief..." />
        ) : data.error || pageError ? (
          <ErrorState
            message={data.error ?? pageError ?? "Unable to load the project brief."}
            onRetry={() => {
              if (data.selectedProjectId) void load(data.selectedProjectId);
            }}
          />
        ) : !brief ? (
          <GlassCard strong className="p-8 text-center">
            <FileText className="mx-auto h-9 w-9 text-[#7047EB]" />
            <h2 className="mt-3 text-lg font-bold">No brief has been generated yet</h2>
            <p className="mt-1 text-sm text-[#526080]">
              Run project analysis from Discovery Studio to extract requirements and generate your structured brief
              before sharing a snapshot.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <Link
                href={
                  data.selectedProjectId
                    ? `/dashboard/discovery?projectId=${encodeURIComponent(data.selectedProjectId)}`
                    : "/dashboard/discovery"
                }
                className="inline-flex items-center gap-2 rounded-xl bg-[linear-gradient(135deg,#2563EB_0%,#7047EB_100%)] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:brightness-105"
              >
                Open Discovery Studio
              </Link>
              <Link
                href={
                  data.selectedProjectId
                    ? `/dashboard/readiness?projectId=${encodeURIComponent(data.selectedProjectId)}`
                    : "/dashboard/readiness"
                }
                className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-white px-4 py-2 text-xs font-semibold text-[#5b21b6] hover:bg-indigo-50"
              >
                Check Readiness
              </Link>
            </div>
          </GlassCard>
        ) : (
          <>
            <GlassCard
              strong
              className="flex flex-col justify-between gap-4 border-indigo-200/80 p-5 sm:flex-row sm:items-center"
            >
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#4F46E5]">
                  Version {brief.version} · {brief.manuallyEdited ? "Manually edited" : "AI-generated draft"}
                </p>
                <h2 className="mt-1 text-xl font-bold text-[#0F172A] sm:text-2xl">{data.project?.name}</h2>
                <p className="mt-1 max-w-3xl text-[13px] text-[#64748B]">{objective}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <span
                  className={`rounded-full px-3 py-1.5 text-xs font-bold ${readiness?.status === "READY" ? "bg-emerald-50 text-emerald-700" : readiness?.status === "BLOCKED" ? "bg-rose-50 text-rose-700" : "bg-amber-50 text-amber-700"}`}
                >
                  {status}
                </span>
                <button
                  type="button"
                  data-tour-target="dev-snapshot-agreement-tab"
                  data-tour-corroborated={latestSnapshot ? "step-30" : undefined}
                  onClick={() => setActiveTab("snapshot")}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[linear-gradient(135deg,#2563EB_0%,#7047EB_100%)] px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:brightness-105"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>{latestSnapshot ? `Snapshot v${latestSnapshot.version}` : "Snapshot & Agreement"}</span>
                </button>
              </div>
            </GlassCard>

            {/* 7-Tab Brief Document Navigation */}
            <div data-tour-target="dev-brief-tabs" className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-white/95 bg-white/75 p-2 shadow-2xs backdrop-blur-md">
              {(
                [
                  ["overview", "Overview"],
                  ["scope", "Scope"],
                  ["requirements", `Requirements (${requirements.length})`],
                  ["technical-plan", "Technical Plan"],
                  ["delivery", "Delivery & Acceptance"],
                  ["evidence", `Evidence (${(data.project?.messages ?? []).length})`],
                  ["snapshot", "Snapshot & Agreement"],
                ] as const
              ).map(([tabId, labelText]) => {
                const active = activeTab === tabId;
                return (
                  <button
                    key={tabId}
                    type="button"
                    onClick={() => setActiveTab(tabId)}
                    className={`cursor-pointer rounded-xl px-3 py-1.5 text-[12.5px] font-semibold transition ${
                      active
                        ? "bg-[linear-gradient(135deg,#2563EB_0%,#7047EB_100%)] text-white shadow-2xs"
                        : "text-[#64748B] hover:bg-white hover:text-[#0F172A]"
                    }`}
                  >
                    {labelText}
                  </button>
                );
              })}
            </div>

            {activeTab === "overview" ? (
              <div className="grid items-start gap-4 md:grid-cols-2">
                <BriefSection title="Project Objective & Recorded Facts">
                  <p className="text-sm leading-relaxed text-[#334155]">{objective}</p>
                  <div className="mt-4 grid grid-cols-2 gap-3">
                    <Fact label="Readiness" value={status} />
                    <Fact
                      label="Requirements"
                      value={`${grouped.CONFIRMED.length} confirmed / ${requirements.length} total`}
                    />
                    {recordedFacts.budget ? <Fact label="Recorded Budget" value={recordedFacts.budget} /> : null}
                    {recordedFacts.timeline ? <Fact label="Recorded Timeline" value={recordedFacts.timeline} /> : null}
                    {recordedFacts.branches ? <Fact label="Recorded Branches" value={recordedFacts.branches} /> : null}
                    {recordedFacts.users ? <Fact label="Expected Users" value={recordedFacts.users} /> : null}
                  </div>
                </BriefSection>
                <BriefSection title="Actionable Readiness Summary">
                  <div className="space-y-2.5">
                    {riskGroups.map((group) => {
                      const isExpanded = expandedRiskGroup === group.id;
                      return (
                        <div key={group.id} className="rounded-xl border border-white/90 bg-white/70 p-3">
                          <div className="flex items-center justify-between gap-2">
                            <div>
                              <p className="text-[13px] font-bold text-[#0F172A]">{group.title}</p>
                              <p className="text-[11.5px] text-[#64748B]">{group.summary}</p>
                            </div>
                            <span
                              className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                                group.count > 0 ? "bg-amber-50 text-amber-800" : "bg-emerald-50 text-emerald-700"
                              }`}
                            >
                              {group.count}
                            </span>
                          </div>
                          {group.count > 0 ? (
                            <div className="mt-2 flex items-center gap-3 text-[11.5px] font-semibold">
                              <button
                                type="button"
                                onClick={() => setExpandedRiskGroup(isExpanded ? null : group.id)}
                                className="cursor-pointer text-[#4F46E5] hover:underline"
                              >
                                {isExpanded ? "Hide Details" : `View Details (${group.count})`}
                              </button>
                              <Link href={group.href} className="text-[#2563EB] hover:underline">
                                Open Workspace →
                              </Link>
                            </div>
                          ) : null}
                          {isExpanded && group.items.length > 0 ? (
                            <ul className="mt-2 max-h-40 space-y-1 overflow-y-auto border-t border-slate-100 pt-2 text-[12px] text-[#334155]">
                              {group.items.map((item, idx) => (
                                <li key={`${group.id}-${idx}`} className="flex gap-2">
                                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#4F46E5]" />
                                  <span>{item}</span>
                                </li>
                              ))}
                            </ul>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                </BriefSection>
              </div>
            ) : null}

            {activeTab === "scope" ? (
              <div className="grid gap-4 md:grid-cols-2">
                <BriefSection title="Scope Boundaries & Constraints">
                  <TwoColumn title="In scope" items={scope} />
                  <TwoColumn title="Explicit exclusions" items={recordedFacts.exclusions} />
                  <TwoColumn title="Future phase / deferred" items={recordedFacts.futureScope} />
                  <TwoColumn title="Constraints" items={constraints} />
                </BriefSection>
                <BriefSection title="Target Users & Audience">
                  <ItemList items={effectiveAudience} empty="The client audience is not recorded yet." />
                </BriefSection>
              </div>
            ) : null}

            {activeTab === "requirements" ? (
              <BriefSection title="Functional Requirements">
                <div className="grid gap-3 sm:grid-cols-2">
                  <RequirementGroup title="Confirmed" items={grouped.CONFIRMED} tone="emerald" />
                  <RequirementGroup title="Needs clarification" items={grouped.UNCLEAR} tone="amber" />
                  <RequirementGroup title="Missing" items={grouped.MISSING} tone="blue" />
                  <RequirementGroup title="AI suggested" items={grouped.SUGGESTED} tone="violet" />
                </div>
              </BriefSection>
            ) : null}

            {activeTab === "technical-plan" ? (
              <BriefSection title="Technical Plan Snapshot">
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <Fact
                    label="Frontend"
                    value={technicalPlan?.recommendations.frontend.recommendation ?? "No technical plan generated"}
                  />
                  <Fact
                    label="Backend"
                    value={technicalPlan?.recommendations.backend.recommendation ?? "Not recorded"}
                  />
                  <Fact
                    label="Database"
                    value={technicalPlan?.recommendations.database.recommendation ?? "Not recorded"}
                  />
                  <Fact
                    label="Architecture"
                    value={technicalPlan?.recommendations.architecture.recommendation ?? "Not recorded"}
                  />
                  <Fact
                    label="Integrations"
                    value={
                      technicalPlan?.recommendations.integrations.map((item) => item.name).join(", ") || "Not recorded"
                    }
                  />
                </div>
              </BriefSection>
            ) : null}

            {activeTab === "delivery" ? (
              <BriefSection title="Delivery & Acceptance">
                <div className="grid gap-3 sm:grid-cols-2">
                  <Fact
                    label="Deliverables"
                    value={deliverables.length ? deliverables.join(" · ") : "Not recorded"}
                  />
                  <Fact
                    label="Brief source"
                    value={brief.analysisRunId ? "Persisted analysis run" : "Project brief"}
                  />
                  <Fact
                    label="Last updated"
                    value={brief.updatedAt ? new Date(brief.updatedAt).toLocaleString() : "Not recorded"}
                  />
                  <Fact label="Readiness" value={status} />
                </div>
              </BriefSection>
            ) : null}

            {activeTab === "evidence" ? (
              <BriefSection title="Source Context & Evidence">
                <ItemList
                  items={(data.project?.messages ?? [])
                    .slice(-10)
                    .map((message) => `${message.channel}: ${message.content}`)}
                  empty="No source messages are recorded."
                />
              </BriefSection>
            ) : null}

            {activeTab === "snapshot" ? (
              <GlassCard className="border-indigo-200/80 p-5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-bold text-[#0F172A]">
                    <ShieldCheck className="h-5 w-5 text-[#4F46E5]" /> Snapshot &amp; Agreement
                  </div>
                  {latestSnapshot ? (
                    <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-bold text-[#4F46E5]">
                      v{latestSnapshot.version}
                    </span>
                  ) : null}
                </div>
                <p className="mt-2 text-xs text-[#64748B]">
                  {latestSnapshot
                    ? `Snapshot v${latestSnapshot.version} (${latestSnapshot.contentHash.slice(0, 12)}…) is shared. Creating a new snapshot after scope changes invalidates outdated approvals.`
                    : "Create an immutable brief snapshot to share this scope with your client for two-party agreement."}
                </p>

                {blockingChecks.length > 0 ? (
                  <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50/75 p-3">
                    <p className="flex items-center gap-1.5 text-xs font-bold text-rose-900">
                      <AlertTriangle className="h-3.5 w-3.5 text-rose-600" />
                      {blockingChecks.length} unresolved blocker{blockingChecks.length === 1 ? "" : "s"}
                    </p>
                    <ul className="mt-1.5 space-y-1.5 text-[11.5px] text-rose-800">
                      {blockingChecks.map((check) => (
                        <li key={check.code} className="flex flex-wrap items-baseline justify-between gap-2">
                          <span>
                            • <strong className="font-semibold text-rose-950">{check.label}:</strong> {check.details}
                          </span>
                          {check.requirementIds[0] && data.selectedProjectId ? (
                            <Link
                              href={`/dashboard/requirements?projectId=${encodeURIComponent(data.selectedProjectId)}&requirementId=${encodeURIComponent(check.requirementIds[0])}`}
                              className="shrink-0 font-bold text-[#4F46E5] hover:underline"
                            >
                              Inspect & Resolve →
                            </Link>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                    <div className="mt-2 flex flex-wrap gap-2 text-[11.5px] font-bold">
                      <Link
                        href={`/dashboard/requirements?projectId=${encodeURIComponent(data.selectedProjectId ?? "")}`}
                        className="text-[#4F46E5] hover:underline"
                      >
                        Review Requirements →
                      </Link>
                      <Link
                        href={`/dashboard/readiness?projectId=${encodeURIComponent(data.selectedProjectId ?? "")}`}
                        className="text-[#2563EB] hover:underline"
                      >
                        Open Readiness →
                      </Link>
                    </div>
                  </div>
                ) : null}

                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    data-tour-target="dev-snapshot-share-btn"
                    disabled={creatingSnapshot}
                    onClick={() => void handleCreateAndShareSnapshot()}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[linear-gradient(135deg,#2563EB_0%,#7047EB_100%)] px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:brightness-105 disabled:opacity-50"
                  >
                    {creatingSnapshot ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Send className="h-3.5 w-3.5" />
                    )}
                    <span>{latestSnapshot ? "Create & Share New Snapshot" : "Create & Share Snapshot"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (latestSnapshot && data.selectedProjectId) {
                        void downloadSnapshotBriefPdf({
                          projectId: data.selectedProjectId,
                          snapshotId: latestSnapshot.id,
                          snapshotVersion: latestSnapshot.version,
                          projectName: data.project?.name ?? "CLARIVO Project",
                        });
                      } else {
                        downloadWorkingDraftBriefPdf({
                          projectName: data.project?.name ?? "CLARIVO Project",
                          summary: objective,
                          objective,
                          targetUsers: effectiveAudience,
                          requirements: requirements.map((r) => ({
                            description: r.description,
                            classification: r.classification,
                            approvalStatus: r.approvalStatus,
                            version: r.version,
                          })),
                          includedScope: scope,
                          excludedScope: recordedFacts.exclusions,
                          futureScope: recordedFacts.futureScope,
                          deliverables,
                          budget: recordedFacts.budget,
                          timeline: recordedFacts.timeline,
                          constraints,
                          clientResponsibilities: list(content.clientResponsibilities),
                          developerResponsibilities: list(content.developerResponsibilities),
                          acceptanceCriteria: list(content.acceptanceCriteria),
                          agreementStatus: agreement?.status ?? "DRAFT",
                        });
                      }
                    }}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs font-semibold text-[#4F46E5] hover:bg-indigo-50"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{agreement?.status === "APPROVED" ? "Download Final Brief (PDF)" : "Download Brief (PDF)"}</span>
                  </button>
                  {isDemoDeveloper && data.selectedProjectId ? (
                    <button
                      type="button"
                      disabled={switchingClient}
                      onClick={() => void handleOpenDemoClientAgreement()}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs font-semibold text-[#5b21b6] hover:bg-indigo-50 disabled:opacity-50"
                    >
                      {switchingClient ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <ExternalLink className="h-3.5 w-3.5" />
                      )}
                      <span>Open Demo Client Agreement</span>
                    </button>
                  ) : null}
                </div>

                {latestSnapshot && agreement ? (
                  <div className="mt-4 space-y-2.5 border-t border-indigo-100/80 pt-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#64748B]">Agreement status</span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 font-bold text-[#0F172A]">
                        <Layers className="h-3 w-3 text-[#4F46E5]" />
                        {agreement.status}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-[11.5px]">
                      <div className="rounded-lg bg-white/80 p-2">
                        <p className="text-[#64748B]">Developer</p>
                        <p className="font-bold text-[#0F172A]">{latestDeveloperDecision?.decision ?? "PENDING"}</p>
                      </div>
                      <div className="rounded-lg bg-white/80 p-2">
                        <p className="text-[#64748B]">Client</p>
                        <p className="font-bold text-[#0F172A]">{latestClientDecision?.decision ?? "PENDING"}</p>
                      </div>
                    </div>
                    <div className="space-y-2 pt-1">
                      <input
                        type="text"
                        value={rejectionReason}
                        onChange={(e) => setRejectionReason(e.target.value)}
                        placeholder="Reason (required if requesting changes)..."
                        className="w-full rounded-lg border border-indigo-100 bg-white/90 px-2.5 py-1.5 text-xs text-[#0F172A] focus:border-[#4F46E5] focus:outline-none"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={submittingApproval || readiness?.status === "BLOCKED"}
                          title={
                            readiness?.status === "BLOCKED"
                              ? "Resolve blocking readiness issues before approving."
                              : undefined
                          }
                          onClick={() => void handleDeveloperDecision("APPROVED")}
                          className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Approve Snapshot</span>
                        </button>
                        <button
                          type="button"
                          disabled={submittingApproval}
                          onClick={() => void handleDeveloperDecision("REJECTED")}
                          className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          <span>Request Changes</span>
                        </button>
                      </div>
                      {readiness?.status === "BLOCKED" ? (
                        <p className="text-[11.5px] font-medium text-rose-700">
                          Approve Snapshot is disabled until the {blockingChecks.length} blocking readiness item
                          {blockingChecks.length === 1 ? "" : "s"} above {blockingChecks.length === 1 ? "is" : "are"} resolved.
                        </p>
                      ) : agreement.status === "APPROVED" ? (
                        <p className="text-[11.5px] font-medium text-emerald-700">
                          Both parties have approved Snapshot v{latestSnapshot.version}.
                        </p>
                      ) : !agreement.clientUserId ? (
                        <p className="text-[11.5px] font-medium text-amber-800">
                          No registered client account is linked to this agreement yet. Once the client links an account,
                          you can republish a snapshot if needed for client sign-off.
                        </p>
                      ) : null}
                    </div>
                  </div>
                ) : null}

                {actionError ? (
                  <p className="mt-2.5 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs text-rose-800">
                    {actionError}
                  </p>
                ) : null}
                {actionSuccess ? (
                  <p className="mt-2.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs text-emerald-800">
                    {actionSuccess}
                  </p>
                ) : null}
              </GlassCard>
            ) : null}
          </>
        )}
      </div>
    </DeveloperProjectShell>
  );
}

function BriefSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <GlassCard className="p-5 sm:p-6">
      <h2 className="text-lg font-bold text-[#10152E]">{title}</h2>
      <div className="mt-4">{children}</div>
    </GlassCard>
  );
}
function ItemList({ items, empty }: { items: string[]; empty: string }) {
  return items.length ? (
    <ul className="space-y-2">
      {items.map((item, index) => (
        <li key={`${item}-${index}`} className="flex gap-2 text-sm leading-relaxed text-[#34405f]">
          <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#7047EB]" />
          {item}
        </li>
      ))}
    </ul>
  ) : (
    <p className="text-sm text-[#526080]">{empty}</p>
  );
}
function TwoColumn({ title, items }: { title: string; items: string[] }) {
  return (
    <div className="mb-4 last:mb-0">
      <p className="mb-2 text-xs font-bold uppercase tracking-[0.12em] text-[#7047EB]">{title}</p>
      <ItemList items={items} empty="Not recorded yet." />
    </div>
  );
}
function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-white/90 bg-white/55 p-3">
      <p className="text-xs font-semibold text-[#526080]">{label}</p>
      <p className="mt-1 text-sm font-semibold leading-relaxed text-[#10152E]">{value}</p>
    </div>
  );
}
function RequirementGroup({ title, items, tone }: { title: string; items: ProjectRequirementItem[]; tone: string }) {
  const toneClass =
    {
      emerald: "bg-emerald-50 text-emerald-700",
      amber: "bg-amber-50 text-amber-700",
      blue: "bg-blue-50 text-blue-700",
      violet: "bg-violet-50 text-violet-700",
    }[tone] ?? "bg-slate-50 text-slate-700";

  return (
    <div className="rounded-xl border border-white/90 bg-white/55 p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-bold text-[#10152E]">{title}</p>
        <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${toneClass}`}>{items.length}</span>
      </div>
      {items.length ? (
        <ul className="mt-2 space-y-1.5">
          {items.slice(0, 8).map((item) => (
            <li key={item.id} className="text-xs leading-relaxed text-[#34405f]">
              {item.description}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-xs text-[#526080]">None recorded.</p>
      )}
    </div>
  );
}
