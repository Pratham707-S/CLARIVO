"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Clock3,
  FileClock,
  GitCommitHorizontal,
  GitCompare,
  RefreshCw,
  Search,
  ShieldCheck,
} from "lucide-react";
import {
  DeveloperProjectShell,
  EmptyProjectState,
  ErrorState,
  LoadingState,
  PageHeader,
  ProjectSelector,
  useDeveloperProjectData,
} from "@/components/developer/DeveloperProjectPage";
import { PageGuidance, PageGuidanceTrigger } from "@/components/shared/PageGuidance";
import { humanizeCode } from "@/lib/utils/humanize";
import { GlassCard } from "@/components/dashboard/glass-primitives";
import Link from "next/link";
import { clarivoApi, type ExecutionPlanVersionSummary, type ProjectAuditEvent } from "@/lib/api/endpoints";
import { ScopeChangePanel } from "@/components/client/ScopeChangePanel";
import { DeveloperProjectDiscussionPanel } from "@/components/dashboard/DeveloperProjectDiscussionPanel";

type HistoryRow = {
  id: string;
  requirementId: string;
  title: string;
  version: number;
  previous: string | null;
  current: string;
  classification: string;
  approval: string;
  createdAt: string;
  source: string;
};

type HistoryTab = "changes" | "audit";

function pretty(value: string): string {
  return value
    .replaceAll("_", " ")
    .toLowerCase()
    .replace(/(^|\s)\S/g, (letter) => letter.toUpperCase());
}

function WordDiff({ text, otherText, mode }: { text: string; otherText: string; mode: "removed" | "added" }) {
  const otherWords = new Set(otherText.toLowerCase().split(/\s+/).filter(Boolean));
  const tokens = text.split(/(\s+)/);
  return (
    <>
      {tokens.map((token, idx) => {
        if (!token.trim()) return <span key={idx}>{token}</span>;
        const clean = token.toLowerCase();
        const changed = !otherWords.has(clean);
        if (!changed) return <span key={idx}>{token}</span>;
        return (
          <mark
            key={idx}
            className={`rounded px-0.5 ${
              mode === "removed" ? "bg-rose-200/80 text-rose-950 line-through" : "bg-emerald-200/80 text-emerald-950"
            }`}
          >
            {token}
          </mark>
        );
      })}
    </>
  );
}

export function VersionHistoryWorkspaceClient() {
  const data = useDeveloperProjectData();
  const [guidanceOpen, setGuidanceOpen] = useState(false);
  const [rows, setRows] = useState<HistoryRow[]>([]);
  const [executionVersions, setExecutionVersions] = useState<ExecutionPlanVersionSummary[]>([]);
  const [activity, setActivity] = useState<ProjectAuditEvent[]>([]);
  const [selected, setSelected] = useState<HistoryRow | null>(null);
  const [activeTab, setActiveTab] = useState<HistoryTab>("changes");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("ALL");
  const [page, setPage] = useState(1);
  const pageSize = 6;
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (projectId: string, background = false) => {
    if (background) setRefreshing(true);
    else setError(null);
    try {
      const [requirementsResult, activityResult, execVersionsResult] = await Promise.all([
        clarivoApi.projects.requirements(projectId),
        clarivoApi.projects.activity(projectId),
        clarivoApi.executionPlan.versions(projectId).catch(() => ({ versions: [] })),
      ]);
      setExecutionVersions(execVersionsResult.versions);
      const histories = await Promise.all(
        requirementsResult.requirements.map((requirement) =>
          clarivoApi.projects.requirementHistory(projectId, requirement.id),
        ),
      );
      const nextRows: HistoryRow[] = [];
      histories.forEach((history, index) => {
        const requirement = requirementsResult.requirements[index];
        if (!requirement) return;
        history.versions.forEach((version, versionIndex) => {
          const previous = history.versions[versionIndex - 1] ?? null;
          nextRows.push({
            id: version.id,
            requirementId: requirement.id,
            title: requirement.description,
            version: version.version,
            previous: previous?.description ?? null,
            current: version.description,
            classification: String(version.classification),
            approval: String(version.approvalStatus),
            createdAt: String(version.createdAt),
            source: versionIndex === 0 ? "Initial AI discovery" : "Scope revision",
          });
        });
      });
      const sorted = nextRows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      setRows(sorted);
      setActivity(activityResult.activity);
      setSelected((current) =>
        current && sorted.some((row) => row.id === current.id) ? current : (sorted[0] ?? null),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load version history.");
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (data.selectedProjectId) void load(data.selectedProjectId);
  }, [data.selectedProjectId, load]);

  const filtered = useMemo(
    () =>
      rows.filter((row) => {
        const needle = search.toLowerCase().trim();
        const matchesSearch =
          !needle || `${row.title} ${row.current} ${row.previous ?? ""} ${row.source}`.toLowerCase().includes(needle);
        const matchesFilter =
          filter === "ALL" ||
          (filter === "PENDING"
            ? row.approval === "PENDING"
            : filter === "APPROVED"
              ? row.approval === "APPROVED"
              : filter === "NEW"
                ? row.version === 1
                : filter === "MODIFIED"
                  ? row.version > 1
                  : true);
        return matchesSearch && matchesFilter;
      }),
    [filter, rows, search],
  );

  useEffect(() => {
    setPage(1);
  }, [search, filter, data.selectedProjectId]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const paginated = useMemo(
    () => filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize),
    [currentPage, filtered],
  );

  const revisionsCount = rows.filter((row) => row.version > 1).length;
  const pending = rows.filter((row) => row.approval === "PENDING").length;
  const approved = rows.filter((row) => row.approval === "APPROVED").length;

  return (
    <DeveloperProjectShell activeNav="history" data={data}>
      <div data-tour-target="dev-version-comparison" className="space-y-4">
        <PageHeader
          icon={<FileClock className="h-6 w-6" />}
          title="Version History"
          subtitle="Compare scope revisions side-by-side and separate business changes from audit events."
          actions={
            <>
              <PageGuidanceTrigger open={guidanceOpen} onToggle={() => setGuidanceOpen((prev) => !prev)} />
              <ProjectSelector
                projects={data.projects}
                selectedProjectId={data.selectedProjectId}
                onChange={data.selectProject}
              />
              <button
                type="button"
                onClick={() => data.selectedProjectId && void load(data.selectedProjectId, true)}
                disabled={!data.selectedProjectId || refreshing}
                className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/90 bg-white/75 px-3 text-sm font-semibold disabled:opacity-50"
              >
                <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} /> Refresh
              </button>
            </>
          }
        />

        <PageGuidance
          controlledOpen={guidanceOpen}
          onControlledToggle={() => setGuidanceOpen((prev) => !prev)}
          hideTrigger
          pageTitle="Version History"
          purpose="Compare previous requirement, scope, and plan versions side-by-side and separate business changes from audit events."
          connectionHeading="How it connects to the project"
          connectionDetail="Every client revision, developer approval, and accepted scope change is recorded here so historical versions remain traceable."
          nextStep={
            !data.selectedProjectId
              ? "Select a project to inspect its version history."
              : "Review pending or revised requirements, or update affected technical and execution plans."
          }
          primaryAction={
            data.selectedProjectId
              ? { href: `/dashboard/requirements?projectId=${encodeURIComponent(data.selectedProjectId)}`, label: "Review Requirements" }
              : { href: "/dashboard", label: "Go to Overview" }
          }
          secondaryAction={
            data.selectedProjectId
              ? { href: `/dashboard/execution-plan?projectId=${encodeURIComponent(data.selectedProjectId)}`, label: "Check Execution Plan" }
              : null
          }
        />

        {!data.selectedProjectId ? (
          <EmptyProjectState />
        ) : data.loading ? (
          <LoadingState text="Loading change history..." />
        ) : data.error || error ? (
          <ErrorState
            message={data.error ?? error ?? "Unable to load version history."}
            onRetry={() => {
              if (data.selectedProjectId) void load(data.selectedProjectId);
            }}
          />
        ) : (
          <>
            {data.selectedProjectId ? (
              <>
                <ScopeChangePanel projectId={data.selectedProjectId} role="DEVELOPER" />
                <DeveloperProjectDiscussionPanel projectId={data.selectedProjectId} />
                {executionVersions.length > 0 ? (
                  <GlassCard className="p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-[13px] font-bold text-[#0F172A]">
                          Execution Plan Versions ({executionVersions.length})
                        </p>
                        <p className="text-[11.5px] text-[#526080]">
                          Historical execution handover plans and their approval statuses.
                        </p>
                      </div>
                      <Link
                        href={`/dashboard/execution-plan?projectId=${encodeURIComponent(data.selectedProjectId)}`}
                        className="text-[12px] font-semibold text-[#4F46E5] hover:underline"
                      >
                        Open Execution Plan
                      </Link>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {executionVersions.map((ver) => (
                        <Link
                          key={ver.id}
                          href={`/dashboard/execution-plan?projectId=${encodeURIComponent(data.selectedProjectId ?? "")}&planId=${encodeURIComponent(ver.id)}`}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-[12px] font-semibold text-[#0F172A] transition hover:border-indigo-300 hover:text-[#4F46E5]"
                        >
                          <span>
                            v{ver.version} (rev {ver.revision})
                          </span>
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10.5px] font-bold text-[#475569]">
                            {humanizeCode(ver.status)}
                          </span>
                          {ver.current ? (
                            <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10.5px] font-bold text-emerald-700">
                              Current
                            </span>
                          ) : null}
                        </Link>
                      ))}
                    </div>
                  </GlassCard>
                ) : null}
              </>
            ) : null}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Summary label="Recorded versions" value={rows.length} />
              <Summary label="Revisions (v2+)" value={revisionsCount} />
              <Summary label="Pending review" value={pending} />
              <Summary label="Approved" value={approved} />
            </div>

            <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-white/95 bg-white/75 p-2 shadow-2xs">
              <button
                type="button"
                onClick={() => setActiveTab("changes")}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-[12.5px] font-semibold transition ${
                  activeTab === "changes"
                    ? "bg-[linear-gradient(135deg,#2563EB_0%,#7047EB_100%)] text-white shadow-2xs"
                    : "text-[#64748B] hover:bg-white hover:text-[#0F172A]"
                }`}
              >
                <GitCompare className="h-3.5 w-3.5" />
                <span>Business &amp; Scope Changes ({rows.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("audit")}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-[12.5px] font-semibold transition ${
                  activeTab === "audit"
                    ? "bg-[linear-gradient(135deg,#2563EB_0%,#7047EB_100%)] text-white shadow-2xs"
                    : "text-[#64748B] hover:bg-white hover:text-[#0F172A]"
                }`}
              >
                <Clock3 className="h-3.5 w-3.5" />
                <span>Technical Audit Events ({activity.length})</span>
              </button>
            </div>

            {activeTab === "changes" ? (
              <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.05fr)_minmax(360px,0.95fr)]">
                <GlassCard strong className="flex flex-col overflow-hidden p-0">
                  <div className="flex flex-col gap-3 border-b border-white/80 p-4 sm:flex-row">
                    <label className="relative flex-1">
                      <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                      <input
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search requirement wording..."
                        className="h-9 w-full rounded-xl border border-slate-200/80 bg-white/85 pl-9 pr-3 text-[12.5px] outline-none"
                      />
                    </label>
                    <select
                      aria-label="Filter changes"
                      value={filter}
                      onChange={(event) => setFilter(event.target.value)}
                      className="h-9 rounded-xl border border-slate-200/80 bg-white/85 px-3 text-[12.5px] font-semibold outline-none"
                    >
                      <option value="ALL">All changes</option>
                      <option value="NEW">Initial creation (v1)</option>
                      <option value="MODIFIED">Revisions (v2+)</option>
                      <option value="PENDING">Pending review</option>
                      <option value="APPROVED">Approved</option>
                    </select>
                  </div>

                  <div className="divide-y divide-white/80 p-3">
                    {paginated.length ? (
                      paginated.map((row) => {
                        const isSelected = selected?.id === row.id;
                        return (
                          <button
                            key={row.id}
                            type="button"
                            onClick={() => setSelected(row)}
                            className={`w-full rounded-xl p-3 text-left transition ${
                              isSelected ? "bg-indigo-50/85 ring-1 ring-[#4F46E5]/30" : "hover:bg-white/75"
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <GitCommitHorizontal className="h-4 w-4 shrink-0 text-[#4F46E5]" />
                                <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10.5px] font-bold text-[#0F172A]">
                                  Version {row.version}
                                </span>
                                <span className="text-[11px] font-semibold text-[#64748B]">{row.source}</span>
                              </div>
                              <span
                                className={`shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-bold ${
                                  row.approval === "APPROVED"
                                    ? "bg-emerald-50 text-emerald-700"
                                    : "bg-amber-50 text-amber-700"
                                }`}
                              >
                                {pretty(row.approval)}
                              </span>
                            </div>
                            <p className="mt-1.5 line-clamp-2 text-[12.5px] font-semibold text-[#0F172A]">
                              {row.current}
                            </p>
                            <p className="mt-1 text-[11px] text-[#64748B]">
                              {new Date(row.createdAt).toLocaleString()}
                            </p>
                          </button>
                        );
                      })
                    ) : (
                      <p className="py-10 text-center text-sm text-[#64748B]">No changes match this filter.</p>
                    )}
                  </div>

                  {filtered.length > pageSize ? (
                    <div className="flex items-center justify-between border-t border-white/80 bg-white/40 px-4 py-2.5 text-[11.5px] text-[#64748B]">
                      <span>
                        Page {currentPage} of {totalPages} ({filtered.length} items)
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={currentPage <= 1}
                          onClick={() => setPage((p) => Math.max(1, p - 1))}
                          className="rounded-lg border border-slate-200 bg-white p-1.5 disabled:opacity-40"
                          aria-label="Previous page"
                        >
                          <ChevronLeft className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={currentPage >= totalPages}
                          onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                          className="rounded-lg border border-slate-200 bg-white p-1.5 disabled:opacity-40"
                          aria-label="Next page"
                        >
                          <ChevronRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ) : null}
                </GlassCard>

                {/* GitHub-style Side-by-Side Diff Inspector */}
                <GlassCard strong className="p-5">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="flex items-center gap-2 text-[16px] font-bold text-[#0F172A]">
                      <ShieldCheck className="h-5 w-5 text-[#4F46E5]" /> Side-by-Side Comparison
                    </h2>
                    {selected ? (
                      <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-bold text-[#4F46E5]">
                        {selected.version === 1 ? "Initial v1" : `Revision v${selected.version}`}
                      </span>
                    ) : null}
                  </div>
                  {selected ? (
                    <div className="mt-4 space-y-4">
                      <div className="grid grid-cols-2 gap-3 rounded-xl border border-white bg-white/75 p-3 text-[12px]">
                        <div>
                          <p className="text-[10.5px] font-bold uppercase text-[#64748B]">Change type</p>
                          <p className="mt-0.5 font-semibold text-[#0F172A]">{selected.source}</p>
                        </div>
                        <div>
                          <p className="text-[10.5px] font-bold uppercase text-[#64748B]">Timestamp</p>
                          <p className="mt-0.5 font-semibold text-[#0F172A]">
                            {new Date(selected.createdAt).toLocaleString()}
                          </p>
                        </div>
                      </div>

                      <div className="grid gap-3 md:grid-cols-2">
                        <div className="rounded-xl border border-rose-200/80 bg-rose-50/55 p-3.5">
                          <p className="text-[10.5px] font-bold tracking-wider text-rose-700 uppercase">
                            Previous Wording
                          </p>
                          <p className="mt-2 text-[12.5px] leading-relaxed text-[#334155]">
                            {selected.previous ? (
                              <WordDiff text={selected.previous} otherText={selected.current} mode="removed" />
                            ) : (
                              "No prior wording (initial version created during discovery)."
                            )}
                          </p>
                        </div>
                        <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/55 p-3.5">
                          <p className="text-[10.5px] font-bold tracking-wider text-emerald-700 uppercase">
                            Current Wording (v{selected.version})
                          </p>
                          <p className="mt-2 text-[12.5px] font-medium leading-relaxed text-[#0F172A]">
                            {selected.previous ? (
                              <WordDiff text={selected.current} otherText={selected.previous} mode="added" />
                            ) : (
                              selected.current
                            )}
                          </p>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <p className="mt-3 text-sm text-[#64748B]">Select a change on the left to compare wording.</p>
                  )}
                </GlassCard>
              </div>
            ) : (
              <GlassCard strong className="p-5">
                <h2 className="flex items-center gap-2 text-[16px] font-bold text-[#0F172A]">
                  <Clock3 className="h-5 w-5 text-[#4F46E5]" /> Technical Audit Log
                </h2>
                <p className="mt-1 text-[12.5px] text-[#64748B]">
                  System-recorded workflow events for traceability and compliance.
                </p>
                {activity.length ? (
                  <ul className="mt-4 divide-y divide-slate-100">
                    {activity.slice(0, 25).map((event) => (
                      <li key={event.id} className="flex items-center justify-between gap-4 py-3 text-[13px]">
                        <span className="font-semibold text-[#0F172A]">{pretty(event.action)}</span>
                        <span className="shrink-0 text-[11.5px] text-[#64748B]">
                          {new Date(event.createdAt).toLocaleString()}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-4 text-sm text-[#64748B]">No persisted audit events yet.</p>
                )}
              </GlassCard>
            )}
          </>
        )}
      </div>
    </DeveloperProjectShell>
  );
}

function Summary({ label, value }: { label: string; value: number }) {
  return (
    <GlassCard className="p-4">
      <p className="text-xs font-semibold text-[#64748B]">{label}</p>
      <p className="mt-1 text-2xl font-bold text-[#0F172A]">{value}</p>
    </GlassCard>
  );
}
