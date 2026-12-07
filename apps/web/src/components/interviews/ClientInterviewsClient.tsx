"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  Bot,
  Check,
  ClipboardList,
  Copy,
  ExternalLink,
  FileText,
  FolderKanban,
  Link2,
  Loader2,
  Lock,
  MessageCircle,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  UserRound,
  XCircle,
} from "lucide-react";
import { DEMO_SESSION_STORAGE_KEY } from "@/components/onboarding/DemoAccess";
import { DashboardBackground } from "@/components/dashboard/DashboardBackground";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { GlassCard, GradientButton } from "@/components/dashboard/glass-primitives";
import { DASHBOARD_NAV_ITEMS, type DashboardNavId } from "@/components/dashboard/DashboardSidebar";
import {
  clarivoApi,
  type AuthUser,
  type InterviewSessionView,
  type ProjectClarificationItem,
  type ProjectRequirementItem,
  type ProjectSummary,
} from "@/lib/api/endpoints";
import { ClarivoApiError } from "@/lib/api/errors";
import { projectPortalApi, type ProjectOverviewResponse, type ProjectReportResponse } from "@/lib/api/portal-endpoints";

type SessionFilter = "ALL" | "ACTIVE" | "PAUSED" | "COMPLETED";
type ChannelFilter = "ALL" | "WEBSITE" | "TELEGRAM";

function makeIdempotencyKey(prefix: string) {
  return `${prefix}-${typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : Date.now()}`;
}

function formatDate(value?: string | null) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    hour: "numeric",
    minute: "2-digit",
    day: "numeric",
    month: "short",
  }).format(new Date(value));
}

function statusLabel(status: string) {
  return status
    .replaceAll("_", " ")
    .toLowerCase()
    .replace(/(^|\s)\S/g, (letter) => letter.toUpperCase());
}

function statusTone(status: string) {
  const value = status.toUpperCase();
  if (value === "COMPLETED" || value === "SUCCEEDED") return "bg-emerald-100/80 text-emerald-700";
  if (value === "PAUSED" || value === "NEEDS_HUMAN_REVIEW") return "bg-amber-100/85 text-amber-800";
  if (value === "FAILED" || value === "FAILED_RETRYABLE") return "bg-rose-100/85 text-rose-700";
  return "bg-blue-100/80 text-blue-700";
}

function PageMessage({ children, error = false }: { children: ReactNode; error?: boolean }) {
  return (
    <div
      className={`flex items-center gap-2 rounded-2xl border px-4 py-3 text-[13px] ${
        error ? "border-rose-200 bg-rose-50/80 text-rose-800" : "border-white/85 bg-white/65 text-[#526080]"
      }`}
    >
      {error ? (
        <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
      ) : (
        <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#2563EB]" />
      )}
      {children}
    </div>
  );
}

export function ClientInterviewsClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryProjectId = searchParams.get("projectId");
  const initialProjectId = useRef(queryProjectId);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(queryProjectId);
  const [overview, setOverview] = useState<ProjectOverviewResponse | null>(null);
  const [requirements, setRequirements] = useState<ProjectRequirementItem[]>([]);
  const [clarifications, setClarifications] = useState<ProjectClarificationItem[]>([]);
  const [session, setSession] = useState<InterviewSessionView | null>(null);
  const [history, setHistory] = useState<{ turns: NonNullable<InterviewSessionView["turns"]> } | null>(null);
  const [report, setReport] = useState<ProjectReportResponse | null>(null);
  const [intakeLink, setIntakeLink] = useState<{ url: string; expiresAt: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [sessionFilter, setSessionFilter] = useState<SessionFilter>("ALL");
  const [channelFilter, setChannelFilter] = useState<ChannelFilter>("ALL");
  const [search, setSearch] = useState("");
  const [creating, setCreating] = useState(false);
  const [linking, setLinking] = useState(false);
  const requestSequence = useRef(0);

  const navigate = useCallback(
    (id: DashboardNavId) => {
      const item = DASHBOARD_NAV_ITEMS.find((nav) => nav.id === id);
      if (item) router.push(item.href);
    },
    [router],
  );

  const loadProject = useCallback(async (projectId: string, signal?: AbortSignal, background = false) => {
    const sequence = ++requestSequence.current;
    if (background) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const [overviewResult, requirementsResult, clarificationsResult, activeResult, reportResult] = await Promise.all([
        projectPortalApi.overview(projectId, signal),
        clarivoApi.projects.requirements(projectId, signal),
        clarivoApi.projects.clarifications(projectId, signal),
        clarivoApi.projects.activeInterview(projectId, signal),
        projectPortalApi.report(projectId, signal),
      ]);
      if (signal?.aborted || sequence !== requestSequence.current) return;
      setOverview(overviewResult);
      setRequirements(requirementsResult.requirements);
      setClarifications(clarificationsResult.clarifications);
      setReport(reportResult);
      const fallbackOverviewSession = overviewResult.interviews[0] ?? null;
      const targetSessionId = activeResult.session?.id ?? fallbackOverviewSession?.id ?? null;
      if (activeResult.session) {
        setSession(activeResult.session);
      } else if (fallbackOverviewSession) {
        setSession({
          id: fallbackOverviewSession.id,
          projectId,
          clientUserId: null,
          status: fallbackOverviewSession.status as InterviewSessionView["status"],
          stateVersion: 1,
          currentQuestion: null,
          remainingCriticalBlockers: 0,
          createdAt: fallbackOverviewSession.updatedAt,
          updatedAt: fallbackOverviewSession.updatedAt,
        });
      } else {
        setSession(null);
      }
      if (targetSessionId) {
        const historyResult = await clarivoApi.projects.interviewHistory(projectId, targetSessionId, signal);
        if (!signal?.aborted && sequence === requestSequence.current) setHistory({ turns: historyResult.turns });
      } else {
        setHistory(null);
      }
    } catch (cause) {
      if (signal?.aborted || sequence !== requestSequence.current) return;
      setError(
        cause instanceof ClarivoApiError || cause instanceof Error
          ? cause.message
          : "Unable to load interview records.",
      );
    } finally {
      if (!signal?.aborted && sequence === requestSequence.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const [{ user: currentUser }, { projects: projectList }] = await Promise.all([
          clarivoApi.auth.me(controller.signal),
          clarivoApi.projects.list(controller.signal),
        ]);
        if (controller.signal.aborted) return;
        setUser(currentUser);
        setProjects(projectList);
        setSelectedProjectId((current) => {
          if (current && projectList.some((project) => project.id === current)) return current;
          if (initialProjectId.current && projectList.some((project) => project.id === initialProjectId.current))
            return initialProjectId.current;
          return projectList[0]?.id ?? null;
        });
      } catch {
        if (!controller.signal.aborted) setUser(null);
      } finally {
        if (!controller.signal.aborted) setAuthChecked(true);
      }
    })();
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!selectedProjectId) {
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    void loadProject(selectedProjectId, controller.signal);
    const interval = window.setInterval(() => void loadProject(selectedProjectId, undefined, true), 8000);
    return () => {
      controller.abort();
      window.clearInterval(interval);
    };
  }, [loadProject, selectedProjectId]);

  const activeProject = projects.find((project) => project.id === selectedProjectId) ?? null;
  const sessions = useMemo(() => {
    const source = overview?.interviews ?? [];
    const query = search.trim().toLowerCase();
    return source.filter((item) => {
      const normalized = item.status.toUpperCase();
      const matchesFilter =
        sessionFilter === "ALL" ||
        normalized === sessionFilter ||
        (sessionFilter === "ACTIVE" && ["CREATED", "IN_PROGRESS"].includes(normalized));
      const matchesChannel = channelFilter === "ALL" || item.channel.toUpperCase().includes(channelFilter);
      return (
        matchesFilter &&
        matchesChannel &&
        (!query || item.id.toLowerCase().includes(query) || item.channel.toLowerCase().includes(query))
      );
    });
  }, [channelFilter, overview, search, sessionFilter]);
  const turns = history?.turns ?? [];
  const openClarifications = clarifications.filter(
    (item) => !["RESOLVED", "CLOSED"].includes(item.status.toUpperCase()),
  );

  const handleNewInterview = async () => {
    if (!selectedProjectId) return;
    setCreating(true);
    setActionError(null);
    try {
      const result = await clarivoApi.projects.createInterview(selectedProjectId, makeIdempotencyKey("interview"));
      setSession(result.session);
      await loadProject(selectedProjectId, undefined, true);
    } catch (cause) {
      setActionError(
        cause instanceof ClarivoApiError || cause instanceof Error ? cause.message : "Unable to start a new interview.",
      );
    } finally {
      setCreating(false);
    }
  };

  const handleSelectSession = async (sessionId: string) => {
    if (!selectedProjectId) return;
    setActionError(null);
    try {
      const [sessionResult, historyResult] = await Promise.all([
        clarivoApi.projects.interview(selectedProjectId, sessionId),
        clarivoApi.projects.interviewHistory(selectedProjectId, sessionId),
      ]);
      setSession(sessionResult.session);
      setHistory({ turns: historyResult.turns });
    } catch (cause) {
      setActionError(
        cause instanceof ClarivoApiError || cause instanceof Error
          ? cause.message
          : "Unable to load this interview session.",
      );
    }
  };

  const handleCreateLink = async () => {
    if (!selectedProjectId) return;
    setLinking(true);
    setActionError(null);
    try {
      const result = await clarivoApi.projects.createIntakeLink(selectedProjectId, 72);
      setIntakeLink({
        url: `${window.location.origin}/client/intake?token=${encodeURIComponent(result.token)}`,
        expiresAt: result.expiresAt,
      });
    } catch (cause) {
      setActionError(
        cause instanceof ClarivoApiError || cause instanceof Error
          ? cause.message
          : "Unable to create a secure client link.",
      );
    } finally {
      setLinking(false);
    }
  };

  const handleCopy = async () => {
    if (!intakeLink) return;
    await navigator.clipboard.writeText(intakeLink.url);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  const handleLogout = async () => {
    await clarivoApi.auth.logout().catch(() => undefined);
    router.push("/login");
  };

  if (!authChecked)
    return (
      <div className="clarivo-dashboard-scope relative flex min-h-dvh items-center justify-center">
        <DashboardBackground />
        <PageMessage>Loading client interviews…</PageMessage>
      </div>
    );
  if (!user)
    return (
      <div className="clarivo-dashboard-scope relative flex min-h-dvh items-center justify-center p-4">
        <DashboardBackground />
        <GlassCard strong className="w-full max-w-md p-7 text-center">
          <Lock className="mx-auto h-8 w-8 text-[#2563EB]" />
          <h1 className="mt-4 text-xl font-bold">Sign in to monitor client interviews</h1>
          <p className="mt-2 text-sm text-[#526080]">
            Interview sessions are project-scoped and available to authorized developers only.
          </p>
          <Link
            href="/login?next=/dashboard/interviews"
            className="mt-5 inline-flex rounded-xl bg-[linear-gradient(135deg,#2563EB,#7047EB)] px-5 py-2.5 text-sm font-semibold text-white"
          >
            Sign in
          </Link>
        </GlassCard>
      </div>
    );

  let isDemoWorkspace = user.email.endsWith("@demo.clarivo.invalid");
  try {
    isDemoWorkspace =
      isDemoWorkspace || Boolean(JSON.parse(window.sessionStorage.getItem(DEMO_SESSION_STORAGE_KEY) ?? "{}").demo);
  } catch {
    // Demo metadata is optional and never blocks the page.
  }

  return (
    <DashboardShell
      activeNav="interviews"
      onSelectNav={navigate}
      searchQuery={search}
      onSearchChange={setSearch}
      onNewProject={() => router.push("/dashboard?newProject=1")}
      user={user}
      isDemoWorkspace={isDemoWorkspace}
      showAnalystPanel={false}
      onLogout={() => void handleLogout()}
    >
      <div className="space-y-4 lg:space-y-5">
        <GlassCard strong className="flex flex-col justify-between gap-4 px-5 py-4 sm:flex-row sm:items-center sm:px-6">
          <div className="flex items-start gap-3.5 sm:items-center">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-50 text-[#2563EB]">
              <MessageCircle className="h-5 w-5" />
            </span>
            <div>
              <h1 className="font-display text-xl font-bold tracking-[-0.02em] sm:text-2xl">Client Interviews</h1>
              <p className="text-[12.5px] text-[#526080]">
                Monitor the AI-led conversation and the evidence it is resolving.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex h-9 items-center gap-2 rounded-xl border border-white/95 bg-white/80 px-3">
              <FolderKanban className="h-4 w-4 text-[#2563EB]" />
              <select
                aria-label="Select project"
                value={selectedProjectId ?? ""}
                onChange={(event) => {
                  setSelectedProjectId(event.target.value);
                  router.push(`/dashboard/interviews?projectId=${encodeURIComponent(event.target.value)}`);
                }}
                className="max-w-[230px] bg-transparent text-[13px] font-semibold focus:outline-none"
              >
                <option value="" disabled>
                  Select a project
                </option>
                {projects.map((project) => (
                  <option key={project.id} value={project.id}>
                    {project.name}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={() => selectedProjectId && void loadProject(selectedProjectId, undefined, true)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/95 bg-white/80 text-[#526080] hover:text-[#2563EB]"
              aria-label="Refresh interview data"
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
            </button>
            <GradientButton
              size="sm"
              onClick={() => void handleNewInterview()}
              disabled={!selectedProjectId || creating}
            >
              <Plus className="h-4 w-4" />
              {creating ? "Starting…" : "New Interview"}
            </GradientButton>
          </div>
        </GlassCard>

        {actionError ? (
          <PageMessage error>
            {actionError}
            <button type="button" className="ml-auto" onClick={() => setActionError(null)} aria-label="Dismiss error">
              <XCircle className="h-4 w-4" />
            </button>
          </PageMessage>
        ) : null}
        {error ? (
          <PageMessage error>
            {error}
            <button
              type="button"
              className="ml-auto text-xs font-semibold underline"
              onClick={() => selectedProjectId && void loadProject(selectedProjectId)}
            >
              Retry
            </button>
          </PageMessage>
        ) : null}
        {!activeProject ? (
          <GlassCard className="p-10 text-center">
            <ClipboardList className="mx-auto h-8 w-8 text-[#7047EB]" />
            <h2 className="mt-3 text-lg font-bold">No project selected</h2>
            <p className="mt-2 text-sm text-[#526080]">Create a project before starting a client interview.</p>
          </GlassCard>
        ) : loading ? (
          <PageMessage>Loading persisted interview records…</PageMessage>
        ) : (
          <div className="grid min-w-0 gap-4 xl:grid-cols-[270px_minmax(0,1fr)_320px]">
            <GlassCard strong className="min-h-[620px] p-4">
              <div className="flex items-center justify-between">
                <h2 className="text-[15px] font-bold">Interview Sessions</h2>
                <span className="rounded-full bg-blue-100/80 px-2 py-0.5 text-[11px] font-bold text-[#2563EB]">
                  {overview?.interviews.length ?? 0}
                </span>
              </div>
              <div className="mt-3 flex items-center gap-2 rounded-xl border border-white/90 bg-white/75 px-3 py-2">
                <Search className="h-4 w-4 text-[#8190B0]" />
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search sessions…"
                  aria-label="Search interviews"
                  className="min-w-0 flex-1 bg-transparent text-[12.5px] outline-none placeholder:text-[#8996B2]"
                />
              </div>
              <div className="mt-3 flex gap-1 overflow-x-auto pb-1">
                {(["ALL", "ACTIVE", "PAUSED", "COMPLETED"] as SessionFilter[]).map((filter) => (
                  <button
                    type="button"
                    key={filter}
                    onClick={() => setSessionFilter(filter)}
                    className={`rounded-full px-2.5 py-1 text-[10.5px] font-semibold ${sessionFilter === filter ? "bg-[#2563EB] text-white" : "bg-white/70 text-[#526080]"}`}
                  >
                    {filter === "ALL" ? "All" : statusLabel(filter)}
                  </button>
                ))}
              </div>
              <div className="mt-2 flex gap-1 overflow-x-auto pb-1">
                {(["ALL", "WEBSITE", "TELEGRAM"] as ChannelFilter[]).map((value) => (
                  <button
                    type="button"
                    key={value}
                    onClick={() => setChannelFilter(value)}
                    className={`rounded-full px-2.5 py-1 text-[10.5px] font-semibold ${channelFilter === value ? "bg-[#7047EB] text-white" : "bg-white/70 text-[#526080]"}`}
                  >
                    {value === "ALL" ? "All channels" : statusLabel(value)}
                  </button>
                ))}
              </div>
              <div className="mt-3 space-y-2">
                {sessions.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-white/95 bg-white/45 p-5 text-center">
                    <MessageCircle className="mx-auto h-6 w-6 text-[#9AA8C5]" />
                    <p className="mt-2 text-xs font-semibold text-[#526080]">No persisted sessions</p>
                    <p className="mt-1 text-[11px] text-[#8190B0]">Start an interview when a client link is ready.</p>
                  </div>
                ) : (
                  sessions.map((item) => (
                    <button
                      type="button"
                      key={item.id}
                      onClick={() => void handleSelectSession(item.id)}
                      className={`w-full rounded-2xl border p-3 text-left transition ${session?.id === item.id ? "border-[#7047EB] bg-indigo-50/75 shadow-sm" : "border-white/90 bg-white/60 hover:bg-white/85"}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="flex items-center gap-2 text-[12.5px] font-semibold">
                          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 text-[#2563EB]">
                            <Bot className="h-4 w-4" />
                          </span>
                          Session {item.id.slice(0, 8)} · {statusLabel(item.channel)}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${statusTone(item.status)}`}
                        >
                          {statusLabel(item.status)}
                        </span>
                      </div>
                      <p className="mt-2 text-[11px] text-[#8190B0]">Updated {formatDate(item.updatedAt)}</p>
                    </button>
                  ))
                )}
              </div>
            </GlassCard>
            <GlassCard strong className="min-h-[620px] overflow-hidden">
              <div className="border-b border-white/80 px-5 py-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#8190B0]">
                      AI client interview
                    </p>
                    <h2 className="mt-1 text-lg font-bold">
                      {session ? statusLabel(session.status) : "Waiting for a session"}
                    </h2>
                  </div>
                  {session ? (
                    <span
                      className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${statusTone(session.status)}`}
                    >
                      {statusLabel(session.status)}
                    </span>
                  ) : null}
                </div>
                <p className="mt-1 text-xs text-[#526080]">
                  Read-only developer monitoring · Last updated {formatDate(session?.updatedAt)}
                </p>
              </div>
              <div className="max-h-[530px] min-h-[430px] space-y-4 overflow-y-auto p-5">
                {!session ? (
                  <div className="flex min-h-[380px] flex-col items-center justify-center text-center">
                    <Sparkles className="h-8 w-8 text-[#7047EB]" />
                    <p className="mt-3 text-sm font-semibold text-[#10152E]">No interview has started</p>
                    <p className="mt-1 max-w-sm text-xs leading-relaxed text-[#526080]">
                      Create an interview session, then share the secure intake link with the client. Their answers will
                      appear here automatically.
                    </p>
                  </div>
                ) : turns.length === 0 ? (
                  <div className="flex min-h-[360px] items-center justify-center text-sm text-[#526080]">
                    The interview is ready; the first client response has not been persisted yet.
                  </div>
                ) : (
                  turns.map((turn) => (
                    <div
                      key={turn.id}
                      className={`flex gap-2.5 ${turn.role === "CLIENT" ? "justify-end" : "justify-start"}`}
                    >
                      <span
                        className={`mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${turn.role === "CLIENT" ? "bg-blue-100 text-[#2563EB]" : "bg-indigo-100 text-[#7047EB]"}`}
                      >
                        {turn.role === "CLIENT" ? (
                          <UserRound className="h-3.5 w-3.5" />
                        ) : (
                          <Bot className="h-3.5 w-3.5" />
                        )}
                      </span>
                      <div
                        className={`max-w-[82%] rounded-2xl px-3.5 py-3 ${turn.role === "CLIENT" ? "bg-blue-50/90" : "bg-white/80"}`}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-[11px] font-bold text-[#10152E]">
                            {turn.role === "CLIENT" ? "Client" : "CLARIVO AI"}
                          </span>
                          <time className="text-[10px] text-[#8190B0]">{formatDate(turn.createdAt)}</time>
                        </div>
                        <p className="mt-1 text-[13px] leading-relaxed text-[#34405F]">{turn.content}</p>
                      </div>
                    </div>
                  ))
                )}
              </div>
              {session ? (
                <div className="border-t border-white/80 px-5 py-3 text-xs text-[#526080]">
                  {session.currentQuestion ? (
                    <>
                      <span className="font-semibold text-[#10152E]">Current client prompt:</span>{" "}
                      {session.currentQuestion.question}
                    </>
                  ) : (
                    "The AI interview engine will update this panel as the client responds."
                  )}
                </div>
              ) : null}
            </GlassCard>
            <div className="space-y-4">
              <GlassCard strong className="p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-[#7047EB]" />
                    <h2 className="text-[15px] font-bold">Live Analysis</h2>
                  </div>
                  <span className="rounded-full bg-emerald-100/80 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-700">
                    {refreshing ? "Refreshing" : "Live"}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#526080]">Persisted evidence and decisions from this project.</p>
                <section className="mt-4 border-t border-white/75 pt-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-[13px] font-bold">Discovered Requirements</h3>
                    <span className="rounded-full bg-blue-100/80 px-2 py-0.5 text-[10px] font-bold text-[#2563EB]">
                      {requirements.length}
                    </span>
                  </div>
                  <div className="mt-2 space-y-2">
                    {requirements.length === 0 ? (
                      <p className="rounded-xl bg-white/55 p-3 text-[11px] text-[#8190B0]">
                        No requirements persisted yet.
                      </p>
                    ) : (
                      requirements.slice(0, 6).map((requirement) => (
                        <div key={requirement.id} className="flex gap-2 text-[11.5px]">
                          <span
                            className={`mt-0.5 h-3.5 w-3.5 shrink-0 rounded-full ${requirement.classification === "CONFIRMED" ? "bg-emerald-500" : requirement.classification === "SUGGESTED" ? "bg-violet-400" : "bg-amber-400"}`}
                          />
                          <span className="text-[#34405F]">{requirement.description}</span>
                        </div>
                      ))
                    )}
                  </div>
                </section>
                <section className="mt-4 border-t border-white/75 pt-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-[13px] font-bold">Clarifications Needed</h3>
                    <span className="rounded-full bg-amber-100/80 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                      {openClarifications.length}
                    </span>
                  </div>
                  {openClarifications.length === 0 ? (
                    <p className="mt-2 text-[11px] text-[#8190B0]">No unresolved clarifications.</p>
                  ) : (
                    <ul className="mt-2 space-y-2">
                      {openClarifications.slice(0, 5).map((item) => (
                        <li key={item.id} className="flex gap-2 text-[11.5px] text-[#34405F]">
                          <span className="mt-0.5 h-3.5 w-3.5 rounded-full border-2 border-amber-400" />
                          {item.question}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </GlassCard>
              <GlassCard className="p-4">
                <div className="flex items-center gap-2">
                  <Link2 className="h-4 w-4 text-[#2563EB]" />
                  <h2 className="text-[14px] font-bold">Secure client access</h2>
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-[#526080]">
                  Create a capability-bound link for this project. It expires after 72 hours.
                </p>
                {intakeLink ? (
                  <>
                    <div className="mt-3 flex gap-2 rounded-xl bg-white/70 p-2">
                      <input
                        readOnly
                        value={intakeLink.url}
                        className="min-w-0 flex-1 bg-transparent text-[10px] text-[#526080] outline-none"
                        aria-label="Client intake link"
                      />
                      <button
                        type="button"
                        onClick={() => void handleCopy()}
                        className="rounded-lg bg-blue-50 px-2 text-[#2563EB]"
                        aria-label="Copy client link"
                      >
                        {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                      </button>
                    </div>
                    <p className="mt-2 text-[10.5px] text-[#8190B0]">Expires {formatDate(intakeLink.expiresAt)}</p>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleCreateLink()}
                    disabled={linking}
                    className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-blue-200 bg-blue-50/75 px-3 py-2 text-xs font-semibold text-[#2563EB] disabled:opacity-60"
                  >
                    <Link2 className="h-4 w-4" />
                    {linking ? "Creating secure link…" : "Create client link"}
                  </button>
                )}
              </GlassCard>
              <GlassCard className="p-4">
                <div className="flex items-center gap-2">
                  <FileText className="h-4 w-4 text-[#7047EB]" />
                  <h2 className="text-[14px] font-bold">Automatic report</h2>
                </div>
                <p className="mt-1 text-[11px] text-[#526080]">
                  Reports are generated by the backend when interview completion qualifies.
                </p>
                <div className="mt-3 flex items-center justify-between rounded-xl bg-white/65 px-3 py-2">
                  <span className="text-xs font-semibold text-[#34405F]">
                    {report?.status ? statusLabel(report.status) : "Not started"}
                  </span>
                  {report?.status === "SUCCEEDED" ? (
                    <Link
                      href={`/dashboard/reports?projectId=${encodeURIComponent(activeProject.id)}`}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2563EB]"
                    >
                      View report <ExternalLink className="h-3 w-3" />
                    </Link>
                  ) : report?.status === "FAILED_RETRYABLE" && report.job ? (
                    <button
                      type="button"
                      onClick={async () => {
                        await projectPortalApi.retryReport(
                          activeProject.id,
                          report.job!.id,
                          makeIdempotencyKey("report-retry"),
                        );
                        await loadProject(activeProject.id, undefined, true);
                      }}
                      className="text-[11px] font-semibold text-[#2563EB]"
                    >
                      Retry
                    </button>
                  ) : null}
                </div>
                {report?.job?.errorCode ? (
                  <p className="mt-2 text-[10.5px] text-rose-700">
                    Report generation needs attention ({report.job.errorCode}).
                  </p>
                ) : null}
              </GlassCard>
            </div>
          </div>
        )}
      </div>
    </DashboardShell>
  );
}
