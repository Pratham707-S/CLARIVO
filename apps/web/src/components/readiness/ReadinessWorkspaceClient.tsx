"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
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
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { DASHBOARD_NAV_ITEMS, type DashboardNavId } from "@/components/dashboard/DashboardSidebar";
import { GlassCard, GradientButton } from "@/components/dashboard/glass-primitives";
import {
  clarivoApi,
  type AuthUser,
  type ProjectReadiness,
  type ProjectRequirementItem,
  type ProjectSummary,
} from "@/lib/api/endpoints";
import { ClarivoApiError } from "@/lib/api/errors";

function statusMeta(status: ProjectReadiness["status"]) {
  if (status === "READY")
    return {
      title: "Ready to Build",
      description: "The server has found no blocking conditions for starting development.",
      icon: CheckCircle2,
      tone: "border-emerald-200/80 bg-emerald-50/70 text-emerald-800",
      iconTone: "bg-emerald-500 text-white",
    };
  if (status === "BLOCKED")
    return {
      title: "Blocked",
      description: "One or more critical conditions must be resolved before development can start.",
      icon: XCircle,
      tone: "border-rose-200/80 bg-rose-50/70 text-rose-900",
      iconTone: "bg-rose-500 text-white",
    };
  return {
    title: "Needs Clarification",
    description: "The project has no critical blocker, but important review items remain open.",
    icon: AlertTriangle,
    tone: "border-amber-200/80 bg-amber-50/70 text-amber-900",
    iconTone: "bg-amber-400 text-white",
  };
}

export function ReadinessWorkspaceClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryProjectId = searchParams.get("projectId");
  const [authChecked, setAuthChecked] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(queryProjectId);
  const [projectName, setProjectName] = useState("");
  const [requirements, setRequirements] = useState<ProjectRequirementItem[]>([]);
  const [readiness, setReadiness] = useState<ProjectReadiness | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadProject = useCallback(async (projectId: string, background = false) => {
    if (background) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const [detail, readinessResult, requirementsResult] = await Promise.all([
        clarivoApi.projects.get(projectId),
        clarivoApi.projects.readiness(projectId),
        clarivoApi.projects.requirements(projectId),
      ]);
      setProjectName(detail.project.name);
      setReadiness(readinessResult.readiness);
      setRequirements(requirementsResult.requirements);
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
        setSelectedProjectId((current) =>
          current && result.projects.some((project) => project.id === current)
            ? current
            : (result.projects.find((project) => project.id === queryProjectId)?.id ?? result.projects[0]?.id ?? null),
        );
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
    if (item)
      router.push(selectedProjectId && id !== "overview" ? `${item.href}?projectId=${selectedProjectId}` : item.href);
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
      onSelectNav={navigate}
      searchQuery=""
      onSearchChange={() => undefined}
      onNewProject={() => router.push("/dashboard?newProject=1")}
      user={user}
      isDemoWorkspace={isDemoWorkspace}
      showAnalystPanel={false}
      onLogout={() => void logout()}
    >
      <div className="space-y-4 lg:space-y-5">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl border border-white/90 bg-indigo-50/90 text-[#7047EB] shadow-2xs">
              <ShieldCheck className="h-6 w-6" />
            </span>
            <div>
              <h1 className="font-display text-2xl font-bold tracking-[-0.03em] text-[#10152E] sm:text-3xl">
                Project Readiness
              </h1>
              <p className="text-[13px] text-[#526080]">
                Check whether this project is ready to move into development.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <select
              aria-label="Select project"
              value={selectedProjectId ?? ""}
              onChange={(event) => {
                setSelectedProjectId(event.target.value || null);
                router.replace(`/dashboard/readiness?projectId=${encodeURIComponent(event.target.value)}`);
              }}
              className="h-10 max-w-[220px] rounded-xl border border-white/90 bg-white/75 px-3 text-sm font-semibold text-[#10152E] outline-none"
            >
              {projects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => selectedProjectId && void loadProject(selectedProjectId, true)}
              disabled={!selectedProjectId || refreshing}
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/90 bg-white/75 px-3 text-sm font-semibold text-[#10152E] disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} /> Refresh
            </button>
          </div>
        </div>

        {!selectedProjectId ? (
          <GlassCard strong className="p-8 text-center">
            <FileCheck2 className="mx-auto h-10 w-10 text-[#7047EB]" />
            <h2 className="mt-3 text-lg font-bold text-[#10152E]">No project selected</h2>
            <p className="mt-1 text-sm text-[#526080]">Create or select a project to evaluate its readiness.</p>
          </GlassCard>
        ) : loading ? (
          <LoadingScreen text="Evaluating project readiness..." compact />
        ) : error ? (
          <GlassCard strong className="p-8 text-center">
            <AlertTriangle className="mx-auto h-9 w-9 text-rose-500" />
            <p className="mt-3 text-sm font-semibold text-[#10152E]">{error}</p>
            <button
              type="button"
              onClick={() => void loadProject(selectedProjectId)}
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#7047EB] px-4 py-2 text-sm font-semibold text-white"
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
  projectId,
}: {
  readiness: ProjectReadiness;
  projectName: string;
  blockers: ProjectReadiness["checks"];
  failedChecks: ProjectReadiness["checks"];
  recommendations: string[];
  requirementById: Map<string, ProjectRequirementItem>;
  projectId: string;
}) {
  const meta = statusMeta(readiness.status);
  const StatusIcon = meta.icon;
  return (
    <>
      <GlassCard
        strong
        className={`flex flex-col justify-between gap-5 border px-5 py-5 sm:flex-row sm:items-center sm:px-7 ${meta.tone}`}
      >
        <div className="flex items-center gap-4">
          <span
            className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl shadow-lg ${meta.iconTone}`}
          >
            <StatusIcon className="h-8 w-8" />
          </span>
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] opacity-70">{projectName}</p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight">{meta.title}</h2>
            <p className="mt-1 text-sm opacity-80">{meta.description}</p>
          </div>
        </div>
        <div className="rounded-xl border border-white/70 bg-white/50 px-4 py-3 text-sm font-semibold">
          {failedChecks.length} open check{failedChecks.length === 1 ? "" : "s"}
        </div>
      </GlassCard>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(300px,0.8fr)]">
        <GlassCard strong className="p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-[#10152E]">Readiness checklist</h2>
              <p className="text-sm text-[#526080]">Backend-owned conditions for this project.</p>
            </div>
            <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-bold text-[#7047EB]">
              {readiness.checks.length} checks
            </span>
          </div>
          <div className="divide-y divide-indigo-100/70">
            {readiness.checks.map((check) => (
              <div key={check.code} className="flex items-start gap-3 py-3.5">
                {check.passed ? (
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-500" />
                ) : check.blocking ? (
                  <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-500" />
                ) : (
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-500" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-[#10152E]">
                    {check.code.startsWith("REQUIREMENT_") ? "Requirement review" : check.label}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[#526080]">{check.details}</p>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${check.passed ? "bg-emerald-50 text-emerald-700" : check.blocking ? "bg-rose-50 text-rose-700" : "bg-amber-50 text-amber-700"}`}
                >
                  {check.passed ? "Complete" : check.blocking ? "Blocking" : "Pending"}
                </span>
              </div>
            ))}
          </div>
        </GlassCard>

        <div className="space-y-4">
          <GlassCard strong className="border-rose-200/80 p-5">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-lg font-bold text-[#10152E]">
                <AlertTriangle className="h-5 w-5 text-rose-500" /> Blockers
              </h2>
              <span className="rounded-full bg-rose-50 px-2 py-1 text-xs font-bold text-rose-700">
                {blockers.length}
              </span>
            </div>
            {blockers.length === 0 ? (
              <p className="mt-3 text-sm text-[#526080]">No critical blockers are recorded.</p>
            ) : (
              <div className="mt-3 space-y-3">
                {blockers.map((check) => (
                  <div key={check.code} className="rounded-xl bg-rose-50/65 p-3">
                    <p className="text-sm font-semibold text-rose-900">{check.label}</p>
                    <p className="mt-1 text-xs leading-relaxed text-rose-800">{check.details}</p>
                    {check.requirementIds.map((id) => (
                      <div key={id}>
                        <Link
                          href={`/dashboard/requirements?projectId=${encodeURIComponent(projectId)}&requirementId=${encodeURIComponent(id)}`}
                          className="mt-2 flex items-center gap-1 text-xs font-bold text-[#7047EB]"
                        >
                          {requirementById.get(id)?.description ?? `Requirement ${id}`}
                          <ChevronRight className="h-3.5 w-3.5" />
                        </Link>
                        {requirementById.get(id)?.evidence[0] ? (
                          <blockquote className="mt-2 rounded-lg border-l-2 border-rose-200 bg-white/55 px-2.5 py-2 text-xs italic text-rose-900">
                            “
                            {requirementById.get(id)?.evidence[0]?.quotedText ??
                              requirementById.get(id)?.evidence[0]?.quotation}
                            ”
                          </blockquote>
                        ) : null}
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </GlassCard>

          <GlassCard strong className="border-violet-200/80 p-5">
            <h2 className="flex items-center gap-2 text-lg font-bold text-[#10152E]">
              <Sparkles className="h-5 w-5 text-[#7047EB]" /> Recommended next actions
            </h2>
            {recommendations.length === 0 ? (
              <p className="mt-3 text-sm text-[#526080]">
                No additional actions are recommended by the readiness evaluation.
              </p>
            ) : (
              <ol className="mt-3 space-y-2.5">
                {recommendations.map((action, index) => (
                  <li
                    key={`${action}-${index}`}
                    className="flex gap-3 border-b border-indigo-100/70 pb-2.5 text-sm text-[#34405f]"
                  >
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-violet-100 font-bold text-violet-700">
                      {index + 1}
                    </span>
                    <span>{action}</span>
                  </li>
                ))}
              </ol>
            )}
            {failedChecks.some((check) => check.code === "CRITICAL_CLARIFICATIONS") ? (
              <Link
                href={`/dashboard/discovery?projectId=${encodeURIComponent(projectId)}`}
                className="mt-4 inline-flex items-center gap-1 text-sm font-bold text-[#7047EB]"
              >
                Open Discovery Studio <ChevronRight className="h-4 w-4" />
              </Link>
            ) : null}
          </GlassCard>
        </div>
      </div>
    </>
  );
}

function LoadingScreen({ text, compact = false }: { text: string; compact?: boolean }) {
  return (
    <div
      className={`flex items-center justify-center gap-2 text-sm text-[#526080] ${compact ? "min-h-[220px]" : "min-h-dvh"}`}
    >
      <Loader2 className="h-5 w-5 animate-spin text-[#7047EB]" />
      {text}
    </div>
  );
}

function AuthScreen() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-[#f6f8ff] p-6">
      <GlassCard strong className="max-w-md p-8 text-center">
        <LogIn className="mx-auto h-9 w-9 text-[#7047EB]" />
        <h1 className="mt-3 text-xl font-bold text-[#10152E]">Sign in to view readiness</h1>
        <p className="mt-2 text-sm text-[#526080]">Project readiness is available to authorized workspace members.</p>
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
