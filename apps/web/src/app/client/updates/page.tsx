"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  GitCommitHorizontal,
  GitCompare,
  RefreshCw,
} from "lucide-react";
import { ClientShell } from "@/components/client/ClientShell";
import { ClientStepGuide } from "@/components/client/ClientStepGuide";
import { GlassCard } from "@/components/dashboard/glass-primitives";
import { useClientPortalData } from "@/hooks/use-client-portal";
import { clarivoApi, type ProjectIntelligence } from "@/lib/api/endpoints";
import { cn } from "@/lib/utils/cn";
import { ScopeChangePanel } from "@/components/client/ScopeChangePanel";

type UpdatesTab = "changes" | "audit";
type AuditFilter = "ALL" | "DISCOVERY" | "REQUIREMENTS" | "APPROVALS";

function prettyAction(action: string): string {
  return action
    .replaceAll("_", " ")
    .toLowerCase()
    .replace(/(^|\s)\S/g, (c) => c.toUpperCase());
}

function WordDiff({ text, otherText, mode }: { text: string; otherText: string; mode: "removed" | "added" }) {
  const otherWords = new Set(otherText.toLowerCase().split(/\s+/).filter(Boolean));
  const tokens = text.split(/(\s+)/);
  return (
    <>
      {tokens.map((token, idx) => {
        if (!token.trim()) return <span key={idx}>{token}</span>;
        if (otherWords.has(token.toLowerCase())) return <span key={idx}>{token}</span>;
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

export default function ClientUpdatesPage() {
  const { loading, projects, selectedProjectId, setSelectedProjectId, clientView, actions, intakeSession, refresh } =
    useClientPortalData();

  const [activeTab, setActiveTab] = useState<UpdatesTab>("changes");
  const [auditFilter, setAuditFilter] = useState<AuditFilter>("ALL");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [intelligence, setIntelligence] = useState<ProjectIntelligence | null>(null);
  const pageSize = 8;

  useEffect(() => {
    if (!selectedProjectId) {
      setIntelligence(null);
      return;
    }
    let alive = true;
    void clarivoApi.intelligence
      .get(selectedProjectId)
      .then((res) => {
        if (alive) setIntelligence(res);
      })
      .catch(() => {
        if (alive) setIntelligence(null);
      });
    return () => {
      alive = false;
    };
  }, [selectedProjectId]);

  const activeProjectName = clientView?.project?.name ?? intakeSession?.projectName ?? "Your Project";
  const activeStatus = clientView?.session?.status ?? intakeSession?.session?.status ?? null;
  const brief = clientView?.brief ?? null;
  const snapshot = clientView?.latestSharedSnapshot ?? null;
  const agreement = clientView?.agreement ?? null;
  const activity = useMemo(() => clientView?.activity ?? [], [clientView?.activity]);
  const requirementChanges = useMemo(() => clientView?.requirementChanges ?? [], [clientView?.requirementChanges]);

  // Lifecycle stages — NEVER labeled as a % of development readiness
  const stages = useMemo(() => {
    const projectCreated = Boolean(clientView?.project || intakeSession?.projectId);
    const discoveryDone = activeStatus === "COMPLETED";
    const briefReady = Boolean(brief);
    const snapshotShared = Boolean(snapshot);
    const agreementDone = agreement?.status === "APPROVED";
    return [
      { label: "Project Created", done: projectCreated },
      { label: "AI Discovery", done: discoveryDone },
      { label: "Draft Brief", done: briefReady },
      { label: "Snapshot Shared", done: snapshotShared },
      { label: "Agreement Signed", done: agreementDone },
    ];
  }, [activeStatus, agreement?.status, brief, clientView?.project, intakeSession?.projectId, snapshot]);

  const completedStages = stages.filter((s) => s.done).length;
  const waitingLabel =
    agreement?.status === "APPROVED"
      ? "Agreement finalized"
      : snapshot
        ? "Waiting for two-party approval"
        : brief
          ? "Waiting for developer review & snapshot sharing"
          : activeStatus === "COMPLETED"
            ? "Preparing project brief"
            : "AI Discovery in progress";

  // Business / Requirement changes
  const businessChanges = useMemo(
    () => [...requirementChanges].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [requirementChanges],
  );

  // Technical audit events (filtered)
  const filteredAudit = useMemo(() => {
    return activity
      .filter((ev) => {
        if (auditFilter === "ALL") return true;
        if (auditFilter === "DISCOVERY") return /INTERVIEW|ANALYSIS|SESSION|MESSAGE/i.test(ev.action);
        if (auditFilter === "REQUIREMENTS") return /REQUIREMENT|CLARIFICATION|CONFLICT/i.test(ev.action);
        if (auditFilter === "APPROVALS") return /BRIEF|SNAPSHOT|APPROVAL|AGREEMENT/i.test(ev.action);
        return true;
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [activity, auditFilter]);

  const activeItemsCount = activeTab === "changes" ? businessChanges.length : filteredAudit.length;
  const totalPages = Math.max(1, Math.ceil(activeItemsCount / pageSize));
  const currentPage = Math.min(page, totalPages);
  const paginatedChanges = businessChanges.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const paginatedAudit = filteredAudit.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  return (
    <ClientShell
      title="What Changed"
      subtitle="Transparent revision history separated from system audit events"
      projectName={activeProjectName}
      interviewStatus={activeStatus}
      actionCount={actions.length}
      projects={projects}
      selectedProjectId={selectedProjectId}
      onSelectProject={setSelectedProjectId}
      headerRight={
        <button
          type="button"
          onClick={() => void refresh()}
          className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-[10px] border border-white/90 bg-white/85 px-3 text-[12px] font-semibold text-[#334155] shadow-2xs hover:bg-white"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Refresh</span>
        </button>
      }
    >
      <div className="space-y-4">
        <ClientStepGuide
          pageTitle="What Changed"
          purpose="Tracks every scope revision and milestone in plain language so you always know what changed and why."
          actionRequired="Check Requirement Changes to see word-by-word updates, or view the Activity Feed for timestamps."
          reachesDeveloper="Every revision is recorded with source evidence for both you and your developer."
          nextStep={
            agreement?.status === "APPROVED"
              ? "Your agreement is approved. Any material scope change will invalidate the old approval and require a fresh snapshot."
              : "Continue reviewing updates or visit the Agreement page when your developer shares a snapshot."
          }
          nextActor={
            agreement?.status === "APPROVED" ? "Complete" : actions.length > 0 ? "You (Client)" : "Your Developer"
          }
          primaryActionHref={`/client/agreement${selectedProjectId ? `?projectId=${encodeURIComponent(selectedProjectId)}` : ""}`}
          primaryActionLabel="Open Agreement"
          secondaryActionHref={`/client/dashboard${selectedProjectId ? `?projectId=${encodeURIComponent(selectedProjectId)}` : ""}#project-conversation`}
          secondaryActionLabel="Message Developer"
        />
        {selectedProjectId ? (
          <ScopeChangePanel
            projectId={selectedProjectId}
            role="CLIENT"
            requirements={(clientView?.requirements ?? []).map((requirement) => ({
              id: requirement.id,
              description: requirement.description,
            }))}
          />
        ) : null}
        {/* Compact Lifecycle Journey Card */}
        <GlassCard strong className="p-4 sm:p-5">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <p className="text-[11px] font-bold tracking-wider text-[#4F46E5] uppercase">
                Project Lifecycle Stage ({completedStages} of {stages.length} steps reached)
              </p>
              <h2 className="mt-0.5 text-[17px] font-bold text-[#0F172A]">{waitingLabel}</h2>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {stages.map((s) => (
                <span
                  key={s.label}
                  className={cn(
                    "rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                    s.done
                      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                      : "border-slate-200 bg-white/80 text-[#64748B]",
                  )}
                >
                  {s.done ? "✓ " : ""}
                  {s.label}
                </span>
              ))}
            </div>
          </div>
        </GlassCard>

        {/* Tabs separating Business Changes vs Technical Audit Events */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/95 bg-white/75 p-2 shadow-2xs">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => {
                setActiveTab("changes");
                setPage(1);
              }}
              className={cn(
                "inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-[12px] font-semibold transition",
                activeTab === "changes"
                  ? "bg-[linear-gradient(135deg,#2563EB_0%,#7047EB_100%)] text-white shadow-2xs"
                  : "text-[#64748B] hover:bg-white hover:text-[#0F172A]",
              )}
            >
              <GitCompare className="h-3.5 w-3.5" />
              <span>Scope &amp; Requirement Revisions ({businessChanges.length})</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab("audit");
                setPage(1);
              }}
              className={cn(
                "inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-[12px] font-semibold transition",
                activeTab === "audit"
                  ? "bg-[linear-gradient(135deg,#2563EB_0%,#7047EB_100%)] text-white shadow-2xs"
                  : "text-[#64748B] hover:bg-white hover:text-[#0F172A]",
              )}
            >
              <Activity className="h-3.5 w-3.5" />
              <span data-tour-target="client-updates-timeline">Activity Timeline ({activity.length})</span>
            </button>
          </div>

          {activeTab === "audit" ? (
            <select
              aria-label="Filter timeline events"
              value={auditFilter}
              onChange={(e) => {
                setAuditFilter(e.target.value as AuditFilter);
                setPage(1);
              }}
              className="h-8 rounded-xl border border-slate-200 bg-white px-2.5 text-[12px] font-semibold text-[#0F172A] outline-none"
            >
              <option value="ALL">All events ({activity.length})</option>
              <option value="DISCOVERY">Discovery</option>
              <option value="REQUIREMENTS">Requirements</option>
              <option value="APPROVALS">Brief &amp; Approvals</option>
            </select>
          ) : null}
        </div>

        {intelligence && intelligence.result.contradictions.length > 0 ? (
          <GlassCard className="border-amber-200/80 bg-amber-50/75 p-4">
            <p className="text-[13px] font-bold text-amber-950">
              CLARIVO noticed {intelligence.result.contradictions.length} change or conflict to confirm
            </p>
            <div className="mt-2 space-y-2">
              {intelligence.result.contradictions.map((item, idx) => (
                <div key={idx} className="rounded-xl border border-amber-200/70 bg-white/85 p-3 text-[12.5px]">
                  <p className="font-semibold text-[#0F172A]">{item.rationale}</p>
                  <p className="mt-1 border-l-2 border-amber-300 pl-2 text-[11.5px] italic text-slate-600">
                    &ldquo;{item.evidenceQuotation}&rdquo;
                  </p>
                </div>
              ))}
            </div>
          </GlassCard>
        ) : null}

        {loading ? (
          <GlassCard className="h-48 animate-pulse p-6">
            <div />
          </GlassCard>
        ) : activeTab === "changes" ? (
          businessChanges.length === 0 ? (
            <GlassCard className="p-8 text-center">
              <GitCommitHorizontal className="mx-auto h-7 w-7 text-[#4F46E5]" />
              <p className="mt-2.5 text-[14px] font-bold text-[#0F172A]">No requirement revisions yet</p>
              <p className="mt-1 text-[12.5px] text-[#64748B]">
                When a requirement&apos;s wording is revised after initial discovery, word-level changes appear here.
              </p>
            </GlassCard>
          ) : (
            <div className="space-y-2.5">
              {paginatedChanges.map((rev) => {
                const isExpanded = expandedId === rev.id;
                const hasWordChange = Boolean(rev.previousDescription && rev.previousDescription !== rev.description);
                return (
                  <GlassCard key={rev.id} className="p-4">
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : rev.id)}
                      className="flex w-full cursor-pointer items-start justify-between gap-3 text-left"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-[11px]">
                          <span className="rounded-md bg-indigo-50 px-2 py-0.5 font-bold text-[#4F46E5]">
                            v{rev.version}
                          </span>
                          <span className="font-semibold text-[#64748B]">
                            {rev.version === 1
                              ? "Initial capture"
                              : hasWordChange
                                ? "Wording revised"
                                : "Review status updated"}
                          </span>
                          <span className="text-[#94a3b8]">·</span>
                          <span className="text-[#64748B]">
                            {new Date(rev.createdAt).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}
                          </span>
                        </div>
                        <p className="text-[13.5px] font-semibold text-[#0F172A]">{rev.description}</p>
                        {rev.changeReason ? (
                          <p className="text-[12px] text-[#64748B]">Reason: {rev.changeReason}</p>
                        ) : null}
                      </div>
                      <ChevronDown
                        className={cn(
                          "mt-1 h-4 w-4 shrink-0 text-[#64748B] transition",
                          isExpanded ? "rotate-180" : "",
                        )}
                      />
                    </button>

                    {isExpanded ? (
                      <div className="mt-3 grid gap-3 border-t border-slate-100 pt-3 md:grid-cols-2">
                        <div className="rounded-xl border border-rose-200/80 bg-rose-50/55 p-3">
                          <p className="text-[10.5px] font-bold tracking-wider text-rose-700 uppercase">
                            Previous Wording
                          </p>
                          <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#334155]">
                            {rev.previousDescription ? (
                              <WordDiff text={rev.previousDescription} otherText={rev.description} mode="removed" />
                            ) : (
                              "Initial recorded version."
                            )}
                          </p>
                        </div>
                        <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/55 p-3">
                          <p className="text-[10.5px] font-bold tracking-wider text-emerald-700 uppercase">
                            Current Wording (v{rev.version})
                          </p>
                          <p className="mt-1.5 text-[12.5px] font-medium leading-relaxed text-[#0F172A]">
                            {rev.previousDescription ? (
                              <WordDiff text={rev.description} otherText={rev.previousDescription} mode="added" />
                            ) : (
                              rev.description
                            )}
                          </p>
                        </div>
                      </div>
                    ) : null}
                  </GlassCard>
                );
              })}
            </div>
          )
        ) : filteredAudit.length === 0 ? (
          <GlassCard className="p-8 text-center">
            <Clock className="mx-auto h-7 w-7 text-[#4F46E5]" />
            <p className="mt-2.5 text-[14px] font-bold text-[#0F172A]">No matching activity events</p>
          </GlassCard>
        ) : (
          <GlassCard className="divide-y divide-slate-100 p-2">
            {paginatedAudit.map((ev) => (
              <div key={ev.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-[13px]">
                <span className="font-semibold text-[#0F172A]">{prettyAction(ev.action)}</span>
                <span className="text-[11.5px] text-[#64748B]">
                  {new Date(ev.createdAt).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}
                </span>
              </div>
            ))}
          </GlassCard>
        )}

        {activeItemsCount > pageSize ? (
          <div className="flex items-center justify-between rounded-2xl border border-white/90 bg-white/75 px-4 py-2.5 text-[12px] text-[#64748B]">
            <span>
              Showing {(currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, activeItemsCount)} of{" "}
              {activeItemsCount}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                aria-label="Previous page"
                className="rounded-lg border border-slate-200 bg-white p-1.5 disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="px-1.5 font-semibold text-[#0F172A]">
                Page {currentPage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                aria-label="Next page"
                className="rounded-lg border border-slate-200 bg-white p-1.5 disabled:opacity-40"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </ClientShell>
  );
}
