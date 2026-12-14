"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  Bot,
  Check,
  Clipboard,
  ExternalLink,
  FolderKanban,
  Link2,
  Loader2,
  Lock,
  MessageCircle,
  Plus,
  RefreshCw,
  Search,
  Send,
  UserRound,
  XCircle,
} from "lucide-react";
import { DEMO_SESSION_STORAGE_KEY } from "@/components/onboarding/DemoAccess";
import { PageGuidance, PageGuidanceTrigger } from "@/components/shared/PageGuidance";
import { DashboardBackground } from "@/components/dashboard/DashboardBackground";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { GlassCard, GradientButton } from "@/components/dashboard/glass-primitives";
import { DASHBOARD_NAV_ITEMS, type DashboardNavId } from "@/components/dashboard/DashboardSidebar";
import { ConversationWorkspace } from "@/components/portal/ConversationWorkspace";
import { PortalStatusPill } from "@/components/portal/PortalPrimitives";
import { setStoredDeveloperProjectId } from "@/lib/developer/selected-project";
import {
  clarivoApi,
  type AuthUser,
  type InterviewSessionView,
  type ProjectClarificationItem,
  type ProjectRequirementItem,
  type ProjectSummary,
} from "@/lib/api/endpoints";
import { ClarivoApiError } from "@/lib/api/errors";
import { projectPortalApi, type ProjectReportResponse } from "@/lib/api/portal-endpoints";

type ClientFilter = "ALL" | "ACTIVE" | "PAUSED" | "REVOKED";

function formatDate(value?: string | null) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    hour: "numeric",
    minute: "2-digit",
    day: "numeric",
    month: "short",
  }).format(new Date(value));
}

function label(value: string) {
  return value
    .replaceAll("_", " ")
    .toLowerCase()
    .replace(/(^|\s)\S/g, (letter) => letter.toUpperCase());
}

function tone(status: string) {
  const normalized = status.toUpperCase();
  if (normalized === "ACTIVE" || normalized === "SUCCEEDED") return "bg-emerald-100/80 text-emerald-700";
  if (normalized === "PAUSED" || normalized === "PENDING" || normalized === "RUNNING")
    return "bg-amber-100/85 text-amber-800";
  if (normalized === "REVOKED" || normalized === "FAILED") return "bg-rose-100/85 text-rose-700";
  return "bg-blue-100/80 text-blue-700";
}

function Notice({ children, error = false }: { children: ReactNode; error?: boolean }) {
  return (
    <div
      className={`flex items-center gap-2 rounded-2xl border px-4 py-3 text-[13px] ${error ? "border-rose-200 bg-rose-50/80 text-rose-800" : "border-white/85 bg-white/65 text-[#526080]"}`}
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

export function TelegramIntegrationClient() {
  const router = useRouter();
  const [guidanceOpen, setGuidanceOpen] = useState(false);
  const params = useSearchParams();
  const initialProject = useRef(params.get("projectId"));
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [projectId, setProjectId] = useState<string | null>(params.get("projectId"));
  const [requirements, setRequirements] = useState<ProjectRequirementItem[]>([]);
  const [clarifications, setClarifications] = useState<ProjectClarificationItem[]>([]);
  const [connections, setConnections] = useState<
    Array<{
      id: string;
      clientUserId: string;
      telegramChatId: string | null;
      status: string;
      createdAt: string;
      revokedAt: string | null;
    }>
  >([]);
  const [members, setMembers] = useState<Array<{ user: AuthUser; role: string }>>([]);
  const [session, setSession] = useState<InterviewSessionView | null>(null);
  const [turns, setTurns] = useState<NonNullable<InterviewSessionView["turns"]>>([]);
  const [report, setReport] = useState<ProjectReportResponse | null>(null);
  const [bot, setBot] = useState<{
    configured: boolean;
    mode: "webhook" | "polling";
    webhookConfigured: boolean;
    bot: { username: string | null; firstName: string } | null;
  } | null>(null);
  const [link, setLink] = useState<{ url: string; expiresAt: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [botError, setBotError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<ClientFilter>("ALL");
  const [showCrossChannel, setShowCrossChannel] = useState(false);
  const [copied, setCopied] = useState(false);
  const [linking, setLinking] = useState(false);
  const [creatingProject, setCreatingProject] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviting, setInviting] = useState(false);
  const sequence = useRef(0);

  const navigate = useCallback(
    (id: DashboardNavId) => {
      const item = DASHBOARD_NAV_ITEMS.find((nav) => nav.id === id);
      if (item) router.push(item.href);
    },
    [router],
  );

  const loadProject = useCallback(async (selectedId: string, background = false) => {
    const currentSequence = ++sequence.current;
    if (background) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const [
        detail,
        requirementsResult,
        clarificationsResult,
        connectionsResult,
        activeResult,
        overviewResult,
        reportResult,
      ] = await Promise.all([
        clarivoApi.projects.get(selectedId),
        clarivoApi.projects.requirements(selectedId),
        clarivoApi.projects.clarifications(selectedId),
        clarivoApi.projects.telegramConnections(selectedId),
        clarivoApi.projects.activeInterview(selectedId),
        projectPortalApi.overview(selectedId),
        projectPortalApi.report(selectedId),
      ]);
      if (currentSequence !== sequence.current) return;
      setMembers(detail.project.members ?? []);
      setRequirements(requirementsResult.requirements);
      setClarifications(clarificationsResult.clarifications);
      setConnections(connectionsResult.connections);
      const fallbackInterview = overviewResult.interviews[0] ?? null;
      const resolvedSession: InterviewSessionView | null =
        activeResult.session ??
        (fallbackInterview
          ? {
              id: fallbackInterview.id,
              projectId: selectedId,
              clientUserId: null,
              status: fallbackInterview.status,
              stateVersion: fallbackInterview.stateVersion,
              currentQuestion: null,
              remainingCriticalBlockers: 0,
              createdAt: fallbackInterview.updatedAt,
              updatedAt: fallbackInterview.updatedAt,
            }
          : null);
      setSession(resolvedSession);
      setReport(reportResult);
      if (resolvedSession) {
        const history = await clarivoApi.projects.interviewHistory(selectedId, resolvedSession.id);
        if (currentSequence === sequence.current) setTurns(history.turns);
      } else setTurns([]);
    } catch (cause) {
      if (currentSequence !== sequence.current) return;
      setError(
        cause instanceof ClarivoApiError || cause instanceof Error
          ? cause.message
          : "Unable to load Telegram project data.",
      );
    } finally {
      if (currentSequence === sequence.current) {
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
        setProjectId((current) => {
          if (current && projectList.some((item) => item.id === current)) return current;
          if (initialProject.current && projectList.some((item) => item.id === initialProject.current))
            return initialProject.current;
          return projectList[0]?.id ?? null;
        });
      } catch {
        if (!controller.signal.aborted) setUser(null);
      } finally {
        if (!controller.signal.aborted) setAuthChecked(true);
      }
    })();
    void clarivoApi.projects
      .status(controller.signal)
      .then((botStatus) => {
        if (!controller.signal.aborted) {
          setBot(botStatus);
          setBotError(null);
        }
      })
      .catch((cause) => {
        if (!controller.signal.aborted) {
          setBotError(
            cause instanceof ClarivoApiError || cause instanceof Error
              ? cause.message
              : "Unable to check Telegram bot status.",
          );
        }
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!projectId) {
      setLoading(false);
      return;
    }
    void loadProject(projectId);
    const interval = window.setInterval(() => void loadProject(projectId, true), 8000);
    return () => window.clearInterval(interval);
  }, [loadProject, projectId]);

  const filteredConnections = useMemo(() => {
    const query = search.trim().toLowerCase();
    return connections.filter((connection) => {
      const status = connection.status.toUpperCase();
      const matchesFilter = filter === "ALL" || status === filter;
      return (
        matchesFilter &&
        (!query ||
          connection.clientUserId.toLowerCase().includes(query) ||
          (connection.telegramChatId ?? "").includes(query))
      );
    });
  }, [connections, filter, search]);
  const clientMember = members.find((member) => member.role.toUpperCase() === "CLIENT");
  const openClarifications = clarifications.filter(
    (item) => !["RESOLVED", "CLOSED"].includes(item.status.toUpperCase()),
  );
  const activeProject = projects.find((project) => project.id === projectId) ?? null;

  const generateLink = async () => {
    if (!projectId || !clientMember) {
      setActionError("Add an authorized client member to this project before generating a Telegram link.");
      return;
    }
    setLinking(true);
    setActionError(null);
    try {
      const result = await clarivoApi.projects.createLinkToken(projectId, clientMember.user.id);
      const username = bot?.bot?.username ?? "GetClarivoBot";
      setLink({
        url: `https://t.me/${username}?start=${encodeURIComponent(result.token)}`,
        expiresAt: result.expiresAt,
      });
    } catch (cause) {
      setActionError(
        cause instanceof ClarivoApiError || cause instanceof Error
          ? cause.message
          : "Unable to generate a Telegram link.",
      );
    } finally {
      setLinking(false);
    }
  };

  const inviteClient = async () => {
    if (!projectId || !inviteEmail.trim()) {
      setActionError("Enter the client email before sending an invitation.");
      return;
    }
    setInviting(true);
    setActionError(null);
    try {
      const result = await clarivoApi.invitations.create(projectId, inviteEmail.trim());
      setInviteEmail("");
      if (result.member) {
        setActionError(`Client ${result.member.user.email} is now authorized for this project.`);
      } else if (result.invitation) {
        setActionError(
          `Invitation created for ${result.invitation.email}. Share: ${window.location.origin}${result.invitation.url}`,
        );
      }
      await loadProject(projectId, true);
    } catch (cause) {
      setActionError(
        cause instanceof ClarivoApiError || cause instanceof Error ? cause.message : "Unable to invite this client.",
      );
    } finally {
      setInviting(false);
    }
  };

  const createProject = async () => {
    setCreatingProject(true);
    setActionError(null);
    try {
      const result = await clarivoApi.projects.create(
        `Telegram Demo Project ${new Date().toLocaleDateString("en-CA")}`,
        crypto.randomUUID(),
      );
      setProjects((current) => [result.project, ...current]);
      setProjectId(result.project.id);
      router.push(`/dashboard/telegram?projectId=${encodeURIComponent(result.project.id)}`);
    } catch (cause) {
      setActionError(
        cause instanceof ClarivoApiError || cause instanceof Error ? cause.message : "Unable to create a project.",
      );
    } finally {
      setCreatingProject(false);
    }
  };

  const copyLink = async () => {
    if (!link) return;
    await navigator.clipboard.writeText(link.url);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  const logout = async () => {
    await clarivoApi.auth.logout().catch(() => undefined);
    router.push("/login");
  };

  if (!authChecked)
    return (
      <div className="clarivo-dashboard-scope relative flex min-h-dvh items-center justify-center">
        <DashboardBackground />
        <Notice>Loading Telegram Integration…</Notice>
      </div>
    );
  if (!user)
    return (
      <div className="clarivo-dashboard-scope relative flex min-h-dvh items-center justify-center p-4">
        <DashboardBackground />
        <GlassCard strong className="w-full max-w-md p-7 text-center">
          <Lock className="mx-auto h-8 w-8 text-[#2563EB]" />
          <h1 className="mt-4 text-xl font-bold">Sign in to manage Telegram</h1>
          <p className="mt-2 text-sm text-[#526080]">
            Telegram connections are restricted to authorized project collaborators.
          </p>
          <Link
            href="/login?next=/dashboard/telegram"
            className="mt-5 inline-flex rounded-xl bg-[linear-gradient(135deg,#2563EB,#7047EB)] px-5 py-2.5 text-sm font-semibold text-white"
          >
            Sign in
          </Link>
        </GlassCard>
      </div>
    );

  let demoWorkspace = user.email.endsWith("@demo.clarivo.invalid");
  try {
    demoWorkspace =
      demoWorkspace || Boolean(JSON.parse(window.sessionStorage.getItem(DEMO_SESSION_STORAGE_KEY) ?? "{}").demo);
  } catch {
    /* optional metadata */
  }

  return (
    <DashboardShell
      activeNav="telegram"
      onSelectNav={navigate}
      selectedProjectId={projectId}
      searchQuery={search}
      onSearchChange={setSearch}
      onNewProject={() => router.push("/dashboard?newProject=1")}
      user={user}
      isDemoWorkspace={demoWorkspace}
      showAnalystPanel={false}
      boundedHeight
      onLogout={() => void logout()}
    >
      <div className="flex min-h-0 flex-1 flex-col gap-3">
        <GlassCard strong className="flex shrink-0 flex-col justify-between gap-3 px-4 py-3 sm:flex-row sm:items-center sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-sky-100 text-sky-600">
              <Send className="h-4.5 w-4.5" />
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-[18px] font-bold tracking-tight text-[#0F172A] sm:text-[20px]">
                Telegram Integration
              </h1>
              <p className="text-[12px] leading-snug text-[#64748B]">
                Connect authorized clients to @{bot?.bot?.username ?? "GetClarivoBot"} without losing project context.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <PageGuidanceTrigger open={guidanceOpen} onToggle={() => setGuidanceOpen((prev) => !prev)} />
            <PortalStatusPill tone={bot?.configured ? "emerald" : "amber"} dot>
              Config: {bot ? (bot.configured ? "Configured" : "Not configured") : botError ? "Unavailable" : "Checking"}
            </PortalStatusPill>
            <PortalStatusPill tone={bot?.bot?.username ? "blue" : "slate"} dot>
              Bot: {bot?.bot?.username ? `@${bot.bot.username}` : "Unverified"}
            </PortalStatusPill>
            <PortalStatusPill tone={connections.some((c) => c.status !== "REVOKED") ? "emerald" : "slate"}>
              Clients: {connections.filter((c) => c.status !== "REVOKED").length}
            </PortalStatusPill>
            <div className="flex h-9 items-center gap-2 rounded-[10px] border border-white/95 bg-white/85 px-3">
              <FolderKanban className="h-4 w-4 text-[#4F46E5]" />
              <select
                aria-label="Select project"
                value={projectId ?? ""}
                onChange={(event) => {
                  setProjectId(event.target.value);
                  setStoredDeveloperProjectId(event.target.value);
                  router.push(`/dashboard/telegram?projectId=${encodeURIComponent(event.target.value)}`);
                }}
                className="max-w-[200px] bg-transparent text-[13px] font-semibold text-[#0F172A] focus:outline-none"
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
              onClick={() => projectId && void loadProject(projectId, true)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/95 bg-white/80 text-[#526080] hover:text-[#2563EB]"
              aria-label="Refresh Telegram data"
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
            </button>
          </div>
        </GlassCard>

        <PageGuidance
          controlledOpen={guidanceOpen}
          onControlledToggle={() => setGuidanceOpen((prev) => !prev)}
          hideTrigger
          pageTitle="Telegram Integration"
          purpose="Check Telegram bot status, generate project-bound Telegram links for authorized clients, and monitor Telegram interview turns."
          connectionHeading="How it connects to the project"
          connectionDetail="Messages sent through @GetClarivoBot write to the same project transcript and requirement extraction pipeline as Website Discovery."
          nextStep={
            projectId
              ? "Share a generated Telegram link with your client or inspect incoming messages in Client Interviews."
              : "Select a project to manage its Telegram client connections."
          }
          primaryAction={
            projectId
              ? { href: `/dashboard/interviews?projectId=${encodeURIComponent(projectId)}`, label: "Open Client Interviews" }
              : { href: "/dashboard", label: "Go to Overview" }
          }
        />

        <GlassCard className="flex flex-col gap-4 px-5 py-4 lg:flex-row lg:items-center lg:px-6">
          <div className="flex items-center gap-3 lg:min-w-[260px]">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-sky-100 text-sky-600">
              <Send className="h-5 w-5" />
            </span>
            <div>
              <p className="text-[14px] font-bold">CLARIVO Telegram Bot</p>
              <p className="text-xs text-[#526080]">@{bot?.bot?.username ?? "GetClarivoBot"}</p>
            </div>
            <span
              className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${bot?.configured ? "bg-emerald-100/80 text-emerald-700" : "bg-amber-100/80 text-amber-800"}`}
            >
              {bot ? (bot.configured ? "Connected" : "Not configured") : botError ? "Unavailable" : "Checking…"}
            </span>
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-2 lg:flex-row lg:items-center">
            <details className="min-w-0 flex-1 rounded-xl border border-white/90 bg-white/60 px-3 py-2 text-xs text-[#526080]">
              <summary className="flex cursor-pointer list-none items-center gap-2 font-semibold text-[#34405F]">
                <Link2 className="h-4 w-4 shrink-0 text-[#2563EB]" /> Optional manual client invitation
              </summary>
              <div className="mt-3 flex flex-col gap-2 lg:flex-row lg:items-center">
                <div className="flex min-w-0 flex-1 gap-2">
                  <input
                    type="email"
                    value={inviteEmail}
                    onChange={(event) => setInviteEmail(event.target.value)}
                    placeholder="client@email.com"
                    aria-label="Client email for invitation"
                    className="min-w-0 flex-1 rounded-lg border border-white/90 bg-white/75 px-2 py-1.5 text-[11px] outline-none focus:border-[#2563EB]"
                  />
                  <button
                    type="button"
                    onClick={() => void inviteClient()}
                    disabled={inviting || !projectId}
                    className="rounded-lg border border-blue-200 bg-blue-50/80 px-3 py-1.5 text-[11px] font-semibold text-[#2563EB] disabled:opacity-60"
                  >
                    {inviting ? "Inviting…" : "Invite Client"}
                  </button>
                </div>
                {link ? (
                  <>
                    <input
                      readOnly
                      value={link.url}
                      aria-label="Telegram client link"
                      className="min-w-0 flex-1 rounded-lg bg-white/75 px-2 py-1.5 text-[11px] outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => void copyLink()}
                      aria-label="Copy Telegram link"
                      className="rounded-lg bg-blue-50 p-1.5 text-[#2563EB]"
                    >
                      {copied ? <Check className="h-4 w-4" /> : <Clipboard className="h-4 w-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => window.open(link.url, "_blank", "noopener,noreferrer")}
                      className="inline-flex items-center justify-center gap-2 rounded-xl border border-blue-200 bg-blue-50/80 px-3 py-2 text-xs font-semibold text-[#2563EB]"
                    >
                      <ExternalLink className="h-4 w-4" /> Open
                    </button>
                  </>
                ) : null}
                <GradientButton
                  size="sm"
                  onClick={() => void generateLink()}
                  disabled={linking || !projectId || !clientMember}
                >
                  <Link2 className="h-4 w-4" /> {linking ? "Generating…" : link ? "Regenerate" : "Create link"}
                </GradientButton>
              </div>
              {!clientMember ? (
                <p className="mt-2 text-[11px] text-[#8190B0]">
                  Normal clients choose Telegram from Client Entry. Manual sharing requires an authorized CLIENT member.
                </p>
              ) : null}
            </details>
          </div>
        </GlassCard>

        {actionError ? (
          <Notice error>
            {actionError}
            <button type="button" className="ml-auto" onClick={() => setActionError(null)} aria-label="Dismiss error">
              <XCircle className="h-4 w-4" />
            </button>
          </Notice>
        ) : null}
        {botError ? <Notice error>Telegram status unavailable: {botError}</Notice> : null}
        {error ? (
          <Notice error>
            {error}
            <button
              type="button"
              className="ml-auto text-xs font-semibold underline"
              onClick={() => projectId && void loadProject(projectId)}
            >
              Retry
            </button>
          </Notice>
        ) : null}
        {!activeProject ? (
          <GlassCard className="p-10 text-center">
            <Send className="mx-auto h-8 w-8 text-sky-500" />
            <h2 className="mt-3 text-lg font-bold">No project selected</h2>
            <p className="mt-2 text-sm text-[#526080]">Create a project before connecting a Telegram client.</p>
            <GradientButton
              size="sm"
              className="mx-auto mt-5"
              onClick={() => void createProject()}
              disabled={creatingProject}
            >
              <Plus className="h-4 w-4" />
              {creatingProject ? "Creating…" : "Create Project"}
            </GradientButton>
          </GlassCard>
        ) : loading ? (
          <Notice>Loading persisted Telegram sessions…</Notice>
        ) : (
          <ConversationWorkspace
            leftTitle="Telegram Clients"
            messagesEndKey={connections.length > 0 || showCrossChannel ? turns.length : 0}
            leftPanel={
              <div className="space-y-2.5">
                <div className="flex items-center gap-2 rounded-[10px] border border-white/90 bg-white/80 px-2.5 py-1.5">
                  <Search className="h-3.5 w-3.5 text-[#64748B]" />
                  <input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search clients or chats…"
                    aria-label="Search connected clients"
                    className="min-w-0 flex-1 bg-transparent text-[12px] outline-none placeholder:text-[#64748B]/75"
                  />
                </div>
                <div className="flex flex-wrap gap-1">
                  {(["ALL", "ACTIVE", "PAUSED", "REVOKED"] as ClientFilter[]).map((value) => (
                    <button
                      type="button"
                      key={value}
                      onClick={() => setFilter(value)}
                      className={`cursor-pointer rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                        filter === value ? "bg-[#2563EB] text-white" : "bg-white/75 text-[#64748B]"
                      }`}
                    >
                      {label(value)}
                    </button>
                  ))}
                </div>
                <div className="space-y-1.5 pt-1">
                  {filteredConnections.length === 0 ? (
                    <div className="rounded-[12px] border border-dashed border-[#CBD5E1] bg-white/50 p-4 text-center">
                      <Send className="mx-auto h-5 w-5 text-[#64748B]" />
                      <p className="mt-1.5 text-[12px] font-semibold text-[#0F172A]">No connected Telegram clients</p>
                      <p className="mt-0.5 text-[11px] text-[#64748B]">
                        Clients connect via Client Entry or your generated link.
                      </p>
                    </div>
                  ) : (
                    filteredConnections.map((connection) => {
                      const member = members.find((item) => item.user.id === connection.clientUserId);
                      const isInternalDemoOrOwner =
                        !member ||
                        member.role !== "CLIENT" ||
                        member.user.email.endsWith("@demo.clarivo.invalid");
                      const displayClientLabel = isInternalDemoOrOwner
                        ? "Public Intake Client"
                        : member.user.email;
                      return (
                        <div key={connection.id} className="rounded-[12px] border border-white/90 bg-white/70 p-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <span
                              title={member?.user.email ?? displayClientLabel}
                              className="flex min-w-0 items-center gap-2 text-[12.5px] font-semibold text-[#0F172A]"
                            >
                              <Send className="h-3.5 w-3.5 shrink-0 text-sky-600" />
                              <span className="truncate">{displayClientLabel}</span>
                            </span>
                            <span
                              className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${tone(connection.status)}`}
                            >
                              {label(connection.status)}
                            </span>
                          </div>
                          <p className="mt-1.5 text-[11px] text-[#64748B]">
                            Connected {formatDate(connection.createdAt)}
                          </p>
                          <details className="mt-1 text-[10.5px] text-[#64748B]">
                            <summary className="cursor-pointer font-medium text-[#4F46E5] hover:underline">
                              Technical details
                            </summary>
                            <p className="mt-0.5 font-mono">
                              Chat ID: {connection.telegramChatId ?? "Pending link"}
                            </p>
                          </details>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            }
            conversationHeader={
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="truncate text-[15px] font-bold text-[#0F172A]">
                      {connections.length > 0
                        ? `Telegram Discovery — ${session ? label(session.status) : "Waiting for message"}`
                        : showCrossChannel
                          ? "Cross-Channel Project Discovery"
                          : "No Telegram Connection"}
                    </h2>
                    {connections.length > 0 && session ? (
                      <PortalStatusPill tone="blue">{label(session.status)}</PortalStatusPill>
                    ) : null}
                  </div>
                  <p className="truncate text-[11.5px] text-[#64748B]">
                    {connections.length > 0
                      ? "Live Telegram interview turns synced to project discovery."
                      : "Zero Telegram clients connected to this project."}
                  </p>
                </div>
                {connections.length === 0 && turns.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => setShowCrossChannel((v) => !v)}
                    className="cursor-pointer rounded-[8px] border border-[#E2E8F0] bg-white/85 px-2.5 py-1 text-[11.5px] font-semibold text-[#4F46E5] hover:bg-white"
                  >
                    {showCrossChannel ? "Hide Website History" : `Show Website History (${turns.length})`}
                  </button>
                ) : null}
              </div>
            }
            conversationBody={
              connections.length === 0 && !showCrossChannel ? (
                <div className="flex min-h-[320px] flex-col items-center justify-center text-center">
                  <Send className="h-8 w-8 text-sky-500" />
                  <p className="mt-3 text-[14px] font-semibold text-[#0F172A]">No Telegram client connected yet</p>
                  <p className="mt-1 max-w-md text-[12.5px] leading-relaxed text-[#64748B]">
                    Website discovery messages are kept separate so you never mistake web chats for Telegram
                    connections. Invite a client or share a public intake link so they can choose Telegram.
                  </p>
                </div>
              ) : turns.length === 0 ? (
                <div className="flex min-h-[320px] flex-col items-center justify-center text-center">
                  <MessageCircle className="h-8 w-8 text-[#4F46E5]" />
                  <p className="mt-3 text-[14px] font-semibold text-[#0F172A]">No messages persisted yet</p>
                  <p className="mt-1 max-w-sm text-[12.5px] text-[#64748B]">
                    Once the linked client sends a message, the conversation will appear here.
                  </p>
                </div>
              ) : (
                <div className="space-y-3.5">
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
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-[#0F172A]">
                            {turn.role === "CLIENT" ? "Client" : "CLARIVO AI"}{" "}
                            <span className="ml-1 rounded bg-white/80 px-1.5 py-0.5 text-[9.5px] font-semibold text-[#64748B]">
                              {turn.sourceChannel
                                ? turn.sourceChannel.toLowerCase().includes("telegram")
                                  ? "Telegram"
                                  : "Website"
                                : connections.length > 0
                                  ? "Shared Discovery"
                                  : "Website"}
                            </span>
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
              <div className="flex items-center gap-2 text-[12px] text-[#64748B]">
                <RefreshCw className={`h-3.5 w-3.5 text-emerald-600 ${refreshing ? "animate-spin" : ""}`} />
                <span>Syncing persisted project context every few seconds.</span>
              </div>
            }
            rightTitle="Live Discovery"
            rightPanel={
              <div className="space-y-4">
                <div className="space-y-2 rounded-[12px] border border-white/90 bg-white/70 p-3 text-[12px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#64748B]">Telegram connection</span>
                    <PortalStatusPill tone={connections.length > 0 ? "emerald" : "amber"}>
                      {connections.length > 0 ? `Connected (${connections.length})` : "Not connected"}
                    </PortalStatusPill>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#64748B]">Bot configuration</span>
                    <PortalStatusPill tone={bot?.configured ? "emerald" : "amber"}>
                      {bot?.configured ? "Configured" : "Not configured"}
                    </PortalStatusPill>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#64748B]">Bot health</span>
                    <PortalStatusPill tone={bot?.webhookConfigured ? "emerald" : "slate"}>
                      {bot?.webhookConfigured ? "Webhook verified" : "Unverified"}
                    </PortalStatusPill>
                  </div>
                  <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2">
                    <span className="text-[#64748B]">Project Discovery Lifecycle</span>
                    <PortalStatusPill tone={session?.status === "COMPLETED" ? "emerald" : "blue"}>
                      {session
                        ? connections.length === 0
                          ? `${label(session.status)} via Website`
                          : label(session.status)
                        : "Not started"}
                    </PortalStatusPill>
                  </div>
                </div>

                <section className="space-y-2 border-t border-white/80 pt-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-[12.5px] font-bold text-[#0F172A]">
                      Requirements ({requirements.length})
                    </h3>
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
                    Pending Clarifications ({openClarifications.length})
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
                  <div className="flex items-center justify-between">
                    <span className="text-[12px] font-bold text-[#0F172A]">Project Report</span>
                    <span className="text-[11.5px] font-semibold text-[#475569]">
                      {report?.status ? label(report.status) : "Not started"}
                    </span>
                  </div>
                  {report?.status === "SUCCEEDED" ? (
                    <Link
                      href={`/dashboard/reports?projectId=${encodeURIComponent(activeProject.id)}`}
                      className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#4F46E5] hover:underline"
                    >
                      View AI Report <ExternalLink className="h-3 w-3" />
                    </Link>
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
