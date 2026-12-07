"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  FileText,
  Filter,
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
import { DashboardBackground } from "@/components/dashboard/DashboardBackground";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { GlassCard, GradientButton } from "@/components/dashboard/glass-primitives";
import { DASHBOARD_NAV_ITEMS, type DashboardNavId } from "@/components/dashboard/DashboardSidebar";
import {
  clarivoApi,
  type AuthUser,
  type ProjectClarificationItem,
  type ProjectDependencyItem,
  type ProjectRequirementItem,
  type ProjectSourceMessage,
  type ProjectSummary,
} from "@/lib/api/endpoints";
import { ClarivoApiError } from "@/lib/api/errors";

type StatusFilter = "ALL" | ProjectRequirementItem["classification"];
type SourceFilter = "ALL" | "WEBSITE" | "TELEGRAM" | "MANUAL";
type Priority = "HIGH" | "MEDIUM" | "LOW" | "—";

const CLASSIFICATION_META: Record<StatusFilter, { label: string; tone: string; icon: typeof CheckCircle2 }> = {
  ALL: { label: "All", tone: "text-[#526080] bg-white/80", icon: Layers3 },
  CONFIRMED: { label: "Confirmed", tone: "text-emerald-700 bg-emerald-50/80", icon: CheckCircle2 },
  UNCLEAR: { label: "Unclear", tone: "text-amber-700 bg-amber-50/80", icon: AlertCircle },
  MISSING: { label: "Missing", tone: "text-blue-700 bg-blue-50/80", icon: Plus },
  SUGGESTED: { label: "AI Suggested", tone: "text-violet-700 bg-violet-50/80", icon: Sparkles },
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

function changeLabel(requirement: ProjectRequirementItem): { label: string; tone: string } | null {
  if (requirement.approvalStatus === "PENDING" && requirement.version > 1)
    return { label: "Pending review", tone: "text-amber-700 bg-amber-50" };
  if (requirement.version > 1) return { label: "Modified", tone: "text-blue-700 bg-blue-50" };
  return { label: "New", tone: "text-emerald-700 bg-emerald-50" };
}

export function RequirementsWorkspaceClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryProjectId = searchParams.get("projectId");
  const [authChecked, setAuthChecked] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(queryProjectId);
  const [requirements, setRequirements] = useState<ProjectRequirementItem[]>([]);
  const [messages, setMessages] = useState<ProjectSourceMessage[]>([]);
  const [clarifications, setClarifications] = useState<ProjectClarificationItem[]>([]);
  const [dependencies, setDependencies] = useState<ProjectDependencyItem[]>([]);
  const [selectedRequirementId, setSelectedRequirementId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>("ALL");
  const [priorityFilter, setPriorityFilter] = useState<Priority | "ALL">("ALL");
  const [recentOnly, setRecentOnly] = useState(false);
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
      const [detail, requirementsResult, clarificationsResult, dependenciesResult] = await Promise.all([
        clarivoApi.projects.get(projectId),
        clarivoApi.projects.requirements(projectId),
        clarivoApi.projects.clarifications(projectId),
        clarivoApi.projects.dependencies(projectId),
      ]);
      setMessages(detail.project.messages ?? []);
      setRequirements(requirementsResult.requirements);
      setClarifications(clarificationsResult.clarifications);
      setDependencies(dependenciesResult.dependencies);
      setSelectedRequirementId((current) =>
        current && requirementsResult.requirements.some((item) => item.id === current)
          ? current
          : (requirementsResult.requirements[0]?.id ?? null),
      );
    } catch (err) {
      setError(err instanceof ClarivoApiError || err instanceof Error ? err.message : "Unable to load requirements.");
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
        if (controller.signal.aborted) return;
        const projectResult = await clarivoApi.projects.list(controller.signal);
        if (controller.signal.aborted) return;
        setUser(me.user);
        setProjects(projectResult.projects);
        setSelectedProjectId((current) =>
          current && projectResult.projects.some((project) => project.id === current)
            ? current
            : (projectResult.projects.find((project) => project.id === queryProjectId)?.id ??
              projectResult.projects[0]?.id ??
              null),
        );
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

  function navigateTo(projectId: string) {
    setSelectedProjectId(projectId);
    setSelectedRequirementId(null);
    router.replace(`/dashboard/requirements?projectId=${encodeURIComponent(projectId)}`);
  }

  function navigate(id: DashboardNavId) {
    if (id === "requirements") return;
    const item = DASHBOARD_NAV_ITEMS.find((nav) => nav.id === id);
    if (item)
      router.push(selectedProjectId && id !== "overview" ? `${item.href}?projectId=${selectedProjectId}` : item.href);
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
        <GlassCard strong className="flex flex-col justify-between gap-4 px-5 py-4 sm:flex-row sm:items-center sm:px-6">
          <div className="flex items-start gap-3.5 sm:items-center">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/95 bg-indigo-50/90 text-[#7047EB] shadow-2xs">
              <FileText className="h-5 w-5" />
            </span>
            <div>
              <h1 className="font-display text-xl font-bold tracking-[-0.02em] text-[#10152E] sm:text-2xl">
                Requirements
              </h1>
              <p className="text-[12.5px] text-[#526080] sm:text-[13px]">
                Manage, review and preserve requirements from client conversations.
              </p>
            </div>
          </div>
          <label className="flex min-w-[230px] items-center gap-2 rounded-xl border border-white/95 bg-white/80 px-3 py-2 text-[12px] font-semibold text-[#10152E] shadow-2xs">
            <Layers3 className="h-4 w-4 text-[#7047EB]" />
            <select
              value={selectedProjectId ?? ""}
              onChange={(event) => navigateTo(event.target.value)}
              className="min-w-0 flex-1 bg-transparent outline-none"
            >
              {projects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.name}
                </option>
              ))}
            </select>
          </label>
        </GlassCard>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {(Object.keys(CLASSIFICATION_META) as StatusFilter[])
            .filter((item) => item !== "ALL")
            .map((item) => {
              const meta = CLASSIFICATION_META[item];
              const Icon = meta.icon;
              return (
                <button
                  key={item}
                  type="button"
                  onClick={() => setStatusFilter(item)}
                  className={`rounded-2xl border border-white/90 p-4 text-left shadow-[0_8px_24px_rgba(99,102,241,0.06)] transition hover:-translate-y-0.5 ${meta.tone}`}
                >
                  <span className="flex items-center justify-between">
                    <span className="text-[12px] font-semibold">{meta.label}</span>
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="mt-1 block text-2xl font-extrabold text-[#10152E]">{counts[item]}</span>
                </button>
              );
            })}
        </div>

        <GlassCard strong className="overflow-hidden p-0">
          <div className="flex flex-col gap-3 border-b border-white/80 p-4 lg:flex-row lg:items-center lg:justify-between lg:px-5">
            <div className="relative min-w-0 flex-1 lg:max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#526080]" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search requirements..."
                className="h-10 w-full rounded-xl border border-slate-200/80 bg-white/70 pr-3 pl-9 text-[12.5px] outline-none focus:border-[#7047EB]/50"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[11.5px] font-semibold">
              <Filter className="h-4 w-4 text-[#7047EB]" />
              <select
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value as StatusFilter)}
                className="rounded-lg border border-slate-200/80 bg-white/75 px-2.5 py-2 outline-none"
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
                value={priorityFilter}
                onChange={(event) => setPriorityFilter(event.target.value as Priority | "ALL")}
                className="rounded-lg border border-slate-200/80 bg-white/75 px-2.5 py-2 outline-none"
              >
                <option value="ALL">All priority</option>
                <option value="HIGH">High</option>
                <option value="MEDIUM">Medium</option>
                <option value="LOW">Low</option>
                <option value="—">No signal</option>
              </select>
              <select
                value={sourceFilter}
                onChange={(event) => setSourceFilter(event.target.value as SourceFilter)}
                className="rounded-lg border border-slate-200/80 bg-white/75 px-2.5 py-2 outline-none"
              >
                <option value="ALL">All sources</option>
                <option value="WEBSITE">Website</option>
                <option value="TELEGRAM">Telegram</option>
                <option value="MANUAL">Manual</option>
              </select>
              <button
                type="button"
                onClick={() => setRecentOnly((current) => !current)}
                className={`rounded-lg border px-2.5 py-2 ${recentOnly ? "border-[#7047EB]/40 bg-violet-50 text-[#7047EB]" : "border-slate-200/80 bg-white/75 text-[#526080]"}`}
              >
                Recently changed
              </button>
              <button
                type="button"
                onClick={() => selectedProjectId && void loadProject(selectedProjectId, true)}
                className="rounded-lg border border-slate-200/80 bg-white/75 p-2 text-[#526080] hover:text-[#10152E]"
                aria-label="Refresh requirements"
              >
                <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
              </button>
              <GradientButton
                type="button"
                className="px-3 py-2 text-[11.5px]"
                onClick={() => router.push("/dashboard/discovery")}
              >
                <Plus className="h-4 w-4" /> Add Requirement
              </GradientButton>
            </div>
          </div>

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
            <div className="flex items-center justify-center gap-2 p-16 text-[13px] font-semibold text-[#526080]">
              <Loader2 className="h-5 w-5 animate-spin text-[#7047EB]" /> Loading persisted requirements...
            </div>
          ) : null}
          {!loading && !error && filteredRequirements.length === 0 ? (
            <div className="p-16 text-center">
              <Layers3 className="mx-auto h-8 w-8 text-[#7047EB]" />
              <p className="mt-3 text-[14px] font-bold text-[#10152E]">No requirements match these filters</p>
              <p className="mt-1 text-[12px] text-[#526080]">
                New discoveries and revisions will appear here automatically.
              </p>
            </div>
          ) : null}
          {!loading && !error && filteredRequirements.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left">
                <thead className="bg-white/35 text-[10.5px] font-bold tracking-wider text-[#526080] uppercase">
                  <tr>
                    <th className="w-10 px-5 py-3" />
                    <th className="px-2 py-3">Requirement</th>
                    <th className="px-2 py-3">Status</th>
                    <th className="px-2 py-3">Priority</th>
                    <th className="px-2 py-3">Source</th>
                    <th className="px-2 py-3">Change</th>
                    <th className="px-5 py-3 text-right">Version</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRequirements.map((requirement) => {
                    const meta = CLASSIFICATION_META[requirement.classification];
                    const change = changeLabel(requirement);
                    const source = sourceFor(requirement, messages);
                    const priority = priorityFor(requirement, clarifications);
                    return (
                      <tr
                        key={requirement.id}
                        className={`cursor-pointer border-t border-white/80 transition hover:bg-white/65 ${selectedRequirementId === requirement.id ? "bg-violet-50/60" : ""}`}
                        onClick={() => setSelectedRequirementId(requirement.id)}
                      >
                        <td className="px-5 py-4">
                          <span className="block h-4 w-4 rounded border border-slate-300 bg-white/70" />
                        </td>
                        <td className="max-w-[360px] px-2 py-4">
                          <p className="text-[13px] font-bold text-[#10152E]">{requirement.description}</p>
                          <p className="mt-1 line-clamp-2 text-[11.5px] leading-relaxed text-[#526080]">
                            {label(requirement.category)} ·{" "}
                            {requirement.approvalStatus === "APPROVED"
                              ? "Developer approved"
                              : "Awaiting developer review"}
                          </p>
                        </td>
                        <td className="px-2 py-4">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10.5px] font-bold ${meta.tone}`}
                          >
                            <meta.icon className="h-3 w-3" />
                            {meta.label}
                          </span>
                        </td>
                        <td className="px-2 py-4">
                          <span
                            className={`rounded-full px-2.5 py-1 text-[10.5px] font-bold ${priority === "HIGH" ? "bg-rose-50 text-rose-700" : priority === "MEDIUM" ? "bg-amber-50 text-amber-700" : "bg-slate-100 text-[#526080]"}`}
                          >
                            {priority}
                          </span>
                        </td>
                        <td className="px-2 py-4">
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#526080]">
                            {source === "TELEGRAM" ? (
                              <Send className="h-3.5 w-3.5 text-sky-500" />
                            ) : source === "WEBSITE" ? (
                              <MessageSquareText className="h-3.5 w-3.5 text-[#7047EB]" />
                            ) : (
                              <Info className="h-3.5 w-3.5" />
                            )}
                            {label(source)}
                          </span>
                        </td>
                        <td className="px-2 py-4">
                          {change ? (
                            <span className={`rounded-full px-2 py-1 text-[10px] font-bold ${change.tone}`}>
                              {change.label}
                            </span>
                          ) : null}
                        </td>
                        <td className="px-5 py-4 text-right text-[11px] font-semibold text-[#526080]">
                          v{requirement.version}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : null}
        </GlassCard>
      </div>

      {selectedRequirement ? (
        <RequirementInspector
          projectId={selectedProjectId!}
          requirement={selectedRequirement}
          messages={messages}
          clarifications={clarifications}
          dependencies={dependencies}
          history={history}
          evidenceDetails={evidenceDetails}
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
      ) : null}
    </DashboardShell>
  );
}

function RequirementInspector(props: {
  projectId: string;
  requirement: ProjectRequirementItem;
  messages: ProjectSourceMessage[];
  clarifications: ProjectClarificationItem[];
  dependencies: ProjectDependencyItem[];
  history: Array<{ id: string; version: number; description: string; createdAt: string }>;
  evidenceDetails: Array<{ sourceMessageId: string; quotation: string; startOffset: number; endOffset: number }>;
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
  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Requirement details"
    >
      <button
        type="button"
        aria-label="Close inspector"
        onClick={props.onClose}
        className="fixed inset-0 cursor-default bg-[#10152E]/20 backdrop-blur-xs"
      />
      <aside className="relative z-10 flex h-full w-full max-w-xl flex-col border-l border-white/90 bg-[linear-gradient(160deg,rgba(248,250,255,0.98)_0%,rgba(238,242,255,0.96)_100%)] shadow-2xl">
        <div className="flex items-start justify-between border-b border-slate-200/70 p-5">
          <div>
            <span
              className={`rounded-full px-2.5 py-1 text-[10.5px] font-bold ${CLASSIFICATION_META[requirement.classification].tone}`}
            >
              {CLASSIFICATION_META[requirement.classification].label}
            </span>
            <h2 className="mt-3 text-lg font-bold text-[#10152E]">Requirement Details</h2>
            <p className="mt-1 text-[11px] text-[#526080]">
              {requirement.id} · Version {requirement.version}
            </p>
          </div>
          <button
            type="button"
            onClick={props.onClose}
            className="rounded-xl border border-white bg-white/80 p-2 text-[#526080] hover:text-[#10152E]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 space-y-5 overflow-y-auto p-5 text-[12.5px]">
          {props.editing ? (
            <div className="space-y-3 rounded-2xl border border-violet-200 bg-violet-50/70 p-4">
              <p className="font-bold text-[#10152E]">Create a reviewed revision</p>
              <textarea
                value={props.draftDescription}
                onChange={(event) => props.setDraftDescription(event.target.value)}
                rows={4}
                className="w-full rounded-xl border border-white bg-white/85 p-3 text-[12.5px] outline-none"
              />
              <select
                value={props.draftClassification}
                onChange={(event) =>
                  props.setDraftClassification(event.target.value as ProjectRequirementItem["classification"])
                }
                className="rounded-lg border border-white bg-white/85 px-3 py-2 text-[12px]"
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
                className="w-full rounded-xl border border-white bg-white/85 p-3 text-[12px] outline-none"
              />
              <p className="text-[11px] text-[#526080]">
                {evidenceDetails.length > 0
                  ? "Existing validated evidence will be carried into the new version."
                  : "No evidence is available to carry forward; a confirmed revision will be rejected by the backend."}
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={props.onCancelEdit}
                  className="rounded-xl border border-white bg-white/80 px-3 py-2 font-semibold"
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
              <div>
                <p className="text-[10.5px] font-bold tracking-wider text-[#526080] uppercase">Description</p>
                <p className="mt-1.5 rounded-xl border border-white bg-white/80 p-3.5 font-medium leading-relaxed text-[#10152E]">
                  {requirement.description}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-xl border border-white bg-white/70 p-3">
                  <p className="text-[10.5px] text-[#526080]">Developer review</p>
                  <p className="mt-1 font-bold text-[#10152E]">{label(requirement.approvalStatus)}</p>
                </div>
                <div className="rounded-xl border border-white bg-white/70 p-3">
                  <p className="text-[10.5px] text-[#526080]">Clarification</p>
                  <p className="mt-1 font-bold text-[#10152E]">{label(requirement.clarificationStatus ?? "OPEN")}</p>
                </div>
              </div>
              <section>
                <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-[#526080] uppercase">
                  <Quote className="h-3.5 w-3.5" />
                  Original client evidence
                </p>
                {requirement.evidence.length === 0 ? (
                  <p className="mt-2 rounded-xl border border-dashed border-slate-200 bg-white/60 p-3 text-[#526080]">
                    No direct client quote is attached to this requirement.
                  </p>
                ) : (
                  <div className="mt-2 space-y-2">
                    {requirement.evidence.map((item) => (
                      <div key={item.id} className="rounded-xl border border-white bg-white/80 p-3">
                        <p className="italic text-[#10152E]">&ldquo;{evidenceQuote(item)}&rdquo;</p>
                        <p className="mt-1 text-[10.5px] text-[#526080]">
                          {item.validationStatus ?? "Validation recorded"} · Message {item.sourceMessageId}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </section>
              <section>
                <p className="text-[10.5px] font-bold tracking-wider text-[#526080] uppercase">Source conversation</p>
                {source ? (
                  <Link
                    href={`/dashboard/interviews?projectId=${props.projectId}`}
                    className="mt-2 block rounded-xl border border-white bg-white/80 p-3 hover:border-[#7047EB]/40"
                  >
                    <span className="flex items-center justify-between text-[10.5px] font-bold text-[#526080]">
                      <span>{label(source.channel)}</span>
                      <span>{new Date(source.createdAt).toLocaleString()}</span>
                    </span>
                    <p className="mt-1 line-clamp-3 text-[#10152E]">{source.content}</p>
                    <span className="mt-2 inline-flex items-center gap-1 text-[11px] font-bold text-[#7047EB]">
                      Open conversation <ChevronDown className="h-3 w-3 -rotate-90" />
                    </span>
                  </Link>
                ) : (
                  <p className="mt-2 text-[#526080]">No source message is attached.</p>
                )}
              </section>
              <section>
                <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-[#526080] uppercase">
                  <Layers3 className="h-3.5 w-3.5" />
                  Related dependencies
                </p>
                {relatedDependencies.length === 0 ? (
                  <p className="mt-2 text-[#526080]">No persisted dependency records are linked.</p>
                ) : (
                  <ul className="mt-2 space-y-2">
                    {relatedDependencies.map((item) => (
                      <li key={item.id} className="rounded-xl border border-white bg-white/80 p-3">
                        <p className="font-semibold text-[#10152E]">{item.description}</p>
                        <p className="mt-1 text-[10.5px] text-[#526080]">
                          {item.status} · {item.source}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
              <section>
                <p className="text-[10.5px] font-bold tracking-wider text-[#526080] uppercase">Pending clarification</p>
                {related.length === 0 ? (
                  <p className="mt-2 text-[#526080]">No linked clarification question.</p>
                ) : (
                  <ul className="mt-2 space-y-2">
                    {related.map((item) => (
                      <li key={item.id} className="rounded-xl border border-white bg-white/80 p-3">
                        <p className="font-semibold text-[#10152E]">{item.question}</p>
                        <p className="mt-1 text-[10.5px] text-[#526080]">
                          {item.priority} · {item.status}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
              <section>
                <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-[#526080] uppercase">
                  <History className="h-3.5 w-3.5" />
                  Revision history
                </p>
                {history.length === 0 ? (
                  <p className="mt-2 text-[#526080]">History unavailable for this requirement.</p>
                ) : (
                  <ul className="mt-2 space-y-2">
                    {history.map((item) => (
                      <li key={item.id} className="rounded-xl border border-white bg-white/80 p-3">
                        <div className="flex justify-between text-[10.5px] font-semibold text-[#526080]">
                          <span>Version {item.version}</span>
                          <span>{new Date(item.createdAt).toLocaleString()}</span>
                        </div>
                        <p className="mt-1 text-[#10152E]">{item.description}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </>
          )}
          {props.actionError ? (
            <p className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-[12px] text-rose-700">
              {props.actionError}
            </p>
          ) : null}
        </div>
        {!props.editing ? (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 p-5">
            <button
              type="button"
              onClick={props.onEdit}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white bg-white/80 px-3.5 py-2.5 font-semibold text-[#10152E]"
            >
              <Pencil className="h-4 w-4" /> Edit
            </button>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={props.saving || requirement.approvalStatus === "REJECTED"}
                onClick={() => void props.onReview("REJECT")}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 font-semibold text-rose-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <XCircle className="h-4 w-4" /> {requirement.approvalStatus === "REJECTED" ? "Rejected" : "Reject"}
              </button>
              <GradientButton
                type="button"
                disabled={props.saving || requirement.approvalStatus === "APPROVED"}
                onClick={() => void props.onReview("APPROVE")}
              >
                <CheckCircle2 className="h-4 w-4" /> {requirement.approvalStatus === "APPROVED" ? "Approved" : "Approve"}
              </GradientButton>
            </div>
          </div>
        ) : null}
      </aside>
    </div>
  );
}

function LoadingScreen({ text }: { text: string }) {
  return (
    <div className="clarivo-dashboard-scope relative flex min-h-dvh items-center justify-center p-4">
      <DashboardBackground />
      <GlassCard strong className="flex items-center gap-3 px-6 py-4">
        <Loader2 className="h-5 w-5 animate-spin text-[#7047EB]" />
        <p className="text-[14px] font-semibold text-[#10152E]">{text}</p>
      </GlassCard>
    </div>
  );
}

function AuthScreen() {
  return (
    <div className="clarivo-dashboard-scope relative flex min-h-dvh items-center justify-center p-4">
      <DashboardBackground />
      <GlassCard strong className="w-full max-w-md p-7 text-center">
        <LogIn className="mx-auto h-8 w-8 text-[#7047EB]" />
        <h1 className="mt-4 text-xl font-bold text-[#10152E]">Sign in to manage requirements</h1>
        <p className="mt-2 text-[13px] leading-relaxed text-[#526080]">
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
