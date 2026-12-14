"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, Loader2, Lock, LogIn, RefreshCw, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { clarivoApi, type AuthUser, type ProjectSummary } from "@/lib/api/endpoints";
import { ClarivoApiError } from "@/lib/api/errors";
import { redeemDemoPairFromCurrentUrl } from "@/lib/demo/pair-session";
import {
  getStoredDeveloperProjectId,
  pickPreferredDeveloperProjectId,
  setStoredDeveloperProjectId,
} from "@/lib/developer/selected-project";
import { projectPortalApi, type ProjectOverviewResponse } from "@/lib/api/portal-endpoints";
import { DEMO_SESSION_STORAGE_KEY } from "@/components/onboarding/DemoAccess";
import { useJudgeGuide } from "@/components/judge-guide/JudgeGuideProvider";
import { DashboardBackground } from "./DashboardBackground";
import { DashboardOverview } from "./DashboardOverview";
import { DeveloperConnectionRequestsPanel } from "./DeveloperConnectionRequestsPanel";
import { DashboardShell } from "./DashboardShell";
import { DASHBOARD_NAV_ITEMS, type DashboardNavId } from "./DashboardSidebar";
import type { WorkspaceTab } from "./OverviewHeroWorkspace";
import type { RequirementChangeItem } from "./RequirementsAndActivityRow";
import { GlassCard, GradientButton } from "./glass-primitives";
import { PageGuidance } from "@/components/shared/PageGuidance";
import { useDemoGuidanceContext } from "@/lib/demo/use-demo-guidance";

function makeIdempotencyKey(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function DashboardWorkspaceClient() {
  const router = useRouter();
  const { state: guideState, reportProjectContext, markActionCorroborated } = useJudgeGuide();
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const [authChecked, setAuthChecked] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authFailureKind, setAuthFailureKind] = useState<"none" | "unauthenticated" | "transient" | "demo_failed">("none");
  const [authErrorMessage, setAuthErrorMessage] = useState<string | null>(null);
  const [retryingAuth, setRetryingAuth] = useState(false);
  const demoCtx = useDemoGuidanceContext();
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [overviewsByProject, setOverviewsByProject] = useState<Record<string, ProjectOverviewResponse>>({});
  const [telegramConnectionsByProject, setTelegramConnectionsByProject] = useState<Record<string, number>>({});
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [requirementChanges, setRequirementChanges] = useState<RequirementChangeItem[]>([]);

  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [portalAccessDenied, setPortalAccessDenied] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceTab>("paste");
  const [workspaceExpanded, setWorkspaceExpanded] = useState(false);
  const [retryingJobId, setRetryingJobId] = useState<string | null>(null);

  // New Project Modal
  const [newProjectModalOpen, setNewProjectModalOpen] = useState(false);
  const [newProjectName, setNewProjectName] = useState("");
  const [creatingProject, setCreatingProject] = useState(false);
  const [createProjectError, setCreateProjectError] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("newProject") === "1") {
      setNewProjectModalOpen(true);
      params.delete("newProject");
      const next = params.toString();
      const nextUrl = next ? `${window.location.pathname}?${next}` : window.location.pathname;
      window.history.replaceState({}, "", nextUrl);
    }
  }, []);

  const loadWorkspaceData = useCallback(async (signal?: AbortSignal) => {
    setLoadingData(true);
    setDataError(null);
    setPortalAccessDenied(false);

    try {
      const { projects: fetchedProjects } = await clarivoApi.projects.list(signal);
      setProjects(fetchedProjects);
      let resolvedSelectedId: string | null = null;
      setSelectedProjectId((prev) => {
        const urlProjectId =
          typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("projectId") : null;
        const next = pickPreferredDeveloperProjectId(fetchedProjects, {
          urlProjectId,
          currentProjectId: prev,
        });
        resolvedSelectedId = next;
        if (next) setStoredDeveloperProjectId(next);
        return next;
      });

      // Unblock the primary dashboard immediately once projects are known; secondary
      // per-project overview/telegram cards hydrate progressively in the background.
      setLoadingData(false);

      const storedId = resolvedSelectedId ?? getStoredDeveloperProjectId();
      const targetIds = new Set<string>();
      if (storedId && fetchedProjects.some((p) => p.id === storedId)) {
        targetIds.add(storedId);
      }
      for (const p of fetchedProjects) {
        if (targetIds.size >= 4) break;
        targetIds.add(p.id);
      }
      const targetProjects = fetchedProjects.filter((p) => targetIds.has(p.id));
      void Promise.all(
        targetProjects.map(async (p) => {
          const [overviewResult, telegramResult] = await Promise.allSettled([
            projectPortalApi.overview(p.id, signal),
            clarivoApi.projects.telegramConnections(p.id, signal),
          ]);
          const activeTelegramCount =
            telegramResult.status === "fulfilled"
              ? telegramResult.value.connections.filter((c) => !c.revokedAt && c.status.toUpperCase() !== "REVOKED")
                  .length
              : 0;
          return {
            projectId: p.id,
            overview: overviewResult.status === "fulfilled" ? overviewResult.value : null,
            activeTelegramCount,
          };
        }),
      )
        .then((overviewEntries) => {
          if (signal?.aborted) return;
          const nextOverviews: Record<string, ProjectOverviewResponse> = {};
          const nextTelegramCounts: Record<string, number> = {};
          for (const entry of overviewEntries) {
            if (entry.overview) {
              nextOverviews[entry.projectId] = entry.overview;
            }
            nextTelegramCounts[entry.projectId] = entry.activeTelegramCount;
          }
          setOverviewsByProject(nextOverviews);
          setTelegramConnectionsByProject(nextTelegramCounts);
        })
        .catch(() => {
          // Ignore background overview hydration failure; primary workspace is already interactive.
        });
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      if (err instanceof ClarivoApiError && err.status === 403) {
        setProjects([]);
        setOverviewsByProject({});
        setTelegramConnectionsByProject({});
        setPortalAccessDenied(true);
        return;
      }
      setDataError(
        err instanceof ClarivoApiError || err instanceof Error
          ? err.message
          : "Unable to load workspace data. The backend may be waking up from cold start.",
      );
    } finally {
      setLoadingData(false);
    }
  }, []);

  const verifySession = useCallback(async (signal?: AbortSignal) => {
    let redeemedDemoPair = false;
    try {
      redeemedDemoPair = await redeemDemoPairFromCurrentUrl("DEVELOPER");
      if (typeof window !== "undefined") {
        const params = new URLSearchParams(window.location.search);
        const paramProjectId = params.get("projectId");
        const actionParam = params.get("action");
        if (paramProjectId) {
          setSelectedProjectId(paramProjectId);
        }
        if (actionParam === "analyze") {
          setWorkspaceTab("paste");
          setWorkspaceExpanded(true);
        } else if (actionParam === "interview") {
          setWorkspaceTab("interview");
          setWorkspaceExpanded(true);
        }
      }
      const mePromise = clarivoApi.auth.me(signal);
      const workspacePromise = loadWorkspaceData(signal);
      let meResult: Awaited<ReturnType<typeof clarivoApi.auth.me>>;
      try {
        meResult = await mePromise;
      } catch (authErr) {
        const isUnauth = authErr instanceof ClarivoApiError && (authErr.status === 401 || authErr.status === 403);
        if (
          isUnauth &&
          typeof document !== "undefined" &&
          document.cookie.includes("clarivo_demo_client_csrf=") &&
          !document.cookie.includes("clarivo_developer_csrf=")
        ) {
          await clarivoApi.demo.enterSandbox("DEVELOPER");
          meResult = await clarivoApi.auth.me(signal);
          await loadWorkspaceData(signal);
        } else {
          throw authErr;
        }
      }
      await workspacePromise;
      setUser(meResult.user);
      setAuthFailureKind("none");
      setAuthErrorMessage(null);
      setAuthChecked(true);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setUser(null);
      const isUnauthorized = err instanceof ClarivoApiError && (err.status === 401 || err.status === 403);
      const hasDemoHint =
        redeemedDemoPair ||
        Boolean(guideState?.active) ||
        (typeof document !== "undefined" &&
          (document.cookie.includes("clarivo_demo_dev_csrf=") || window.location.search.includes("demoPair=")));
      if (!isUnauthorized) {
        setAuthFailureKind("transient");
        setAuthErrorMessage(
          err instanceof ClarivoApiError || err instanceof Error
            ? err.message
            : "Unable to reach CLARIVO backend to verify your session. Please retry.",
        );
      } else if (hasDemoHint) {
        setAuthFailureKind("demo_failed");
        setAuthErrorMessage("Your demo developer session could not be verified. Retry to restore your demo workspace.");
      } else {
        setAuthFailureKind("unauthenticated");
        setAuthErrorMessage(null);
      }
      setAuthChecked(true);
    }
  }, [guideState?.active, loadWorkspaceData]);

  useEffect(() => {
    const controller = new AbortController();
    void verifySession(controller.signal);
    return () => controller.abort();
  }, [verifySession]);

  const handleRetryAuth = async () => {
    setRetryingAuth(true);
    try {
      if (authFailureKind === "demo_failed") {
        await clarivoApi.demo.enterSandbox("DEVELOPER");
      }
      await verifySession();
    } catch (err) {
      setAuthErrorMessage(
        err instanceof ClarivoApiError || err instanceof Error
          ? err.message
          : "Unable to restore your session. Please retry.",
      );
    } finally {
      setRetryingAuth(false);
    }
  };

  // Fetch revised requirement history details for the selected project
  useEffect(() => {
    const projectId = selectedProjectId ?? projects[0]?.id;
    if (!user || !projectId) {
      setRequirementChanges([]);
      return;
    }

    const controller = new AbortController();
    const projectName = projects.find((p) => p.id === projectId)?.name ?? "Selected Project";

    async function loadRequirementChanges(targetProjectId: string) {
      try {
        const { requirements } = await clarivoApi.projects.requirements(targetProjectId, controller.signal);
        const revised = requirements.filter((req) => (req.version ?? 1) > 1).slice(0, 3);
        if (revised.length === 0) {
          setRequirementChanges([]);
          return;
        }

        const changes = await Promise.all(
          revised.map(async (req): Promise<RequirementChangeItem> => {
            let previousDescription: string | null = null;
            let updatedAt = new Date().toISOString();
            try {
              const history = await clarivoApi.projects.requirementHistory(targetProjectId, req.id, controller.signal);
              const prev = history.versions.find((v) => v.version === history.currentVersion - 1);
              const curr = history.versions.find((v) => v.version === history.currentVersion);
              previousDescription = prev?.description ?? null;
              updatedAt = curr?.createdAt ?? updatedAt;
            } catch {
              // Ignore history read failures gracefully
            }

            return {
              id: req.id,
              projectName,
              previousDescription,
              newDescription: req.description ?? "Updated requirement",
              evidenceQuote: req.evidence?.[0]?.quotedText ?? null,
              approvalStatus: req.approvalStatus ?? "PENDING",
              updatedAt,
            };
          }),
        );

        setRequirementChanges(changes);
      } catch {
        setRequirementChanges([]);
      }
    }

    void loadRequirementChanges(projectId);
    return () => controller.abort();
  }, [user, selectedProjectId, projects]);

  // Bounded polling while any report job is PENDING or RUNNING (max 12 checks every 10s)
  const hasPendingJob = Object.values(overviewsByProject).some(
    (ov) => ov.reportJob?.status === "PENDING" || ov.reportJob?.status === "RUNNING",
  );

  useEffect(() => {
    if (!user || !hasPendingJob) return;
    let pollCount = 0;
    const interval = setInterval(() => {
      pollCount += 1;
      if (pollCount > 12) {
        clearInterval(interval);
        return;
      }
      void loadWorkspaceData();
    }, 10_000);
    return () => clearInterval(interval);
  }, [user, hasPendingJob, loadWorkspaceData]);

  const handleSelectNav = (id: DashboardNavId) => {
    if (id === "overview") return;
    const match = DASHBOARD_NAV_ITEMS.find((item) => item.id === id);
    if (match) {
      router.push(selectedProjectId ? `${match.href}?projectId=${encodeURIComponent(selectedProjectId)}` : match.href);
    }
  };

  const handleLogout = async () => {
    try {
      await clarivoApi.auth.logout();
    } finally {
      if (typeof window !== "undefined") {
        window.sessionStorage.removeItem(DEMO_SESSION_STORAGE_KEY);
      }
      setUser(null);
      router.push("/login");
    }
  };

  const handleRetryReport = async (projectId: string, jobId: string) => {
    setRetryingJobId(jobId);
    try {
      await projectPortalApi.retryReport(projectId, jobId, makeIdempotencyKey("retry"));
      await loadWorkspaceData();
    } catch (err) {
      setDataError(
        err instanceof ClarivoApiError || err instanceof Error ? err.message : "Failed to retry report generation.",
      );
    } finally {
      setRetryingJobId(null);
    }
  };

  const handleCreateProject = async () => {
    const trimmed = newProjectName.trim();
    if (!trimmed) {
      setCreateProjectError("Please enter a project name.");
      return;
    }

    setCreatingProject(true);
    setCreateProjectError(null);
    try {
      const { project } = await clarivoApi.projects.create(trimmed, makeIdempotencyKey("proj"));
      setSelectedProjectId(project.id);
      setStoredDeveloperProjectId(project.id);
      if (typeof window !== "undefined" && new URLSearchParams(window.location.search).has("projectId")) {
        const nextParams = new URLSearchParams(window.location.search);
        nextParams.set("projectId", project.id);
        window.history.replaceState({}, "", `${window.location.pathname}?${nextParams.toString()}`);
      }
      reportProjectContext(project.id, project.name);
      markActionCorroborated("step-03", `Created ${project.name}`);
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("clarivo:demo-project-updated"));
      }
      setNewProjectName("");
      setNewProjectModalOpen(false);
      await loadWorkspaceData();
    } catch (err) {
      setCreateProjectError(
        err instanceof ClarivoApiError || err instanceof Error
          ? err.message
          : "Could not create project. Please retry.",
      );
    } finally {
      setCreatingProject(false);
    }
  };

  if (!authChecked) {
    return (
      <div className="clarivo-dashboard-scope relative flex min-h-dvh items-center justify-center p-4">
        <DashboardBackground />
        <GlassCard strong className="flex items-center gap-3 px-6 py-4">
          <Loader2 className="h-5 w-5 animate-spin text-[#2563EB]" />
          <p className="text-[14px] font-semibold text-[#10152E]">Verifying workspace session...</p>
        </GlassCard>
      </div>
    );
  }

  if (!user) {
    const showRetryRecovery = authFailureKind === "transient" || authFailureKind === "demo_failed";
    return (
      <div className="clarivo-dashboard-scope relative flex min-h-dvh items-center justify-center p-4">
        <DashboardBackground />
        <GlassCard strong className="w-full max-w-md p-7 text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#2563EB] to-[#7047EB] text-white shadow-md">
            {showRetryRecovery ? <AlertCircle className="h-5 w-5" /> : <Lock className="h-5 w-5" />}
          </span>
          <h1 className="mt-4 text-xl font-bold text-[#10152E]">
            {showRetryRecovery ? "Unable to verify workspace session" : "Sign in to access your workspace"}
          </h1>
          <p className="mt-2 text-[13.5px] leading-relaxed text-[#526080]">
            {showRetryRecovery
              ? (authErrorMessage ?? "The backend may be waking up or your demo session expired. Retry to continue.")
              : "The CLARIVO Developer Portal requires an authenticated session to view and manage your projects."}
          </p>
          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
            {showRetryRecovery ? (
              <>
                <button
                  type="button"
                  onClick={() => void handleRetryAuth()}
                  disabled={retryingAuth}
                  className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-[linear-gradient(135deg,#2563EB_0%,#7047EB_100%)] px-5 py-2.5 text-[13.5px] font-semibold text-white shadow-[0_10px_24px_-6px_rgba(37,99,235,0.45)] hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-65"
                >
                  {retryingAuth ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                  <span>{authFailureKind === "demo_failed" ? "Retry Demo Session" : "Retry Connection"}</span>
                </button>
                <Link
                  href="/get-started"
                  className="inline-flex items-center justify-center rounded-xl border border-white/90 bg-white/75 px-4 py-2.5 text-[13.5px] font-semibold text-[#10152E] hover:bg-white"
                >
                  Back to Get Started
                </Link>
              </>
            ) : (
              <>
                <Link
                  href="/login?next=/dashboard"
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[linear-gradient(135deg,#2563EB_0%,#7047EB_100%)] px-5 py-2.5 text-[13.5px] font-semibold text-white shadow-[0_10px_24px_-6px_rgba(37,99,235,0.45)] hover:brightness-105"
                >
                  <LogIn className="h-4 w-4" />
                  <span>Sign In</span>
                </Link>
                <Link
                  href="/signup?next=/dashboard"
                  className="inline-flex items-center justify-center rounded-xl border border-white/90 bg-white/75 px-4 py-2.5 text-[13.5px] font-semibold text-[#10152E] hover:bg-white"
                >
                  Create Account
                </Link>
              </>
            )}
          </div>
        </GlassCard>
      </div>
    );
  }

  if (portalAccessDenied) {
    return (
      <div className="clarivo-dashboard-scope relative flex min-h-dvh items-center justify-center p-4">
        <DashboardBackground />
        <GlassCard strong className="w-full max-w-md p-7 text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-100 text-rose-700">
            <Lock className="h-5 w-5" />
          </span>
          <h1 className="mt-4 text-xl font-bold text-[#10152E]">Developer Portal access required</h1>
          <p className="mt-2 text-[13.5px] leading-relaxed text-[#526080]">
            This account is not authorized to manage developer projects. Sign in with a developer or collaborator
            account.
          </p>
          <Link
            href="/client/home"
            className="mt-6 inline-flex items-center justify-center rounded-xl bg-[linear-gradient(135deg,#2563EB_0%,#7047EB_100%)] px-5 py-2.5 text-[13.5px] font-semibold text-white"
          >
            Open Client Portal
          </Link>
        </GlassCard>
      </div>
    );
  }

  const notifications = Object.entries(overviewsByProject)
    .filter(([, ov]) => ov.reportJob?.status === "SUCCEEDED" || ov.blockers.length > 0)
    .map(([projectId, ov]) => ({
      id: projectId,
      title: ov.project?.name ?? "Project Update",
      detail:
        ov.reportJob?.status === "SUCCEEDED"
          ? "Automatic AI report is ready for review."
          : `${ov.blockers.length} open blocker(s) require developer review.`,
    }));

  let hasExplicitDemoMetadata = false;
  if (typeof window !== "undefined") {
    try {
      const rawDemo = window.sessionStorage.getItem(DEMO_SESSION_STORAGE_KEY);
      if (rawDemo) {
        const parsed = JSON.parse(rawDemo) as { demo?: boolean; userEmail?: string };
        hasExplicitDemoMetadata = Boolean(parsed.demo) && parsed.userEmail === user.email;
      }
    } catch {
      hasExplicitDemoMetadata = false;
    }
  }

  const isDemoWorkspace = hasExplicitDemoMetadata || user.email.endsWith("@demo.clarivo.invalid");

  return (
    <>
      <DashboardShell
        activeNav="overview"
        onSelectNav={handleSelectNav}
        selectedProjectId={selectedProjectId}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onNewProject={() => setNewProjectModalOpen(true)}
        onQuickStartGuide={() => {
          setWorkspaceTab("paste");
          setWorkspaceExpanded(true);
          setTimeout(() => textareaRef.current?.focus(), 80);
        }}
        user={user}
        isDemoWorkspace={isDemoWorkspace}
        notifications={notifications}
        showAnalystPanel={false}
        onLogout={handleLogout}
      >
        {dataError ? (
          <div
            role="alert"
            className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50/90 px-4 py-3 text-[13px] text-rose-800"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
              <span>{dataError}</span>
            </div>
            <button
              type="button"
              onClick={() => void loadWorkspaceData()}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg bg-rose-600 px-3 py-1 text-[12px] font-semibold text-white hover:brightness-105"
            >
              <RefreshCw className="h-3 w-3" />
              <span>Retry</span>
            </button>
          </div>
        ) : null}

        <div className="mb-3">
          <PageGuidance
            pageTitle="Developer Overview & Client Connections"
            purpose="Create or select projects, review incoming client connection requests, paste quick intake notes, and jump into active discovery."
            connectionHeading="What reaches your client"
            connectionDetail="When you accept a client's connection request, both portals share the same project so requirements, clarifications, and agreements stay synchronized."
            nextStep={
              projects.length === 0
                ? "Create a project with New Project or accept an incoming client connection request below."
                : selectedProjectId
                  ? "Open Client Interviews or Requirements for your selected project to review client messages and extracted scope."
                  : "Select a project below to inspect its requirements, clarifications, and readiness."
            }
            primaryAction={
              selectedProjectId
                ? { href: `/dashboard/interviews?projectId=${encodeURIComponent(selectedProjectId)}`, label: "Open Client Interviews" }
                : null
            }
            secondaryAction={
              demoCtx.isDemo && demoCtx.pairedPath
                ? { href: demoCtx.pairedPath, label: "Open Paired Client", externalTab: true }
                : null
            }
          />
        </div>
        <DashboardOverview
          user={user}
          isDemoWorkspace={isDemoWorkspace}
          projects={projects}
          overviewsByProject={overviewsByProject}
          telegramConnectionsByProject={telegramConnectionsByProject}
          requirementChanges={requirementChanges}
          selectedProjectId={selectedProjectId}
          pendingRequestsSlot={
            <DeveloperConnectionRequestsPanel
              compactPendingOnly
              onChanged={(acceptedProjectId) => {
                if (acceptedProjectId) {
                  setSelectedProjectId(acceptedProjectId);
                  setStoredDeveloperProjectId(acceptedProjectId);
                }
                return loadWorkspaceData();
              }}
            />
          }
          onSelectProject={(id) => {
            setSelectedProjectId(id);
            setStoredDeveloperProjectId(id);
            if (typeof window !== "undefined") {
              if (new URLSearchParams(window.location.search).has("projectId")) {
                const nextParams = new URLSearchParams(window.location.search);
                nextParams.set("projectId", id);
                window.history.replaceState({}, "", `${window.location.pathname}?${nextParams.toString()}`);
              }
              window.dispatchEvent(new CustomEvent("clarivo:demo-project-updated"));
            }
          }}
          searchQuery={searchQuery}
          loadingData={loadingData}
          workspaceTab={workspaceTab}
          onWorkspaceTabChange={setWorkspaceTab}
          workspaceExpanded={workspaceExpanded}
          onToggleWorkspace={setWorkspaceExpanded}
          textareaRef={textareaRef}
          retryingJobId={retryingJobId}
          onRetryReport={(projectId, jobId) => void handleRetryReport(projectId, jobId)}
          onRefreshWorkspace={() => loadWorkspaceData()}
          onNewProject={() => setNewProjectModalOpen(true)}
        />
      </DashboardShell>

      {newProjectModalOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-project-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <div
            aria-hidden="true"
            onClick={() => setNewProjectModalOpen(false)}
            className="fixed inset-0 bg-[#10152E]/30 backdrop-blur-xs"
          />
          <GlassCard strong className="relative z-10 w-full max-w-md p-6">
            <div className="flex items-center justify-between">
              <h2 id="new-project-modal-title" className="text-base font-bold text-[#10152E]">
                Create New Project
              </h2>
              <button
                type="button"
                onClick={() => setNewProjectModalOpen(false)}
                aria-label="Close modal"
                className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-[#526080] hover:bg-white/75"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-1.5 text-[12.5px] text-[#526080]">
              Name your project workspace to start analyzing client requests or generating interview links.
            </p>

            <input
              type="text"
              data-tour-target="dev-new-project-card"
              value={newProjectName}
              onChange={(e) => setNewProjectName(e.target.value)}
              placeholder="e.g. Clinic Booking Platform"
              aria-label="Project name"
              className="mt-4 w-full rounded-xl border border-white/95 bg-white/85 px-3.5 py-2.5 text-[13px] text-[#10152E] focus:border-[#2563EB] focus:outline-none"
            />

            {createProjectError ? (
              <p className="mt-2 text-[12px] font-medium text-rose-600">{createProjectError}</p>
            ) : null}

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setNewProjectModalOpen(false)}
                className="cursor-pointer rounded-xl border border-white/90 bg-white/70 px-4 py-2 text-[12.5px] font-semibold text-[#526080] hover:bg-white"
              >
                Cancel
              </button>
              <GradientButton
                data-tour-target="dev-create-project-btn"
                size="sm"
                onClick={() => void handleCreateProject()}
                disabled={creatingProject}
              >
                {creatingProject ? "Creating..." : "Create Project"}
              </GradientButton>
            </div>
          </GlassCard>
        </div>
      ) : null}
    </>
  );
}
