"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FileText,
  Filter,
  GitBranch,
  HelpCircle,
  History,
  Info,
  Layers3,
  Loader2,
  LogIn,
  MessageSquareText,
  Pencil,
  Plus,
  Quote,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  X,
  XCircle,
} from "lucide-react";
import { DEMO_SESSION_STORAGE_KEY } from "@/components/onboarding/DemoAccess";
import { PageGuidance, PageGuidanceTrigger } from "@/components/shared/PageGuidance";
import { useDemoGuidanceContext } from "@/lib/demo/use-demo-guidance";
import { DashboardBackground } from "@/components/dashboard/DashboardBackground";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { DASHBOARD_NAV_ITEMS, type DashboardNavId } from "@/components/dashboard/DashboardSidebar";
import { GlassCard, GradientButton } from "@/components/dashboard/glass-primitives";
import {
  clarivoApi,
  type AuthUser,
  type ProjectClarificationItem,
  type ProjectDependencyItem,
  type ProjectIntelligence,
  type ProjectRequirementItem,
  type ProjectSourceMessage,
  type ProjectSummary,
} from "@/lib/api/endpoints";
import { ClarivoApiError } from "@/lib/api/errors";
import {
  getStoredDeveloperProjectId,
  setStoredDeveloperProjectId,
} from "@/lib/developer/selected-project";

type StatusFilter = "ALL" | ProjectRequirementItem["classification"];
type SourceFilter = "ALL" | "WEBSITE" | "TELEGRAM" | "MANUAL";
type Priority = "HIGH" | "MEDIUM" | "LOW" | "—";
type InspectorTab = "overview" | "evidence" | "dependencies" | "history" | "clarifications";

const CLASSIFICATION_META: Record<StatusFilter, { label: string; tone: string; icon: typeof CheckCircle2 }> = {
  ALL: { label: "All", tone: "text-[#526080] bg-white/80", icon: Layers3 },
  CONFIRMED: { label: "Confirmed", tone: "text-emerald-700 bg-emerald-50/85", icon: CheckCircle2 },
  UNCLEAR: { label: "Unclear", tone: "text-amber-700 bg-amber-50/85", icon: AlertCircle },
  MISSING: { label: "Missing", tone: "text-blue-700 bg-blue-50/85", icon: Plus },
  SUGGESTED: { label: "AI Suggested", tone: "text-violet-700 bg-violet-50/85", icon: Sparkles },
};

function makeIdempotencyKey(prefix: string): string {
  return `${prefix}-${crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`}`;
}

function label(value: string): string {
  return value
    .replaceAll("_", " ")
    .toLowerCase()
    .replace(/(^|\s)\S/g, (char) => char.toUpperCase());
}

function evidenceQuote(evidence: ProjectRequirementItem["evidence"][number]): string {
  return evidence.quotedText || evidence.quotation || "";
}

function sourceFor(requirement: ProjectRequirementItem, messages: ProjectSourceMessage[]): string {
  const source = messages.find((message) => message.id === requirement.evidence[0]?.sourceMessageId);
  return source?.channel?.toUpperCase() ?? (requirement.evidence.length > 0 ? "SOURCE" : "MANUAL");
}

function priorityFor(requirement: ProjectRequirementItem, clarifications: ProjectClarificationItem[]): Priority {
  const linked = clarifications.filter((item) => item.requirementId === requirement.id && item.status === "OPEN");
  if (linked.some((item) => item.priority === "HIGH")) return "HIGH";
  if (linked.some((item) => item.priority === "MEDIUM")) return "MEDIUM";
  if (linked.some((item) => item.priority === "LOW")) return "LOW";
  return "—";
}

function changeLabel(requirement: ProjectRequirementItem): { label: string; tone: string } {
  if (requirement.approvalStatus === "PENDING" && requirement.version > 1) {
    return { label: "Pending review", tone: "text-amber-700 bg-amber-50" };
  }
  if (requirement.version > 1) {
    return { label: "Modified", tone: "text-blue-700 bg-blue-50" };
  }
  return { label: "New", tone: "text-emerald-700 bg-emerald-50" };
}

function deriveClarificationDisplay(
  requirement: ProjectRequirementItem,
  relatedClarifications: ProjectClarificationItem[],
): { label: string; tone: string } {
  const openCount = relatedClarifications.filter((item) => item.status === "OPEN").length;
  if (openCount > 0) {
    return { label: `${openCount} Open`, tone: "text-amber-700 bg-amber-50" };
  }
  if (relatedClarifications.length > 0 || requirement.clarificationStatus === "RESOLVED") {
    return { label: "Resolved", tone: "text-emerald-700 bg-emerald-50" };
  }
  return { label: "None", tone: "text-[#526080] bg-slate-100" };
}

export function RequirementsWorkspaceClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryProjectId = searchParams.get("projectId");
  const queryRequirementId = searchParams.get("requirementId");
  const [authChecked, setAuthChecked] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(queryProjectId);
  const [requirements, setRequirements] = useState<ProjectRequirementItem[]>([]);
  const [messages, setMessages] = useState<ProjectSourceMessage[]>([]);
  const [clarifications, setClarifications] = useState<ProjectClarificationItem[]>([]);
  const [dependencies, setDependencies] = useState<ProjectDependencyItem[]>([]);
  const [intelligence, setIntelligence] = useState<ProjectIntelligence | null>(null);
  const [selectedRequirementId, setSelectedRequirementId] = useState<string | null>(queryRequirementId);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>("overview");
  const [search, setSearch] = useState("");
  const [guidanceOpen, setGuidanceOpen] = useState(false);
  const [intelligenceOpen, setIntelligenceOpen] = useState(false);
  const demoCtx = useDemoGuidanceContext();
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>("ALL");
  const [priorityFilter, setPriorityFilter] = useState<Priority | "ALL">("ALL");
  const [recentOnly, setRecentOnly] = useState(false);
  const [pageSize, setPageSize] = useState<10 | 20 | 50>(10);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<
    Array<{ id: string; version: number; description: string; createdAt: string }>
  >([]);
  const [evidenceDetails, setEvidenceDetails] = useState<
    Array<{ sourceMessageId: string; quotation: string; startOffset: number; endOffset: number }>
  >([]);
  const [editing, setEditing] = useState(false);
  const [draftDescription, setDraftDescription] = useState("");
  const [draftClassification, setDraftClassification] = useState<ProjectRequirementItem["classification"]>("UNCLEAR");
  const [changeReason, setChangeReason] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const selectedRequirement = requirements.find((requirement) => requirement.id === selectedRequirementId) ?? null;

  const loadProject = useCallback(async (projectId: string, background = false) => {
    if (background) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const [detail, requirementsResult, clarificationsResult, dependenciesResult, intelligenceResult] = await Promise.all([
        clarivoApi.projects.get(projectId),
        clarivoApi.projects.requirements(projectId),
        clarivoApi.projects.clarifications(projectId),
        clarivoApi.projects.dependencies(projectId),
        clarivoApi.intelligence.get(projectId).catch(() => null),
      ]);
      setMessages(detail.project.messages ?? []);
      setRequirements(requirementsResult.requirements);
      setClarifications(clarificationsResult.clarifications);
      setDependencies(dependenciesResult.dependencies);
      setIntelligence(intelligenceResult);
      // Preserve current selection (or URL deep-link requirementId) if it exists.
      setSelectedRequirementId((current) => {
        if (queryRequirementId && requirementsResult.requirements.some((item) => item.id === queryRequirementId)) {
          return queryRequirementId;
        }
        return current && requirementsResult.requirements.some((item) => item.id === current) ? current : null;
      });
    } catch (err) {
      setError(err instanceof ClarivoApiError || err instanceof Error ? err.message : "Unable to load requirements.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [queryRequirementId]);

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const me = await clarivoApi.auth.me(controller.signal);
        if (controller.signal.aborted) return;
        const projectResult = await clarivoApi.projects.list(controller.signal);
        if (controller.signal.aborted) return;
        setUser(me.user);
        setProjects(projectResult.projects);
        const storedProjectId = getStoredDeveloperProjectId();
        setSelectedProjectId((current) => {
          if (current && projectResult.projects.some((project) => project.id === current)) return current;
          if (queryProjectId && projectResult.projects.some((project) => project.id === queryProjectId)) {
            return queryProjectId;
          }
          if (storedProjectId && projectResult.projects.some((project) => project.id === storedProjectId)) {
            return storedProjectId;
          }
          return projectResult.projects[0]?.id ?? null;
        });
        if (projectResult.projects.length === 0) {
          setLoading(false);
        }
      } catch {
        setUser(null);
      } finally {
        if (!controller.signal.aborted) setAuthChecked(true);
      }
    })();
    return () => controller.abort();
  }, [queryProjectId]);

  useEffect(() => {
    if (!selectedProjectId) return;
    setStoredDeveloperProjectId(selectedProjectId);
    void loadProject(selectedProjectId);
    const timer = window.setInterval(() => void loadProject(selectedProjectId, true), 10000);
    return () => window.clearInterval(timer);
  }, [loadProject, selectedProjectId]);

  useEffect(() => {
    if (!selectedProjectId || !selectedRequirement) {
      setHistory([]);
      setEvidenceDetails([]);
      return;
    }
    const controller = new AbortController();
    setActionError(null);
    void Promise.all([
      clarivoApi.projects.requirementHistory(selectedProjectId, selectedRequirement.id, controller.signal),
      clarivoApi.projects.requirementEvidence(selectedProjectId, selectedRequirement.id, controller.signal),
    ])
      .then(([historyResult, evidenceResult]) => {
        if (controller.signal.aborted) return;
        setHistory(historyResult.versions);
        setEvidenceDetails(evidenceResult.evidence);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setHistory([]);
          setEvidenceDetails([]);
        }
      });
    return () => controller.abort();
  }, [selectedProjectId, selectedRequirement]);

  const counts = useMemo(
    () =>
      (Object.keys(CLASSIFICATION_META) as StatusFilter[]).reduce(
        (result, item) => ({
          ...result,
          [item]:
            item === "ALL" ? requirements.length : requirements.filter((req) => req.classification === item).length,
        }),
        {} as Record<StatusFilter, number>,
      ),
    [requirements],
  );

  const filteredRequirements = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return requirements.filter((requirement) => {
      const source = sourceFor(requirement, messages);
      const priority = priorityFor(requirement, clarifications);
      const matchesSearch =
        !needle || `${requirement.description} ${requirement.category} ${source}`.toLowerCase().includes(needle);
      const matchesStatus = statusFilter === "ALL" || requirement.classification === statusFilter;
      const matchesSource = sourceFilter === "ALL" || source === sourceFilter;
      const matchesPriority = priorityFilter === "ALL" || priority === priorityFilter;
      const matchesRecent = !recentOnly || requirement.version > 1 || requirement.approvalStatus === "PENDING";
      return matchesSearch && matchesStatus && matchesSource && matchesPriority && matchesRecent;
    });
  }, [clarifications, messages, priorityFilter, recentOnly, requirements, search, sourceFilter, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredRequirements.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const paginatedRequirements = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredRequirements.slice(start, start + pageSize);
  }, [currentPage, filteredRequirements, pageSize]);

  useEffect(() => {
    setPage(1);
  }, [search, statusFilter, sourceFilter, priorityFilter, recentOnly, pageSize, selectedProjectId]);

  function navigateTo(projectId: string) {
    setSelectedProjectId(projectId);
    setStoredDeveloperProjectId(projectId);
    setSelectedRequirementId(null);
    setEditing(false);
    router.replace(`/dashboard/requirements?projectId=${encodeURIComponent(projectId)}`);
  }

  function navigate(id: DashboardNavId) {
    if (id === "requirements") return;
    const item = DASHBOARD_NAV_ITEMS.find((nav) => nav.id === id);
    if (item) {
      router.push(
        selectedProjectId && id !== "overview" ? `${item.href}?projectId=${encodeURIComponent(selectedProjectId)}` : item.href,
      );
    }
  }

  async function review(decision: "APPROVE" | "REJECT") {
    if (!selectedProjectId || !selectedRequirement) return;
    setSaving(true);
    setActionError(null);
    try {
      const method =
        decision === "APPROVE" ? clarivoApi.projects.approveRequirement : clarivoApi.projects.rejectRequirement;
      await method(
        selectedProjectId,
        selectedRequirement.id,
        selectedRequirement.version,
        makeIdempotencyKey(`requirement-${decision.toLowerCase()}`),
      );
      await loadProject(selectedProjectId, true);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "The review could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  async function saveRevision() {
    if (!selectedProjectId || !selectedRequirement || !changeReason.trim()) return;
    setSaving(true);
    setActionError(null);
    try {
      await clarivoApi.projects.reviseRequirement(
        selectedProjectId,
        selectedRequirement.id,
        {
          description: draftDescription.trim(),
          classification: draftClassification,
          evidence: evidenceDetails,
          unresolvedDecisions: clarifications
            .filter((item) => item.requirementId === selectedRequirement.id && item.status === "OPEN")
            .map((item) => item.question),
          changeReason: changeReason.trim(),
          expectedVersion: selectedRequirement.version,
        },
        makeIdempotencyKey("requirement-revision"),
      );
      setEditing(false);
      setChangeReason("");
      await loadProject(selectedProjectId, true);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "The revision could not be saved.");
    } finally {
      setSaving(false);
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

  if (!authChecked) return <LoadingScreen text="Loading Requirements..." />;
  if (!user) return <AuthScreen />;

  const isDemoWorkspace = user.email.endsWith("@demo.clarivo.invalid");

  return (
    <DashboardShell
      activeNav="requirements"
      selectedProjectId={selectedProjectId}
      onSelectNav={navigate}
      searchQuery={search}
      onSearchChange={setSearch}
      onNewProject={() => router.push("/dashboard?newProject=1")}
      user={user}
      isDemoWorkspace={isDemoWorkspace}
      showAnalystPanel={false}
      onLogout={() => void logout()}
    >
      <div className="space-y-4">
        <GlassCard strong className="flex flex-col justify-between gap-4 px-5 py-4 sm:flex-row sm:items-center sm:px-6">
          <div className="flex items-start gap-3.5 sm:items-center">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/95 bg-indigo-50/90 text-[#4F46E5] shadow-2xs">
              <FileText className="h-5 w-5" />
            </span>
            <div>
              <h1 className="font-display text-xl font-bold tracking-[-0.02em] text-[#0F172A] sm:text-2xl">
                Requirements
              </h1>
              <p className="text-[12.5px] text-[#64748B] sm:text-[13px]">
                Review, approve, or revise client requirements with full source evidence and version tracking.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <PageGuidanceTrigger open={guidanceOpen} onToggle={() => setGuidanceOpen((prev) => !prev)} />
            <label className="flex min-w-[230px] items-center gap-2 rounded-xl border border-white/95 bg-white/80 px-3 py-2 text-[12px] font-semibold text-[#0F172A] shadow-2xs">
              <Layers3 className="h-4 w-4 text-[#4F46E5]" />
              <select
                aria-label="Select project"
                value={selectedProjectId ?? ""}
                disabled={projects.length === 0}
                onChange={(event) => navigateTo(event.target.value)}
                className="min-w-0 flex-1 bg-transparent outline-none disabled:cursor-not-allowed disabled:opacity-70"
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
            </label>
          </div>
        </GlassCard>

        <PageGuidance
          controlledOpen={guidanceOpen}
          onControlledToggle={() => setGuidanceOpen((prev) => !prev)}
          hideTrigger
          pageTitle="Requirements"
          purpose="Review extracted requirements, original client source evidence, missing details, contradictions, and approval states."
          connectionHeading="Why this matters"
          connectionDetail="Verified, approved requirements establish a reliable project scope and unlock technical planning, readiness, and agreement approval."
          nextStep={
            !selectedProjectId
              ? "Select a project in Overview first."
              : (intelligence?.openConflicts ?? 0) > 0
                ? "Resolve open contradictions and answer or send clarifications before approving requirements."
                : requirements.some((r) => r.approvalStatus === "PENDING")
                  ? "Approve or reject pending requirements after checking their source evidence, then continue to Living Blueprint."
                  : "Requirements are reviewed. Continue to Living Blueprint & System Design."
          }
          primaryAction={
            selectedProjectId
              ? { href: `/dashboard/blueprint?projectId=${encodeURIComponent(selectedProjectId)}`, label: "Open Living Blueprint" }
              : { href: "/dashboard", label: "Go to Overview" }
          }
          secondaryAction={
            demoCtx.isDemo && demoCtx.pairedPath && clarifications.some((c) => c.status === "OPEN")
              ? { href: demoCtx.pairedPath.replace("/client/intake?", "/client/actions?"), label: "Open Paired Client Next Steps", externalTab: true }
              : selectedProjectId
                ? { href: `/dashboard/readiness?projectId=${encodeURIComponent(selectedProjectId)}`, label: "Check Project Readiness" }
                : null
          }
        />

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {(Object.keys(CLASSIFICATION_META) as StatusFilter[])
            .filter((item) => item !== "ALL")
            .map((item) => {
              const meta = CLASSIFICATION_META[item];
              const Icon = meta.icon;
              const isSelected = statusFilter === item;
              return (
                <button
                  key={item}
                  type="button"
                  onClick={() => setStatusFilter((prev) => (prev === item ? "ALL" : item))}
                  className={`rounded-2xl border p-4 text-left shadow-[0_8px_24px_rgba(99,102,241,0.06)] transition hover:-translate-y-0.5 ${
                    isSelected ? "border-[#4F46E5]/50 ring-2 ring-[#4F46E5]/20" : "border-white/90"
                  } ${meta.tone}`}
                >
                  <span className="flex items-center justify-between">
                    <span className="text-[12px] font-semibold">{meta.label}</span>
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="mt-1 block text-2xl font-extrabold text-[#0F172A]">{counts[item]}</span>
                </button>
              );
            })}
        </div>

        {/* Main Table + Non-blocking Right Inspector Split */}
        <div className="flex items-start gap-4">
          <GlassCard data-tour-target="dev-requirement-list" strong className="min-w-0 flex-1 overflow-hidden p-0">
            <div className="flex flex-col gap-3 border-b border-white/80 p-4 2xl:flex-row 2xl:items-center 2xl:justify-between 2xl:px-5">
              <div className="relative min-w-0 w-full 2xl:max-w-xs">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                <input
                  data-tour-target="dev-requirements-search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search requirements..."
                  className="h-9 w-full rounded-xl border border-slate-200/80 bg-white/80 pr-3 pl-9 text-[12.5px] outline-none focus:border-[#4F46E5]/50"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[11.5px] font-semibold">
                <Filter className="h-4 w-4 text-[#4F46E5]" />
                <select
                  aria-label="Filter by status"
                  value={statusFilter}
                  onChange={(event) => setStatusFilter(event.target.value as StatusFilter)}
                  className="rounded-lg border border-slate-200/80 bg-white/80 px-2.5 py-1.5 outline-none"
                >
                  <option value="ALL">All status</option>
                  {Object.keys(CLASSIFICATION_META)
                    .filter((item) => item !== "ALL")
                    .map((item) => (
                      <option key={item} value={item}>
                        {CLASSIFICATION_META[item as StatusFilter].label}
                      </option>
                    ))}
                </select>
                <select
                  aria-label="Filter by priority"
                  value={priorityFilter}
                  onChange={(event) => setPriorityFilter(event.target.value as Priority | "ALL")}
                  className="rounded-lg border border-slate-200/80 bg-white/80 px-2.5 py-1.5 outline-none"
                >
                  <option value="ALL">All priority</option>
                  <option value="HIGH">High</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="LOW">Low</option>
                  <option value="—">No signal</option>
                </select>
                <select
                  aria-label="Filter by source"
                  value={sourceFilter}
                  onChange={(event) => setSourceFilter(event.target.value as SourceFilter)}
                  className="rounded-lg border border-slate-200/80 bg-white/80 px-2.5 py-1.5 outline-none"
                >
                  <option value="ALL">All sources</option>
                  <option value="WEBSITE">Website</option>
                  <option value="TELEGRAM">Telegram</option>
                  <option value="MANUAL">Manual</option>
                </select>
                <button
                  type="button"
                  onClick={() => setRecentOnly((current) => !current)}
                  className={`rounded-lg border px-2.5 py-1.5 ${
                    recentOnly
                      ? "border-[#4F46E5]/40 bg-indigo-50 text-[#4F46E5]"
                      : "border-slate-200/80 bg-white/80 text-[#64748B]"
                  }`}
                >
                  Recently changed
                </button>
                <button
                  type="button"
                  onClick={() => selectedProjectId && void loadProject(selectedProjectId, true)}
                  className="rounded-lg border border-slate-200/80 bg-white/80 p-1.5 text-[#64748B] hover:text-[#0F172A]"
                  aria-label="Refresh requirements"
                >
                  <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
                </button>
                <GradientButton
                  type="button"
                  className="px-3 py-1.5 text-[11.5px]"
                  onClick={() =>
                    router.push(
                      selectedProjectId
                        ? `/dashboard/discovery?projectId=${encodeURIComponent(selectedProjectId)}`
                        : "/dashboard/discovery",
                    )
                  }
                >
                  <Plus className="h-4 w-4" /> Add Requirement
                </GradientButton>
              </div>
            </div>

            {intelligence && (intelligence.result.contradictions.length > 0 || intelligence.openConflicts > 0) ? (
              <div className="mx-5 mt-3 rounded-2xl border border-amber-200/90 bg-amber-50/75 px-4 py-2.5 text-[12.5px]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-bold text-amber-950">
                    Intelligence Findings: {intelligence.result.contradictions.length} Contradiction / Revision Signal
                    {intelligence.result.contradictions.length === 1 ? "" : "s"}
                    {intelligence.openConflicts > 0 ? ` · ${intelligence.openConflicts} Open Conflict(s)` : ""}
                  </p>
                  <button
                    type="button"
                    onClick={() => setIntelligenceOpen((prev) => !prev)}
                    aria-expanded={intelligenceOpen}
                    className="cursor-pointer rounded-lg border border-amber-300/80 bg-white/85 px-2.5 py-1 text-[11px] font-semibold text-amber-900 hover:bg-white"
                  >
                    {intelligenceOpen ? "Hide details" : "Review signals"}
                  </button>
                </div>
                {intelligenceOpen ? (
                  <div className="mt-2.5 space-y-2">
                    {intelligence.result.contradictions.map((item, idx) => (
                      <div
                        key={`${item.requirementId}-${idx}`}
                        className="rounded-xl border border-amber-200/70 bg-white/85 p-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10.5px] font-bold text-amber-900">
                            {item.kind === "CONTRADICTION" ? "Contradiction" : "Proposed Revision"}
                          </span>
                          <button
                            type="button"
                            onClick={() => setSelectedRequirementId(item.requirementId)}
                            className="cursor-pointer text-[11.5px] font-semibold text-[#4F46E5] hover:underline"
                          >
                            Inspect Requirement
                          </button>
                        </div>
                        <p className="mt-1.5 text-[#0F172A]">{item.rationale}</p>
                        {item.proposedDescription ? (
                          <p className="mt-1 text-[12px] text-[#334155]">
                            <strong>Proposed wording:</strong> {item.proposedDescription}
                          </p>
                        ) : null}
                        <p className="mt-1.5 border-l-2 border-amber-300 pl-2 text-[11.5px] italic text-[#475569]">
                          &ldquo;{item.evidenceQuotation}&rdquo;
                        </p>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}

            {error ? (
              <div className="m-5 rounded-xl border border-rose-200 bg-rose-50/80 p-4 text-[12.5px] text-rose-700">
                <p className="font-semibold">{error}</p>
                <button
                  type="button"
                  onClick={() => selectedProjectId && void loadProject(selectedProjectId)}
                  className="mt-2 font-bold underline"
                >
                  Retry
                </button>
              </div>
            ) : null}

            {loading ? (
              <div className="flex items-center justify-center gap-2 p-14 text-[13px] font-semibold text-[#64748B]">
                <Loader2 className="h-5 w-5 animate-spin text-[#4F46E5]" /> Loading persisted requirements...
              </div>
            ) : null}

            {!loading && !error && filteredRequirements.length === 0 ? (
              <div className="p-14 text-center">
                <Layers3 className="mx-auto h-8 w-8 text-[#4F46E5]" />
                <p className="mt-3 text-[14px] font-bold text-[#0F172A]">No requirements match these filters</p>
                <p className="mt-1 text-[12px] text-[#64748B]">
                  Adjust your filters or run AI discovery to extract client requirements.
                </p>
              </div>
            ) : null}

            {!loading && !error && paginatedRequirements.length > 0 ? (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-left">
                    <thead className="bg-white/45 text-[10.5px] font-bold tracking-wider text-[#64748B] uppercase">
                      <tr>
                        <th className="px-4 py-3">Requirement</th>
                        <th className="px-2 py-3">Status</th>
                        <th className="px-2 py-3">Review</th>
                        <th className={`px-2 py-3 ${selectedRequirement ? "hidden 2xl:table-cell" : "hidden sm:table-cell"}`}>
                          Source
                        </th>
                        <th className={`px-2 py-3 ${selectedRequirement ? "hidden 2xl:table-cell" : "hidden md:table-cell"}`}>
                          Change
                        </th>
                        <th className="px-4 py-3 text-right">Ver.</th>
                      </tr>
                    </thead>
                    <tbody>
                      {paginatedRequirements.map((requirement) => {
                        const meta = CLASSIFICATION_META[requirement.classification];
                        const change = changeLabel(requirement);
                        const source = sourceFor(requirement, messages);
                        const active = selectedRequirementId === requirement.id;
                        return (
                          <tr
                            key={requirement.id}
                            className={`cursor-pointer border-t border-white/80 transition hover:bg-white/70 ${
                              active ? "bg-indigo-50/75" : ""
                            }`}
                            onClick={() => {
                              setSelectedRequirementId(requirement.id);
                              setEditing(false);
                            }}
                          >
                            <td className="max-w-[340px] px-4 py-3.5">
                              <p className="text-[13px] font-semibold leading-snug text-[#0F172A]">
                                {requirement.description}
                              </p>
                              <p className="mt-1 text-[11px] text-[#64748B]">
                                {label(requirement.category)}
                                {requirement.evidence[0]
                                  ? ` · "${evidenceQuote(requirement.evidence[0]).slice(0, 72)}${
                                      evidenceQuote(requirement.evidence[0]).length > 72 ? "…" : ""
                                    }"`
                                  : ""}
                              </p>
                            </td>
                            <td className="px-2 py-3.5">
                              <span
                                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10.5px] font-bold ${meta.tone}`}
                              >
                                <meta.icon className="h-3 w-3" />
                                {meta.label}
                              </span>
                            </td>
                            <td className="px-2 py-3.5">
                              <span
                                className={`rounded-full px-2.5 py-1 text-[10.5px] font-bold ${
                                  requirement.approvalStatus === "APPROVED"
                                    ? "bg-emerald-50 text-emerald-700"
                                    : requirement.approvalStatus === "REJECTED"
                                      ? "bg-rose-50 text-rose-700"
                                      : "bg-amber-50 text-amber-700"
                                }`}
                              >
                                {label(requirement.approvalStatus)}
                              </span>
                            </td>
                            <td
                              className={`px-2 py-3.5 ${selectedRequirement ? "hidden 2xl:table-cell" : "hidden sm:table-cell"}`}
                            >
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#64748B]">
                                {source === "TELEGRAM" ? (
                                  <Send className="h-3.5 w-3.5 text-sky-500" />
                                ) : source === "WEBSITE" ? (
                                  <MessageSquareText className="h-3.5 w-3.5 text-[#4F46E5]" />
                                ) : (
                                  <Info className="h-3.5 w-3.5" />
                                )}
                                {label(source)}
                              </span>
                            </td>
                            <td
                              className={`px-2 py-3.5 ${selectedRequirement ? "hidden 2xl:table-cell" : "hidden md:table-cell"}`}
                            >
                              <span className={`rounded-full px-2 py-1 text-[10px] font-bold ${change.tone}`}>
                                {change.label}
                              </span>
                            </td>
                            <td className="px-4 py-3.5 text-right text-[11px] font-semibold text-[#64748B]">
                              v{requirement.version}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Pagination Footer */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/80 bg-white/40 px-4 py-3 text-[11.5px] text-[#64748B]">
                  <div className="flex items-center gap-2">
                    <span>
                      Showing {(currentPage - 1) * pageSize + 1}–
                      {Math.min(currentPage * pageSize, filteredRequirements.length)} of {filteredRequirements.length}
                    </span>
                    <select
                      aria-label="Rows per page"
                      value={pageSize}
                      onChange={(e) => setPageSize(Number(e.target.value) as 10 | 20 | 50)}
                      className="rounded-lg border border-slate-200/80 bg-white px-2 py-1 text-[11px] font-semibold text-[#0F172A] outline-none"
                    >
                      <option value={10}>10 / page</option>
                      <option value={20}>20 / page</option>
                      <option value={50}>50 / page</option>
                    </select>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={currentPage <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200/80 bg-white text-[#0F172A] disabled:opacity-40"
                      aria-label="Previous page"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <span className="px-2 font-semibold text-[#0F172A]">
                      Page {currentPage} / {totalPages}
                    </span>
                    <button
                      type="button"
                      disabled={currentPage >= totalPages}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200/80 bg-white text-[#0F172A] disabled:opacity-40"
                      aria-label="Next page"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </>
            ) : null}
          </GlassCard>

          {/* Sticky Desktop Right Inspector */}
          {selectedRequirement ? (
            <div className="hidden w-[410px] shrink-0 xl:sticky xl:top-4 xl:block xl:self-start">
              <RequirementInspectorPanel
                projectId={selectedProjectId!}
                requirement={selectedRequirement}
                messages={messages}
                clarifications={clarifications}
                dependencies={dependencies}
                intelligence={intelligence}
                history={history}
                evidenceDetails={evidenceDetails}
                activeTab={inspectorTab}
                onSelectTab={setInspectorTab}
                editing={editing}
                onClose={() => setSelectedRequirementId(null)}
                onEdit={() => {
                  setDraftDescription(selectedRequirement.description);
                  setDraftClassification(selectedRequirement.classification);
                  setEditing(true);
                }}
                onCancelEdit={() => setEditing(false)}
                draftDescription={draftDescription}
                setDraftDescription={setDraftDescription}
                draftClassification={draftClassification}
                setDraftClassification={setDraftClassification}
                changeReason={changeReason}
                setChangeReason={setChangeReason}
                saving={saving}
                actionError={actionError}
                onReview={review}
                onSaveRevision={saveRevision}
              />
            </div>
          ) : null}
        </div>
      </div>

      {/* Mobile / <xl Slide-over Drawer */}
      {selectedRequirement ? (
        <div
          className="fixed inset-0 z-50 flex justify-end xl:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Requirement details"
        >
          <button
            type="button"
            aria-label="Close inspector"
            onClick={() => setSelectedRequirementId(null)}
            className="fixed inset-0 cursor-default bg-[#0F172A]/25 backdrop-blur-xs"
          />
          <div className="relative z-10 h-full w-full max-w-md overflow-y-auto bg-[linear-gradient(160deg,rgba(248,250,255,0.98)_0%,rgba(238,242,255,0.96)_100%)] p-4 shadow-2xl">
            <RequirementInspectorPanel
              projectId={selectedProjectId!}
              requirement={selectedRequirement}
              messages={messages}
              clarifications={clarifications}
              dependencies={dependencies}
              intelligence={intelligence}
              history={history}
              evidenceDetails={evidenceDetails}
              activeTab={inspectorTab}
              onSelectTab={setInspectorTab}
              editing={editing}
              onClose={() => setSelectedRequirementId(null)}
              onEdit={() => {
                setDraftDescription(selectedRequirement.description);
                setDraftClassification(selectedRequirement.classification);
                setEditing(true);
              }}
              onCancelEdit={() => setEditing(false)}
              draftDescription={draftDescription}
              setDraftDescription={setDraftDescription}
              draftClassification={draftClassification}
              setDraftClassification={setDraftClassification}
              changeReason={changeReason}
              setChangeReason={setChangeReason}
              saving={saving}
              actionError={actionError}
              onReview={review}
              onSaveRevision={saveRevision}
            />
          </div>
        </div>
      ) : null}
    </DashboardShell>
  );
}

function RequirementInspectorPanel(props: {
  projectId: string;
  requirement: ProjectRequirementItem;
  messages: ProjectSourceMessage[];
  clarifications: ProjectClarificationItem[];
  dependencies: ProjectDependencyItem[];
  intelligence: ProjectIntelligence | null;
  history: Array<{ id: string; version: number; description: string; createdAt: string }>;
  evidenceDetails: Array<{ sourceMessageId: string; quotation: string; startOffset: number; endOffset: number }>;
  activeTab: InspectorTab;
  onSelectTab: (tab: InspectorTab) => void;
  editing: boolean;
  onClose: () => void;
  onEdit: () => void;
  onCancelEdit: () => void;
  draftDescription: string;
  setDraftDescription: (value: string) => void;
  draftClassification: ProjectRequirementItem["classification"];
  setDraftClassification: (value: ProjectRequirementItem["classification"]) => void;
  changeReason: string;
  setChangeReason: (value: string) => void;
  saving: boolean;
  actionError: string | null;
  onReview: (decision: "APPROVE" | "REJECT") => Promise<void>;
  onSaveRevision: () => Promise<void>;
}) {
  const { requirement, messages, clarifications, dependencies, history, evidenceDetails } = props;
  const source = messages.find((message) => message.id === requirement.evidence[0]?.sourceMessageId);
  const related = clarifications.filter((item) => item.requirementId === requirement.id);
  const relatedDependencies = dependencies.filter(
    (item) => item.fromRequirementId === requirement.id || item.toRequirementId === requirement.id,
  );
  const clarificationMeta = deriveClarificationDisplay(requirement, related);

  const tabs: Array<{ id: InspectorTab; label: string; count?: number; icon: typeof FileText }> = [
    { id: "overview", label: "Overview", icon: FileText },
    { id: "evidence", label: "Evidence", count: requirement.evidence.length, icon: Quote },
    { id: "dependencies", label: "Deps", count: relatedDependencies.length, icon: GitBranch },
    { id: "history", label: "History", count: history.length, icon: History },
    { id: "clarifications", label: "Clarify", count: related.length, icon: HelpCircle },
  ];

  return (
    <GlassCard strong className="flex max-h-[calc(100dvh-10rem)] flex-col overflow-hidden p-0">
      <div className="flex items-start justify-between border-b border-slate-200/70 p-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-bold ${CLASSIFICATION_META[requirement.classification].tone}`}
            >
              {CLASSIFICATION_META[requirement.classification].label}
            </span>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10.5px] font-semibold text-[#64748B]">
              Version {requirement.version}
            </span>
          </div>
          <h2
            data-tour-target="dev-requirement-inspector"
            data-tour-corroborated={requirement.evidence.length > 0 ? "step-12" : undefined}
            className="mt-2 text-[15px] font-bold text-[#0F172A]"
          >
            Requirement Inspector
          </h2>
          <p className="text-[11px] text-[#64748B]">{label(requirement.category)}</p>
        </div>
        <button
          type="button"
          onClick={props.onClose}
          aria-label="Close inspector"
          className="rounded-xl border border-white bg-white/80 p-1.5 text-[#64748B] hover:text-[#0F172A]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {!props.editing ? (
        <div className="flex flex-wrap items-center gap-1 border-b border-slate-200/70 bg-white/50 px-3 py-2">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = props.activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                data-tour-target={tab.id === "clarifications" ? "dev-requirement-clarify-tab" : undefined}
                onClick={() => props.onSelectTab(tab.id)}
                className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
                  active ? "bg-[#4F46E5] text-white" : "text-[#64748B] hover:bg-white hover:text-[#0F172A]"
                }`}
              >
                <Icon className="h-3 w-3" />
                <span>{tab.label}</span>
                {typeof tab.count === "number" ? (
                  <span
                    className={`rounded-full px-1 text-[10px] ${
                      active ? "bg-white/20 text-white" : "bg-slate-200/70 text-[#64748B]"
                    }`}
                  >
                    {tab.count}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      ) : null}

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 text-[12.5px]">
        {props.editing ? (
          <div className="space-y-3 rounded-2xl border border-indigo-200 bg-indigo-50/70 p-3.5">
            <p className="font-bold text-[#0F172A]">Create a reviewed revision</p>
            <textarea
              value={props.draftDescription}
              onChange={(event) => props.setDraftDescription(event.target.value)}
              rows={4}
              className="w-full rounded-xl border border-white bg-white/90 p-3 text-[12.5px] outline-none"
            />
            <select
              value={props.draftClassification}
              onChange={(event) =>
                props.setDraftClassification(event.target.value as ProjectRequirementItem["classification"])
              }
              className="w-full rounded-lg border border-white bg-white/90 px-3 py-2 text-[12px]"
            >
              <option value="CONFIRMED">Confirmed</option>
              <option value="UNCLEAR">Unclear</option>
              <option value="MISSING">Missing</option>
              <option value="SUGGESTED">AI Suggested</option>
            </select>
            <input
              value={props.changeReason}
              onChange={(event) => props.setChangeReason(event.target.value)}
              placeholder="Why is this scope changing?"
              className="w-full rounded-xl border border-white bg-white/90 p-3 text-[12px] outline-none"
            />
            <p className="text-[11px] text-[#64748B]">
              {evidenceDetails.length > 0
                ? "Existing validated evidence will be carried into the new version."
                : "No evidence is available to carry forward; a confirmed revision requires source evidence."}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={props.onCancelEdit}
                className="rounded-xl border border-white bg-white/90 px-3 py-2 font-semibold"
              >
                Cancel
              </button>
              <GradientButton
                type="button"
                disabled={props.saving || !props.changeReason.trim()}
                onClick={() => void props.onSaveRevision()}
              >
                {props.saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Save
                revision
              </GradientButton>
            </div>
          </div>
        ) : (
          <>
            {props.activeTab === "overview" ? (
              <>
                {props.intelligence?.result.contradictions.some((c) => c.requirementId === requirement.id) ? (
                  <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50/80 p-3">
                    <p className="text-[11.5px] font-bold text-amber-950">Contradictions &amp; Proposed Revisions</p>
                    {props.intelligence.result.contradictions
                      .filter((c) => c.requirementId === requirement.id)
                      .map((c, idx) => (
                        <div key={idx} className="space-y-1 text-[12px] text-amber-950">
                          <p className="font-semibold">
                            {c.kind === "CONTRADICTION" ? "Contradiction" : "Revision"}: {c.rationale}
                          </p>
                          {c.proposedDescription ? (
                            <p className="text-slate-700">
                              <strong>Proposed:</strong> {c.proposedDescription}
                            </p>
                          ) : null}
                          <p className="border-l-2 border-amber-300 pl-2 text-[11px] italic text-slate-600">
                            &ldquo;{c.evidenceQuotation}&rdquo;
                          </p>
                        </div>
                      ))}
                  </div>
                ) : null}
                <div>
                  <p className="text-[10.5px] font-bold tracking-wider text-[#64748B] uppercase">Description</p>
                  <p className="mt-1.5 rounded-xl border border-white bg-white/85 p-3.5 font-medium leading-relaxed text-[#0F172A]">
                    {requirement.description}
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-xl border border-white bg-white/75 p-3">
                    <p className="text-[10.5px] text-[#64748B]">Developer review</p>
                    <p className="mt-1 font-bold text-[#0F172A]">{label(requirement.approvalStatus)}</p>
                  </div>
                  <div className="rounded-xl border border-white bg-white/75 p-3">
                    <p className="text-[10.5px] text-[#64748B]">Clarification</p>
                    <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-bold ${clarificationMeta.tone}`}>
                      {clarificationMeta.label}
                    </span>
                  </div>
                </div>
                {source ? (
                  <div>
                    <p className="text-[10.5px] font-bold tracking-wider text-[#64748B] uppercase">Source conversation</p>
                    <Link
                      href={`/dashboard/interviews?projectId=${encodeURIComponent(props.projectId)}`}
                      className="mt-1.5 block rounded-xl border border-white bg-white/85 p-3 hover:border-[#4F46E5]/40"
                    >
                      <span className="flex items-center justify-between text-[10.5px] font-bold text-[#64748B]">
                        <span>{label(source.channel)}</span>
                        <span>{new Date(source.createdAt).toLocaleString()}</span>
                      </span>
                      <p className="mt-1 line-clamp-3 text-[#0F172A]">{source.content}</p>
                    </Link>
                  </div>
                ) : null}
              </>
            ) : null}

            {props.activeTab === "evidence" ? (
              requirement.evidence.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-200 bg-white/60 p-4 text-[#64748B]">
                  No direct client quote is attached to this requirement.
                </p>
              ) : (
                <div className="space-y-2">
                  {requirement.evidence.map((item) => {
                    const msg = messages.find((m) => m.id === item.sourceMessageId);
                    return (
                      <div key={item.id} className="rounded-xl border border-white bg-white/85 p-3">
                        <p className="italic text-[#0F172A]">&ldquo;{evidenceQuote(item)}&rdquo;</p>
                        <p className="mt-1.5 text-[10.5px] text-[#64748B]">
                          {item.validationStatus ? label(item.validationStatus) : "Evidence validated"} ·{" "}
                          {msg ? `${label(msg.channel)} (${new Date(msg.createdAt).toLocaleDateString()})` : "Client message"}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )
            ) : null}

            {props.activeTab === "dependencies" ? (
              relatedDependencies.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-200 bg-white/60 p-4 text-[#64748B]">
                  No persisted dependency records are linked to this requirement.
                </p>
              ) : (
                <ul className="space-y-2">
                  {relatedDependencies.map((item) => (
                    <li key={item.id} className="rounded-xl border border-white bg-white/85 p-3">
                      <p className="font-semibold text-[#0F172A]">{item.description}</p>
                      <p className="mt-1 text-[10.5px] text-[#64748B]">
                        {label(item.status)} · {label(item.source)}
                      </p>
                    </li>
                  ))}
                </ul>
              )
            ) : null}

            {props.activeTab === "history" ? (
              history.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-200 bg-white/60 p-4 text-[#64748B]">
                  No prior versions recorded yet.
                </p>
              ) : (
                <ul className="space-y-2">
                  {history.map((item) => (
                    <li key={item.id} className="rounded-xl border border-white bg-white/85 p-3">
                      <div className="flex justify-between text-[10.5px] font-semibold text-[#64748B]">
                        <span>Version {item.version}</span>
                        <span>{new Date(item.createdAt).toLocaleString()}</span>
                      </div>
                      <p className="mt-1 text-[#0F172A]">{item.description}</p>
                    </li>
                  ))}
                </ul>
              )
            ) : null}

            {props.activeTab === "clarifications" ? (
              related.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-200 bg-white/60 p-4 text-[#64748B]">
                  No clarification questions are linked to this requirement.
                </p>
              ) : (
                <ul className="space-y-2">
                  {related.map((item) => (
                    <li key={item.id} className="rounded-xl border border-white bg-white/85 p-3">
                      <p className="font-semibold text-[#0F172A]">{item.question}</p>
                      <p className="mt-1 text-[10.5px] text-[#64748B]">
                        {label(item.priority)} · {label(item.status)}
                      </p>
                    </li>
                  ))}
                </ul>
              )
            ) : null}
          </>
        )}

        {props.actionError ? (
          <div role="alert" className="space-y-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-[12px] text-rose-800">
            <p className="font-semibold">{props.actionError}</p>
            {(() => {
              const hasConflict = Boolean(
                props.intelligence?.result.contradictions.some((c) => c.requirementId === requirement.id),
              );
              const hasOpenClarification = related.some((item) => item.status === "OPEN");
              const missingEvidence = requirement.evidence.length === 0;
              const needsConfirmation =
                requirement.classification === "SUGGESTED" ||
                requirement.classification === "UNCLEAR" ||
                requirement.classification === "MISSING";

              return (
                <div className="flex flex-wrap gap-2">
                  {hasConflict ? (
                    <button
                      type="button"
                      onClick={() => props.onSelectTab("clarifications")}
                      className="cursor-pointer rounded-lg border border-rose-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-800 hover:bg-rose-100"
                    >
                      Review Conflicting Requirements
                    </button>
                  ) : null}
                  {hasOpenClarification ? (
                    <button
                      type="button"
                      onClick={() => props.onSelectTab("clarifications")}
                      className="cursor-pointer rounded-lg border border-rose-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-800 hover:bg-rose-100"
                    >
                      Resolve Clarification
                    </button>
                  ) : null}
                  {missingEvidence ? (
                    <button
                      type="button"
                      onClick={() => props.onSelectTab("evidence")}
                      className="cursor-pointer rounded-lg border border-rose-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-800 hover:bg-rose-100"
                    >
                      Review Missing Evidence
                    </button>
                  ) : null}
                  {needsConfirmation ? (
                    <button
                      type="button"
                      onClick={props.onEdit}
                      className="cursor-pointer rounded-lg border border-rose-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-800 hover:bg-rose-100"
                    >
                      Edit &amp; Confirm
                    </button>
                  ) : null}
                </div>
              );
            })()}
          </div>
        ) : null}
      </div>

      {!props.editing ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 bg-white/50 p-3.5">
          <button
            type="button"
            onClick={props.onEdit}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white bg-white/90 px-3 py-2 text-[12px] font-semibold text-[#0F172A] shadow-2xs"
          >
            <Pencil className="h-3.5 w-3.5" /> Edit
          </button>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={props.saving || requirement.approvalStatus === "REJECTED"}
              onClick={() => void props.onReview("REJECT")}
              className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[12px] font-semibold text-rose-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <XCircle className="h-3.5 w-3.5" /> {requirement.approvalStatus === "REJECTED" ? "Rejected" : "Reject"}
            </button>
            <GradientButton
              type="button"
              data-tour-target="dev-requirement-approve-btn"
              disabled={
                props.saving ||
                requirement.approvalStatus === "APPROVED" ||
                requirement.classification === "SUGGESTED"
              }
              title={
                requirement.classification === "SUGGESTED"
                  ? "Convert AI Suggested items to Confirmed via Edit before approving."
                  : undefined
              }
              onClick={() => void props.onReview("APPROVE")}
              className="px-3 py-2 text-[12px]"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />{" "}
              {requirement.approvalStatus === "APPROVED"
                ? "Approved"
                : requirement.classification === "SUGGESTED"
                  ? "Confirm via Edit First"
                  : "Approve"}
            </GradientButton>
          </div>
        </div>
      ) : null}
    </GlassCard>
  );
}

function LoadingScreen({ text }: { text: string }) {
  return (
    <div className="clarivo-dashboard-scope relative flex min-h-dvh items-center justify-center p-4">
      <DashboardBackground />
      <GlassCard strong className="flex items-center gap-3 px-6 py-4">
        <Loader2 className="h-5 w-5 animate-spin text-[#4F46E5]" />
        <p className="text-[14px] font-semibold text-[#0F172A]">{text}</p>
      </GlassCard>
    </div>
  );
}

function AuthScreen() {
  return (
    <div className="clarivo-dashboard-scope relative flex min-h-dvh items-center justify-center p-4">
      <DashboardBackground />
      <GlassCard strong className="w-full max-w-md p-7 text-center">
        <LogIn className="mx-auto h-8 w-8 text-[#4F46E5]" />
        <h1 className="mt-4 text-xl font-bold text-[#0F172A]">Sign in to manage requirements</h1>
        <p className="mt-2 text-[13px] leading-relaxed text-[#64748B]">
          Requirements are project-scoped and protected by the same developer session as the rest of the portal.
        </p>
        <Link
          href="/login?next=/dashboard/requirements"
          className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[linear-gradient(135deg,#2563EB_0%,#7047EB_100%)] px-5 py-2.5 text-[13.5px] font-semibold text-white"
        >
          <LogIn className="h-4 w-4" /> Sign In
        </Link>
      </GlassCard>
    </div>
  );
}
