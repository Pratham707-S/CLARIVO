"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  Compass,
  Copy,
  FolderKanban,
  HelpCircle,
  ListChecks,
  Loader2,
  Lock,
  LogIn,
  MessageSquare,
  MessageSquarePlus,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  X,
} from "lucide-react";
import { DEMO_SESSION_STORAGE_KEY } from "@/components/onboarding/DemoAccess";
import { PageGuidance, PageGuidanceTrigger } from "@/components/shared/PageGuidance";
import { DashboardBackground } from "@/components/dashboard/DashboardBackground";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { DASHBOARD_NAV_ITEMS, type DashboardNavId } from "@/components/dashboard/DashboardSidebar";
import type { RequirementChangeItem } from "@/components/dashboard/RequirementsAndActivityRow";
import { GlassCard, GradientButton } from "@/components/dashboard/glass-primitives";
import {
  getStoredDeveloperProjectId,
  setStoredDeveloperProjectId,
} from "@/lib/developer/selected-project";
import {
  clarivoApi,
  type AuthUser,
  type ProjectClarificationItem,
  type ProjectConflictItem,
  type ProjectRequirementItem,
  type ProjectSourceMessage,
  type ProjectSummary,
} from "@/lib/api/endpoints";
import { ClarivoApiError } from "@/lib/api/errors";
import { projectPortalApi, type ProjectOverviewResponse } from "@/lib/api/portal-endpoints";
import { ClassificationCardsRow, type ClassificationFilter } from "./ClassificationCardsRow";
import { ClientRequestCard } from "./ClientRequestCard";
import { DiscoveredRequirementsCard } from "./DiscoveredRequirementsCard";
import { ConversationDrawer, RequirementDetailsDrawer } from "./DiscoveryDrawers";
import { ExpandableGovernanceSections } from "./ExpandableGovernanceSections";
import { KeyQuestionsBar } from "./KeyQuestionsBar";

function makeIdempotencyKey(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function DiscoveryStudioClient() {
  const router = useRouter();
  const [guidanceOpen, setGuidanceOpen] = useState(false);
  const searchParams = useSearchParams();
  const queryProjectId = searchParams.get("projectId");
  const initialQueryProjectIdRef = useRef<string | null>(queryProjectId);

  const [authChecked, setAuthChecked] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [projectsStatus, setProjectsStatus] = useState<"idle" | "loading" | "loaded" | "error">("idle");
  const [projectsError, setProjectsError] = useState<string | null>(null);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(queryProjectId);

  const [loadingProjectData, setLoadingProjectData] = useState(false);
  const [discoveryLoadedProjectId, setDiscoveryLoadedProjectId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const projectsRef = useRef<ProjectSummary[]>([]);
  projectsRef.current = projects;
  const requestSeqRef = useRef(0);
  const autoAnalyzedProjectsRef = useRef<Set<string>>(new Set());

  const [messages, setMessages] = useState<ProjectSourceMessage[]>([]);
  const [requirements, setRequirements] = useState<ProjectRequirementItem[]>([]);
  const [clarifications, setClarifications] = useState<ProjectClarificationItem[]>([]);
  const [conflicts, setConflicts] = useState<ProjectConflictItem[]>([]);
  const [overview, setOverview] = useState<ProjectOverviewResponse | null>(null);
  const [requirementChanges, setRequirementChanges] = useState<RequirementChangeItem[]>([]);

  const [activeFilter, setActiveFilter] = useState<ClassificationFilter>("ALL");
  const [activeTab, setActiveTab] = useState<"requirements" | "clarifications" | "conflicts" | "sources">("requirements");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedRequirement, setSelectedRequirement] = useState<ProjectRequirementItem | null>(null);
  const [conversationOpen, setConversationOpen] = useState(false);
  const [emptyInterviewNotice, setEmptyInterviewNotice] = useState<string | null>(null);

  const loadProjectDiscovery = useCallback(async (projectId: string, projectName: string, signal?: AbortSignal) => {
    const reqSeq = ++requestSeqRef.current;
    setLoadingProjectData(true);
    setLoadError(null);

    try {
      const [detailRes, reqRes, clarRes, confRes, ovRes] = await Promise.all([
        clarivoApi.projects.get(projectId, signal),
        clarivoApi.projects.requirements(projectId, signal),
        clarivoApi.projects.clarifications(projectId, signal),
        clarivoApi.projects.conflicts(projectId, signal),
        projectPortalApi.overview(projectId, signal),
      ]);

      if (signal?.aborted || reqSeq !== requestSeqRef.current) return;

      const loadedMessages = detailRes.project.messages ?? [];
      let loadedRequirements = reqRes.requirements;
      let loadedClarifications = clarRes.clarifications;
      let loadedConflicts = confRes.conflicts;
      let loadedOverview = ovRes;

      if (
        loadedMessages.length > 0 &&
        loadedRequirements.length === 0 &&
        !autoAnalyzedProjectsRef.current.has(projectId)
      ) {
        autoAnalyzedProjectsRef.current.add(projectId);
        try {
          await clarivoApi.projects.runAnalysis(projectId, makeIdempotencyKey("discovery-auto-analysis"));
          if (signal?.aborted || reqSeq !== requestSeqRef.current) return;
          const [nextReqRes, nextClarRes, nextConfRes, nextOvRes] = await Promise.all([
            clarivoApi.projects.requirements(projectId, signal),
            clarivoApi.projects.clarifications(projectId, signal),
            clarivoApi.projects.conflicts(projectId, signal),
            projectPortalApi.overview(projectId, signal),
          ]);
          if (signal?.aborted || reqSeq !== requestSeqRef.current) return;
          loadedRequirements = nextReqRes.requirements;
          loadedClarifications = nextClarRes.clarifications;
          loadedConflicts = nextConfRes.conflicts;
          loadedOverview = nextOvRes;
        } catch (analysisErr) {
          if (analysisErr instanceof DOMException && analysisErr.name === "AbortError") return;
          // Keep discovery view responsive even if background extraction could not run.
        }
      }

      setMessages(loadedMessages);
      setRequirements(loadedRequirements);
      setClarifications(loadedClarifications);
      setConflicts(loadedConflicts);
      setOverview(loadedOverview);
      setDiscoveryLoadedProjectId(projectId);

      // Load previous wording for revised requirements
      const revised = loadedRequirements.filter((r) => (r.version ?? 1) > 1).slice(0, 4);
      if (revised.length > 0) {
        const changes = await Promise.all(
          revised.map(async (req): Promise<RequirementChangeItem> => {
            let previousDescription: string | null = null;
            let updatedAt = new Date().toISOString();
            try {
              const hist = await clarivoApi.projects.requirementHistory(projectId, req.id, signal);
              const prev = hist.versions.find((v) => v.version === hist.currentVersion - 1);
              const curr = hist.versions.find((v) => v.version === hist.currentVersion);
              previousDescription = prev?.description ?? null;
              updatedAt = curr?.createdAt ?? updatedAt;
            } catch {
              // Keep graceful fallback
            }

            return {
              id: req.id,
              projectName,
              previousDescription,
              newDescription: req.description,
              evidenceQuote: req.evidence[0]?.quotedText ?? null,
              approvalStatus: req.approvalStatus,
              updatedAt,
            };
          }),
        );
        if (!signal?.aborted && reqSeq === requestSeqRef.current) {
          setRequirementChanges(changes);
        }
      } else if (!signal?.aborted && reqSeq === requestSeqRef.current) {
        setRequirementChanges([]);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      if (signal?.aborted || reqSeq !== requestSeqRef.current) return;
      setLoadError(
        err instanceof ClarivoApiError || err instanceof Error
          ? err.message
          : "Unable to load Discovery Studio records. Please retry.",
      );
    } finally {
      if (!signal?.aborted && reqSeq === requestSeqRef.current) {
        setLoadingProjectData(false);
      }
    }
  }, []);

  const loadProjectsList = useCallback(async (signal?: AbortSignal) => {
    setProjectsStatus("loading");
    setProjectsError(null);
    try {
      const { projects: fetched } = await clarivoApi.projects.list(signal);
      if (signal?.aborted) return;
      setProjects(fetched);
      setProjectsStatus("loaded");

      setSelectedProjectId((prev) => {
        if (prev && fetched.some((p) => p.id === prev)) return prev;
        const initialQuery = initialQueryProjectIdRef.current;
        if (initialQuery && fetched.some((p) => p.id === initialQuery)) return initialQuery;
        const stored = getStoredDeveloperProjectId();
        if (stored && fetched.some((p) => p.id === stored)) return stored;
        return fetched[0]?.id ?? null;
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      if (signal?.aborted) return;
      setProjectsStatus("error");
      setProjectsError(
        err instanceof ClarivoApiError || err instanceof Error
          ? err.message
          : "Unable to load workspace projects. Please retry.",
      );
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    async function init() {
      try {
        const me = await clarivoApi.auth.me(controller.signal);
        if (controller.signal.aborted) return;
        setUser(me.user);
        setAuthChecked(true);
        await loadProjectsList(controller.signal);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        if (controller.signal.aborted) return;
        setUser(null);
        setAuthChecked(true);
      }
    }

    void init();
    return () => controller.abort();
  }, [loadProjectsList]);

  useEffect(() => {
    if (!queryProjectId || projectsStatus !== "loaded") return;
    if (queryProjectId !== selectedProjectId && projectsRef.current.some((p) => p.id === queryProjectId)) {
      setSelectedProjectId(queryProjectId);
    }
  }, [queryProjectId, projectsStatus, selectedProjectId]);

  useEffect(() => {
    const userId = user?.id;
    if (!userId || !selectedProjectId) return;
    const match = projectsRef.current.find((p) => p.id === selectedProjectId);
    const controller = new AbortController();
    void loadProjectDiscovery(selectedProjectId, match?.name ?? "Selected Project", controller.signal);
    return () => controller.abort();
  }, [user?.id, selectedProjectId, loadProjectDiscovery]);

  const handleSelectProject = (projectId: string) => {
    setSelectedProjectId(projectId);
    setStoredDeveloperProjectId(projectId);
    setSelectedRequirement(null);
    setActiveFilter("ALL");
    router.replace(`/dashboard/discovery?projectId=${encodeURIComponent(projectId)}`);
  };

  const handleSelectNav = (id: DashboardNavId) => {
    if (id === "discovery") return;
    const match = DASHBOARD_NAV_ITEMS.find((item) => item.id === id);
    if (match) {
      const targetHref =
        selectedProjectId && match.id !== "overview"
          ? `${match.href}?projectId=${encodeURIComponent(selectedProjectId)}`
          : match.href;
      router.push(targetHref);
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

  const handleGenerateInterviewLink = async () => {
    if (!selectedProjectId) throw new Error("Select a project first.");
    const { token, expiresAt } = await clarivoApi.projects.createIntakeLink(selectedProjectId, 72);
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    return { url: `${origin}/client/intake?token=${encodeURIComponent(token)}`, expiresAt };
  };

  const handleDetectConflicts = async () => {
    if (!selectedProjectId) return;
    const { conflicts: detected } = await clarivoApi.projects.detectConflicts(selectedProjectId);
    setConflicts(detected);
  };

  const handleCreateQuickProject = async () => {
    const name = `Discovery ${new Date().toLocaleDateString("en-US", { month: "short", day: "numeric" })}`;
    const { project } = await clarivoApi.projects.create(name, makeIdempotencyKey("proj"));
    setProjects((prev) => [project, ...prev]);
    handleSelectProject(project.id);
  };

  if (!authChecked) {
    return (
      <div className="clarivo-dashboard-scope relative flex min-h-dvh items-center justify-center p-4">
        <DashboardBackground />
        <GlassCard strong className="flex items-center gap-3 px-6 py-4">
          <Loader2 className="h-5 w-5 animate-spin text-[#2563EB]" />
          <p className="text-[14px] font-semibold text-[#10152E]">Loading Discovery Studio...</p>
        </GlassCard>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="clarivo-dashboard-scope relative flex min-h-dvh items-center justify-center p-4">
        <DashboardBackground />
        <GlassCard strong className="w-full max-w-md p-7 text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#2563EB] to-[#7047EB] text-white shadow-md">
            <Lock className="h-5 w-5" />
          </span>
          <h1 className="mt-4 text-xl font-bold text-[#10152E]">Sign in to access Discovery Studio</h1>
          <p className="mt-2 text-[13.5px] leading-relaxed text-[#526080]">
            Discovery Studio requires an authenticated developer session to inspect project requirements and evidence.
          </p>
          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
            <Link
              href="/login?next=/dashboard/discovery"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[linear-gradient(135deg,#2563EB_0%,#7047EB_100%)] px-5 py-2.5 text-[13.5px] font-semibold text-white shadow-[0_10px_24px_-6px_rgba(37,99,235,0.45)] hover:brightness-105"
            >
              <LogIn className="h-4 w-4" />
              <span>Sign In</span>
            </Link>
            <Link
              href="/get-started"
              className="inline-flex items-center justify-center rounded-xl border border-white/90 bg-white/75 px-4 py-2.5 text-[13.5px] font-semibold text-[#10152E] hover:bg-white"
            >
              Judge Demo Access
            </Link>
          </div>
        </GlassCard>
      </div>
    );
  }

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

  const activeProject = projects.find((p) => p.id === selectedProjectId) ?? projects[0] ?? null;

  const counts = {
    CONFIRMED: requirements.filter((r) => r.classification === "CONFIRMED").length,
    UNCLEAR: requirements.filter((r) => r.classification === "UNCLEAR").length,
    MISSING: requirements.filter((r) => r.classification === "MISSING").length,
    SUGGESTED: requirements.filter((r) => r.classification === "SUGGESTED").length,
  };

  const queryFilteredRequirements = searchQuery.trim()
    ? requirements.filter((r) => r.description.toLowerCase().includes(searchQuery.trim().toLowerCase()))
    : requirements;

  const hasActiveInterview = Boolean(
    overview?.interviews.some((i) => ["ACTIVE", "IN_PROGRESS", "PAUSED", "CREATED"].includes(i.status.toUpperCase())),
  );

  const hasLoadedActiveDiscovery = Boolean(activeProject && discoveryLoadedProjectId === activeProject.id);
  const isInitialProjectLoading = Boolean(activeProject && !hasLoadedActiveDiscovery && !loadError);
  const isEmptyDiscovery = Boolean(
    hasLoadedActiveDiscovery && !loadError && messages.length === 0 && requirements.length === 0,
  );

  return (
    <>
      <DashboardShell
        activeNav="discovery"
        selectedProjectId={activeProject?.id ?? selectedProjectId}
        onSelectNav={handleSelectNav}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onNewProject={() => void handleCreateQuickProject()}
        user={user}
        isDemoWorkspace={isDemoWorkspace}
        showAnalystPanel={false}
        onLogout={handleLogout}
      >
        <div className="space-y-4 lg:space-y-5">
          {/* Discovery Studio Header + Active Project Selector */}
          <GlassCard
            strong
            className="flex flex-col justify-between gap-4 px-5 py-4 sm:flex-row sm:items-center sm:px-6"
          >
            <div className="flex items-start gap-3.5 sm:items-center">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/95 bg-indigo-50/90 text-[#7047EB] shadow-2xs">
                <Compass className="h-5 w-5" />
              </span>
              <div>
                <h1 className="font-display text-xl font-bold tracking-[-0.02em] text-[#10152E] sm:text-2xl">
                  Discovery Studio
                </h1>
                <p className="text-[12.5px] text-[#526080] sm:text-[13px]">
                  Understand your client&apos;s request, see what AI discovered, and know what needs clarity.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-center">
              <PageGuidanceTrigger open={guidanceOpen} onToggle={() => setGuidanceOpen((prev) => !prev)} />
              {projects.length > 0 ? (
                <>
                  <span className="flex h-9 items-center gap-2 rounded-xl border border-white/95 bg-white/80 px-3 shadow-2xs">
                    <FolderKanban className="h-4 w-4 shrink-0 text-[#2563EB]" />
                    <select
                      aria-label="Select project"
                      value={activeProject?.id ?? ""}
                      disabled={projects.length === 0}
                      onChange={(e) => handleSelectProject(e.target.value)}
                      className="max-w-[230px] cursor-pointer bg-transparent text-[13px] font-semibold text-[#10152E] focus:outline-none disabled:cursor-not-allowed disabled:opacity-70"
                    >
                      {projects.length === 0 ? (
                        <option value="">No projects yet</option>
                      ) : (
                        projects.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))
                      )}
                    </select>
                    <span className="rounded-full bg-emerald-100/85 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-700">
                      Active
                    </span>
                  </span>

                  <button
                    type="button"
                    onClick={() => activeProject && void loadProjectDiscovery(activeProject.id, activeProject.name)}
                    aria-label="Refresh discovery data"
                    className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-white/95 bg-white/80 text-[#526080] hover:bg-white hover:text-[#2563EB]"
                  >
                    <RefreshCw className={`h-4 w-4 ${loadingProjectData ? "animate-spin" : ""}`} />
                  </button>
                </>
              ) : null}
            </div>
          </GlassCard>

          <PageGuidance
            controlledOpen={guidanceOpen}
            onControlledToggle={() => setGuidanceOpen((prev) => !prev)}
            hideTrigger
            pageTitle="Discovery Studio"
            purpose="Paste raw client messages, run AI requirement extraction, and see what CLARIVO discovered or flagged as unclear."
            connectionHeading="How it connects to the project"
            connectionDetail="Extracted requirements, source evidence, and clarification questions feed directly into Requirements, Project Brief, and the Client Portal."
            nextStep={
              activeProject
                ? "Review extracted requirements and resolve open clarifications in Requirements or Client Interviews."
                : "Create or select a project to start analyzing client requests."
            }
            primaryAction={
              activeProject
                ? { href: `/dashboard/requirements?projectId=${encodeURIComponent(activeProject.id)}`, label: "Review Requirements" }
                : { href: "/dashboard", label: "Go to Overview" }
            }
          />

          {loadError ? (
            <div
              role="alert"
              className="flex items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50/90 px-4 py-3 text-[13px] text-rose-800"
            >
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
                <span>{loadError}</span>
              </div>
              {activeProject ? (
                <button
                  type="button"
                  onClick={() => void loadProjectDiscovery(activeProject.id, activeProject.name)}
                  className="shrink-0 cursor-pointer rounded-lg bg-rose-600 px-3 py-1 text-[12px] font-semibold text-white hover:brightness-105"
                >
                  Retry
                </button>
              ) : null}
            </div>
          ) : null}

          {/* Four Interactive Classification Cards */}
          <ClassificationCardsRow
            counts={counts}
            activeFilter={activeFilter}
            onSelectFilter={(filter) => {
              setActiveFilter(filter);
              setActiveTab("requirements");
            }}
            loading={projectsStatus === "loading" || isInitialProjectLoading}
          />

          {projectsStatus === "idle" || projectsStatus === "loading" ? (
            <GlassCard className="flex items-center justify-center gap-3 p-8 text-center">
              <Loader2 className="h-5 w-5 animate-spin text-[#2563EB]" />
              <p className="text-[14px] font-semibold text-[#10152E]">Loading workspace projects...</p>
            </GlassCard>
          ) : projectsStatus === "error" ? (
            <GlassCard className="p-8 text-center">
              <p className="text-[15px] font-bold text-[#10152E]">Could not load workspace projects.</p>
              <p className="mt-1 text-[13px] text-[#526080]">
                {projectsError ?? "The backend may be waking up or temporarily unreachable."}
              </p>
              <div className="mt-4 flex justify-center">
                <GradientButton size="sm" onClick={() => void loadProjectsList()} className="rounded-full px-5">
                  Retry
                </GradientButton>
              </div>
            </GlassCard>
          ) : !activeProject ? (
            <GlassCard className="p-8 text-center">
              <p className="text-[15px] font-bold text-[#10152E]">No projects in your workspace yet.</p>
              <p className="mt-1 text-[13px] text-[#526080]">
                Create a project or start from the Overview Dashboard to run AI requirement discovery.
              </p>
              <div className="mt-4 flex justify-center gap-3">
                <GradientButton size="sm" onClick={() => void handleCreateQuickProject()} className="rounded-full px-5">
                  Create Project
                </GradientButton>
                <Link
                  href="/dashboard"
                  className="inline-flex items-center rounded-full border border-white bg-white/85 px-5 py-2 text-[13px] font-semibold text-[#10152E] hover:bg-white"
                >
                  Go to Overview
                </Link>
              </div>
            </GlassCard>
          ) : isInitialProjectLoading ? (
            <GlassCard className="flex items-center justify-center gap-3 p-8 text-center">
              <Loader2 className="h-5 w-5 animate-spin text-[#2563EB]" />
              <p className="text-[14px] font-semibold text-[#10152E]">
                Loading discovery data for {activeProject.name}...
              </p>
            </GlassCard>
          ) : !hasLoadedActiveDiscovery && loadError ? (
            <GlassCard className="p-8 text-center">
              <p className="text-[15px] font-bold text-[#10152E]">Unable to load discovery results.</p>
              <p className="mt-1 text-[13px] text-[#526080]">{loadError}</p>
              <div className="mt-4 flex justify-center">
                <GradientButton
                  size="sm"
                  onClick={() => void loadProjectDiscovery(activeProject.id, activeProject.name)}
                  className="rounded-full px-5"
                >
                  Retry
                </GradientButton>
              </div>
            </GlassCard>
          ) : isEmptyDiscovery ? (
            <GlassCard className="flex flex-col items-center p-8 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/95 bg-indigo-50/90 text-[#7047EB] shadow-2xs">
                <Sparkles className="h-6 w-6" />
              </span>
              <h2 className="mt-3.5 text-[16px] font-bold text-[#10152E]">No discovery results yet.</h2>
              <p className="mt-1 max-w-md text-[13px] text-[#526080]">
                Analyze a client request or start an AI interview to discover project requirements.
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                <Link
                  href={`/dashboard?action=analyze&projectId=${encodeURIComponent(activeProject.id)}`}
                  className="inline-flex items-center gap-2 rounded-full bg-[linear-gradient(135deg,#2563EB_0%,#7047EB_100%)] px-5 py-2.5 text-[13px] font-semibold text-white shadow-sm hover:brightness-105"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>Analyze a Request</span>
                </Link>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      const link = await handleGenerateInterviewLink();
                      setEmptyInterviewNotice(link.url);
                    } catch (err) {
                      setLoadError(err instanceof Error ? err.message : "Could not generate interview link.");
                    }
                  }}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-white/95 bg-white/85 px-5 py-2.5 text-[13px] font-semibold text-[#10152E] shadow-2xs hover:bg-white hover:text-[#7047EB]"
                >
                  <MessageSquarePlus className="h-4 w-4" />
                  <span>Interview a Client</span>
                </button>
              </div>
              {emptyInterviewNotice ? (
                <div className="mt-4 w-full max-w-lg rounded-xl border border-blue-200 bg-white/90 p-3 text-left text-[12px]">
                  <p className="font-semibold text-[#10152E]">Client Interview Link Generated:</p>
                  <p className="mt-1 break-all font-mono text-[11px] text-[#2563EB]">{emptyInterviewNotice}</p>
                </div>
              ) : null}
            </GlassCard>
          ) : (
            <>
              {/* Clean Tabbed Discovery Classifications */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/95 bg-white/75 px-3 py-2.5 shadow-2xs backdrop-blur-md">
                <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Discovery classifications">
                  {[
                    {
                      id: "requirements" as const,
                      label: "Requirements",
                      count: queryFilteredRequirements.length,
                      icon: ListChecks,
                    },
                    {
                      id: "clarifications" as const,
                      label: "Clarifications",
                      count: `${clarifications.filter((c) => c.status === "OPEN").length}/${clarifications.length}`,
                      icon: HelpCircle,
                    },
                    {
                      id: "conflicts" as const,
                      label: "Conflicts",
                      count: conflicts.length,
                      icon: ShieldAlert,
                    },
                    {
                      id: "sources" as const,
                      label: "Sources",
                      count: messages.length,
                      icon: MessageSquare,
                    },
                  ].map((tab) => {
                    const Icon = tab.icon;
                    const active = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setActiveTab(tab.id)}
                        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-[12.5px] font-semibold transition-all ${
                          active
                            ? "bg-[linear-gradient(135deg,#2563EB_0%,#7047EB_100%)] text-white shadow-2xs"
                            : "text-[#526080] hover:bg-white/90 hover:text-[#10152E]"
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        <span>{tab.label}</span>
                        <span
                          className={`rounded-full px-1.5 py-0.5 text-[10.5px] font-bold ${
                            active ? "bg-white/20 text-white" : "bg-slate-100 text-[#526080]"
                          }`}
                        >
                          {tab.count}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={`/dashboard/requirements?projectId=${encodeURIComponent(activeProject.id)}`}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200/80 bg-indigo-50/85 px-3 py-1.5 text-[12px] font-semibold text-[#4F46E5] hover:bg-indigo-100/80"
                  >
                    <span>Review in Requirements</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>

              {activeTab === "requirements" ? (
                <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2 lg:gap-5">
                  <ClientRequestCard
                    messages={messages}
                    highlightedQuote={selectedRequirement?.evidence?.[0]?.quotedText ?? null}
                    highlightedMessageId={selectedRequirement?.evidence?.[0]?.sourceMessageId ?? null}
                    onOpenConversation={() => setConversationOpen(true)}
                  />

                  <DiscoveredRequirementsCard
                    projectId={activeProject.id}
                    requirements={queryFilteredRequirements}
                    activeFilter={activeFilter}
                    onResetFilter={() => setActiveFilter("ALL")}
                    selectedRequirementId={selectedRequirement?.id ?? null}
                    onSelectRequirement={(req) => setSelectedRequirement(req)}
                  />
                </div>
              ) : null}

              {activeTab === "clarifications" ? (
                <KeyQuestionsBar
                  projectId={activeProject.id}
                  clarifications={clarifications}
                  requirements={requirements}
                  hasActiveInterview={hasActiveInterview}
                  onGenerateInterviewLink={handleGenerateInterviewLink}
                />
              ) : null}

              {activeTab === "conflicts" ? (
                <ExpandableGovernanceSections
                  projectId={activeProject.id}
                  conflicts={conflicts}
                  messages={messages}
                  requirementChanges={requirementChanges}
                  onDetectConflicts={handleDetectConflicts}
                  onAskClientConflict={async () => {
                    const link = await handleGenerateInterviewLink();
                    setEmptyInterviewNotice(link.url);
                  }}
                />
              ) : null}

              {activeTab === "sources" ? (
                <ClientRequestCard
                  messages={messages}
                  highlightedQuote={selectedRequirement?.evidence?.[0]?.quotedText ?? null}
                  highlightedMessageId={selectedRequirement?.evidence?.[0]?.sourceMessageId ?? null}
                  onOpenConversation={() => setConversationOpen(true)}
                />
              ) : null}

              {emptyInterviewNotice ? (
                <div className="flex flex-col justify-between gap-3 rounded-2xl border border-blue-200/90 bg-white/90 px-4 py-3 text-[12px] shadow-2xs sm:flex-row sm:items-center">
                  <div className="min-w-0">
                    <p className="font-semibold text-[#10152E]">Client Conflict-Clarification Link Generated:</p>
                    <p className="mt-0.5 break-all font-mono text-[11px] text-[#2563EB]">{emptyInterviewNotice}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void navigator.clipboard?.writeText(emptyInterviewNotice)}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50/80 px-2.5 py-1 text-[11.5px] font-semibold text-[#2563EB] hover:bg-indigo-100"
                    >
                      <Copy className="h-3 w-3" />
                      <span>Copy</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setEmptyInterviewNotice(null)}
                      aria-label="Dismiss interview link notice"
                      className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-[#526080] hover:text-[#10152E]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ) : null}
            </>
          )}
        </div>
      </DashboardShell>

      {activeProject ? (
        <>
          <RequirementDetailsDrawer
            projectId={activeProject.id}
            requirement={selectedRequirement}
            clarifications={clarifications}
            onClose={() => setSelectedRequirement(null)}
            onUpdated={() => loadProjectDiscovery(activeProject.id, activeProject.name)}
          />

          <ConversationDrawer
            open={conversationOpen}
            projectName={activeProject.name}
            messages={messages}
            onClose={() => setConversationOpen(false)}
          />
        </>
      ) : null}
    </>
  );
}
