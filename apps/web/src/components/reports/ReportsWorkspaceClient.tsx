"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
  Clock3,
  FileText,
  Inbox,
  Loader2,
  MessageSquare,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  X,
} from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { PageGuidance, PageGuidanceTrigger } from "@/components/shared/PageGuidance";
import { GlassCard, GradientButton } from "@/components/dashboard/glass-primitives";
import { clarivoApi, type AuthUser, type ExecutionPlanView, type ProjectSourceMessage, type ProjectSummary } from "@/lib/api/endpoints";
import { HandoverExportPanel } from "@/components/execution-plan/HandoverExportPanel";
import { ClarivoApiError } from "@/lib/api/errors";
import {
  projectPortalApi,
  type ProjectReportResponse,
  type ReportContent,
  type ReportRequirement,
} from "@/lib/api/portal-endpoints";
import {
  getStoredDeveloperProjectId,
  setStoredDeveloperProjectId,
} from "@/lib/developer/selected-project";

type LoadedProject = { report: ProjectReportResponse; messages: ProjectSourceMessage[] };
type ReportTab = "overview" | "evidence" | "requirements" | "history";

function idempotencyKey() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-report-retry`;
}

function dateLabel(value?: string | null) {
  if (!value) return "Not available";
  return new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

function statusLabel(status: string) {
  return status.replaceAll("_", " ").toLowerCase().replace(/(^| )\w/g, (part) => part.toUpperCase());
}

function friendlyError(error: unknown) {
  if (error instanceof ClarivoApiError) return error.message;
  return "We could not load this report. Please try again.";
}

function requirementList(content: ReportContent) {
  const groups = [content.confirmedRequirements, content.unclearRequirements, content.suggestedRequirements];
  const seen = new Set<string>();
  return groups.flatMap((group) =>
    (group ?? []).filter((item) => {
      if (seen.has(item.requirementId)) return false;
      seen.add(item.requirementId);
      return true;
    }),
  );
}

function RequirementRow({ item, onEvidence }: { item: ReportRequirement; onEvidence: (id: string) => void }) {
  const hasEvidence = item.evidence.length > 0;
  return (
    <div className="border-b border-[#D9E0F5] py-3 last:border-b-0">
      <div className="flex items-start gap-3">
        {item.classification === "CONFIRMED" ? (
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
        ) : (
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
        )}
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-semibold text-[#12172F]">{item.description}</p>
          <p className="mt-1 text-[11px] text-[#66708F]">
            {statusLabel(item.classification)} · {statusLabel(item.approvalStatus)} · version {item.version}
          </p>
          {item.unresolvedDecisions.length > 0 ? (
            <p className="mt-2 text-[12px] text-amber-800">Open decision: {item.unresolvedDecisions.join("; ")}</p>
          ) : null}
          {hasEvidence ? (
            <button
              className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-[#4F46E5] hover:underline"
              onClick={() => onEvidence(item.evidence.at(0)?.sourceMessageId ?? "")}
            >
              <MessageSquare className="h-3.5 w-3.5" /> View source evidence ({item.evidence.length})
            </button>
          ) : (
            <p className="mt-2 text-[11px] text-[#8A93AD]">No source evidence attached to this report item.</p>
          )}
        </div>
      </div>
    </div>
  );
}

export function ReportsWorkspaceClient() {
  const router = useRouter();
  const [guidanceOpen, setGuidanceOpen] = useState(false);
  const searchParams = useSearchParams();
  const requestedProjectId = searchParams.get("projectId");
  const [user, setUser] = useState<AuthUser | null>(null);
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState(requestedProjectId ?? "");
  const [loaded, setLoaded] = useState<Record<string, LoadedProject>>({});
  const [tab, setTab] = useState<ReportTab>("overview");
  const [selectedMessageId, setSelectedMessageId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [executionPlan, setExecutionPlan] = useState<ExecutionPlanView | null>(null);

  useEffect(() => {
    if (!selectedProjectId) {
      setExecutionPlan(null);
      return;
    }
    let alive = true;
    void clarivoApi.executionPlan
      .latest(selectedProjectId)
      .then((res) => {
        if (alive) setExecutionPlan(res.plan);
      })
      .catch(() => {
        if (alive) setExecutionPlan(null);
      });
    return () => {
      alive = false;
    };
  }, [selectedProjectId]);

  const loadProjects = useCallback(async (signal?: AbortSignal) => {
    const { projects: nextProjects } = await clarivoApi.projects.list(signal);
    setProjects(nextProjects);
    const storedId = getStoredDeveloperProjectId();
    const nextSelected =
      requestedProjectId && nextProjects.some((project) => project.id === requestedProjectId)
        ? requestedProjectId
        : storedId && nextProjects.some((project) => project.id === storedId)
          ? storedId
          : (nextProjects[0]?.id ?? "");
    setSelectedProjectId(nextSelected);
    if (nextSelected) setStoredDeveloperProjectId(nextSelected);
    if (!nextSelected) return;

    const entries = await Promise.all(
      nextProjects.map(async (project) => {
        try {
          const [report, detail] = await Promise.all([
            projectPortalApi.report(project.id, signal),
            clarivoApi.projects.get(project.id, signal),
          ]);
          return [project.id, { report, messages: detail.project.messages ?? [] }] as const;
        } catch {
          return null;
        }
      }),
    );
    setLoaded(Object.fromEntries(entries.filter((entry): entry is readonly [string, LoadedProject] => entry !== null)));
  }, [requestedProjectId]);

  const refresh = useCallback(async (initial = false) => {
    if (initial) setLoading(true);
    else setRefreshing(true);
    setError(null);
    const controller = new AbortController();
    try {
      const auth = await clarivoApi.auth.me(controller.signal);
      setUser(auth.user);
      await loadProjects(controller.signal);
    } catch (cause) {
      setError(friendlyError(cause));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
    return () => controller.abort();
  }, [loadProjects]);

  useEffect(() => {
    void refresh(true);
  }, [refresh]);

  const active = selectedProjectId ? loaded[selectedProjectId] : undefined;
  const content = active?.report.brief?.content ?? {};
  const requirements = useMemo(() => requirementList(content), [content]);
  const selectedMessage = active?.messages.find((message) => message.id === selectedMessageId);
  const confirmed = content.confirmedRequirements ?? [];
  const suggestions = content.suggestedRequirements ?? [];
  const openDecisions = [...(content.missingDecisions ?? []), ...(content.clarifications ?? []).filter((item) => item.status !== "RESOLVED").map((item) => item.question)];

  const selectProject = (projectId: string) => {
    setSelectedProjectId(projectId);
    setStoredDeveloperProjectId(projectId);
    router.replace(`/dashboard/reports?projectId=${encodeURIComponent(projectId)}`);
    setTab("overview");
    setSelectedMessageId(null);
  };

  const handleRetry = async () => {
    if (!active?.report.job) return;
    setRetrying(true);
    setError(null);
    try {
      await projectPortalApi.retryReport(selectedProjectId, active.report.job.id, idempotencyKey());
      await refresh();
    } catch (cause) {
      setError(friendlyError(cause));
    } finally {
      setRetrying(false);
    }
  };

  const handleNav = (id: Parameters<NonNullable<React.ComponentProps<typeof DashboardShell>["onSelectNav"]>>[0]) => {
    const routes: Record<string, string> = {
      overview: "/dashboard", discovery: "/dashboard/discovery", blueprint: "/dashboard/blueprint",
      analyst: "/dashboard/ai-analyst", interviews: "/dashboard/interviews", telegram: "/dashboard/telegram",
      requirements: "/dashboard/requirements", readiness: "/dashboard/readiness", brief: "/dashboard/brief",
      history: "/dashboard/version-history", reports: "/dashboard/reports", settings: "/dashboard/settings",
    };
    const base = routes[id] ?? "/dashboard";
    router.push(selectedProjectId && id !== "overview" ? `${base}?projectId=${encodeURIComponent(selectedProjectId)}` : base);
  };

  const contentBody = loading ? (
    <GlassCard className="flex min-h-[460px] items-center justify-center p-8"><Loader2 className="h-7 w-7 animate-spin text-[#4F46E5]" /></GlassCard>
  ) : error ? (
    <GlassCard className="flex min-h-[460px] flex-col items-center justify-center gap-3 p-8 text-center">
      <AlertCircle className="h-8 w-8 text-rose-500" /><p className="max-w-md text-sm text-[#4A5578]">{error}</p>
      <button onClick={() => void refresh()} className="font-semibold text-[#4F46E5] hover:underline">Try again</button>
    </GlassCard>
  ) : projects.length === 0 ? (
    <GlassCard className="flex min-h-[460px] flex-col items-center justify-center gap-3 p-8 text-center">
      <Inbox className="h-10 w-10 text-[#7C83A6]" /><h2 className="text-lg font-bold">No project reports yet</h2><p className="max-w-md text-sm text-[#66708F]">Reports appear here after a client conversation is analysed. Start with a project from the workspace.</p>
      <GradientButton onClick={() => router.push("/dashboard")}>Open workspace</GradientButton>
    </GlassCard>
  ) : !active ? (
    <GlassCard className="flex min-h-[460px] items-center justify-center p-8"><Loader2 className="h-7 w-7 animate-spin text-[#4F46E5]" /></GlassCard>
  ) : (
    <div className="grid gap-5 xl:grid-cols-[250px_minmax(0,1fr)]">
      <GlassCard className="p-3">
        <div className="flex items-center justify-between px-2 pb-3"><h2 className="text-sm font-bold">Project reports</h2><button aria-label="Refresh reports" onClick={() => void refresh()} className="rounded-lg p-2 text-[#59658B] hover:bg-white/70"><RefreshCw className={refreshing ? "h-4 w-4 animate-spin" : "h-4 w-4"} /></button></div>
        <div className="space-y-2">
          {projects.map((project) => {
            const report = loaded[project.id]?.report;
            const activeProject = project.id === selectedProjectId;
            return <button key={project.id} onClick={() => selectProject(project.id)} className={`w-full rounded-xl border p-3 text-left transition ${activeProject ? "border-[#8B5CF6] bg-[#F0EBFF]" : "border-white/75 bg-white/45 hover:bg-white/70"}`}>
              <div className="flex items-start justify-between gap-2"><span className="line-clamp-2 text-[13px] font-semibold">{project.name}</span><ChevronRight className="h-4 w-4 shrink-0 text-[#7C83A6]" /></div>
              <p className="mt-2 flex items-center gap-1 text-[11px] text-[#697495]"><span className={`h-2 w-2 rounded-full ${report?.status === "SUCCEEDED" ? "bg-emerald-500" : report?.status === "FAILED" ? "bg-rose-500" : "bg-amber-400"}`} />{report ? statusLabel(report.status) : "Unavailable"}</p>
            </button>;
          })}
        </div>
      </GlassCard>

      <div className="min-w-0 space-y-5">
        <GlassCard strong className="p-5 md:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4"><div><div className="flex items-center gap-2 text-xs font-semibold text-[#66708F]"><FileText className="h-4 w-4 text-[#4F46E5]" /> AI report</div><h1 className="mt-2 text-2xl font-extrabold tracking-tight text-[#10152E]">{content.projectTitle ?? active.report.project?.name ?? "Project report"}</h1><p className="mt-1 text-sm text-[#59658B]">Generated from the project’s stored client conversations and evidence.</p></div><div className="flex items-center gap-2 rounded-full bg-white/70 px-3 py-1.5 text-xs font-semibold text-[#4F46E5]"><span className="h-2 w-2 rounded-full bg-emerald-500" />{statusLabel(active.report.status)}</div></div>
          <div className="mt-5 flex flex-wrap gap-2 border-b border-[#DCE2F3] pb-3">{(["overview", "evidence", "requirements", "history"] as ReportTab[]).map((item) => <button key={item} onClick={() => setTab(item)} className={`rounded-lg px-3 py-2 text-xs font-semibold ${tab === item ? "bg-[#E9E5FF] text-[#4F46E5]" : "text-[#697495] hover:bg-white/70"}`}>{statusLabel(item)}</button>)}</div>
          {active.report.status !== "SUCCEEDED" ? <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50/70 p-4"><div className="flex items-start gap-3"><Clock3 className="mt-0.5 h-5 w-5 text-amber-600" /><div className="flex-1"><p className="font-semibold text-amber-950">Report {statusLabel(active.report.status).toLowerCase()}</p><p className="mt-1 text-sm text-amber-900/80">The report will appear after the worker finishes processing this project. No requirements are shown until they are persisted in the report.</p>{active.report.job?.errorCode ? <p className="mt-2 text-xs text-amber-900/70">Processing code: {active.report.job.errorCode}</p> : null}</div>{active.report.job && active.report.status !== "RUNNING" && active.report.status !== "PENDING" ? <button onClick={() => void handleRetry()} disabled={retrying} className="inline-flex items-center gap-1 rounded-lg border border-amber-300 px-3 py-2 text-xs font-semibold text-amber-950 disabled:opacity-50"><RotateCcw className={retrying ? "h-3.5 w-3.5 animate-spin" : "h-3.5 w-3.5"} /> Retry</button> : null}</div></div> : tab === "overview" ? <>
            <div className="mt-5 rounded-xl bg-white/55 p-4"><p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#707A9C]">Project objective</p><p className="mt-2 text-lg font-semibold text-[#171C38]">{content.projectSummary ?? (content as { objective?: string | null }).objective ?? "No objective was persisted in this report."}</p></div>
            <div className="mt-5 grid items-start gap-5 lg:grid-cols-2"><section className="rounded-xl border border-emerald-100 bg-emerald-50/35 p-4"><div className="flex items-center gap-2"><CheckCircle2 className="h-5 w-5 text-emerald-600" /><h2 className="font-bold">Confirmed requirements ({confirmed.length})</h2></div>{confirmed.length ? confirmed.slice(0, 8).map((item) => <RequirementRow key={item.requirementId} item={item} onEvidence={(id) => { setSelectedMessageId(id); setTab("evidence"); }} />) : <p className="mt-4 text-sm text-[#66708F]">No confirmed requirements are persisted in this report.</p>}</section><section className="rounded-xl border border-amber-100 bg-amber-50/35 p-4"><div className="flex items-center gap-2"><ShieldAlert className="h-5 w-5 text-amber-600" /><h2 className="font-bold">Pending decisions ({openDecisions.length})</h2></div>{openDecisions.length ? <ul className="mt-3 space-y-2 text-sm text-amber-950">{openDecisions.map((item, index) => <li key={`${item}-${index}`} className="flex gap-2"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />{item}</li>)}</ul> : <p className="mt-4 text-sm text-[#66708F]">No unresolved decisions were persisted in this report.</p>}</section></div>
            <div className="mt-5 grid gap-3 sm:grid-cols-3"><div className="rounded-xl bg-white/60 p-4"><p className="text-xs text-[#707A9C]">AI suggestions</p><p className="mt-1 text-xl font-bold">{suggestions.length}</p></div><div className="rounded-xl bg-white/60 p-4"><p className="text-xs text-[#707A9C]">Open clarifications</p><p className="mt-1 text-xl font-bold">{(content.clarifications ?? []).filter((item) => item.status !== "RESOLVED").length}</p></div><div className="rounded-xl bg-white/60 p-4"><p className="text-xs text-[#707A9C]">Updated</p><p className="mt-1 text-sm font-semibold">{dateLabel(active.report.brief?.updatedAt ?? active.report.job?.updatedAt)}</p></div></div>
          </> : tab === "requirements" ? <div className="mt-5">{requirements.length ? requirements.map((item) => <RequirementRow key={item.requirementId} item={item} onEvidence={(id) => { setSelectedMessageId(id); setTab("evidence"); }} />) : <p className="rounded-xl bg-white/55 p-5 text-sm text-[#66708F]">This report contains no persisted requirements yet.</p>}</div> : tab === "evidence" ? <div className="mt-5 space-y-3">{active.messages.length ? active.messages.map((message) => <button key={message.id} onClick={() => setSelectedMessageId(message.id)} className={`w-full rounded-xl border p-4 text-left ${selectedMessageId === message.id ? "border-[#8B5CF6] bg-[#F0EBFF]" : "border-[#DCE2F3] bg-white/55 hover:bg-white/75"}`}><div className="flex items-center justify-between gap-3 text-xs text-[#707A9C]"><span className="font-semibold">{statusLabel(message.channel)}</span><span>{dateLabel(message.createdAt)}</span></div><p className="mt-2 text-sm text-[#202744]">{message.content}</p></button>) : <p className="rounded-xl bg-white/55 p-5 text-sm text-[#66708F]">No original source messages are available to display.</p>}</div> : <div className="mt-5 rounded-xl bg-white/55 p-5 text-sm text-[#66708F]">Report version {active.report.brief?.version ?? "not available"}. Generated by {content.generatedBy ?? "the backend"}. Historical report versions are available through the Version History workspace.</div>}
        </GlassCard>

        <div className="flex flex-wrap items-center gap-2"><button onClick={() => router.push(`/dashboard/requirements?projectId=${encodeURIComponent(selectedProjectId)}`)} className="inline-flex items-center gap-2 rounded-lg border border-white/90 bg-white/65 px-3 py-2 text-xs font-semibold text-[#4F46E5]">Review requirements <ChevronRight className="h-3.5 w-3.5" /></button><button onClick={() => router.push(`/dashboard/readiness?projectId=${encodeURIComponent(selectedProjectId)}`)} className="inline-flex items-center gap-2 rounded-lg border border-white/90 bg-white/65 px-3 py-2 text-xs font-semibold text-[#4F46E5]">Open readiness <ChevronRight className="h-3.5 w-3.5" /></button><button onClick={() => router.push(`/dashboard/brief?projectId=${encodeURIComponent(selectedProjectId)}`)} className="inline-flex items-center gap-2 rounded-lg border border-white/90 bg-white/65 px-3 py-2 text-xs font-semibold text-[#4F46E5]">Open project brief <ChevronRight className="h-3.5 w-3.5" /></button></div>
      </div>
    </div>
  );

  return <DashboardShell activeNav="reports" selectedProjectId={selectedProjectId || null} onSelectNav={handleNav} searchQuery="" onSearchChange={() => undefined} onNewProject={() => router.push("/dashboard?newProject=1")} user={user} isDemoWorkspace={Boolean(user?.email.endsWith("@demo.clarivo.invalid"))} showAnalystPanel={false} onLogout={async () => { await clarivoApi.auth.logout(); router.push("/login"); }}>
    <div data-tour-target="dev-reports-panel" className="space-y-4"><div className="flex flex-wrap items-start justify-between gap-4"><div><button onClick={() => router.push("/dashboard")} className="mb-2 inline-flex items-center gap-1 text-xs font-semibold text-[#66708F] hover:text-[#4F46E5]"><ArrowLeft className="h-3.5 w-3.5" /> Workspace</button><div className="flex items-center gap-3"><div className="rounded-2xl bg-[#EAE7FF] p-3 text-[#4F46E5]"><Sparkles className="h-6 w-6" /></div><div><h1 className="text-2xl font-extrabold tracking-tight text-[#10152E]">AI Reports</h1><p className="mt-0.5 text-sm text-[#59658B]">Draft AI analysis snapshots generated from client conversations (distinct from your approved Brief Snapshot).</p></div></div></div><div className="flex flex-wrap items-center gap-2"><PageGuidanceTrigger open={guidanceOpen} onToggle={() => setGuidanceOpen((prev) => !prev)} />{projects.length ? <select aria-label="Select project" value={selectedProjectId} onChange={(event) => selectProject(event.target.value)} className="rounded-xl border border-white/90 bg-white/75 px-4 py-2.5 text-sm font-semibold text-[#202744] shadow-sm"><option value="">Select a project</option>{projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select> : null}</div></div><PageGuidance controlledOpen={guidanceOpen} onControlledToggle={() => setGuidanceOpen((prev) => !prev)} hideTrigger pageTitle="AI Reports & Handover" purpose="Inspect generated AI analysis reports, open clarification gaps, and download development-ready handover documents." connectionHeading="How it connects to the project" connectionDetail="Reports summarize AI discovery runs, while the Handover Export panel reflects your approved Execution Plan." nextStep={selectedProjectId ? "Review any open gaps in Requirements or generate/approve your Execution Plan for final handover export." : "Select a project to inspect its AI reports and handover exports."} primaryAction={selectedProjectId ? { href: `/dashboard/execution-plan?projectId=${encodeURIComponent(selectedProjectId)}`, label: "Open Execution Plan" } : { href: "/dashboard", label: "Go to Overview" }} />{contentBody}{selectedProjectId ? <HandoverExportPanel projectId={selectedProjectId} plan={executionPlan} /> : null}</div>
    {selectedMessage ? <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#11152e]/20 p-4 md:items-center"><div className="w-full max-w-2xl rounded-2xl border border-white bg-[#F8FAFF] p-5 shadow-2xl"><div className="flex items-start justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#707A9C]">Original client evidence</p><p className="mt-1 text-xs text-[#707A9C]">{statusLabel(selectedMessage.channel)} · {dateLabel(selectedMessage.createdAt)}</p></div><button aria-label="Close evidence" onClick={() => setSelectedMessageId(null)} className="rounded-lg p-2 text-[#66708F] hover:bg-white"><X className="h-5 w-5" /></button></div><blockquote className="mt-5 rounded-xl bg-[#EEEAFE] p-5 text-base leading-7 text-[#202744]">“{selectedMessage.content}”</blockquote></div></div> : null}
  </DashboardShell>;
}
