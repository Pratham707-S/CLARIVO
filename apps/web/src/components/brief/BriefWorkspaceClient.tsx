"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Copy, Download, FileText, RefreshCw, ShieldCheck } from "lucide-react";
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
import {
  clarivoApi,
  type ProjectBriefDraft,
  type ProjectClarificationItem,
  type ProjectConflictItem,
  type ProjectReadiness,
  type ProjectRequirementItem,
  type TechnicalPlanView,
} from "@/lib/api/endpoints";

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}
function list(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}
function text(value: unknown, fallback = "Not recorded yet"): string {
  return typeof value === "string" && value.trim() ? value : fallback;
}
export function BriefWorkspaceClient() {
  const data = useDeveloperProjectData();
  const [brief, setBrief] = useState<ProjectBriefDraft | null>(null);
  const [requirements, setRequirements] = useState<ProjectRequirementItem[]>([]);
  const [clarifications, setClarifications] = useState<ProjectClarificationItem[]>([]);
  const [conflicts, setConflicts] = useState<ProjectConflictItem[]>([]);
  const [readiness, setReadiness] = useState<ProjectReadiness | null>(null);
  const [technicalPlan, setTechnicalPlan] = useState<TechnicalPlanView | null>(null);
  const [pageError, setPageError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (projectId: string, background = false) => {
    if (background) setRefreshing(true);
    else setPageError(null);
    try {
      const [briefResult, requirementResult, clarificationResult, conflictResult, readinessResult, planResult] =
        await Promise.all([
          clarivoApi.projects.brief(projectId),
          clarivoApi.projects.requirements(projectId),
          clarivoApi.projects.clarifications(projectId),
          clarivoApi.projects.conflicts(projectId),
          clarivoApi.projects.readiness(projectId),
          clarivoApi.projects.technicalPlan(projectId),
        ]);
      setBrief(briefResult.brief);
      setRequirements(requirementResult.requirements);
      setClarifications(clarificationResult.clarifications);
      setConflicts(conflictResult.conflicts);
      setReadiness(readinessResult.readiness);
      setTechnicalPlan(planResult.plan);
    } catch (err) {
      setPageError(err instanceof Error ? err.message : "Unable to load the project brief.");
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (data.selectedProjectId) void load(data.selectedProjectId);
  }, [data.selectedProjectId, load]);

  const content = record(brief?.content);
  const grouped = useMemo(
    () => ({
      CONFIRMED: requirements.filter((item) => item.classification === "CONFIRMED"),
      UNCLEAR: requirements.filter((item) => item.classification === "UNCLEAR"),
      MISSING: requirements.filter((item) => item.classification === "MISSING"),
      SUGGESTED: requirements.filter((item) => item.classification === "SUGGESTED"),
    }),
    [requirements],
  );
  const status =
    readiness?.status === "READY" ? "Ready to Build" : readiness?.status === "BLOCKED" ? "Blocked" : "Needs Review";
  const objective = text(content.objective ?? content.projectObjective);
  const scope = list(content.scope ?? content.scopeBoundaries);
  const deliverables = list(content.deliverables ?? content.deliverablesChecklist);
  const audience = list(content.targetAudience ?? content.targetUsers);
  const constraints = list(content.nonFunctionalRequirements ?? content.constraints);

  async function copyBrief() {
    const lines = [
      data.project?.name ?? "Project Brief",
      `\nObjective: ${objective}`,
      "\nConfirmed requirements:",
      ...grouped.CONFIRMED.map((item) => `- ${item.description}`),
      "\nDeliverables:",
      ...deliverables.map((item) => `- ${item}`),
    ];
    await navigator.clipboard.writeText(lines.join("\n"));
  }

  function downloadBrief() {
    const blob = new Blob([JSON.stringify({ project: data.project?.name, brief, readiness, requirements }, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${data.project?.name ?? "project"}-brief.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    <DeveloperProjectShell activeNav="brief" data={data}>
      <div className="space-y-4 lg:space-y-5">
        <PageHeader
          icon={<FileText className="h-6 w-6" />}
          title="Project Brief"
          subtitle="Structured summary of the selected project."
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
              {brief ? (
                <>
                  <button
                    type="button"
                    onClick={() => void copyBrief()}
                    className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/90 bg-white/75 px-3 text-sm font-semibold"
                  >
                    <Copy className="h-4 w-4" /> Copy
                  </button>
                  <button
                    type="button"
                    onClick={downloadBrief}
                    className="inline-flex h-10 items-center gap-2 rounded-xl bg-[linear-gradient(135deg,#2563EB_0%,#7047EB_100%)] px-3 text-sm font-semibold text-white"
                  >
                    <Download className="h-4 w-4" /> Export
                  </button>
                </>
              ) : null}
            </>
          }
        />
        {!data.selectedProjectId ? (
          <EmptyProjectState />
        ) : data.loading ? (
          <LoadingState text="Loading project brief..." />
        ) : data.error || pageError ? (
          <ErrorState
            message={data.error ?? pageError ?? "Unable to load the project brief."}
            onRetry={() => {
              if (data.selectedProjectId) void load(data.selectedProjectId);
            }}
          />
        ) : !brief ? (
          <GlassCard strong className="p-8 text-center">
            <FileText className="mx-auto h-9 w-9 text-[#7047EB]" />
            <h2 className="mt-3 text-lg font-bold">No brief has been generated yet</h2>
            <p className="mt-1 text-sm text-[#526080]">
              Run project analysis from Discovery Studio before reviewing a structured brief.
            </p>
          </GlassCard>
        ) : (
          <>
            <GlassCard
              strong
              className="flex flex-col justify-between gap-4 border-indigo-200/80 p-6 sm:flex-row sm:items-center"
            >
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#7047EB]">
                  Version {brief.version} · {brief.manuallyEdited ? "Manually edited" : "AI-generated draft"}
                </p>
                <h2 className="mt-1 text-2xl font-bold text-[#10152E]">{data.project?.name}</h2>
                <p className="mt-1 max-w-3xl text-sm text-[#526080]">{objective}</p>
              </div>
              <span
                className={`rounded-full px-3 py-1.5 text-xs font-bold ${readiness?.status === "READY" ? "bg-emerald-50 text-emerald-700" : readiness?.status === "BLOCKED" ? "bg-rose-50 text-rose-700" : "bg-amber-50 text-amber-700"}`}
              >
                {status}
              </span>
            </GlassCard>
            <div className="grid gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(320px,0.75fr)]">
              <div className="space-y-4">
                <BriefSection title="Scope overview">
                  <TwoColumn title="In scope" items={scope} />
                  <TwoColumn title="Constraints" items={constraints} />
                </BriefSection>
                <BriefSection title="Target users and audience">
                  <ItemList items={audience} empty="The client audience is not recorded yet." />
                </BriefSection>
                <BriefSection title="Functional requirements">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <RequirementGroup title="Confirmed" items={grouped.CONFIRMED} tone="emerald" />
                    <RequirementGroup title="Needs clarification" items={grouped.UNCLEAR} tone="amber" />
                    <RequirementGroup title="Missing" items={grouped.MISSING} tone="blue" />
                    <RequirementGroup title="AI suggested" items={grouped.SUGGESTED} tone="violet" />
                  </div>
                </BriefSection>
                <BriefSection title="Delivery and planning">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Fact
                      label="Deliverables"
                      value={deliverables.length ? deliverables.join(" · ") : "Not recorded"}
                    />
                    <Fact
                      label="Brief source"
                      value={brief.analysisRunId ? "Persisted analysis run" : "Project brief"}
                    />
                    <Fact
                      label="Last updated"
                      value={brief.updatedAt ? new Date(brief.updatedAt).toLocaleString() : "Not recorded"}
                    />
                    <Fact label="Readiness" value={status} />
                  </div>
                </BriefSection>
              </div>
              <div className="space-y-4">
                <BriefSection title="Technical plan snapshot">
                  <Fact
                    label="Frontend"
                    value={technicalPlan?.recommendations.frontend.recommendation ?? "No technical plan generated"}
                  />
                  <Fact
                    label="Backend"
                    value={technicalPlan?.recommendations.backend.recommendation ?? "Not recorded"}
                  />
                  <Fact
                    label="Database"
                    value={technicalPlan?.recommendations.database.recommendation ?? "Not recorded"}
                  />
                  <Fact
                    label="Architecture"
                    value={technicalPlan?.recommendations.architecture.recommendation ?? "Not recorded"}
                  />
                  <Fact
                    label="Integrations"
                    value={
                      technicalPlan?.recommendations.integrations.map((item) => item.name).join(", ") || "Not recorded"
                    }
                  />
                </BriefSection>
                <BriefSection title="Risks and open questions">
                  <ItemList
                    items={[
                      ...clarifications.map((item) => item.question),
                      ...conflicts.filter((item) => item.status === "OPEN").map((item) => item.description),
                      ...(readiness?.recommendedActions ?? []),
                    ]}
                    empty="No unresolved questions are recorded."
                  />
                </BriefSection>
                <BriefSection title="Source context">
                  <ItemList
                    items={(data.project?.messages ?? [])
                      .slice(-5)
                      .map((message) => `${message.channel}: ${message.content}`)}
                    empty="No source messages are recorded."
                  />
                </BriefSection>
                <GlassCard className="border-indigo-200/80 p-5">
                  <div className="flex items-center gap-2 text-sm font-bold text-[#10152E]">
                    <ShieldCheck className="h-5 w-5 text-[#7047EB]" /> Review status
                  </div>
                  <p className="mt-2 text-sm text-[#526080]">
                    This brief is{" "}
                    {brief.manuallyEdited ? "manually edited and preserved" : "a persisted analysis draft"}. Human
                    approval remains governed by the readiness and agreement workflows.
                  </p>
                </GlassCard>
              </div>
            </div>
          </>
        )}
      </div>
    </DeveloperProjectShell>
  );
}

function BriefSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <GlassCard className="p-5 sm:p-6">
      <h2 className="text-lg font-bold text-[#10152E]">{title}</h2>
      <div className="mt-4">{children}</div>
    </GlassCard>
  );
}
function ItemList({ items, empty }: { items: string[]; empty: string }) {
  return items.length ? (
    <ul className="space-y-2">
      {items.map((item, index) => (
        <li key={`${item}-${index}`} className="flex gap-2 text-sm leading-relaxed text-[#34405f]">
          <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#7047EB]" />
          {item}
        </li>
      ))}
    </ul>
  ) : (
    <p className="text-sm text-[#526080]">{empty}</p>
  );
}
function TwoColumn({ title, items }: { title: string; items: string[] }) {
  return (
    <div className="mb-4 last:mb-0">
      <p className="mb-2 text-xs font-bold uppercase tracking-[0.12em] text-[#7047EB]">{title}</p>
      <ItemList items={items} empty="Not recorded yet." />
    </div>
  );
}
function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-white/90 bg-white/55 p-3">
      <p className="text-xs font-semibold text-[#526080]">{label}</p>
      <p className="mt-1 text-sm font-semibold leading-relaxed text-[#10152E]">{value}</p>
    </div>
  );
}
function RequirementGroup({ title, items, tone }: { title: string; items: ProjectRequirementItem[]; tone: string }) {
  const toneClass =
    {
      emerald: "bg-emerald-50 text-emerald-700",
      amber: "bg-amber-50 text-amber-700",
      blue: "bg-blue-50 text-blue-700",
      violet: "bg-violet-50 text-violet-700",
    }[tone] ?? "bg-slate-50 text-slate-700";

  return (
    <div className="rounded-xl border border-white/90 bg-white/55 p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-bold text-[#10152E]">{title}</p>
        <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${toneClass}`}>{items.length}</span>
      </div>
      {items.length ? (
        <ul className="mt-2 space-y-1.5">
          {items.slice(0, 8).map((item) => (
            <li key={item.id} className="text-xs leading-relaxed text-[#34405f]">
              {item.description}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-xs text-[#526080]">None recorded.</p>
      )}
    </div>
  );
}
