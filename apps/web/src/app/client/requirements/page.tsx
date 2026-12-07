"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  HelpCircle,
  LayoutGrid,
  LayoutList,
  Link2,
  ListChecks,
  Loader2,
  Quote,
  Search,
  Sparkles,
} from "lucide-react";
import { ClientShell } from "@/components/client/ClientShell";
import { GlassCard, GradientButton } from "@/components/dashboard/glass-primitives";
import { useClientPortalData } from "@/hooks/use-client-portal";
import {
  clientAuthenticatedApi,
  type RequirementCategory,
  type RequirementClassification,
} from "@/lib/api/client-portal";
import { ClarivoApiError } from "@/lib/api/errors";
import { cn } from "@/lib/utils/cn";

type StatusTab = "ALL" | "CONFIRMED" | "PENDING" | "SUGGESTED";

function categoryLabel(category: RequirementCategory): string {
  return category === "FUNCTIONAL"
    ? "What the product should do"
    : category === "NON_FUNCTIONAL"
      ? "Quality and limits"
      : "What will be delivered";
}

function approvalLabel(status: string): string {
  return status === "APPROVED" ? "Reviewed" : status === "REJECTED" ? "Needs changes" : "Awaiting review";
}

export default function ClientRequirementsPage() {
  const prefersReducedMotion = useReducedMotion();
  const {
    loading,
    user,
    projects,
    selectedProjectId,
    setSelectedProjectId,
    clientView,
    actions,
    intakeSession,
    refresh,
  } = useClientPortalData();

  const [statusTab, setStatusTab] = useState<StatusTab>("ALL");
  const [categoryFilter, setCategoryFilter] = useState<"ALL" | RequirementCategory>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [viewMode, setViewMode] = useState<"list" | "grid">("list");
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  const activeProjectName = clientView?.project?.name ?? intakeSession?.projectName ?? "Your Project";
  const activeStatus = clientView?.session?.status ?? intakeSession?.session?.status ?? null;
  const requirements = useMemo(
    () => clientView?.requirements ?? intakeSession?.requirements ?? [],
    [clientView?.requirements, intakeSession?.requirements],
  );

  const totalCount = requirements.length;
  const confirmedCount = requirements.filter((r) => r.classification === "CONFIRMED").length;
  const pendingCount = requirements.filter(
    (r) => r.classification === "UNCLEAR" || r.classification === "MISSING",
  ).length;
  const suggestedCount = requirements.filter((r) => r.classification === "SUGGESTED").length;

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return requirements.filter((req) => {
      if (statusTab === "CONFIRMED" && req.classification !== "CONFIRMED") return false;
      if (statusTab === "PENDING" && req.classification !== "UNCLEAR" && req.classification !== "MISSING") return false;
      if (statusTab === "SUGGESTED" && req.classification !== "SUGGESTED") return false;
      if (categoryFilter !== "ALL" && req.category !== categoryFilter) return false;
      if (q && !req.description.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [requirements, statusTab, categoryFilter, searchQuery]);

  function toggleExpanded(id: string) {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  function handleExportJson() {
    const blob = new Blob([JSON.stringify({ project: activeProjectName, requirements }, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${activeProjectName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-requirements.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleConfirmSuggested(id: string, description: string, version: number) {
    if (!selectedProjectId || confirmingId) return;
    setConfirmingId(id);
    setActionMessage(null);
    try {
      await clientAuthenticatedApi.reviseRequirement(selectedProjectId, id, {
        description,
        classification: "CONFIRMED",
        changeReason: "Confirmed by client from Requirements page",
        expectedVersion: version,
      });
      await refresh();
    } catch (err) {
      if (err instanceof ClarivoApiError && err.status === 403) {
        setActionMessage(
          "Direct requirement revision requires owner permission. Continue in AI Discovery to confirm this suggestion.",
        );
      } else {
        setActionMessage(err instanceof ClarivoApiError ? err.message : "Could not update requirement right now.");
      }
    } finally {
      setConfirmingId(null);
    }
  }

  function classificationBadge(classification: RequirementClassification) {
    switch (classification) {
      case "CONFIRMED":
        return {
          label: "Confirmed",
          className: "border-emerald-200 bg-emerald-50 text-emerald-700",
          icon: <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />,
        };
      case "SUGGESTED":
        return {
          label: "AI Suggested",
          className: "border-[#ddd6fe] bg-[#f5f3ff] text-[#5b21b6]",
          icon: <Sparkles className="h-3.5 w-3.5 text-[#7C3AED]" />,
        };
      case "UNCLEAR":
        return {
          label: "Needs Clarification",
          className: "border-amber-200 bg-amber-50 text-amber-800",
          icon: <HelpCircle className="h-3.5 w-3.5 text-amber-600" />,
        };
      case "MISSING":
        return {
          label: "Missing Info",
          className: "border-rose-200 bg-rose-50 text-rose-700",
          icon: <AlertTriangle className="h-3.5 w-3.5 text-rose-600" />,
        };
    }
  }

  const tabs: Array<{ key: StatusTab; label: string; count: number }> = [
    { key: "ALL", label: "All Requirements", count: totalCount },
    { key: "CONFIRMED", label: "Confirmed", count: confirmedCount },
    { key: "PENDING", label: "Pending", count: pendingCount },
    { key: "SUGGESTED", label: "AI Suggestions", count: suggestedCount },
  ];

  return (
    <ClientShell
      title="Project Requirements"
      subtitle="Review, refine and confirm your project requirements."
      projectName={activeProjectName}
      interviewStatus={activeStatus}
      actionCount={actions.length}
      projects={projects}
      selectedProjectId={selectedProjectId}
      onSelectProject={setSelectedProjectId}
      headerRight={
        totalCount > 0 ? (
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-[10px] border border-white/90 bg-white/85 px-3 py-1.5 text-[12.5px] font-semibold text-[#334155] shadow-xs transition hover:bg-white"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Export</span>
          </button>
        ) : null
      }
    >
      <div className="mx-auto max-w-6xl space-y-6">
        {loading ? (
          <div className="space-y-5">
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.6fr_1fr_1fr_1fr_1fr]">
              {[1, 2, 3, 4, 5].map((i) => (
                <GlassCard key={i} className="h-32 animate-pulse p-5">
                  <div className="h-4 w-24 rounded bg-slate-200/75" />
                  <div className="mt-4 h-7 w-16 rounded bg-slate-200/75" />
                </GlassCard>
              ))}
            </div>
            <GlassCard className="h-48 animate-pulse p-5">
              <div className="h-5 w-48 rounded bg-slate-200/75" />
            </GlassCard>
          </div>
        ) : (
          <>
            {/* Readiness Hero + 4 Stat Cards */}
            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35 }}
              className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5"
            >
              {/* Readiness Hero Card */}
              <div className="rounded-[20px] border border-white/95 bg-[linear-gradient(135deg,rgba(245,243,255,0.94)_0%,rgba(238,242,255,0.88)_60%,rgba(221,214,254,0.75)_100%)] p-5 shadow-[0_18px_40px_-18px_rgba(91,33,182,0.22),inset_0_1px_0_rgba(255,255,255,0.95)] sm:col-span-2 lg:col-span-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] font-bold text-[#475569]">Readiness</span>
                  <span className="rounded-full border border-[#ddd6fe] bg-white/85 px-2.5 py-0.5 text-[10.5px] font-semibold text-[#5b21b6]">
                    {totalCount === 0
                      ? "Not started"
                      : pendingCount > 0
                        ? "Needs your input"
                        : clientView?.readinessSummary?.status === "READY"
                          ? "Ready for development"
                          : (clientView?.readinessSummary?.pendingApprovalCount ?? 0) > 0
                            ? "Developer review pending"
                            : clientView?.readinessSummary?.status === "BLOCKED"
                              ? "Blockers open"
                              : "Discovery complete"}
                  </span>
                </div>
                <p className="mt-2 text-[22px] font-extrabold text-[#0f172a]">
                  {confirmedCount} of {totalCount} clear
                </p>
                <p className="mt-2 text-[11.5px] text-[#475569]">
                  {pendingCount > 0 ? `${pendingCount} still need your answer.` : "No open requirement questions."}
                </p>
              </div>

              <GlassCard className="p-5">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-semibold text-[#64748b]">Total</span>
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 text-[#2563EB]">
                    <ListChecks className="h-4 w-4" />
                  </span>
                </div>
                <p className="mt-2 text-[26px] font-extrabold text-[#0f172a]">{totalCount}</p>
                <p className="mt-1 text-[11.5px] text-[#64748b]">Items found so far</p>
              </GlassCard>

              <GlassCard className="p-5">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-semibold text-[#64748b]">Confirmed</span>
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-[#16A34A]">
                    <CheckCircle2 className="h-4 w-4" />
                  </span>
                </div>
                <p className="mt-2 text-[26px] font-extrabold text-[#16A34A]">{confirmedCount}</p>
                <p className="mt-1 text-[11.5px] text-[#64748b]">You confirmed</p>
              </GlassCard>

              <GlassCard className="p-5">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-semibold text-[#64748b]">Pending</span>
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-50 text-[#D97706]">
                    <HelpCircle className="h-4 w-4" />
                  </span>
                </div>
                <p className="mt-2 text-[26px] font-extrabold text-[#D97706]">{pendingCount}</p>
                <p className="mt-1 text-[11.5px] text-[#64748b]">Need your answer</p>
              </GlassCard>

              <GlassCard className="p-5">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-semibold text-[#64748b]">AI Suggested</span>
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#f3efff] text-[#7C3AED]">
                    <Sparkles className="h-4 w-4" />
                  </span>
                </div>
                <p className="mt-2 text-[26px] font-extrabold text-[#7C3AED]">{suggestedCount}</p>
                <p className="mt-1 text-[11.5px] text-[#64748b]">Ideas to review</p>
              </GlassCard>
            </motion.div>

            {/* Status Tabs */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                {tabs.map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setStatusTab(tab.key)}
                    className={cn(
                      "cursor-pointer rounded-full border px-4 py-1.5 text-[12.5px] font-semibold transition",
                      statusTab === tab.key
                        ? "border-transparent bg-[linear-gradient(135deg,#2563EB_0%,#7C3AED_100%)] text-white shadow-[0_8px_18px_-6px_rgba(124,58,237,0.45)]"
                        : "border-white/95 bg-white/80 text-[#475569] hover:bg-white hover:text-[#0f172a]",
                    )}
                  >
                    {tab.label} ({tab.count})
                  </button>
                ))}
              </div>
            </div>

            {/* Search + Category Filter + View Mode */}
            <GlassCard className="p-3.5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#64748b]" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search requirements..."
                    className="w-full rounded-[12px] border border-white/90 bg-white/85 py-2 pr-3.5 pl-10 text-[13.5px] text-[#0f172a] placeholder:text-[#94a3b8] focus:border-[#7C3AED] focus:outline-none"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Filter by category"
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value as "ALL" | RequirementCategory)}
                    className="rounded-[12px] border border-white/90 bg-white/85 px-3 py-2 text-[12.5px] font-semibold text-[#334155] focus:border-[#7C3AED] focus:outline-none"
                  >
                    <option value="ALL">All Categories</option>
                    <option value="FUNCTIONAL">Functional</option>
                    <option value="NON_FUNCTIONAL">Non-Functional</option>
                    <option value="DELIVERABLE">Deliverable</option>
                  </select>

                  <div className="flex rounded-[12px] border border-white/90 bg-white/85 p-1">
                    <button
                      type="button"
                      aria-label="List view"
                      onClick={() => setViewMode("list")}
                      className={cn(
                        "cursor-pointer rounded-lg p-1.5 transition",
                        viewMode === "list" ? "bg-[#7C3AED] text-white" : "text-[#64748b] hover:text-[#0f172a]",
                      )}
                    >
                      <LayoutList className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      aria-label="Grid view"
                      onClick={() => setViewMode("grid")}
                      className={cn(
                        "cursor-pointer rounded-lg p-1.5 transition",
                        viewMode === "grid" ? "bg-[#7C3AED] text-white" : "text-[#64748b] hover:text-[#0f172a]",
                      )}
                    >
                      <LayoutGrid className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            </GlassCard>

            {actionMessage ? (
              <div className="rounded-[12px] border border-amber-200 bg-amber-50/90 px-4 py-2.5 text-[12.5px] text-amber-900">
                {actionMessage}
              </div>
            ) : null}

            {/* Requirements List / Grid */}
            {filtered.length === 0 ? (
              <GlassCard strong className="p-8 text-center">
                <ListChecks className="mx-auto h-8 w-8 text-[#7C3AED]" />
                <h2 className="mt-3 text-[17px] font-bold text-[#0f172a]">
                  {totalCount === 0 ? "No Requirements Discovered Yet" : "No Matching Requirements"}
                </h2>
                <p className="mt-1.5 text-[13.5px] text-[#475569]">
                  {totalCount === 0
                    ? "Start or continue your AI Discovery conversation to uncover and confirm project requirements."
                    : "Try adjusting your search or filter selection."}
                </p>
                {totalCount === 0 ? (
                  <Link href="/client/interview" className="mt-4 inline-block">
                    <GradientButton>
                      <span>Open AI Discovery</span>
                      <ArrowRight className="h-4 w-4" />
                    </GradientButton>
                  </Link>
                ) : null}
              </GlassCard>
            ) : (
              <div className={cn(viewMode === "grid" ? "grid grid-cols-1 gap-4 md:grid-cols-2" : "space-y-3")}>
                {filtered.map((req, idx) => {
                  const badge = classificationBadge(req.classification);
                  const expanded = Boolean(expandedIds[req.id]);
                  const hasDetails =
                    (req.evidence && req.evidence.length > 0) ||
                    (req.dependencyCandidates && req.dependencyCandidates.length > 0) ||
                    (req.contradictionCandidates && req.contradictionCandidates.length > 0) ||
                    (req.unresolvedDecisions && req.unresolvedDecisions.length > 0);

                  return (
                    <motion.div
                      key={req.id}
                      initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.25, delay: Math.min(idx * 0.03, 0.25) }}
                    >
                      <GlassCard className="p-4.5 transition hover:border-[#7C3AED]/30">
                        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                          <div className="flex min-w-0 flex-1 items-start gap-3">
                            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/90 bg-white/90 shadow-2xs">
                              {badge.icon}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-[14px] font-semibold text-[#0f172a]">{req.description}</p>
                              <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px]">
                                <span className="rounded-full border border-slate-200 bg-white/90 px-2.5 py-0.5 font-semibold text-[#334155]">
                                  {categoryLabel(req.category)}
                                </span>
                                <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 font-medium text-[#64748b]">
                                  {approvalLabel(req.approvalStatus)}
                                </span>
                                <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 font-medium text-[#64748b]">
                                  v{req.version}
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-2 self-end sm:self-center">
                            {req.classification === "SUGGESTED" && user && selectedProjectId ? (
                              <button
                                type="button"
                                disabled={confirmingId === req.id}
                                onClick={() => void handleConfirmSuggested(req.id, req.description, req.version)}
                                className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-[linear-gradient(135deg,#2563EB_0%,#7C3AED_100%)] px-3 py-1 text-[11.5px] font-semibold text-white shadow-xs transition hover:brightness-105 disabled:opacity-50"
                              >
                                {confirmingId === req.id ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : (
                                  <Check className="h-3 w-3" />
                                )}
                                <span>Confirm</span>
                              </button>
                            ) : null}

                            <span
                              className={cn(
                                "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11.5px] font-semibold",
                                badge.className,
                              )}
                            >
                              {badge.label}
                            </span>

                            {hasDetails ? (
                              <button
                                type="button"
                                aria-label={expanded ? "Collapse requirement details" : "Expand requirement details"}
                                onClick={() => toggleExpanded(req.id)}
                                className="cursor-pointer rounded-lg border border-slate-200/80 bg-white/80 p-1.5 text-[#475569] hover:bg-white"
                              >
                                {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                              </button>
                            ) : null}
                          </div>
                        </div>

                        {expanded && hasDetails ? (
                          <div className="mt-3.5 space-y-2.5 border-t border-white/80 pt-3">
                            {req.evidence && req.evidence[0] ? (
                              <div className="rounded-[12px] border border-slate-200/75 bg-white/85 p-3">
                                <p className="flex items-center gap-1.5 text-[11px] font-bold text-[#64748b] uppercase">
                                  <Quote className="h-3 w-3" />
                                  <span>Source Evidence ({req.evidence[0].validationStatus})</span>
                                </p>
                                <p className="mt-1 text-[12.5px] italic text-[#334155]">
                                  &ldquo;{req.evidence[0].quotation}&rdquo;
                                </p>
                              </div>
                            ) : null}

                            {req.dependencyCandidates && req.dependencyCandidates.length > 0 ? (
                              <div className="flex flex-wrap gap-2">
                                {req.dependencyCandidates.map((dep, dIdx) => (
                                  <span
                                    key={`${dep.description}-${dIdx}`}
                                    className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50/85 px-2.5 py-1 text-[11.5px] font-medium text-blue-800"
                                  >
                                    <Link2 className="h-3 w-3" />
                                    <span>Dependency: {dep.description}</span>
                                  </span>
                                ))}
                              </div>
                            ) : null}

                            {req.unresolvedDecisions && req.unresolvedDecisions.length > 0 ? (
                              <div className="rounded-lg border border-amber-200 bg-amber-50/80 p-2.5 text-[12px] text-amber-900">
                                <strong>Unresolved decisions:</strong> {req.unresolvedDecisions.join(" · ")}
                              </div>
                            ) : null}
                          </div>
                        ) : null}
                      </GlassCard>
                    </motion.div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>
    </ClientShell>
  );
}
