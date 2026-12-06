"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Lock, LogIn, Plus, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { clarivoApi, type AuthUser, type GuestAnalysisResult, type ProjectSummary } from "@/lib/api/endpoints";
import { ClarivoApiError } from "@/lib/api/errors";
import { DashboardBackground } from "./DashboardBackground";
import { DashboardOverview } from "./DashboardOverview";
import { DashboardShell } from "./DashboardShell";
import { DASHBOARD_NAV_ITEMS, type DashboardNavId } from "./DashboardSidebar";
import { GlassCard, GradientButton } from "./glass-primitives";

const SAMPLE_PREVIEW_PROJECTS: readonly ProjectSummary[] = [
  {
    id: "preview-1",
    name: "ServiceFlow Client Portal (Sample)",
    createdAt: "2026-12-05T10:00:00.000Z",
    role: "Sample",
  },
  {
    id: "preview-2",
    name: "Northstar Clinic Scheduler (Sample)",
    createdAt: "2026-12-04T15:30:00.000Z",
    role: "Sample",
  },
  {
    id: "preview-3",
    name: "FinOps Treasury Onboarding (Sample)",
    createdAt: "2026-12-02T09:15:00.000Z",
    role: "Sample",
  },
];

export interface DashboardWorkspaceClientProps {
  previewMode?: boolean;
}

export function DashboardWorkspaceClient({ previewMode = false }: DashboardWorkspaceClientProps) {
  const router = useRouter();
  const [activeNav, setActiveNav] = useState<DashboardNavId>("overview");
  const [searchQuery, setSearchQuery] = useState("");
  const [analysisResult, setAnalysisResult] = useState<GuestAnalysisResult | null>(null);

  const [authLoading, setAuthLoading] = useState(!previewMode);
  const [user, setUser] = useState<AuthUser | null>(null);

  const [projects, setProjects] = useState<readonly ProjectSummary[]>(previewMode ? SAMPLE_PREVIEW_PROJECTS : []);
  const [projectsLoading, setProjectsLoading] = useState(!previewMode);
  const [projectsError, setProjectsError] = useState<string | null>(null);

  const [newProjectModalOpen, setNewProjectModalOpen] = useState(false);
  const [newProjectName, setNewProjectName] = useState("");
  const [creatingProject, setCreatingProject] = useState(false);
  const [createProjectError, setCreateProjectError] = useState<string | null>(null);

  const loadProjects = useCallback(async (signal?: AbortSignal) => {
    setProjectsLoading(true);
    setProjectsError(null);
    try {
      const response = await clarivoApi.projects.list(signal);
      setProjects(response.projects);
    } catch (err) {
      if (err instanceof ClarivoApiError) {
        setProjectsError(err.message);
      } else {
        setProjectsError("Unable to load projects from the backend API.");
      }
    } finally {
      setProjectsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (previewMode) return;

    const hasSessionHint =
      typeof document !== "undefined" && document.cookie.split(";").some((c) => c.trim().startsWith("clarivo_csrf="));

    if (!hasSessionHint) {
      setUser(null);
      setAuthLoading(false);
      setProjectsLoading(false);
      return;
    }

    const controller = new AbortController();

    clarivoApi.auth
      .me(controller.signal)
      .then((res) => {
        setUser(res.user);
        setAuthLoading(false);
        void loadProjects(controller.signal);
      })
      .catch(() => {
        setUser(null);
        setAuthLoading(false);
        setProjectsLoading(false);
      });

    return () => controller.abort();
  }, [previewMode, loadProjects]);

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return projects;
    return projects.filter((p) => p.name.toLowerCase().includes(q));
  }, [projects, searchQuery]);

  const handleLogout = async () => {
    try {
      await clarivoApi.auth.logout();
    } finally {
      router.push("/login");
    }
  };

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newProjectName.trim();
    if (!trimmed) {
      setCreateProjectError("Project name is required.");
      return;
    }

    if (previewMode) {
      setProjects((prev) => [
        {
          id: `preview-${Date.now()}`,
          name: `${trimmed} (Sample)`,
          createdAt: new Date().toISOString(),
          role: "Sample",
        },
        ...prev,
      ]);
      setNewProjectName("");
      setNewProjectModalOpen(false);
      return;
    }

    setCreatingProject(true);
    setCreateProjectError(null);
    try {
      const idempotencyKey =
        typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `proj-${Date.now()}`;
      const res = await clarivoApi.projects.create(trimmed, idempotencyKey);
      setProjects((prev) => [res.project, ...prev]);
      setNewProjectName("");
      setNewProjectModalOpen(false);
    } catch (err) {
      if (err instanceof ClarivoApiError) {
        setCreateProjectError(err.message);
      } else {
        setCreateProjectError("Failed to create project.");
      }
    } finally {
      setCreatingProject(false);
    }
  };

  const handleSelectQuickPrompt = (promptId: string) => {
    if (promptId === "analyze") setActiveNav("overview");
    else if (promptId === "interview") setActiveNav("interviews");
    else if (promptId === "review") setActiveNav("requirements");
    else if (promptId === "explore") setActiveNav("blueprint");
  };

  if (!previewMode && authLoading) {
    return (
      <div className="clarivo-dashboard-scope relative flex min-h-dvh items-center justify-center p-4">
        <DashboardBackground />
        <GlassCard strong className="p-8 text-center">
          <p className="text-[14px] font-semibold text-[#10152E]">Verifying workspace session...</p>
        </GlassCard>
      </div>
    );
  }

  if (!previewMode && !user) {
    return (
      <div className="clarivo-dashboard-scope relative flex min-h-dvh items-center justify-center p-4">
        <DashboardBackground />
        <GlassCard strong className="w-full max-w-md p-7 text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#2563EB] to-[#7047EB] text-white shadow-md">
            <Lock className="h-5 w-5" />
          </span>
          <h1 className="mt-4 text-xl font-bold text-[#10152E]">Sign in to access your workspace</h1>
          <p className="mt-2 text-[13.5px] leading-relaxed text-[#526080]">
            The CLARIVO dashboard requires an authenticated session to view and manage your projects.
          </p>
          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
            <Link
              href="/login"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[linear-gradient(135deg,#2563EB_0%,#7047EB_100%)] px-5 py-2.5 text-[13.5px] font-semibold text-white shadow-[0_10px_24px_-6px_rgba(37,99,235,0.45)] hover:brightness-105"
            >
              <LogIn className="h-4 w-4" />
              <span>Sign In</span>
            </Link>
            <Link
              href="/signup"
              className="inline-flex items-center justify-center rounded-xl border border-white/90 bg-white/75 px-4 py-2.5 text-[13.5px] font-semibold text-[#10152E] hover:bg-white"
            >
              Create Account
            </Link>
          </div>
        </GlassCard>
      </div>
    );
  }

  const activeNavMeta = DASHBOARD_NAV_ITEMS.find((item) => item.id === activeNav);

  return (
    <>
      <DashboardShell
        activeNav={activeNav}
        onSelectNav={setActiveNav}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onNewProject={() => setNewProjectModalOpen(true)}
        onSelectQuickPrompt={handleSelectQuickPrompt}
        user={user}
        previewMode={previewMode}
        onLogout={handleLogout}
      >
        {activeNav === "overview" ? (
          <DashboardOverview
            projects={filteredProjects}
            projectsLoading={projectsLoading}
            projectsError={projectsError}
            analysisResult={analysisResult}
            onAnalysisComplete={setAnalysisResult}
            onSelectNav={setActiveNav}
            onCreateProject={() => setNewProjectModalOpen(true)}
            previewMode={previewMode}
          />
        ) : (
          <GlassCard strong className="p-6 sm:p-8">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#2563EB]">
              Workspace Module
            </p>
            <h2 className="mt-1.5 text-2xl font-bold text-[#10152E]">{activeNavMeta?.label ?? "Workspace"}</h2>
            <p className="mt-2 max-w-xl text-[13.5px] leading-relaxed text-[#526080]">
              This module view is scaffolded within the CLARIVO dashboard shell and will connect to project-level API
              workflows in the next workspace phase.
            </p>
            <div className="mt-5">
              <GradientButton size="sm" onClick={() => setActiveNav("overview")}>
                Return to Overview
              </GradientButton>
            </div>
          </GlassCard>
        )}
      </DashboardShell>

      {/* Lightweight New Project Modal */}
      {newProjectModalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            aria-hidden="true"
            onClick={() => setNewProjectModalOpen(false)}
            className="fixed inset-0 bg-[#10152E]/30 backdrop-blur-xs"
          />
          <GlassCard strong className="relative z-10 w-full max-w-md p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-[16px] font-bold text-[#10152E]">Create New Project</h2>
              <button
                type="button"
                onClick={() => setNewProjectModalOpen(false)}
                aria-label="Close modal"
                className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[#526080] hover:bg-white hover:text-[#10152E]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateProject} className="mt-4 space-y-3">
              <div>
                <label htmlFor="new-project-name" className="block text-[12px] font-semibold text-[#10152E]">
                  Project Name
                </label>
                <input
                  id="new-project-name"
                  type="text"
                  value={newProjectName}
                  onChange={(e) => {
                    setNewProjectName(e.target.value);
                    setCreateProjectError(null);
                  }}
                  placeholder="e.g., ServiceFlow Client Portal"
                  className="mt-1.5 h-10 w-full rounded-xl border border-white/90 bg-white/85 px-3 text-[13px] text-[#10152E] focus:border-[#2563EB]/50 focus:outline-none"
                />
              </div>

              {createProjectError ? (
                <p role="alert" className="text-[12px] font-medium text-rose-600">
                  {createProjectError}
                </p>
              ) : null}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setNewProjectModalOpen(false)}
                  className="cursor-pointer rounded-xl border border-white/90 bg-white/75 px-4 py-2 text-[13px] font-semibold text-[#526080] hover:bg-white"
                >
                  Cancel
                </button>
                <GradientButton type="submit" size="sm" disabled={creatingProject}>
                  <Plus className="h-4 w-4" />
                  <span>{creatingProject ? "Creating..." : "Create Project"}</span>
                </GradientButton>
              </div>
            </form>
          </GlassCard>
        </div>
      ) : null}
    </>
  );
}
