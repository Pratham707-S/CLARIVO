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
import { PageGuidance, PageGuidanceTrigger } from "@/components/shared/PageGuidance";
import { useDemoGuidanceContext } from "@/lib/demo/use-demo-guidance";
import { ProjectConversationPanel } from "@/components/shared/ProjectConversationPanel";
import { DashboardBackground } from "@/components/dashboard/DashboardBackground";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { GlassCard, GradientButton } from "@/components/dashboard/glass-primitives";
import { DASHBOARD_NAV_ITEMS, type DashboardNavId } from "@/components/dashboard/DashboardSidebar";
import { ConversationWorkspace } from "@/components/portal/ConversationWorkspace";
import { PortalStatusPill } from "@/components/portal/PortalPrimitives";
import { pickPreferredDeveloperProjectId, setStoredDeveloperProjectId } from "@/lib/developer/selected-project";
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
  const [guidanceOpen, setGuidanceOpen] = useState(false);
  const [showDirectChat, setShowDirectChat] = useState(false);
  const demoCtx = useDemoGuidanceContext();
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
      const secondaryPromise = Promise.allSettled([
        clarivoApi.projects.requirements(projectId, signal),
        clarivoApi.projects.clarifications(projectId, signal),
        projectPortalApi.report(projectId, signal),
      ]);
      const [overviewResult, activeResult] = await Promise.all([
        projectPortalApi.overview(projectId, signal),
        clarivoApi.projects.activeInterview(projectId, signal),
      ]);
      if (signal?.aborted || sequence !== requestSequence.current) return;
      setOverview(overviewResult);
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
      setLoading(false);
      setRefreshing(false);
      const [historyResult, secondaryResults] = await Promise.all([
        targetSessionId ? clarivoApi.projects.interviewHistory(projectId, targetSessionId, signal) : Promise.resolve(null),
        secondaryPromise,
      ]);
      if (signal?.aborted || sequence !== requestSequence.current) return;
      if (historyResult) setHistory({ turns: historyResult.turns });
      else setHistory(null);
      const [requirementsResult, clarificationsResult, reportResult] = secondaryResults;
      if (requirementsResult.status === "fulfilled") setRequirements(requirementsResult.value.requirements);
      if (clarificationsResult.status === "fulfilled") setClarifications(clarificationsResult.value.clarifications);
      if (reportResult.status === "fulfilled") setReport(reportResult.value);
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
        const [meSettled, projectsSettled] = await Promise.allSettled([
          clarivoApi.auth.me(controller.signal),
          clarivoApi.projects.list(controller.signal),
        ]);
        let authRes: Awaited<ReturnType<typeof clarivoApi.auth.me>>;
        let projectsRes: Awaited<ReturnType<typeof clarivoApi.projects.list>>;
        if (meSettled.status === "fulfilled" && projectsSettled.status === "fulfilled") {
          authRes = meSettled.value;
          projectsRes = projectsSettled.value;
        } else if (typeof document !== "undefined" && document.cookie.includes("clarivo_demo_client_csrf=")) {
          await clarivoApi.demo.enterSandbox("DEVELOPER");
          [authRes, projectsRes] = await Promise.all([
            clarivoApi.auth.me(controller.signal),
            clarivoApi.projects.list(controller.signal),
          ]);
        } else if (meSettled.status === "rejected") {
          throw meSettled.reason;
        } else if (projectsSettled.status === "rejected") {
          throw projectsSettled.reason;
        } else {
          throw new Error("UNAUTHENTICATED");
        }
        const { user: currentUser } = authRes;
        const { projects: projectList } = projectsRes;
        if (controller.signal.aborted) return;
        setUser(currentUser);
        setProjects(projectList);
        setSelectedProjectId((current) => {
          const preferred = pickPreferredDeveloperProjectId(projectList, {
            urlProjectId: initialProjectId.current,
            currentProjectId: current,
          });
          if (preferred) setStoredDeveloperProjectId(preferred);
          return preferred;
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
    if (!authChecked || !user || !selectedProjectId) {
      if (authChecked) setLoading(false);
      return;
    }
    const controller = new AbortController();
    void loadProject(selectedProjectId, controller.signal);
    const interval = window.setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      void loadProject(selectedProjectId, undefined, true);
    }, 15000);
    return () => {
      controller.abort();
      window.clearInterval(interval);
    };
  }, [authChecked, loadProject, selectedProjectId, user]);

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
        url: `${window.location.origin}/client/intake#token=${encodeURIComponent(result.token)}`,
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
      selectedProjectId={selectedProjectId}
      searchQuery={search}
      onSearchChange={setSearch}
      onNewProject={() => router.push("/dashboard?newProject=1")}
      user={user}
      isDemoWorkspace={isDemoWorkspace}
      showAnalystPanel={false}
      boundedHeight
      onLogout={() => void handleLogout()}
    >
      <div className="flex min-h-0 flex-1 flex-col gap-3">
        <GlassCard
          strong
          className="flex shrink-0 flex-col justify-between gap-3 px-4 py-3 sm:flex-row sm:items-center sm:px-5"
        >
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[#DBEAFE]/80 text-[#2563EB]">
              <MessageCircle className="h-4.5 w-4.5" />
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-[18px] font-bold tracking-tight text-[#0F172A] sm:text-[20px]">
                Client Interviews
              </h1>
              <p className="truncate text-[12px] text-[#64748B]">
                Monitor live AI discovery conversations, channel source, and extracted requirements.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <PageGuidanceTrigger open={guidanceOpen} onToggle={() => setGuidanceOpen((prev) => !prev)} />
            <div className="flex h-9 items-center gap-2 rounded-[10px] border border-white/95 bg-white/85 px-3">
              <FolderKanban className="h-4 w-4 text-[#4F46E5]" />
              <select
                aria-label="Select project"
                value={selectedProjectId ?? ""}
                onChange={(event) => {
                  setSelectedProjectId(event.target.value);
                  setStoredDeveloperProjectId(event.target.value);
                  router.push(`/dashboard/interviews?projectId=${encodeURIComponent(event.target.value)}`);
                }}
                className="max-w-[220px] bg-transparent text-[13px] font-semibold text-[#0F172A] focus:outline-none"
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
            <button
              type="button"
              onClick={() => setShowDirectChat((prev) => !prev)}
              disabled={!selectedProjectId}
              className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border px-3 text-[12px] font-semibold transition disabled:opacity-50 ${
                showDirectChat
                  ? "border-[#4F46E5] bg-[#EEF2FF] text-[#4F46E5]"
                  : "border-white/95 bg-white/85 text-[#0F172A] hover:border-indigo-200"
              }`}
            >
              <MessageCircle className="h-3.5 w-3.5" />
              <span>{showDirectChat ? "AI Interviews" : "Project Chat"}</span>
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

        <PageGuidance
          controlledOpen={guidanceOpen}
          onControlledToggle={() => setGuidanceOpen((prev) => !prev)}
          hideTrigger
          pageTitle="Client Interviews"
          purpose="Monitor live client discovery conversations across Website and Telegram and inspect extracted requirements as messages arrive."
          connectionHeading="How it connects to the project"
          connectionDetail="Every client message and AI follow-up from the Client Portal synchronizes here, updating requirements, evidence, and clarifications automatically."
          nextStep={
            selectedProjectId
              ? "Review extracted requirements, check original source evidence, and investigate open clarifications or contradictions."
              : "Select a project to monitor its client interview sessions."
          }
          primaryAction={
            selectedProjectId
              ? {
                  href: `/dashboard/requirements?projectId=${encodeURIComponent(selectedProjectId)}`,
                  label: "Review Requirements",
                }
              : { href: "/dashboard", label: "Go to Overview" }
          }
          secondaryAction={
            demoCtx.isDemo && demoCtx.pairedPath
              ? {
                  href: demoCtx.pairedPath.replace("/client/intake?", "/client/interview?"),
                  label: "Open Paired Client Interview",
                  externalTab: true,
                }
              : null
          }
        />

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
        ) : showDirectChat ? (
          <ProjectConversationPanel projectId={activeProject.id} currentUserId={user.id} currentRole="DEVELOPER" />
        ) : loading ? (
          <PageMessage>Loading persisted interview records…</PageMessage>
        ) : (
          <ConversationWorkspace
            leftTitle="Sessions"
            messagesEndKey={turns.length}
            leftPanel={
              <div data-tour-target="dev-interviews-list" className="space-y-2.5">
                <div className="flex items-center gap-2 rounded-[10px] border border-white/90 bg-white/80 px-2.5 py-1.5">
                  <Search className="h-3.5 w-3.5 text-[#64748B]" />
                  <input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search sessions…"
                    aria-label="Search interviews"
                    className="min-w-0 flex-1 bg-transparent text-[12px] outline-none placeholder:text-[#64748B]/75"
                  />
                </div>
                <div className="flex flex-wrap gap-1">
                  {(["ALL", "ACTIVE", "PAUSED", "COMPLETED"] as SessionFilter[]).map((filter) => (
                    <button
                      type="button"
                      key={filter}
                      onClick={() => setSessionFilter(filter)}
                      className={`cursor-pointer rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                        sessionFilter === filter ? "bg-[#4F46E5] text-white" : "bg-white/75 text-[#64748B]"
                      }`}
                    >
                      {filter === "ALL" ? "All" : statusLabel(filter)}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap gap-1">
                  {(["ALL", "WEBSITE", "TELEGRAM"] as ChannelFilter[]).map((value) => (
                    <button
                      type="button"
                      key={value}
                      onClick={() => setChannelFilter(value)}
                      className={`cursor-pointer rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                        channelFilter === value ? "bg-[#2563EB] text-white" : "bg-white/75 text-[#64748B]"
                      }`}
                    >
                      {value === "ALL" ? "All channels" : statusLabel(value)}
                    </button>
                  ))}
                </div>
                <div className="space-y-1.5 pt-1">
                  {sessions.length === 0 ? (
                    <div className="rounded-[12px] border border-dashed border-[#CBD5E1] bg-white/50 p-4 text-center">
                      <MessageCircle className="mx-auto h-5 w-5 text-[#64748B]" />
                      <p className="mt-1.5 text-[12px] font-semibold text-[#0F172A]">No sessions yet</p>
                      <p className="mt-0.5 text-[11px] text-[#64748B]">Start a new interview or share a client link.</p>
                    </div>
                  ) : (
                    sessions.map((item, idx) => (
                      <button
                        type="button"
                        key={item.id}
                        onClick={() => void handleSelectSession(item.id)}
                        className={`w-full cursor-pointer rounded-[12px] border p-2.5 text-left transition ${
                          session?.id === item.id
                            ? "border-[#4F46E5]/50 bg-[#EDE9FE]/70 shadow-2xs"
                            : "border-white/90 bg-white/65 hover:bg-white/90"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-[12.5px] font-semibold text-[#0F172A]">
                            Interview #{sessions.length - idx}
                          </span>
                          <span
                            className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${statusTone(item.status)}`}
                          >
                            {statusLabel(item.status)}
                          </span>
                        </div>
                        <div className="mt-1 flex items-center justify-between text-[11px] text-[#64748B]">
                          <span>{statusLabel(item.channel)}</span>
                          <span>{formatDate(item.updatedAt)}</span>
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </div>
            }
            conversationHeader={
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="truncate text-[15px] font-bold text-[#0F172A]">
                      {activeProject.name} — {session ? statusLabel(session.status) : "Waiting for Session"}
                    </h2>
                    {session ? (
                      <PortalStatusPill
                        tone={
                          session.status === "COMPLETED" ? "emerald" : session.status === "PAUSED" ? "amber" : "blue"
                        }
                      >
                        {statusLabel(session.status)}
                      </PortalStatusPill>
                    ) : null}
                  </div>
                  <p className="truncate text-[11.5px] text-[#64748B]">
                    Read-only developer monitoring · Updated {formatDate(session?.updatedAt)}
                  </p>
                </div>
              </div>
            }
            conversationBody={
              !session ? (
                <div className="flex min-h-[320px] flex-col items-center justify-center text-center">
                  <Sparkles className="h-8 w-8 text-[#4F46E5]" />
                  <p className="mt-3 text-[14px] font-semibold text-[#0F172A]">No interview has started</p>
                  <p className="mt-1 max-w-sm text-[12.5px] leading-relaxed text-[#64748B]">
                    Create an interview session, then share the secure intake link with your client.
                  </p>
                </div>
              ) : turns.length === 0 ? (
                <div className="flex min-h-[320px] items-center justify-center text-[13.5px] text-[#64748B]">
                  The interview is ready; waiting for the client&apos;s first response.
                </div>
              ) : (
                <div data-tour-target="dev-interviews-conversation" className="space-y-3.5">
                  {turns.map((turn) => (
                    <div
                      key={turn.id}
                      className={`flex min-w-0 gap-2.5 ${turn.role === "CLIENT" ? "justify-end" : "justify-start"}`}
                    >
                      {turn.role !== "CLIENT" ? (
                        <span className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#EDE9FE] text-[#4F46E5]">
                          <Bot className="h-3.5 w-3.5" />
                        </span>
                      ) : null}
                      <div
                        className={`min-w-0 max-w-[82%] rounded-[14px] px-3.5 py-2.5 shadow-2xs ${
                          turn.role === "CLIENT"
                            ? "border border-[#BFDBFE]/80 bg-[#DBEAFE]/75 text-[#0F172A]"
                            : "border border-white/95 bg-white/90 text-[#0F172A]"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-[11px] font-bold text-[#0F172A]">
                            {turn.role === "CLIENT" ? "Client" : "CLARIVO AI"}
                          </span>
                          <time className="text-[10.5px] text-[#64748B]">{formatDate(turn.createdAt)}</time>
                        </div>
                        <p className="mt-1 text-[14px] leading-relaxed break-words whitespace-pre-wrap text-[#1E293B]">
                          {turn.content}
                        </p>
                      </div>
                      {turn.role === "CLIENT" ? (
                        <span className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#DBEAFE] text-[#2563EB]">
                          <UserRound className="h-3.5 w-3.5" />
                        </span>
                      ) : null}
                    </div>
                  ))}
                </div>
              )
            }
            conversationFooter={
              session ? (
                <div className="text-[12px] text-[#64748B]">
                  {session.currentQuestion ? (
                    <p className="break-words">
                      <span className="font-semibold text-[#0F172A]">Current client prompt:</span>{" "}
                      {session.currentQuestion.question}
                    </p>
                  ) : (
                    <span>The AI interview engine updates this conversation live as the client responds.</span>
                  )}
                </div>
              ) : undefined
            }
            rightTitle="Live Analysis"
            rightPanel={
              <div data-tour-target="dev-interviews-live-analysis" className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] text-[#64748B]">Persisted project signals</span>
                  <PortalStatusPill tone="emerald" dot>
                    {refreshing ? "Refreshing" : "Live"}
                  </PortalStatusPill>
                </div>

                <section className="space-y-2 border-t border-white/80 pt-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-[12.5px] font-bold text-[#0F172A]">Requirements ({requirements.length})</h3>
                    <Link
                      href={`/dashboard/requirements?projectId=${encodeURIComponent(activeProject.id)}`}
                      className="text-[11.5px] font-semibold text-[#4F46E5] hover:underline"
                    >
                      Open all →
                    </Link>
                  </div>
                  {requirements.length === 0 ? (
                    <p className="rounded-[10px] bg-white/60 p-2.5 text-[11.5px] text-[#64748B]">
                      No requirements persisted yet.
                    </p>
                  ) : (
                    <div className="space-y-1.5">
                      {requirements.slice(0, 6).map((requirement) => (
                        <div
                          key={requirement.id}
                          className="flex items-start gap-2 rounded-[10px] border border-white/85 bg-white/65 p-2 text-[12px]"
                        >
                          <span
                            className={`mt-1 h-2 w-2 shrink-0 rounded-full ${
                              requirement.classification === "CONFIRMED"
                                ? "bg-emerald-500"
                                : requirement.classification === "SUGGESTED"
                                  ? "bg-violet-500"
                                  : "bg-amber-500"
                            }`}
                          />
                          <span className="line-clamp-2 break-words text-[#334155]">{requirement.description}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                <section className="space-y-2 border-t border-white/80 pt-3">
                  <h3 className="text-[12.5px] font-bold text-[#0F172A]">
                    Open Clarifications ({openClarifications.length})
                  </h3>
                  {openClarifications.length === 0 ? (
                    <p className="text-[11.5px] text-[#64748B]">No unresolved clarifications.</p>
                  ) : (
                    <ul className="space-y-1.5">
                      {openClarifications.slice(0, 5).map((item) => (
                        <li key={item.id} className="rounded-[10px] bg-amber-50/75 p-2 text-[11.5px] text-amber-900">
                          {item.question}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                <section className="space-y-2 border-t border-white/80 pt-3">
                  <div className="flex items-center gap-1.5">
                    <Link2 className="h-3.5 w-3.5 text-[#2563EB]" />
                    <h3 className="text-[12.5px] font-bold text-[#0F172A]">Client Intake Link</h3>
                  </div>
                  {intakeLink ? (
                    <div className="space-y-1.5">
                      <div
                        data-tour-corroborated="step-05"
                        className="flex gap-1.5 rounded-[10px] border border-white/90 bg-white/80 p-1.5"
                      >
                        <input
                          readOnly
                          value={intakeLink.url}
                          className="min-w-0 flex-1 bg-transparent text-[11px] text-[#475569] outline-none"
                          aria-label="Client intake link"
                        />
                        <button
                          type="button"
                          data-tour-target="dev-copy-client-link"
                          onClick={() => void handleCopy()}
                          className="cursor-pointer rounded-md bg-[#DBEAFE] px-2 py-1 text-[#2563EB]"
                          aria-label="Copy client link"
                        >
                          {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                        </button>
                      </div>
                      <p className="text-[10.5px] text-[#64748B]">Expires {formatDate(intakeLink.expiresAt)}</p>
                    </div>
                  ) : (
                    <button
                      type="button"
                      data-tour-target="dev-create-client-link"
                      onClick={() => void handleCreateLink()}
                      disabled={linking}
                      className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-[10px] border border-[#BFDBFE] bg-[#DBEAFE]/70 px-3 py-2 text-[12px] font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE] disabled:opacity-60"
                    >
                      <Link2 className="h-3.5 w-3.5" />
                      {linking ? "Creating link…" : "Create Client Link"}
                    </button>
                  )}
                </section>

                <section className="space-y-2 border-t border-white/80 pt-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[12px] font-bold text-[#0F172A]">Automatic Report</span>
                    <span className="text-[11.5px] font-semibold text-[#475569]">
                      {report?.status ? statusLabel(report.status) : "Not started"}
                    </span>
                  </div>
                  {report?.status === "SUCCEEDED" ? (
                    <Link
                      href={`/dashboard/reports?projectId=${encodeURIComponent(activeProject.id)}`}
                      className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#4F46E5] hover:underline"
                    >
                      View AI Report <ExternalLink className="h-3 w-3" />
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
                      className="cursor-pointer text-[12px] font-semibold text-[#2563EB] hover:underline"
                    >
                      Retry report generation
                    </button>
                  ) : null}
                </section>
              </div>
            }
          />
        )}
      </div>
    </DashboardShell>
  );
}
