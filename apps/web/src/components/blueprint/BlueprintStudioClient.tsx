"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  CircleHelp,
  Code2,
  FileText,
  FolderKanban,
  Fullscreen,
  Layers3,
  Link2,
  Loader2,
  Lock,
  LogIn,
  Network,
  PanelRightClose,
  PanelRightOpen,
  RefreshCw,
  Sparkles,
  X,
} from "lucide-react";
import {
  Background,
  Controls,
  Handle,
  MiniMap,
  Position,
  ReactFlow,
  type Edge,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import { DEMO_SESSION_STORAGE_KEY } from "@/components/onboarding/DemoAccess";
import { DashboardBackground } from "@/components/dashboard/DashboardBackground";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { DASHBOARD_NAV_ITEMS, type DashboardNavId } from "@/components/dashboard/DashboardSidebar";
import { GlassCard } from "@/components/dashboard/glass-primitives";
import {
  clarivoApi,
  type AuthUser,
  type ProjectClarificationItem,
  type ProjectConflictItem,
  type ProjectDependencyItem,
  type ProjectReadiness,
  type ProjectRequirementItem,
  type ProjectSummary,
  type TechnicalPlanView,
} from "@/lib/api/endpoints";
import { ClarivoApiError } from "@/lib/api/errors";
import {
  getStoredDeveloperProjectId,
  setStoredDeveloperProjectId,
} from "@/lib/developer/selected-project";
import { TechStackBrandIcon } from "./TechStackBrandIcon";

type BlueprintTab = "blueprint" | "decisions" | "dependencies" | "tech-stack" | "system-design";
type ModuleStatus = "CONFIRMED" | "NEEDS_DECISION" | "SUGGESTED";

interface ModuleData {
  label: string;
  category: string;
  requirements: ProjectRequirementItem[];
  status: ModuleStatus;
}

interface ModuleNodeData extends ModuleData {
  [key: string]: unknown;
  root?: boolean;
  projectName?: string;
}

function prettyLabel(value: string): string {
  return value
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function makeIdempotencyKey(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function")
    return `${prefix}-${crypto.randomUUID()}`;
  return `${prefix}-${Date.now()}`;
}

function moduleStatus(requirements: ProjectRequirementItem[]): ModuleStatus {
  if (requirements.every((item) => item.classification === "SUGGESTED")) return "SUGGESTED";
  if (requirements.some((item) => ["UNCLEAR", "MISSING"].includes(item.classification))) return "NEEDS_DECISION";
  return "CONFIRMED";
}

function ModuleNode({ data }: NodeProps<Node<ModuleNodeData>>) {
  const isRoot = Boolean(data.root);
  const statusStyles = {
    CONFIRMED: {
      label: "CONFIRMED",
      badge: "bg-emerald-100 text-emerald-700",
      icon: <CheckCircle2 className="h-4 w-4" />,
    },
    NEEDS_DECISION: {
      label: "NEEDS_DECISION",
      badge: "bg-amber-100 text-amber-800",
      icon: <CircleHelp className="h-4 w-4" />,
    },
    SUGGESTED: { label: "SUGGESTED", badge: "bg-violet-100 text-violet-700", icon: <Sparkles className="h-4 w-4" /> },
  } as const;
  const status = statusStyles[data.status];

  return (
    <div
      className={`min-w-[220px] rounded-[18px] border p-4 shadow-[0_12px_28px_-16px_rgba(37,99,235,0.45)] ${
        isRoot
          ? "border-transparent bg-[linear-gradient(135deg,#2563EB_0%,#7047EB_100%)] text-white"
          : "border-white/90 bg-white/90 text-[#10152E] backdrop-blur-xl"
      }`}
    >
      {!isRoot ? (
        <Handle type="target" position={Position.Top} className="!border-2 !border-[#7047EB] !bg-white" />
      ) : null}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span
            className={`flex h-9 w-9 items-center justify-center rounded-full ${isRoot ? "bg-white/20" : "bg-indigo-50 text-[#7047EB]"}`}
          >
            {isRoot ? <Layers3 className="h-5 w-5" /> : <FolderKanban className="h-4 w-4" />}
          </span>
          <div>
            <p className={`text-[14px] font-bold ${isRoot ? "text-white" : "text-[#10152E]"}`}>{data.label}</p>
            <p className={`text-[10.5px] ${isRoot ? "text-blue-100" : "text-[#526080]"}`}>
              {isRoot
                ? "System Blueprint"
                : `${data.requirements.length} requirement${data.requirements.length === 1 ? "" : "s"}`}
            </p>
          </div>
        </div>
        {!isRoot ? (
          <span className={`flex items-center gap-1 rounded-full px-2 py-1 text-[10px] font-bold ${status.badge}`}>
            {status.icon}
            {status.label === "NEEDS_DECISION"
              ? "Needs Decision"
              : status.label === "SUGGESTED"
                ? "AI Suggested"
                : "Confirmed"}
          </span>
        ) : null}
      </div>
      {!isRoot ? (
        <ul className="mt-3 space-y-1.5">
          {data.requirements.slice(0, 3).map((requirement) => (
            <li key={requirement.id} className="flex items-start gap-1.5 text-[11px] leading-snug text-[#34405f]">
              <span className="mt-0.5 text-emerald-600">✓</span>
              <span className="line-clamp-2">{requirement.description}</span>
            </li>
          ))}
          {data.requirements.length > 3 ? (
            <li className="text-[10.5px] font-semibold text-[#7047EB]">+ {data.requirements.length - 3} more</li>
          ) : null}
        </ul>
      ) : null}
      <Handle type="source" position={Position.Bottom} className="!border-2 !border-[#7047EB] !bg-white" />
    </div>
  );
}

const nodeTypes = { module: ModuleNode };

function getModules(requirements: ProjectRequirementItem[]): ModuleData[] {
  const grouped = new Map<string, ProjectRequirementItem[]>();
  for (const requirement of requirements) {
    const current = grouped.get(requirement.category) ?? [];
    current.push(requirement);
    grouped.set(requirement.category, current);
  }
  return [...grouped.entries()].map(([category, items]) => ({
    category,
    label: prettyLabel(category),
    requirements: items,
    status: moduleStatus(items),
  }));
}

function buildGraph(
  projectName: string,
  requirements: ProjectRequirementItem[],
  dependencies: ProjectDependencyItem[],
) {
  const modules = getModules(requirements);
  const requirementModule = new Map(requirements.map((item) => [item.id, item.category]));
  const columns = Math.min(3, Math.max(1, modules.length));
  const totalWidth = (columns - 1) * 320;
  const nodes: Node<ModuleNodeData>[] = [
    {
      id: "project-root",
      type: "module",
      position: { x: Math.max(0, totalWidth / 2), y: 20 },
      data: { label: projectName, category: "PROJECT", requirements, status: "CONFIRMED", root: true, projectName },
    },
  ];
  const moduleIds = new Map<string, string>();
  modules.forEach((module, index) => {
    const id = `module-${module.category.toLowerCase()}`;
    moduleIds.set(module.category, id);
    nodes.push({
      id,
      type: "module",
      position: { x: (index % 3) * 320, y: 210 + Math.floor(index / 3) * 290 },
      data: { ...module },
    });
  });
  const edges: Edge[] = modules.map((module) => ({
    id: `root-${module.category}`,
    source: "project-root",
    target: moduleIds.get(module.category)!,
    type: "smoothstep",
    animated: false,
    style: { stroke: "#7047EB", strokeWidth: 2 },
  }));
  const seenDependencies = new Set<string>();
  for (const dependency of dependencies) {
    if (!dependency.toRequirementId) continue;
    const from = moduleIds.get(requirementModule.get(dependency.fromRequirementId) ?? "");
    const to = moduleIds.get(requirementModule.get(dependency.toRequirementId) ?? "");
    if (!from || !to || from === to) continue;
    const key = `${from}-${to}`;
    if (seenDependencies.has(key)) continue;
    seenDependencies.add(key);
    edges.push({
      id: `dependency-${dependency.id}`,
      source: from,
      target: to,
      type: "smoothstep",
      label: dependency.status === "VALIDATED" ? "Validated" : "Proposed",
      labelStyle: { fill: "#526080", fontSize: 10, fontWeight: 600 },
      style: {
        stroke: dependency.status === "VALIDATED" ? "#2563EB" : "#A78BFA",
        strokeWidth: 2,
        strokeDasharray: dependency.status === "VALIDATED" ? undefined : "6 4",
      },
    });
  }
  return { modules, nodes, edges };
}

function StatusIcon({ status }: { status: string }) {
  if (status === "CONFIRMED" || status === "APPROVED" || status === "VALID")
    return <CheckCircle2 className="h-4 w-4 text-emerald-600" />;
  if (status === "SUGGESTED" || status === "PROPOSED") return <Sparkles className="h-4 w-4 text-violet-600" />;
  return <CircleHelp className="h-4 w-4 text-amber-600" />;
}

export function BlueprintStudioClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryProjectId = searchParams.get("projectId");
  const [authChecked, setAuthChecked] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(queryProjectId);
  const [loading, setLoading] = useState(false);
  const [loadingProjects, setLoadingProjects] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [requirements, setRequirements] = useState<ProjectRequirementItem[]>([]);
  const [clarifications, setClarifications] = useState<ProjectClarificationItem[]>([]);
  const [conflicts, setConflicts] = useState<ProjectConflictItem[]>([]);
  const [dependencies, setDependencies] = useState<ProjectDependencyItem[]>([]);
  const [readiness, setReadiness] = useState<ProjectReadiness | null>(null);
  const [technicalPlan, setTechnicalPlan] = useState<TechnicalPlanView | null>(null);
  const [planning, setPlanning] = useState(false);
  const [selectedModuleCategory, setSelectedModuleCategory] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<BlueprintTab>("blueprint");
  const [blueprintViewMode, setBlueprintViewMode] = useState<"canvas" | "list">("canvas");
  const [reviewingDepId, setReviewingDepId] = useState<string | null>(null);
  const [isCanvasExpanded, setIsCanvasExpanded] = useState(false);
  const [inspectorCollapsed, setInspectorCollapsed] = useState(false);
  const canvasRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onFullscreenChange = () => {
      if (!document.fullscreenElement) setIsCanvasExpanded(false);
    };
    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", onFullscreenChange);
  }, []);

  const selectedProject = projects.find((project) => project.id === selectedProjectId) ?? projects[0] ?? null;
  const isDemoWorkspace = Boolean(user?.email.endsWith("@demo.clarivo.invalid"));

  const loadProject = useCallback(async (projectId: string, signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const [requirementResult, clarificationResult, conflictResult, dependencyResult, readinessResult, planResult] =
        await Promise.all([
          clarivoApi.projects.requirements(projectId, signal),
          clarivoApi.projects.clarifications(projectId, signal),
          clarivoApi.projects.conflicts(projectId, signal),
          clarivoApi.projects.dependencies(projectId, signal),
          clarivoApi.projects.readiness(projectId, signal),
          clarivoApi.projects.technicalPlan(projectId, signal),
        ]);
      if (signal?.aborted) return;
      setRequirements(requirementResult.requirements);
      setClarifications(clarificationResult.clarifications);
      setConflicts(conflictResult.conflicts);
      setDependencies(dependencyResult.dependencies);
      setReadiness(readinessResult.readiness);
      setTechnicalPlan(planResult.plan);
      setSelectedModuleCategory(
        (current) => current ?? getModules(requirementResult.requirements)[0]?.category ?? null,
      );
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setError(
        err instanceof ClarivoApiError || err instanceof Error ? err.message : "Unable to load the project blueprint.",
      );
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  async function handleGenerateTechnicalPlan() {
    if (!selectedProjectId) return;
    setPlanning(true);
    setError(null);
    try {
      const result = await clarivoApi.projects.generateTechnicalPlan(selectedProjectId);
      setTechnicalPlan(result.plan);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to generate technical recommendations.");
    } finally {
      setPlanning(false);
    }
  }

  async function handleReviewDependency(dependencyId: string, status: "VALIDATED" | "REJECTED") {
    if (!selectedProjectId) return;
    setReviewingDepId(dependencyId);
    try {
      const { dependency } = await clarivoApi.projects.reviewDependency(selectedProjectId, dependencyId, status);
      setDependencies((prev) => prev.map((d) => (d.id === dependency.id ? dependency : d)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update dependency.");
    } finally {
      setReviewingDepId(null);
    }
  }

  async function handleReviewTechnicalPlan(decision: "APPROVE" | "REJECT") {
    if (!selectedProjectId || !technicalPlan) return;
    setPlanning(true);
    try {
      const result = await clarivoApi.projects.reviewTechnicalPlan(
        selectedProjectId,
        technicalPlan.id,
        decision,
        makeIdempotencyKey("technical-plan-review"),
      );
      setTechnicalPlan(result.plan);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to review the technical plan.");
    } finally {
      setPlanning(false);
    }
  }

  const loadProjects = useCallback(
    async (signal?: AbortSignal) => {
      setLoadingProjects(true);
      try {
        const result = await clarivoApi.projects.list(signal);
        if (signal?.aborted) return;
        setProjects(result.projects);
        const storedId = getStoredDeveloperProjectId();
        setSelectedProjectId((current) => {
          if (current && result.projects.some((project) => project.id === current)) return current;
          if (queryProjectId && result.projects.some((project) => project.id === queryProjectId)) return queryProjectId;
          if (storedId && result.projects.some((project) => project.id === storedId)) return storedId;
          return result.projects[0]?.id ?? null;
        });
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setError(err instanceof Error ? err.message : "Unable to load workspace projects.");
      } finally {
        if (!signal?.aborted) setLoadingProjects(false);
      }
    },
    [queryProjectId],
  );

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const me = await clarivoApi.auth.me(controller.signal);
        if (controller.signal.aborted) return;
        setUser(me.user);
        setAuthChecked(true);
        await loadProjects(controller.signal);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setAuthChecked(true);
        setUser(null);
      }
    })();
    return () => controller.abort();
  }, [loadProjects]);

  useEffect(() => {
    if (!selectedProjectId || !user) return;
    setStoredDeveloperProjectId(selectedProjectId);
    const controller = new AbortController();
    void loadProject(selectedProjectId, controller.signal);
    return () => controller.abort();
  }, [loadProject, selectedProjectId, user]);

  const graph = useMemo(
    () => buildGraph(selectedProject?.name ?? "Project Blueprint", requirements, dependencies),
    [dependencies, requirements, selectedProject?.name],
  );
  const selectedModule = selectedModuleCategory
    ? (graph.modules.find((module) => module.category === selectedModuleCategory) ?? null)
    : null;
  const stats = {
    confirmed: graph.modules.filter((module) => module.status === "CONFIRMED").length,
    decisions: graph.modules.filter((module) => module.status === "NEEDS_DECISION").length,
    suggested: graph.modules.filter((module) => module.status === "SUGGESTED").length,
    modules: graph.modules.length,
  };

  function handleSelectProject(projectId: string) {
    setSelectedProjectId(projectId);
    setStoredDeveloperProjectId(projectId);
    setSelectedModuleCategory(null);
    router.replace(`/dashboard/blueprint?projectId=${encodeURIComponent(projectId)}`);
  }

  function handleSelectNav(id: DashboardNavId) {
    if (id === "blueprint") return;
    const target = DASHBOARD_NAV_ITEMS.find((item) => item.id === id);
    if (target)
      router.push(
        selectedProjectId && target.id !== "overview"
          ? `${target.href}?projectId=${encodeURIComponent(selectedProjectId)}`
          : target.href,
      );
  }

  function handleLogout() {
    void clarivoApi.auth.logout().finally(() => {
      if (typeof window !== "undefined") window.sessionStorage.removeItem(DEMO_SESSION_STORAGE_KEY);
      router.push("/login");
    });
  }

  if (!authChecked) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#f5f7ff] text-sm font-semibold text-[#10152E]">
        Loading Living Blueprint...
      </div>
    );
  }
  if (!user) {
    return (
      <div className="clarivo-dashboard-scope relative flex min-h-dvh items-center justify-center p-4">
        <DashboardBackground />
        <GlassCard strong className="w-full max-w-md p-7 text-center">
          <Lock className="mx-auto h-6 w-6 text-[#7047EB]" />
          <h1 className="mt-4 text-xl font-bold text-[#10152E]">Sign in to access Living Blueprint</h1>
          <p className="mt-2 text-[13px] text-[#526080]">
            Only authorized project members can inspect requirement relationships.
          </p>
          <Link
            href="/login?next=/dashboard/blueprint"
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white"
          >
            <LogIn className="h-4 w-4" /> Sign In
          </Link>
        </GlassCard>
      </div>
    );
  }

  return (
    <DashboardShell
      activeNav="blueprint"
      selectedProjectId={selectedProject?.id ?? selectedProjectId}
      onSelectNav={handleSelectNav}
      searchQuery=""
      onSearchChange={() => undefined}
      onNewProject={() => router.push("/dashboard?newProject=1")}
      user={user}
      isDemoWorkspace={isDemoWorkspace}
      showAnalystPanel={false}
      onLogout={handleLogout}
    >
      <div className="space-y-4 lg:space-y-5">
        <GlassCard strong className="flex flex-col justify-between gap-4 px-5 py-4 sm:flex-row sm:items-center sm:px-6">
          <div className="flex items-start gap-3.5 sm:items-center">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-indigo-50 text-[#2563EB]">
              <Layers3 className="h-6 w-6" />
            </span>
            <div>
              <h1 className="font-display text-2xl font-bold tracking-[-0.03em] text-[#10152E]">Living Blueprint</h1>
              <p className="text-[13px] text-[#526080]">
                AI converts requirements into a system blueprint — modules, flow and dependencies.
              </p>
            </div>
          </div>
          {selectedProject ? (
            <div className="flex items-center gap-2 rounded-xl border border-white bg-white/80 px-3 py-2">
              <FolderKanban className="h-4 w-4 text-[#2563EB]" />
              <select
                aria-label="Select project"
                value={selectedProject.id}
                onChange={(event) => handleSelectProject(event.target.value)}
                className="max-w-[230px] bg-transparent text-[13px] font-semibold text-[#10152E] outline-none"
              >
                {projects.map((project) => (
                  <option key={project.id} value={project.id}>
                    {project.name}
                  </option>
                ))}
              </select>
              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                Active
              </span>
            </div>
          ) : null}
        </GlassCard>

        <div className="grid grid-cols-2 gap-2 rounded-[18px] border border-white/90 bg-white/60 p-2 shadow-sm md:grid-cols-5">
          {(["blueprint", "decisions", "dependencies", "tech-stack", "system-design"] as BlueprintTab[]).map((tab) => {
            const labels: Record<BlueprintTab, string> = {
              blueprint: "Blueprint",
              decisions: "Decisions",
              dependencies: "Dependencies",
              "tech-stack": "Tech Stack",
              "system-design": "System Design",
            };
            const icons: Record<BlueprintTab, typeof Layers3> = {
              blueprint: Layers3,
              decisions: CircleHelp,
              dependencies: Network,
              "tech-stack": Code2,
              "system-design": FileText,
            };
            const Icon = icons[tab];
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-[12.5px] font-semibold transition-colors ${activeTab === tab ? "bg-[linear-gradient(135deg,#2563EB_0%,#7047EB_100%)] text-white shadow-sm" : "text-[#10152E] hover:bg-white/80"}`}
              >
                <Icon className="h-4 w-4" />
                {labels[tab]}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {[
            ["Confirmed Modules", stats.confirmed, "text-emerald-600", CheckCircle2],
            ["Needs Decision", stats.decisions, "text-amber-600", CircleHelp],
            ["AI Suggested", stats.suggested, "text-violet-600", Sparkles],
            ["Total Modules", stats.modules, "text-[#2563EB]", Layers3],
          ].map(([label, value, color, Icon]) => {
            const StatIcon = Icon as typeof Layers3;
            return (
              <GlassCard key={String(label)} className="flex items-center gap-3 p-4">
                <span className={`flex h-9 w-9 items-center justify-center rounded-full bg-white/80 ${String(color)}`}>
                  <StatIcon className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-[11px] font-semibold text-[#526080]">{String(label)}</p>
                  <p className="text-2xl font-bold text-[#10152E]">{String(value)}</p>
                </div>
              </GlassCard>
            );
          })}
        </div>

        {error ? (
          <div
            role="alert"
            className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-[13px] text-rose-800"
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={() => selectedProjectId && void loadProject(selectedProjectId)}
              className="font-bold underline"
            >
              Retry
            </button>
          </div>
        ) : null}

        {activeTab === "blueprint" ? (
          <div
            className={`grid grid-cols-1 gap-4 ${
              inspectorCollapsed ? "" : "xl:grid-cols-[minmax(0,1.65fr)_minmax(330px,0.75fr)]"
            }`}
          >
            <div
              ref={canvasRef}
              className={
                isCanvasExpanded
                  ? "fixed inset-4 z-50 rounded-2xl bg-[#F8FAFC] shadow-2xl [&:fullscreen]:inset-0 [&:fullscreen]:h-screen [&:fullscreen]:w-screen"
                  : "h-[620px] rounded-2xl bg-[#F8FAFC]/80 [&:fullscreen]:h-screen [&:fullscreen]:w-screen [&:fullscreen]:bg-[#F8FAFC]"
              }
            >
              <GlassCard className="relative h-full overflow-hidden bg-[linear-gradient(145deg,#F8FAFC_0%,#EFF6FF_100%)] p-3">
                <div className="absolute left-5 top-5 z-10 flex items-center gap-1 rounded-xl border border-white bg-white/90 p-1 shadow-sm">
                  <button
                    type="button"
                    onClick={() => setBlueprintViewMode("canvas")}
                    className={`cursor-pointer rounded-lg px-3 py-2 text-[12px] font-semibold transition-colors ${blueprintViewMode === "canvas" ? "bg-[linear-gradient(135deg,#2563EB_0%,#7047EB_100%)] text-white" : "text-[#0F172A] hover:bg-white"}`}
                  >
                    Visual Canvas
                  </button>
                  <button
                    type="button"
                    onClick={() => setBlueprintViewMode("list")}
                    className={`cursor-pointer rounded-lg px-3 py-2 text-[12px] font-semibold transition-colors ${blueprintViewMode === "list" ? "bg-[linear-gradient(135deg,#2563EB_0%,#7047EB_100%)] text-white" : "text-[#0F172A] hover:bg-white"}`}
                  >
                    List View
                  </button>
                </div>
                <div className="absolute right-5 top-5 z-10 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setInspectorCollapsed((prev) => !prev)}
                    aria-label={inspectorCollapsed ? "Show blueprint inspector" : "Hide blueprint inspector"}
                    title={inspectorCollapsed ? "Show inspector" : "Collapse inspector"}
                    className="hidden rounded-xl border border-white bg-white/90 p-2.5 text-[#0F172A] shadow-sm hover:text-[#2563EB] xl:inline-flex"
                  >
                    {inspectorCollapsed ? (
                      <PanelRightOpen className="h-4 w-4" />
                    ) : (
                      <PanelRightClose className="h-4 w-4" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !isCanvasExpanded;
                      setIsCanvasExpanded(next);
                      if (!next && document.fullscreenElement) {
                        void document.exitFullscreen().catch(() => undefined);
                      } else if (next && !document.fullscreenElement) {
                        void canvasRef.current?.requestFullscreen?.().catch(() => undefined);
                      }
                    }}
                    aria-label="Fullscreen canvas"
                    aria-pressed={isCanvasExpanded}
                    className={`rounded-xl border border-white p-2.5 shadow-sm hover:text-[#2563EB] ${isCanvasExpanded ? "bg-[#2563EB] text-white hover:text-white" : "bg-white/90 text-[#0F172A]"}`}
                  >
                    <Fullscreen className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => selectedProjectId && void loadProject(selectedProjectId)}
                    aria-label="Refresh blueprint"
                    className="rounded-xl border border-white bg-white/90 p-2.5 text-[#0F172A] shadow-sm hover:text-[#2563EB]"
                  >
                    <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
                  </button>
                </div>
                {loading || loadingProjects ? (
                  <div className="flex h-full min-h-[580px] items-center justify-center gap-2 text-sm font-semibold text-[#526080]">
                    <Loader2 className="h-5 w-5 animate-spin text-[#2563EB]" /> Loading blueprint data...
                  </div>
                ) : blueprintViewMode === "list" ? (
                  <div className="h-full overflow-y-auto px-3 pb-4 pt-16">
                    <div className="space-y-3">
                      {graph.modules.length === 0 ? (
                        <p className="py-16 text-center text-sm text-[#526080]">No modules to display yet.</p>
                      ) : (
                        graph.modules.map((module) => (
                          <div
                            key={module.category}
                            onClick={() => setSelectedModuleCategory(module.category)}
                            className={`cursor-pointer rounded-2xl border p-4 transition ${selectedModuleCategory === module.category ? "border-[#7047EB] bg-white/95 shadow-sm" : "border-white bg-white/75 hover:bg-white"}`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-sm font-bold text-[#10152E]">{module.label}</p>
                              <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-bold text-[#7047EB]">
                                {module.requirements.length} requirement{module.requirements.length === 1 ? "" : "s"} ·{" "}
                                {prettyLabel(module.status)}
                              </span>
                            </div>
                            <ul className="mt-2 space-y-1 text-xs text-[#34405f]">
                              {module.requirements.map((req) => (
                                <li key={req.id}>
                                  • {req.description} ({req.classification} · {req.approvalStatus})
                                </li>
                              ))}
                            </ul>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                ) : graph.nodes.length === 1 ? (
                  <div className="flex h-full min-h-[580px] flex-col items-center justify-center text-center">
                    <Layers3 className="h-10 w-10 text-[#7047EB]" />
                    <h2 className="mt-3 text-lg font-bold text-[#10152E]">No requirements to map yet</h2>
                    <p className="mt-1 max-w-sm text-[13px] text-[#526080]">
                      Run analysis or continue the client interview before building the visual blueprint.
                    </p>
                    <Link
                      href={`/dashboard/discovery?projectId=${encodeURIComponent(selectedProject?.id ?? "")}`}
                      className="mt-4 rounded-xl bg-[#2563EB] px-4 py-2 text-[13px] font-semibold text-white"
                    >
                      Open Discovery Studio
                    </Link>
                  </div>
                ) : (
                  <ReactFlow
                    nodes={graph.nodes}
                    edges={graph.edges}
                    nodeTypes={nodeTypes}
                    fitView
                    fitViewOptions={{ padding: 0.2 }}
                    onNodeClick={(_, node) => {
                      if (node.id !== "project-root") setSelectedModuleCategory((node.data as ModuleNodeData).category);
                    }}
                    minZoom={0.35}
                    maxZoom={1.5}
                    proOptions={{ hideAttribution: true }}
                  >
                    <Background color="#93C5FD" gap={20} size={1.4} />
                    <Controls position="bottom-left" />
                    <MiniMap
                      nodeColor={(node) => (node.id === "project-root" ? "#4F46E5" : "#2563EB")}
                      position="bottom-right"
                    />
                  </ReactFlow>
                )}
              </GlassCard>
            </div>
            {!inspectorCollapsed ? (
              <GlassCard className="flex h-[620px] flex-col overflow-hidden p-0">
              <div className="flex items-center justify-between border-b border-white/80 px-5 py-4">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-50 text-[#7047EB]">
                    <FolderKanban className="h-5 w-5" />
                  </span>
                  <div>
                    <h2 className="text-[15px] font-bold text-[#10152E]">
                      {selectedModule?.label ?? "Blueprint Inspector"}
                    </h2>
                    <p className="text-[11px] text-[#526080]">Backend-owned project evidence</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedModuleCategory(null)}
                  aria-label="Clear selection"
                  className="rounded-lg p-1 text-[#526080] hover:bg-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              {selectedModule ? (
                <div className="flex gap-5 border-b border-white/80 px-5 pt-3 text-[12px] font-semibold">
                  <span className="border-b-2 border-[#2563EB] pb-3 text-[#2563EB]">Overview</span>
                  <span className="pb-3 text-[#526080]">Requirements {selectedModule.requirements.length}</span>
                </div>
              ) : null}
              <div className="flex-1 space-y-4 overflow-y-auto p-5">
                <p className="text-[13px] leading-relaxed text-[#34405f]">
                  {selectedModule
                    ? `This module is derived from ${selectedModule.category.toLowerCase().replaceAll("_", " ")} requirements recorded for the project.`
                    : "Select a module to inspect its evidence and decisions."}
                </p>
                {selectedModule?.requirements.map((requirement) => (
                  <div key={requirement.id} className="rounded-xl border border-white bg-white/75 p-3">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-[12.5px] font-semibold text-[#10152E]">{requirement.description}</p>
                      <StatusIcon status={requirement.classification} />
                    </div>
                    <p className="mt-1 text-[10.5px] font-semibold uppercase tracking-wide text-[#526080]">
                      {requirement.classification} · {requirement.approvalStatus}
                    </p>
                    {requirement.evidence[0] && (requirement.evidence[0].quotedText || requirement.evidence[0].quotation) ? (
                      <p className="mt-2 border-l-2 border-[#A78BFA] pl-2 text-[11.5px] italic text-[#526080]">
                        “{requirement.evidence[0].quotedText || requirement.evidence[0].quotation}”
                      </p>
                    ) : (
                      <p className="mt-2 text-[11.5px] text-amber-700">No current-version evidence recorded.</p>
                    )}
                    {requirement.dependencyCandidates?.length ? (
                      <div className="mt-2 flex items-start gap-1.5 text-[11px] text-violet-700">
                        <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        AI-inferred dependency candidates remain proposed.
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            </GlassCard>
            ) : null}
          </div>
        ) : (
          <GlassCard className="p-5">
            {activeTab === "decisions" ? (
              <div className="space-y-5">
                <div>
                  <h2 className="text-lg font-bold text-[#10152E]">Decisions to resolve</h2>
                  <p className="mt-1 text-[13px] text-[#526080]">
                    Open clarifications and contradictions waiting for input.
                  </p>
                  <div className="mt-3 space-y-2">
                    {[
                      ...clarifications
                        .filter((item) => item.status === "OPEN")
                        .map((item) => ({
                          id: item.id,
                          title: item.question,
                          detail: `${item.priority} priority · OPEN`,
                        })),
                      ...conflicts
                        .filter((item) => item.status === "OPEN")
                        .map((item) => ({
                          id: item.id,
                          title: item.description,
                          detail: `Conflict · ${item.status}`,
                        })),
                    ].map((item) => (
                      <div key={item.id} className="rounded-xl border border-amber-200/80 bg-amber-50/50 p-3">
                        <div className="flex items-center gap-2">
                          <CircleHelp className="h-4 w-4 text-amber-600" />
                          <p className="text-[13px] font-semibold text-[#10152E]">{item.title}</p>
                        </div>
                        <p className="mt-1 text-[11.5px] text-[#526080]">{item.detail}</p>
                      </div>
                    ))}
                    {clarifications.filter((c) => c.status === "OPEN").length === 0 &&
                    conflicts.filter((c) => c.status === "OPEN").length === 0 ? (
                      <p className="text-[13px] text-[#526080]">No open decisions or contradictions remain.</p>
                    ) : null}
                  </div>
                </div>

                {clarifications.some((c) => c.status === "RESOLVED") ? (
                  <div>
                    <h3 className="text-[15px] font-bold text-[#10152E]">
                      Resolved decisions ({clarifications.filter((c) => c.status === "RESOLVED").length})
                    </h3>
                    <div className="mt-2 space-y-2">
                      {clarifications
                        .filter((item) => item.status === "RESOLVED")
                        .map((item) => (
                          <div key={item.id} className="rounded-xl border border-emerald-200/80 bg-emerald-50/50 p-3">
                            <div className="flex items-center gap-2">
                              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                              <p className="text-[13px] font-semibold text-[#10152E]">{item.question}</p>
                            </div>
                            <p className="mt-1 text-[11.5px] text-emerald-800">{item.priority} priority · RESOLVED</p>
                          </div>
                        ))}
                    </div>
                  </div>
                ) : null}

                {clarifications.some((c) => c.status === "DISMISSED") ? (
                  <div>
                    <h3 className="text-[14px] font-bold text-[#526080]">
                      Dismissed / Deduplicated ({clarifications.filter((c) => c.status === "DISMISSED").length})
                    </h3>
                    <div className="mt-2 space-y-2">
                      {clarifications
                        .filter((item) => item.status === "DISMISSED")
                        .map((item) => (
                          <div key={item.id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                            <p className="text-[12.5px] font-medium text-[#526080]">{item.question}</p>
                            <p className="mt-1 text-[11px] text-slate-500">{item.priority} priority · DISMISSED</p>
                          </div>
                        ))}
                    </div>
                  </div>
                ) : null}
              </div>
            ) : activeTab === "dependencies" ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-[#0F172A]">Requirement dependencies</h2>
                    <p className="mt-1 text-[13px] text-[#64748B]">
                      Validated edges lock build order; AI-proposed dependencies require developer review.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 text-[11.5px] font-semibold">
                    <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-emerald-700">
                      Validated: {dependencies.filter((d) => d.status === "VALIDATED").length}
                    </span>
                    <span className="rounded-full bg-violet-50 px-2.5 py-1 text-violet-700">
                      AI Proposed: {dependencies.filter((d) => d.status === "PROPOSED").length}
                    </span>
                  </div>
                </div>
                <div className="space-y-2.5">
                  {dependencies.map((dependency) => {
                    const fromReq = requirements.find((r) => r.id === dependency.fromRequirementId);
                    const toReq = dependency.toRequirementId
                      ? requirements.find((r) => r.id === dependency.toRequirementId)
                      : null;
                    return (
                      <div
                        key={dependency.id}
                        className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-white bg-white/85 p-3.5 shadow-2xs"
                      >
                        <div className="flex min-w-0 flex-1 items-start gap-3">
                          <Link2 className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB]" />
                          <div className="min-w-0">
                            <p className="text-[13px] font-semibold text-[#0F172A]">{dependency.description}</p>
                            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[#64748B]">
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                  dependency.status === "VALIDATED"
                                    ? "bg-emerald-100 text-emerald-700"
                                    : dependency.status === "REJECTED"
                                      ? "bg-rose-100 text-rose-700"
                                      : "bg-violet-100 text-violet-700"
                                }`}
                              >
                                {dependency.status === "VALIDATED"
                                  ? "Validated"
                                  : dependency.status === "REJECTED"
                                    ? "Rejected"
                                    : "AI Proposed"}
                              </span>
                              <span>·</span>
                              <span className="line-clamp-1 font-medium text-[#0F172A]">
                                {fromReq?.description ?? "Source requirement"}
                              </span>
                              <ArrowRight className="h-3 w-3 shrink-0 text-[#64748B]" />
                              <span className="line-clamp-1 font-medium text-[#0F172A]">
                                {toReq?.description ?? "Unresolved target"}
                              </span>
                            </div>
                          </div>
                        </div>
                        {dependency.status === "PROPOSED" ? (
                          <div className="flex shrink-0 gap-1.5">
                            <button
                              type="button"
                              disabled={reviewingDepId === dependency.id}
                              onClick={() => void handleReviewDependency(dependency.id, "VALIDATED")}
                              className="cursor-pointer rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                            >
                              Validate
                            </button>
                            <button
                              type="button"
                              disabled={reviewingDepId === dependency.id}
                              onClick={() => void handleReviewDependency(dependency.id, "REJECTED")}
                              className="cursor-pointer rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                            >
                              Reject
                            </button>
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                  {dependencies.length === 0 ? (
                    <p className="text-[13px] text-[#64748B]">
                      No persisted dependency edges are recorded for this project.
                    </p>
                  ) : null}
                </div>
              </div>
            ) : activeTab === "tech-stack" ? (
              <div>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-[#0F172A]">Technology recommendations</h2>
                    <p className="mt-1 text-[13px] text-[#64748B]">
                      AI suggestions are evidence-linked and require developer review.
                    </p>
                  </div>
                  {!technicalPlan ? (
                    <button
                      type="button"
                      onClick={() => void handleGenerateTechnicalPlan()}
                      disabled={planning || requirements.length === 0}
                      className="inline-flex items-center gap-2 rounded-xl bg-[linear-gradient(135deg,#2563EB_0%,#7047EB_100%)] px-4 py-2 text-[12.5px] font-semibold text-white disabled:opacity-50"
                    >
                      {planning ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                      Generate plan
                    </button>
                  ) : null}
                  {technicalPlan?.status === "PROPOSED" ? (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => void handleReviewTechnicalPlan("REJECT")}
                        disabled={planning}
                        className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[12px] font-semibold text-rose-700 disabled:opacity-50"
                      >
                        Reject
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleReviewTechnicalPlan("APPROVE")}
                        disabled={planning}
                        className="rounded-xl bg-emerald-600 px-3 py-2 text-[12px] font-semibold text-white disabled:opacity-50"
                      >
                        Approve plan
                      </button>
                    </div>
                  ) : null}
                </div>
                {technicalPlan ? (
                  <div className="mt-5 grid gap-3 md:grid-cols-3">
                    {(
                      [
                        ["Frontend", "frontend", technicalPlan.recommendations.frontend],
                        ["Backend", "backend", technicalPlan.recommendations.backend],
                        ["Database", "database", technicalPlan.recommendations.database],
                      ] as const
                    ).map(([labelText, layer, item]) => (
                      <div key={labelText} className="rounded-2xl border border-white bg-white/85 p-4 shadow-2xs">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-100 bg-slate-50">
                              <TechStackBrandIcon name={item.recommendation} layer={layer} className="h-5 w-5" />
                            </span>
                            <p className="text-[12px] font-bold text-[#0F172A]">{labelText}</p>
                          </div>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${technicalPlan.status === "APPROVED" ? "bg-emerald-100 text-emerald-700" : "bg-violet-100 text-violet-700"}`}
                          >
                            {technicalPlan.status === "APPROVED" ? "Developer approved" : "Needs review"}
                          </span>
                        </div>
                        <p className="mt-2.5 text-[14px] font-bold text-[#0F172A]">{item.recommendation}</p>
                        <p className="mt-1 text-[12px] leading-relaxed text-[#64748B]">{item.reasoning}</p>
                        {item.alternatives.length ? (
                          <p className="mt-2.5 text-[11px] font-medium text-[#4F46E5]">
                            Alternatives: {item.alternatives.join(", ")}
                          </p>
                        ) : null}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="mt-5 rounded-xl border border-dashed border-indigo-200 bg-indigo-50/50 p-4 text-[13px] text-[#64748B]">
                    Generate a project-specific plan from the persisted requirements. No recommendation is generated
                    automatically.
                  </p>
                )}
                {technicalPlan?.recommendations.integrations.length ? (
                  <div className="mt-4 rounded-2xl border border-white bg-white/80 p-4">
                    <h3 className="text-[13px] font-bold text-[#0F172A]">Required integrations</h3>
                    <div className="mt-3 grid gap-3 md:grid-cols-2">
                      {technicalPlan.recommendations.integrations.map((item) => (
                        <div
                          key={item.name}
                          className="flex items-start gap-2.5 rounded-xl border border-slate-100 bg-white p-3"
                        >
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-50">
                            <TechStackBrandIcon
                              name={`${item.name} ${item.recommendation}`}
                              layer="integration"
                              className="h-4 w-4"
                            />
                          </span>
                          <div>
                            <p className="text-[12.5px] font-semibold text-[#0F172A]">
                              {item.name}: {item.recommendation}
                            </p>
                            <p className="mt-0.5 text-[11.5px] text-[#64748B]">{item.reasoning}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            ) : (
              <div>
                <h2 className="text-lg font-bold text-[#0F172A]">System Design</h2>
                <p className="mt-1 text-[13px] leading-relaxed text-[#64748B]">
                  Technical architecture remains a recommendation until a developer approves it.
                </p>
                {!technicalPlan ? (
                  <button
                    type="button"
                    onClick={() => void handleGenerateTechnicalPlan()}
                    disabled={planning || requirements.length === 0}
                    className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[linear-gradient(135deg,#2563EB_0%,#7047EB_100%)] px-4 py-2 text-[12.5px] font-semibold text-white disabled:opacity-50"
                  >
                    {planning ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}{" "}
                    Generate technical plan
                  </button>
                ) : (
                  <div className="mt-4 space-y-4">
                    {/* Light System Architecture Flow Diagram */}
                    <div className="rounded-2xl border border-indigo-100 bg-[linear-gradient(145deg,#F8FAFC_0%,#EFF6FF_100%)] p-4">
                      <p className="text-[11px] font-bold tracking-wider text-[#4F46E5] uppercase">
                        Architecture Flow
                      </p>
                      <div className="mt-3 grid gap-3 md:grid-cols-4">
                        {[
                          {
                            tier: "Client App",
                            value: technicalPlan.recommendations.frontend.recommendation,
                            tone: "border-blue-200 bg-white",
                          },
                          {
                            tier: "API & Services",
                            value: technicalPlan.recommendations.backend.recommendation,
                            tone: "border-indigo-200 bg-white",
                          },
                          {
                            tier: "Data Layer",
                            value: technicalPlan.recommendations.database.recommendation,
                            tone: "border-violet-200 bg-white",
                          },
                          {
                            tier: "Integrations",
                            value:
                              technicalPlan.recommendations.integrations.length > 0
                                ? technicalPlan.recommendations.integrations.map((i) => i.name).join(", ")
                                : "Standard REST / Webhooks",
                            tone: "border-emerald-200 bg-white",
                          },
                        ].map((node) => (
                          <div key={node.tier} className={`rounded-xl border p-3 shadow-2xs ${node.tone}`}>
                            <p className="text-[10.5px] font-bold tracking-wider text-[#64748B] uppercase">
                              {node.tier}
                            </p>
                            <p className="mt-1 text-[12.5px] font-bold text-[#0F172A]">{node.value}</p>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="rounded-xl border border-white bg-white/85 p-4">
                      <p className="text-[11px] font-bold uppercase tracking-wide text-[#64748B]">Architecture</p>
                      <p className="mt-1 text-[15px] font-bold text-[#0F172A]">
                        {technicalPlan.recommendations.architecture.recommendation}
                      </p>
                      <p className="mt-1 text-[12px] leading-relaxed text-[#64748B]">
                        {technicalPlan.recommendations.architecture.reasoning}
                      </p>
                    </div>
                    <div className="grid gap-3 md:grid-cols-2">
                      {technicalPlan.recommendations.modules.map((module) => (
                        <div key={module.name} className="rounded-xl border border-white bg-white/85 p-4">
                          <p className="text-[13px] font-bold text-[#0F172A]">{module.name}</p>
                          <p className="mt-1 text-[12px] text-[#64748B]">{module.description}</p>
                          <p className="mt-1.5 text-[12px] font-semibold text-[#4F46E5]">{module.recommendation}</p>
                        </div>
                      ))}
                    </div>
                    {technicalPlan.recommendations.unresolvedTechnicalDecisions.length ? (
                      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
                        <p className="text-[12px] font-bold text-amber-800">Unresolved technical decisions</p>
                        <ul className="mt-1 list-disc pl-4 text-[12px] text-amber-900">
                          {technicalPlan.recommendations.unresolvedTechnicalDecisions.map((item) => (
                            <li key={item}>{item}</li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                  </div>
                )}
                {readiness ? (
                  <p className="mt-3 rounded-xl bg-indigo-50 p-3 text-[12px] text-[#34405f]">
                    Current backend readiness: <strong>{readiness.status}</strong>. This is a server-owned state, not a
                    generated percentage.
                  </p>
                ) : null}
              </div>
            )}
          </GlassCard>
        )}
      </div>
    </DashboardShell>
  );
}
