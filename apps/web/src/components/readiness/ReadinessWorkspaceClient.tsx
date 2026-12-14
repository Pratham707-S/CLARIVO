"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  FileCheck2,
  Loader2,
  LogIn,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  XCircle,
} from "lucide-react";
import { DEMO_SESSION_STORAGE_KEY } from "@/components/onboarding/DemoAccess";
import { PageGuidance, PageGuidanceTrigger } from "@/components/shared/PageGuidance";
import { useDemoGuidanceContext } from "@/lib/demo/use-demo-guidance";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { DASHBOARD_NAV_ITEMS, type DashboardNavId } from "@/components/dashboard/DashboardSidebar";
import { GlassCard, GradientButton } from "@/components/dashboard/glass-primitives";
import {
  clarivoApi,
  type AuthUser,
  type ProjectIntelligence,
  type ProjectReadiness,
  type ProjectRequirementItem,
  type ProjectSummary,
} from "@/lib/api/endpoints";
import { ClarivoApiError } from "@/lib/api/errors";
import {
  getStoredDeveloperProjectId,
  setStoredDeveloperProjectId,
} from "@/lib/developer/selected-project";

function statusMeta(status: ProjectReadiness["status"]) {
  if (status === "READY") {
    return {
      title: "Ready to Build",
      description: "All required readiness checks passed with no critical blockers.",
      icon: CheckCircle2,
      tone: "border-emerald-200/80 bg-emerald-50/75 text-emerald-900",
      ringColor: "#059669",
    };
  }
  if (status === "BLOCKED") {
    return {
      title: "Blocked",
      description: "One or more critical blockers must be resolved before build kickoff.",
      icon: XCircle,
      tone: "border-rose-200/80 bg-rose-50/75 text-rose-900",
      ringColor: "#DC2626",
    };
  }
  return {
    title: "Needs Clarification",
    description: "No critical blocker, but open review items remain before sign-off.",
    icon: AlertTriangle,
    tone: "border-amber-200/80 bg-amber-50/75 text-amber-900",
    ringColor: "#D97706",
  };
}

export function ReadinessWorkspaceClient() {
  const router = useRouter();
  const [guidanceOpen, setGuidanceOpen] = useState(false);
  const demoCtx = useDemoGuidanceContext();
  const searchParams = useSearchParams();
  const queryProjectId = searchParams.get("projectId");
  const [authChecked, setAuthChecked] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(queryProjectId);
  const [projectName, setProjectName] = useState("");
  const [requirements, setRequirements] = useState<ProjectRequirementItem[]>([]);
  const [readiness, setReadiness] = useState<ProjectReadiness | null>(null);
  const [intelligence, setIntelligence] = useState<ProjectIntelligence | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadProject = useCallback(async (projectId: string, background = false) => {
    if (background) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const [detail, readinessResult, requirementsResult, intelligenceResult] = await Promise.all([
        clarivoApi.projects.get(projectId),
        clarivoApi.projects.readiness(projectId),
        clarivoApi.projects.requirements(projectId),
        clarivoApi.intelligence.get(projectId).catch(() => null),
      ]);
      setProjectName(detail.project.name);
      setReadiness(readinessResult.readiness);
      setRequirements(requirementsResult.requirements);
      setIntelligence(intelligenceResult);
    } catch (err) {
      setError(err instanceof ClarivoApiError || err instanceof Error ? err.message : "Unable to load readiness.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const me = await clarivoApi.auth.me(controller.signal);
        const result = await clarivoApi.projects.list(controller.signal);
        if (controller.signal.aborted) return;
        setUser(me.user);
        setProjects(result.projects);
        const storedId = getStoredDeveloperProjectId();
        setSelectedProjectId((current) => {
          if (current && result.projects.some((project) => project.id === current)) return current;
          if (queryProjectId && result.projects.some((project) => project.id === queryProjectId)) {
            return queryProjectId;
          }
          if (storedId && result.projects.some((project) => project.id === storedId)) return storedId;
          return result.projects[0]?.id ?? null;
        });
      } catch {
        if (!controller.signal.aborted) setUser(null);
      } finally {
        if (!controller.signal.aborted) setAuthChecked(true);
      }
    })();
    return () => controller.abort();
  }, [queryProjectId]);

  useEffect(() => {
    if (!selectedProjectId) {
      setLoading(false);
      return;
    }
    setStoredDeveloperProjectId(selectedProjectId);
    void loadProject(selectedProjectId);
    const timer = window.setInterval(() => void loadProject(selectedProjectId, true), 15000);
    return () => window.clearInterval(timer);
  }, [loadProject, selectedProjectId]);

  const blockers = useMemo(
    () => readiness?.checks.filter((check) => !check.passed && check.blocking) ?? [],
    [readiness],
  );
  const recommendations = readiness?.recommendedActions ?? [];
  const failedChecks = readiness?.checks.filter((check) => !check.passed) ?? [];
  const requirementById = useMemo(
    () => new Map(requirements.map((requirement) => [requirement.id, requirement])),
    [requirements],
  );

  function navigate(id: DashboardNavId) {
    if (id === "readiness") return;
    const item = DASHBOARD_NAV_ITEMS.find((nav) => nav.id === id);
    if (item) {
      router.push(
        selectedProjectId && id !== "overview" ? `${item.href}?projectId=${encodeURIComponent(selectedProjectId)}` : item.href,
      );
    }
  }

  async function logout() {
    try {
      await clarivoApi.auth.logout();
    } finally {
      window.sessionStorage.removeItem(DEMO_SESSION_STORAGE_KEY);
      router.push("/login");
    }
  }

  if (!authChecked) return <LoadingScreen text="Loading Project Readiness..." />;
  if (!user) return <AuthScreen />;
  const isDemoWorkspace = user.email.endsWith("@demo.clarivo.invalid");

  return (
    <DashboardShell
      activeNav="readiness"
      selectedProjectId={selectedProjectId}
      onSelectNav={navigate}
      searchQuery=""
      onSearchChange={() => undefined}
      onNewProject={() => router.push("/dashboard?newProject=1")}
      user={user}
      isDemoWorkspace={isDemoWorkspace}
      showAnalystPanel={false}
      onLogout={() => void logout()}
    >
      <div className="space-y-4">
        <GlassCard strong className="flex flex-col justify-between gap-4 px-5 py-4 sm:flex-row sm:items-center sm:px-6">
          <div className="flex items-start gap-3 sm:items-center">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/95 bg-indigo-50/90 text-[#4F46E5] shadow-2xs">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <div>
              <h1 className="font-display text-xl font-bold tracking-[-0.02em] text-[#0F172A] sm:text-2xl">
                Readiness Command Center
              </h1>
              <p className="text-[12.5px] text-[#64748B] sm:text-[13px]">
                Verify requirements, clarifications, and approvals before generating your brief snapshot.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <PageGuidanceTrigger open={guidanceOpen} onToggle={() => setGuidanceOpen((prev) => !prev)} />
            <select
              aria-label="Select project"
              value={selectedProjectId ?? ""}
              disabled={projects.length === 0}
              onChange={(event) => {
                const next = event.target.value || null;
                setSelectedProjectId(next);
                if (next) setStoredDeveloperProjectId(next);
                router.replace(`/dashboard/readiness?projectId=${encodeURIComponent(event.target.value)}`);
              }}
              className="h-9 max-w-[220px] rounded-xl border border-white/90 bg-white/80 px-3 text-[13px] font-semibold text-[#0F172A] outline-none disabled:cursor-not-allowed disabled:opacity-70"
            >
              {projects.length === 0 ? (
                <option value="">No projects yet</option>
              ) : (
                projects.map((project) => (
                  <option key={project.id} value={project.id}>
                    {project.name}
                  </option>
                ))
              )}
            </select>
            <button
              type="button"
              onClick={() => selectedProjectId && void loadProject(selectedProjectId, true)}
              disabled={!selectedProjectId || refreshing}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/90 bg-white/80 px-3 text-[12.5px] font-semibold text-[#0F172A] disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} /> Refresh
            </button>
          </div>
        </GlassCard>

        <PageGuidance
          controlledOpen={guidanceOpen}
          onControlledToggle={() => setGuidanceOpen((prev) => !prev)}
          hideTrigger
          pageTitle="Project Readiness & Agreement"
          purpose="Check requirement approvals, open contradictions, and readiness blockers before publishing and approving an immutable agreement snapshot."
          connectionHeading="What reaches your client"
          connectionDetail="When you share a brief snapshot and approve it, your client reviews the exact same immutable version and hash in their Agreement page."
          nextStep={
            !selectedProjectId
              ? "Select a project in Overview first."
              : "Resolve any listed readiness blockers, share the agreement snapshot, and approve it so your client can co-sign."
          }
          primaryAction={
            selectedProjectId
              ? { href: `/dashboard/requirements?projectId=${encodeURIComponent(selectedProjectId)}`, label: "Review Requirements" }
              : { href: "/dashboard", label: "Go to Overview" }
          }
          secondaryAction={
            demoCtx.isDemo && demoCtx.pairedPath
              ? { href: demoCtx.pairedPath.replace("/client/intake?", "/client/agreement?"), label: "Open Paired Client Agreement", externalTab: true }
              : null
          }
        />

        {!selectedProjectId ? (
          <GlassCard strong className="p-8 text-center">
            <FileCheck2 className="mx-auto h-10 w-10 text-[#4F46E5]" />
            <h2 className="mt-3 text-lg font-bold text-[#0F172A]">No project selected</h2>
            <p className="mt-1 text-sm text-[#64748B]">Create or select a project to evaluate its readiness.</p>
          </GlassCard>
        ) : loading ? (
          <LoadingScreen text="Evaluating project readiness..." compact />
        ) : error ? (
          <GlassCard strong className="p-8 text-center">
            <AlertTriangle className="mx-auto h-9 w-9 text-rose-500" />
            <p className="mt-3 text-sm font-semibold text-[#0F172A]">{error}</p>
            <button
              type="button"
              onClick={() => void loadProject(selectedProjectId)}
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#4F46E5] px-4 py-2 text-sm font-semibold text-white"
            >
              <RefreshCw className="h-4 w-4" /> Try again
            </button>
          </GlassCard>
        ) : readiness ? (
          <ReadinessContent
            readiness={readiness}
            projectName={projectName}
            blockers={blockers}
            failedChecks={failedChecks}
            recommendations={recommendations}
            requirementById={requirementById}
            intelligence={intelligence}
            projectId={selectedProjectId}
          />
        ) : null}
      </div>
    </DashboardShell>
  );
}

function ReadinessContent({
  readiness,
  projectName,
  blockers,
  failedChecks,
  recommendations,
  requirementById,
  intelligence,
  projectId,
}: {
  readiness: ProjectReadiness;
  projectName: string;
  blockers: ProjectReadiness["checks"];
  failedChecks: ProjectReadiness["checks"];
  recommendations: string[];
  requirementById: Map<string, ProjectRequirementItem>;
  intelligence: ProjectIntelligence | null;
  projectId: string;
}) {
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const [expandedChecks, setExpandedChecks] = useState<Record<string, boolean>>({});
  const [showAllBlockers, setShowAllBlockers] = useState(false);
  const meta = statusMeta(readiness.status);
  const totalChecks = readiness.checks.length;
  const passedChecks = readiness.checks.filter((c) => c.passed).length;
  const ratio = totalChecks > 0 ? passedChecks / totalChecks : 0;
  const radius = 26;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - ratio);

  // Collapse repeated requirement-level checks into grouped summary rows
  const groupedSections = useMemo(() => {
    const reqChecks = readiness.checks.filter((c) => c.code.startsWith("REQUIREMENT_"));
    const clarAndConflictChecks = readiness.checks.filter(
      (c) => !c.code.startsWith("REQUIREMENT_") && (c.code.includes("CLARIFICATION") || c.code.includes("CONFLICT")),
    );
    const structureChecks = readiness.checks.filter(
      (c) => !c.code.startsWith("REQUIREMENT_") && !c.code.includes("CLARIFICATION") && !c.code.includes("CONFLICT"),
    );
    return [
      { id: "requirements", title: "Requirements & Approvals", checks: reqChecks },
      { id: "clarifications", title: "Clarifications & Conflicts", checks: clarAndConflictChecks },
      { id: "structure", title: "Project Structure & Delivery", checks: structureChecks },
    ].filter((group) => group.checks.length > 0);
  }, [readiness.checks]);

  return (
    <>
      {/* Command Center Hero + Circular Completed-Checks Ring */}
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(300px,0.85fr)]">
        <GlassCard strong className={`flex flex-col justify-between gap-4 border p-5 sm:flex-row sm:items-center ${meta.tone}`}>
          <div className="flex items-center gap-4">
            <div className="relative flex h-16 w-16 shrink-0 items-center justify-center">
              <svg className="h-16 w-16 -rotate-90" viewBox="0 0 64 64" aria-hidden="true">
                <circle cx="32" cy="32" r={radius} fill="none" stroke="rgba(255,255,255,0.85)" strokeWidth="6" />
                <circle
                  cx="32"
                  cy="32"
                  r={radius}
                  fill="none"
                  stroke={meta.ringColor}
                  strokeWidth="6"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                />
              </svg>
              <span className="absolute text-[12px] font-extrabold text-[#0F172A]">
                {passedChecks}/{totalChecks}
              </span>
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] opacity-75">{projectName}</p>
              <h2 className="mt-0.5 text-xl font-bold tracking-tight sm:text-2xl">{meta.title}</h2>
              <p className="mt-1 text-[12.5px] opacity-85">{meta.description}</p>
            </div>
          </div>
          <div className="flex shrink-0 flex-col gap-1.5 rounded-xl border border-white/80 bg-white/75 px-4 py-2.5 text-[12px] font-semibold text-[#0F172A]">
            <span>{passedChecks} checks passed</span>
            <span className="text-[#64748B]">
              {failedChecks.length} open check{failedChecks.length === 1 ? "" : "s"}
            </span>
          </div>
        </GlassCard>

        {/* Recommended Next Actions visible in first viewport */}
        <GlassCard strong className="border-indigo-200/75 p-5">
          <h2 className="flex items-center gap-2 text-[15px] font-bold text-[#0F172A]">
            <Sparkles className="h-4 w-4 text-[#4F46E5]" /> Recommended Next Actions
          </h2>
          {recommendations.length === 0 ? (
            <p className="mt-2.5 text-[12.5px] text-[#64748B]">
              All checks are clear — you can proceed directly to Project Brief &amp; Snapshot agreement.
            </p>
          ) : (
            <ol className="mt-2.5 space-y-2">
              {recommendations.slice(0, 3).map((action, index) => (
                <li key={`${action}-${index}`} className="flex items-start gap-2.5 text-[12.5px] text-[#334155]">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-indigo-100 text-[11px] font-bold text-[#4F46E5]">
                    {index + 1}
                  </span>
                  <span className="leading-snug">{action}</span>
                </li>
              ))}
            </ol>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            <Link
              href={`/dashboard/requirements?projectId=${encodeURIComponent(projectId)}`}
              className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2.5 py-1 text-[11.5px] font-semibold text-[#4F46E5] hover:bg-indigo-100"
            >
              Requirements <ChevronRight className="h-3.5 w-3.5" />
            </Link>
            <Link
              href={`/dashboard/brief?projectId=${encodeURIComponent(projectId)}`}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-[11.5px] font-semibold text-[#0F172A] hover:bg-slate-200"
            >
              Project Brief <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </GlassCard>
      </div>

      {/* Grouped Checklist + Blockers */}
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.45fr)_minmax(300px,0.85fr)]">
        <GlassCard strong className="space-y-4 p-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-[16px] font-bold text-[#0F172A]">Readiness Checks by Category</h2>
              <p className="text-[12px] text-[#64748B]">Expand any group or check to inspect details.</p>
            </div>
            <span className="rounded-full bg-indigo-50 px-3 py-1 text-[11.5px] font-bold text-[#4F46E5]">
              {totalChecks} total
            </span>
          </div>

          <div className="space-y-3">
            {groupedSections.map((group) => {
              const failedInGroup = group.checks.filter((c) => !c.passed);
              const isCollapsedSummary = group.id === "requirements" && failedInGroup.length > 2;
              const isGroupExpanded = Boolean(expandedGroups[group.id]);
              return (
                <div key={group.id} className="rounded-2xl border border-white/90 bg-white/70 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[13.5px] font-bold text-[#0F172A]">{group.title}</h3>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        failedInGroup.length === 0 ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"
                      }`}
                    >
                      {failedInGroup.length === 0
                        ? `All ${group.checks.length} passed`
                        : `${failedInGroup.length} pending / blocking`}
                    </span>
                  </div>

                  {isCollapsedSummary && !isGroupExpanded ? (
                    <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-amber-200/70 bg-amber-50/60 px-3.5 py-2.5">
                      <p className="text-[12.5px] font-semibold text-amber-900">
                        {failedInGroup.length} requirements await developer approval or evidence review.
                      </p>
                      <button
                        type="button"
                        onClick={() => setExpandedGroups((prev) => ({ ...prev, [group.id]: true }))}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[11.5px] font-semibold text-[#0F172A] shadow-2xs"
                      >
                        Show {group.checks.length} checks <ChevronDown className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : (
                    <div className="mt-2 divide-y divide-slate-100">
                      {isCollapsedSummary ? (
                        <div className="flex justify-end pb-2">
                          <button
                            type="button"
                            onClick={() => setExpandedGroups((prev) => ({ ...prev, [group.id]: false }))}
                            className="text-[11.5px] font-semibold text-[#4F46E5] hover:underline"
                          >
                            Collapse repeated requirement checks
                          </button>
                        </div>
                      ) : null}
                      {group.checks.map((check) => {
                        const open = Boolean(expandedChecks[check.code]);
                        return (
                          <div key={check.code} className="py-2.5">
                            <button
                              type="button"
                              onClick={() => setExpandedChecks((prev) => ({ ...prev, [check.code]: !prev[check.code] }))}
                              className="flex w-full items-center gap-3 text-left"
                            >
                              {check.passed ? (
                                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                              ) : check.blocking ? (
                                <XCircle className="h-4 w-4 shrink-0 text-rose-500" />
                              ) : (
                                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" />
                              )}
                              <span className="min-w-0 flex-1 text-[13px] font-semibold text-[#0F172A]">
                                {check.code.startsWith("REQUIREMENT_") ? "Requirement review" : check.label}
                              </span>
                              <span
                                className={`shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-bold ${
                                  check.passed
                                    ? "bg-emerald-50 text-emerald-700"
                                    : check.blocking
                                      ? "bg-rose-50 text-rose-700"
                                      : "bg-amber-50 text-amber-700"
                                }`}
                              >
                                {check.passed ? "Complete" : check.blocking ? "Blocking" : "Pending"}
                              </span>
                              <ChevronDown
                                className={`h-4 w-4 shrink-0 text-[#64748B] transition ${open ? "rotate-180" : ""}`}
                              />
                            </button>
                            {open ? (
                              <p className="mt-1.5 pl-7 text-[12px] leading-relaxed text-[#64748B]">{check.details}</p>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </GlassCard>

        <GlassCard strong data-tour-target="dev-readiness-blockers" className="border-rose-200/80 p-5">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-[15px] font-bold text-[#0F172A]">
              <AlertTriangle className="h-4 w-4 text-rose-500" /> Critical Blockers
            </h2>
            <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-rose-700">
              {blockers.length}
            </span>
          </div>
          {intelligence && (intelligence.openConflicts > 0 || intelligence.result.contradictions.length > 0) ? (
            <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50/80 p-3 text-[12px]">
              <p className="font-bold text-amber-950">
                Unresolved Conflicts ({intelligence.openConflicts} open · {intelligence.result.contradictions.length}{" "}
                detected)
              </p>
              <div className="mt-2 space-y-1.5">
                {intelligence.result.contradictions.slice(0, 3).map((item, idx) => (
                  <Link
                    key={`${item.requirementId}-${idx}`}
                    href={`/dashboard/requirements?projectId=${encodeURIComponent(projectId)}&requirementId=${encodeURIComponent(item.requirementId)}`}
                    className="block rounded-lg border border-amber-200/70 bg-white/85 p-2 text-[11.5px] text-slate-800 hover:border-indigo-300"
                  >
                    <span className="font-semibold text-amber-900">
                      {item.kind === "CONTRADICTION" ? "Conflict" : "Revision"}:
                    </span>{" "}
                    {item.rationale}
                  </Link>
                ))}
              </div>
            </div>
          ) : null}
          {blockers.length === 0 ? (
            <p className="mt-3 text-[12.5px] text-[#64748B]">No critical blockers are recorded.</p>
          ) : (
            <div className="mt-3 space-y-2.5">
              {(() => {
                const reqApprovalBlockers = blockers.filter((b) => b.code.startsWith("REQUIREMENT_"));
                const otherBlockers = blockers.filter((b) => !b.code.startsWith("REQUIREMENT_"));
                const allApprovalReqIds = Array.from(
                  new Set(reqApprovalBlockers.flatMap((b) => b.requirementIds)),
                );
                return (
                  <>
                    {reqApprovalBlockers.length > 0 ? (
                      <div className="rounded-xl border border-rose-200/80 bg-rose-50/70 p-3">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-[13px] font-bold text-rose-900">
                            {allApprovalReqIds.length || reqApprovalBlockers.length} requirement
                            {(allApprovalReqIds.length || reqApprovalBlockers.length) === 1 ? "" : "s"} awaiting
                            developer approval
                          </p>
                          <button
                            type="button"
                            onClick={() => setShowAllBlockers((prev) => !prev)}
                            className="shrink-0 cursor-pointer text-[11.5px] font-semibold text-[#4F46E5] hover:underline"
                          >
                            {showAllBlockers ? "Compact" : "View All Blockers"}
                          </button>
                        </div>
                        <p className="mt-1 text-[11.5px] text-rose-800">
                          Approve or revise pending requirements before locking the brief snapshot.
                        </p>
                        {(showAllBlockers ? allApprovalReqIds : allApprovalReqIds.slice(0, 2)).map((id) => (
                          <Link
                            key={id}
                            href={`/dashboard/requirements?projectId=${encodeURIComponent(projectId)}&requirementId=${encodeURIComponent(id)}`}
                            className="mt-1.5 flex items-center gap-1 text-[11.5px] font-semibold text-[#4F46E5] hover:underline"
                          >
                            <span className="line-clamp-1">
                              {requirementById.get(id)?.description ?? "Review requirement"}
                            </span>
                            <ChevronRight className="h-3.5 w-3.5 shrink-0" />
                          </Link>
                        ))}
                        {!showAllBlockers && allApprovalReqIds.length > 2 ? (
                          <p className="mt-1 text-[11px] font-semibold text-rose-700">
                            +{allApprovalReqIds.length - 2} more awaiting approval
                          </p>
                        ) : null}
                      </div>
                    ) : null}

                    {otherBlockers.map((check) => (
                      <div key={check.code} className="rounded-xl border border-rose-100 bg-rose-50/65 p-3">
                        <p className="text-[13px] font-semibold text-rose-900">{check.label}</p>
                        <p className="mt-1 text-[12px] leading-relaxed text-rose-800">{check.details}</p>
                        {check.requirementIds.slice(0, 2).map((id) => (
                          <Link
                            key={id}
                            href={`/dashboard/requirements?projectId=${encodeURIComponent(projectId)}&requirementId=${encodeURIComponent(id)}`}
                            className="mt-1.5 flex items-center gap-1 text-[11.5px] font-bold text-[#4F46E5] hover:underline"
                          >
                            <span className="line-clamp-1">
                              {requirementById.get(id)?.description ?? "Review requirement"}
                            </span>
                            <ChevronRight className="h-3.5 w-3.5 shrink-0" />
                          </Link>
                        ))}
                      </div>
                    ))}
                  </>
                );
              })()}
            </div>
          )}
        </GlassCard>
      </div>
    </>
  );
}

function LoadingScreen({ text, compact = false }: { text: string; compact?: boolean }) {
  return (
    <div
      className={`flex items-center justify-center gap-2 text-sm text-[#64748B] ${compact ? "min-h-[220px]" : "min-h-dvh"}`}
    >
      <Loader2 className="h-5 w-5 animate-spin text-[#4F46E5]" />
      {text}
    </div>
  );
}

function AuthScreen() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-[#f6f8ff] p-6">
      <GlassCard strong className="max-w-md p-8 text-center">
        <LogIn className="mx-auto h-9 w-9 text-[#4F46E5]" />
        <h1 className="mt-3 text-xl font-bold text-[#0F172A]">Sign in to view readiness</h1>
        <p className="mt-2 text-sm text-[#64748B]">Project readiness is available to authorized workspace members.</p>
        <GradientButton
          className="mt-5"
          onClick={() => {
            window.location.href = "/login?next=/dashboard/readiness";
          }}
        >
          Continue to login
        </GradientButton>
      </GlassCard>
    </div>
  );
}
