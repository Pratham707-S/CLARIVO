"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Clock3, FileClock, RefreshCw, Search, ShieldCheck } from "lucide-react";
import {
  DeveloperProjectShell,
  EmptyProjectState,
  ErrorState,
  LoadingState,
  PageHeader,
  ProjectSelector,
  useDeveloperProjectData,
} from "@/components/developer/DeveloperProjectPage";
import { GlassCard } from "@/components/dashboard/glass-primitives";
import { clarivoApi, type ProjectAuditEvent } from "@/lib/api/endpoints";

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
  reason: string | null;
};
function pretty(value: string): string {
  return value
    .replaceAll("_", " ")
    .toLowerCase()
    .replace(/(^|\s)\S/g, (letter) => letter.toUpperCase());
}
export function VersionHistoryWorkspaceClient() {
  const data = useDeveloperProjectData();
  const [rows, setRows] = useState<HistoryRow[]>([]);
  const [activity, setActivity] = useState<ProjectAuditEvent[]>([]);
  const [selected, setSelected] = useState<HistoryRow | null>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("ALL");
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (projectId: string, background = false) => {
    if (background) setRefreshing(true);
    else setError(null);
    try {
      const [requirementsResult, activityResult] = await Promise.all([
        clarivoApi.projects.requirements(projectId),
        clarivoApi.projects.activity(projectId),
      ]);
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
            source: versionIndex === 0 ? "AI discovery" : "Requirement revision",
            reason: null,
          });
        });
      });
      setRows(nextRows.sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
      setActivity(activityResult.activity);
      setSelected((current) =>
        current && nextRows.some((row) => row.id === current.id) ? current : (nextRows[0] ?? null),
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
  const pending = rows.filter((row) => row.approval === "PENDING").length;
  const approved = rows.filter((row) => row.approval === "APPROVED").length;

  return (
    <DeveloperProjectShell activeNav="history" data={data}>
      <div className="space-y-4 lg:space-y-5">
        <PageHeader
          icon={<FileClock className="h-6 w-6" />}
          title="Version History"
          subtitle="Track changes in project scope, requirements, and decisions."
          actions={
            <>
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
            <div className="grid gap-3 sm:grid-cols-3">
              <Summary label="Total changes" value={rows.length} />
              <Summary label="Pending review" value={pending} />
              <Summary label="Approved revisions" value={approved} />
            </div>
            <div className="grid gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(320px,0.75fr)]">
              <GlassCard strong className="p-5 sm:p-6">
                <div className="flex flex-col gap-3 sm:flex-row">
                  <label className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#526080]" />
                    <input
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                      placeholder="Search changes or requirements"
                      className="h-10 w-full rounded-xl border border-white/90 bg-white/75 pl-9 pr-3 text-sm outline-none"
                    />
                  </label>
                  <select
                    value={filter}
                    onChange={(event) => setFilter(event.target.value)}
                    className="h-10 rounded-xl border border-white/90 bg-white/75 px-3 text-sm font-semibold outline-none"
                  >
                    <option value="ALL">All changes</option>
                    <option value="NEW">New</option>
                    <option value="MODIFIED">Modified</option>
                    <option value="PENDING">Pending review</option>
                    <option value="APPROVED">Approved</option>
                  </select>
                </div>
                <div className="mt-5 space-y-2">
                  {filtered.length ? (
                    filtered.map((row) => (
                      <button
                        key={row.id}
                        type="button"
                        onClick={() => setSelected(row)}
                        className={`w-full rounded-xl border p-3 text-left transition ${selected?.id === row.id ? "border-[#7047EB]/50 bg-violet-50/75" : "border-white/90 bg-white/55 hover:bg-white/80"}`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="text-sm font-bold text-[#10152E]">{row.title}</p>
                            <p className="mt-1 text-xs text-[#526080]">
                              v{row.version} · {row.source} · {new Date(row.createdAt).toLocaleString()}
                            </p>
                          </div>
                          <span
                            className={`rounded-full px-2 py-1 text-[11px] font-bold ${row.approval === "APPROVED" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}
                          >
                            {pretty(row.approval)}
                          </span>
                        </div>
                        <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[#34405f]">{row.current}</p>
                      </button>
                    ))
                  ) : (
                    <p className="py-10 text-center text-sm text-[#526080]">No changes match this filter.</p>
                  )}
                </div>
              </GlassCard>
              <div className="space-y-4">
                <GlassCard strong className="p-5">
                  <h2 className="flex items-center gap-2 text-lg font-bold text-[#10152E]">
                    <ShieldCheck className="h-5 w-5 text-[#7047EB]" /> Change details
                  </h2>
                  {selected ? (
                    <div className="mt-4 space-y-4">
                      <Detail label="Requirement" value={selected.title} />
                      <Detail label="Version" value={`v${selected.version}`} />
                      <Detail label="Changed" value={new Date(selected.createdAt).toLocaleString()} />
                      <Detail label="Source" value={selected.source} />
                      <div>
                        <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#7047EB]">Previous wording</p>
                        <p className="mt-1 rounded-xl bg-white/55 p-3 text-sm text-[#526080]">
                          {selected.previous ?? "No previous version; this is the original recorded requirement."}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#7047EB]">Current wording</p>
                        <p className="mt-1 rounded-xl bg-violet-50/70 p-3 text-sm font-semibold text-[#10152E]">
                          {selected.current}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <p className="mt-3 text-sm text-[#526080]">Select a change to inspect its version details.</p>
                  )}
                </GlassCard>
                <GlassCard className="p-5">
                  <h2 className="flex items-center gap-2 text-lg font-bold text-[#10152E]">
                    <Clock3 className="h-5 w-5 text-[#7047EB]" /> Recent activity
                  </h2>
                  {activity.length ? (
                    <ul className="mt-3 space-y-3">
                      {activity.slice(0, 8).map((event) => (
                        <li key={event.id} className="border-b border-indigo-100/70 pb-2.5">
                          <p className="text-sm font-semibold text-[#10152E]">{pretty(event.action)}</p>
                          <p className="mt-1 text-xs text-[#526080]">{new Date(event.createdAt).toLocaleString()}</p>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-3 text-sm text-[#526080]">No persisted activity yet.</p>
                  )}
                </GlassCard>
              </div>
            </div>
          </>
        )}
      </div>
    </DeveloperProjectShell>
  );
}

function Summary({ label, value }: { label: string; value: number }) {
  return (
    <GlassCard className="p-4">
      <p className="text-xs font-semibold text-[#526080]">{label}</p>
      <p className="mt-1 text-2xl font-bold text-[#10152E]">{value}</p>
    </GlassCard>
  );
}
function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#7047EB]">{label}</p>
      <p className="mt-1 text-sm font-semibold text-[#10152E]">{value}</p>
    </div>
  );
}
