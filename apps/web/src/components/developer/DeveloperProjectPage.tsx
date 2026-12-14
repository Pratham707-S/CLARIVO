"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, Loader2, LogIn } from "lucide-react";
import { DEMO_SESSION_STORAGE_KEY } from "@/components/onboarding/DemoAccess";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { DASHBOARD_NAV_ITEMS, type DashboardNavId } from "@/components/dashboard/DashboardSidebar";
import { GlassCard, GradientButton } from "@/components/dashboard/glass-primitives";
import { clarivoApi, type AuthUser, type ProjectDetail, type ProjectSummary } from "@/lib/api/endpoints";
import { ClarivoApiError } from "@/lib/api/errors";
import { getStoredDeveloperProjectId, setStoredDeveloperProjectId } from "@/lib/developer/selected-project";

export function useDeveloperProjectData() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryProjectId = searchParams.get("projectId");
  const [authChecked, setAuthChecked] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(queryProjectId);
  const [project, setProject] = useState<ProjectDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadProject = useCallback(async (projectId: string, background = false) => {
    if (background) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const result = await clarivoApi.projects.get(projectId);
      setProject(result.project);
    } catch (err) {
      setError(err instanceof ClarivoApiError || err instanceof Error ? err.message : "Unable to load this project.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const [me, result] = await Promise.all([
          clarivoApi.auth.me(controller.signal),
          clarivoApi.projects.list(controller.signal),
        ]);
        if (controller.signal.aborted) return;
        setUser(me.user);
        setProjects(result.projects);
        setSelectedProjectId((current) => {
          const stored = getStoredDeveloperProjectId();
          const preferred =
            (queryProjectId && result.projects.some((item) => item.id === queryProjectId) ? queryProjectId : null) ??
            (current && result.projects.some((item) => item.id === current) ? current : null) ??
            (stored && result.projects.some((item) => item.id === stored) ? stored : null) ??
            result.projects[0]?.id ??
            null;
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
  }, [queryProjectId]);

  const refreshProjectsAndSelect = useCallback(
    async (preferredId?: string) => {
      try {
        const result = await clarivoApi.projects.list();
        setProjects(result.projects);
        const nextId =
          (preferredId && result.projects.some((item) => item.id === preferredId) ? preferredId : null) ??
          selectedProjectId ??
          result.projects[0]?.id ??
          null;
        if (nextId) {
          setSelectedProjectId(nextId);
          setStoredDeveloperProjectId(nextId);
          if (typeof window !== "undefined") {
            router.replace(`${window.location.pathname}?projectId=${encodeURIComponent(nextId)}`);
          }
        }
      } catch {
        // Ignore transient refresh failure; existing project list remains visible.
      }
    },
    [router, selectedProjectId],
  );

  useEffect(() => {
    if (!selectedProjectId) {
      setProject(null);
      setLoading(false);
      return;
    }
    void loadProject(selectedProjectId);
    const timer = window.setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      void loadProject(selectedProjectId, true);
    }, 15000);
    return () => window.clearInterval(timer);
  }, [loadProject, selectedProjectId]);

  function selectProject(projectId: string) {
    setSelectedProjectId(projectId || null);
    setStoredDeveloperProjectId(projectId || null);
    router.replace(`${window.location.pathname}?projectId=${encodeURIComponent(projectId)}`);
  }

  function navigate(id: DashboardNavId) {
    const item = DASHBOARD_NAV_ITEMS.find((nav) => nav.id === id);
    if (item) {
      router.push(selectedProjectId && id !== "overview" ? `${item.href}?projectId=${encodeURIComponent(selectedProjectId)}` : item.href);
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

  return {
    router,
    authChecked,
    user,
    projects,
    selectedProjectId,
    project,
    loading,
    refreshing,
    error,
    loadProject,
    selectProject,
    refreshProjectsAndSelect,
    navigate,
    logout,
  };
}

export function DeveloperProjectShell({
  activeNav,
  data,
  children,
}: {
  activeNav: DashboardNavId;
  data: ReturnType<typeof useDeveloperProjectData>;
  children: ReactNode;
}) {
  if (!data.authChecked) return <LoadingState text="Loading workspace..." />;
  if (!data.user) return <AuthState />;
  const isDemoWorkspace = data.user.email.endsWith("@demo.clarivo.invalid");
  return (
    <DashboardShell
      activeNav={activeNav}
      onSelectNav={data.navigate}
      selectedProjectId={data.selectedProjectId}
      searchQuery=""
      onSearchChange={() => undefined}
      onNewProject={() => data.router.push("/dashboard?newProject=1")}
      user={data.user}
      isDemoWorkspace={isDemoWorkspace}
      showAnalystPanel={false}
      onLogout={() => void data.logout()}
    >
      {children}
    </DashboardShell>
  );
}

export function ProjectSelector({
  projects,
  selectedProjectId,
  onChange,
}: {
  projects: ProjectSummary[];
  selectedProjectId: string | null;
  onChange: (id: string) => void;
}) {
  return (
    <select
      aria-label="Select project"
      value={selectedProjectId ?? ""}
      disabled={projects.length === 0}
      onChange={(event) => onChange(event.target.value)}
      className="h-10 w-full min-w-[170px] max-w-full shrink-0 truncate rounded-xl border border-white/90 bg-white/75 px-3 text-sm font-semibold text-[#10152E] outline-none disabled:cursor-not-allowed disabled:opacity-70 sm:w-auto sm:max-w-[240px]"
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
  );
}

export function PageHeader({
  icon,
  title,
  subtitle,
  actions,
}: {
  icon: ReactNode;
  title: string;
  subtitle: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
      <div className="flex min-w-0 items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-white/90 bg-indigo-50/90 text-[#7047EB] shadow-2xs">
          {icon}
        </span>
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-bold tracking-[-0.03em] text-[#10152E] sm:text-3xl">{title}</h1>
          <p className="text-[13px] text-[#526080]">{subtitle}</p>
        </div>
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function EmptyProjectState() {
  return (
    <GlassCard strong className="p-8 text-center">
      <p className="text-lg font-bold text-[#10152E]">No project selected</p>
      <p className="mt-1 text-sm text-[#526080]">Select a project to view its persisted workspace data.</p>
    </GlassCard>
  );
}

export function LoadingState({ text }: { text: string }) {
  return (
    <div className="flex min-h-[220px] items-center justify-center gap-2 text-sm text-[#526080]">
      <Loader2 className="h-5 w-5 animate-spin text-[#7047EB]" />
      {text}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <GlassCard strong className="p-8 text-center">
      <AlertTriangle className="mx-auto h-9 w-9 text-rose-500" />
      <p className="mt-3 text-sm font-semibold text-[#10152E]">{message}</p>
      <GradientButton className="mt-4" onClick={onRetry}>
        Try again
      </GradientButton>
    </GlassCard>
  );
}

function AuthState() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-[#f6f8ff] p-6">
      <GlassCard strong className="max-w-md p-8 text-center">
        <LogIn className="mx-auto h-9 w-9 text-[#7047EB]" />
        <h1 className="mt-3 text-xl font-bold text-[#10152E]">Sign in to continue</h1>
        <p className="mt-2 text-sm text-[#526080]">Only authorized project members can access this workspace.</p>
        <GradientButton
          className="mt-5"
          onClick={() => {
            window.location.href = "/login";
          }}
        >
          Continue to login
        </GradientButton>
      </GlassCard>
    </div>
  );
}
