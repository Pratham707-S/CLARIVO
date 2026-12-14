"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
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
  X,
} from "lucide-react";
import { ClientShell } from "@/components/client/ClientShell";
import { ClientStepGuide } from "@/components/client/ClientStepGuide";
import { GlassCard, GradientButton } from "@/components/dashboard/glass-primitives";
import { useClientPortalData } from "@/hooks/use-client-portal";
import { computeClientOpenCounts, sanitizeClientFacingText } from "@/lib/client/clarification-counts";
import {
  clientAuthenticatedApi,
  type ClientRequirement,
  type RequirementCategory,
  type RequirementClassification,
} from "@/lib/api/client-portal";
import { ClarivoApiError } from "@/lib/api/errors";
import { cn } from "@/lib/utils/cn";

type StatusTab = "ALL" | "CONFIRMED" | "PENDING" | "SUGGESTED" | "EXCLUDED";

function categoryLabel(category: RequirementCategory): string {
  return category === "FUNCTIONAL"
    ? "Core Feature"
    : category === "NON_FUNCTIONAL"
      ? "Quality & Limits"
      : "Deliverable";
}

function approvalLabel(status: string): string {
  return status === "APPROVED" ? "Developer Reviewed" : status === "REJECTED" ? "Needs Changes" : "Awaiting Developer Review";
}

function isExcludedOrFuture(description: string): boolean {
  return /\b(exclude|excluded|out of scope|not needed now|future phase|phase 2|later phase)\b/i.test(description);
}

function formatClientVersion(version: number): string {
  return version <= 1 ? "Original requirement" : `Revision ${version - 1}`;
}

export default function ClientRequirementsPage() {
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
  const [pageSize, setPageSize] = useState<10 | 20 | 50>(10);
  const [page, setPage] = useState(1);
  const [selectedReqId, setSelectedReqId] = useState<string | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  const activeProjectName = clientView?.project?.name ?? intakeSession?.projectName ?? "Your Project";
  const activeStatus = clientView?.session?.status ?? intakeSession?.session?.status ?? null;
  const requirements = useMemo(
    () => clientView?.requirements ?? intakeSession?.requirements ?? [],
    [clientView?.requirements, intakeSession?.requirements],
  );

  // Keep inspector closed by default and never auto-reopen if dismissed across refreshes
  const selectedRequirement = useMemo(
    () => (selectedReqId ? (requirements.find((r) => r.id === selectedReqId) ?? null) : null),
    [requirements, selectedReqId],
  );

  const totalCount = requirements.length;
  const confirmedCount = requirements.filter((r) => r.classification === "CONFIRMED").length;
  const developerReviewedCount = requirements.filter((r) => r.approvalStatus === "APPROVED").length;
  const openCounts = computeClientOpenCounts(clientView, actions, selectedProjectId);
  const unresolvedCount = openCounts.openQuestionsCount;
  const totalNextStepsCount = openCounts.totalNextStepsCount;
  const suggestedCount = requirements.filter((r) => r.classification === "SUGGESTED").length;
  const excludedCount = requirements.filter((r) => isExcludedOrFuture(r.description)).length;

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return requirements.filter((req) => {
      if (statusTab === "CONFIRMED" && req.classification !== "CONFIRMED") return false;
      if (statusTab === "PENDING" && req.classification !== "UNCLEAR" && req.classification !== "MISSING") return false;
      if (statusTab === "SUGGESTED" && req.classification !== "SUGGESTED") return false;
      if (statusTab === "EXCLUDED" && !isExcludedOrFuture(req.description)) return false;
      if (categoryFilter !== "ALL" && req.category !== categoryFilter) return false;
      if (q && !req.description.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [requirements, statusTab, categoryFilter, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const paginated = useMemo(
    () => filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize),
    [currentPage, filtered, pageSize],
  );

  useEffect(() => {
    setPage(1);
  }, [statusTab, categoryFilter, searchQuery, pageSize, selectedProjectId]);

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
          label: "Client Confirmed",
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
    { key: "ALL", label: "All", count: totalCount },
    { key: "CONFIRMED", label: "Client Confirmed", count: confirmedCount },
    { key: "PENDING", label: "Unresolved", count: unresolvedCount },
    { key: "SUGGESTED", label: "AI Suggestions", count: suggestedCount },
    ...(excludedCount > 0 ? [{ key: "EXCLUDED" as const, label: "Excluded / Future", count: excludedCount }] : []),
  ];

  const qs = selectedProjectId ? `?projectId=${encodeURIComponent(selectedProjectId)}` : "";

  return (
    <ClientShell
      title="Project Requirements"
      subtitle="Browse, search, and inspect confirmed requirements and supporting evidence."
      projectName={activeProjectName}
      interviewStatus={activeStatus}
      actionCount={totalNextStepsCount}
      projects={projects}
      selectedProjectId={selectedProjectId}
      onSelectProject={setSelectedProjectId}
      headerRight={
        totalCount > 0 ? (
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-[10px] border border-white/90 bg-white/85 px-3 text-[12px] font-semibold text-[#334155] shadow-2xs hover:bg-white"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Export</span>
          </button>
        ) : null
      }
    >
      <div className="space-y-4">
        <ClientStepGuide
          pageTitle="Project Requirements"
          purpose="Lists every feature, quality limit, and deliverable extracted from your conversation, separated from optional AI suggestions."
          actionRequired={
            unresolvedCount > 0
              ? `Review ${unresolvedCount} item(s) marked unclear or missing and resolve any open questions.`
              : "Click any requirement to inspect the exact client quote and verify nothing important was missed."
          }
          reachesDeveloper="Your developer reviews and approves each evidence-backed requirement before locking an official snapshot."
          nextStep={
            developerReviewedCount < confirmedCount
              ? "Your developer will review remaining confirmed items and share an official agreement snapshot."
              : "All confirmed items are developer-reviewed. Check Project Brief or Agreement for final sign-off."
          }
          nextActor={unresolvedCount > 0 ? "You (Client)" : developerReviewedCount < confirmedCount ? "Your Developer" : "Both Parties"}
          primaryActionHref={unresolvedCount > 0 ? `/client/actions${selectedProjectId ? `?projectId=${encodeURIComponent(selectedProjectId)}` : ""}` : `/client/brief${selectedProjectId ? `?projectId=${encodeURIComponent(selectedProjectId)}` : ""}`}
          primaryActionLabel={unresolvedCount > 0 ? "Resolve Open Questions" : "View Project Brief"}
        />
        {loading ? (
          <GlassCard className="p-8 text-center">
            <Loader2 className="mx-auto h-6 w-6 animate-spin text-[#4F46E5]" />
          </GlassCard>
        ) : (
          <>
            {/* Compact Metric Strip (strictly distinguishes Client Confirmed vs Developer Reviewed) */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <MetricBox label="Client Confirmed" value={confirmedCount} sub={`of ${totalCount} items`} tone="emerald" />
              <MetricBox
                label="Developer Reviewed"
                value={developerReviewedCount}
                sub={developerReviewedCount === totalCount && totalCount > 0 ? "All approved" : "Awaiting developer sign-off"}
                tone="indigo"
              />
              <MetricBox label="Unresolved Questions" value={unresolvedCount} sub="Need clarification" tone="amber" />
              <MetricBox label="AI Suggestions" value={suggestedCount} sub="Optional ideas" tone="violet" />
            </div>

            {/* Filter Toolbar */}
            <GlassCard className="space-y-3 p-3.5">
              <div className="flex flex-wrap gap-1.5">
                {tabs.map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setStatusTab(tab.key)}
                    className={cn(
                      "cursor-pointer rounded-full border px-3 py-1 text-[12px] font-semibold transition",
                      statusTab === tab.key
                        ? "border-transparent bg-[linear-gradient(135deg,#2563EB_0%,#7C3AED_100%)] text-white shadow-xs"
                        : "border-white/95 bg-white/80 text-[#475569] hover:bg-white hover:text-[#0f172a]",
                    )}
                  >
                    {tab.label} ({tab.count})
                  </button>
                ))}
              </div>

              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#64748b]" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search requirements..."
                    className="h-9 w-full rounded-[10px] border border-slate-200/80 bg-white/90 pr-3 pl-9 text-[12.5px] text-[#0f172a] placeholder:text-[#94a3b8] focus:border-[#4F46E5] focus:outline-none"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Filter by category"
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value as "ALL" | RequirementCategory)}
                    className="h-9 rounded-[10px] border border-slate-200/80 bg-white/90 px-2.5 text-[12px] font-semibold text-[#334155] outline-none"
                  >
                    <option value="ALL">All Categories</option>
                    <option value="FUNCTIONAL">Core Features</option>
                    <option value="NON_FUNCTIONAL">Quality &amp; Limits</option>
                    <option value="DELIVERABLE">Deliverables</option>
                  </select>

                  <div className="flex rounded-[10px] border border-slate-200/80 bg-white/90 p-0.5">
                    <button
                      type="button"
                      aria-label="List view"
                      onClick={() => setViewMode("list")}
                      className={cn(
                        "cursor-pointer rounded-lg p-1.5 transition",
                        viewMode === "list" ? "bg-[#4F46E5] text-white" : "text-[#64748b] hover:text-[#0f172a]",
                      )}
                    >
                      <LayoutList className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label="Grid view"
                      onClick={() => setViewMode("grid")}
                      className={cn(
                        "cursor-pointer rounded-lg p-1.5 transition",
                        viewMode === "grid" ? "bg-[#4F46E5] text-white" : "text-[#64748b] hover:text-[#0f172a]",
                      )}
                    >
                      <LayoutGrid className="h-3.5 w-3.5" />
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

            {/* Requirements + Non-blocking Right Inspector Split */}
            <div className="flex items-start gap-4">
              <div className="min-w-0 flex-1 space-y-3">
                {filtered.length === 0 ? (
                  <GlassCard strong className="p-8 text-center">
                    <ListChecks className="mx-auto h-8 w-8 text-[#4F46E5]" />
                    <h2 className="mt-3 text-[17px] font-bold text-[#0f172a]">
                      {totalCount === 0 ? "No Requirements Discovered Yet" : "No Matching Requirements"}
                    </h2>
                    <p className="mt-1.5 text-[13px] text-[#475569]">
                      {totalCount === 0
                        ? "Start or continue your AI Discovery conversation to uncover and confirm project requirements."
                        : "Try adjusting your search or filter selection."}
                    </p>
                    {totalCount === 0 ? (
                      <Link href={`/client/interview${qs}`} className="mt-4 inline-block">
                        <GradientButton>
                          <span>Open AI Discovery</span>
                          <ArrowRight className="h-4 w-4" />
                        </GradientButton>
                      </Link>
                    ) : null}
                  </GlassCard>
                ) : (
                  <>
                    <div className={cn(viewMode === "grid" ? "grid grid-cols-1 gap-3 md:grid-cols-2" : "space-y-2.5")}>
                      {paginated.map((req) => {
                        const badge = classificationBadge(req.classification);
                        const active = selectedReqId === req.id;
                        return (
                          <GlassCard
                            key={req.id}
                            className={cn(
                              "cursor-pointer p-4 transition hover:border-[#4F46E5]/35",
                              active ? "border-[#4F46E5]/60 bg-indigo-50/60" : "",
                            )}
                          >
                            <div
                              onClick={() => setSelectedReqId((prev) => (prev === req.id ? null : req.id))}
                              className="flex items-start justify-between gap-3"
                            >
                              <div className="flex min-w-0 flex-1 items-start gap-2.5">
                                <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white bg-white shadow-2xs">
                                  {badge.icon}
                                </div>
                                <div className="min-w-0 flex-1">
                                  <p className="line-clamp-2 text-[13.5px] font-semibold leading-snug text-[#0f172a]">
                                    {req.description}
                                  </p>
                                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10.5px]">
                                    <span className="rounded-full border border-slate-200 bg-white px-2 py-0.5 font-semibold text-[#334155]">
                                      {categoryLabel(req.category)}
                                    </span>
                                    <span className="rounded-full bg-slate-100 px-2 py-0.5 font-medium text-[#64748b]">
                                      {approvalLabel(req.approvalStatus)}
                                    </span>
                                    <span className="rounded-full bg-slate-100 px-2 py-0.5 font-medium text-[#64748b]">
                                      {formatClientVersion(req.version)}
                                    </span>
                                  </div>
                                </div>
                              </div>

                              <div className="flex shrink-0 items-center gap-1.5">
                                {req.classification === "SUGGESTED" && user && selectedProjectId ? (
                                  <button
                                    type="button"
                                    disabled={confirmingId === req.id}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      void handleConfirmSuggested(req.id, req.description, req.version);
                                    }}
                                    className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-[linear-gradient(135deg,#2563EB_0%,#7C3AED_100%)] px-2.5 py-1 text-[11px] font-semibold text-white shadow-xs hover:brightness-105 disabled:opacity-50"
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
                                    "inline-flex items-center rounded-full border px-2 py-0.5 text-[10.5px] font-semibold",
                                    badge.className,
                                  )}
                                >
                                  {badge.label}
                                </span>
                              </div>
                            </div>
                          </GlassCard>
                        );
                      })}
                    </div>

                    {/* Pagination Footer (10 / 20 / 50) */}
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/90 bg-white/70 px-4 py-2.5 text-[12px] text-[#64748B]">
                      <div className="flex items-center gap-2">
                        <span>
                          Showing {(currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, filtered.length)} of{" "}
                          {filtered.length}
                        </span>
                        <select
                          aria-label="Items per page"
                          value={pageSize}
                          onChange={(e) => setPageSize(Number(e.target.value) as 10 | 20 | 50)}
                          className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-[#0F172A]"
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
                          aria-label="Previous page"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-[#0F172A] disabled:opacity-40"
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
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-[#0F172A] disabled:opacity-40"
                        >
                          <ChevronRight className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>

              {/* Desktop Non-blocking Inspector */}
              {selectedRequirement ? (
                <div className="hidden w-[380px] shrink-0 xl:block">
                  <ClientRequirementInspector
                    requirement={selectedRequirement}
                    onClose={() => setSelectedReqId(null)}
                  />
                </div>
              ) : null}
            </div>
          </>
        )}
      </div>

      {/* Mobile / <xl Inspector Drawer */}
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
            onClick={() => setSelectedReqId(null)}
            className="fixed inset-0 cursor-default bg-slate-900/25 backdrop-blur-xs"
          />
          <div className="relative z-10 h-full w-full max-w-md overflow-y-auto bg-[#F8FAFC] p-4 shadow-2xl">
            <ClientRequirementInspector requirement={selectedRequirement} onClose={() => setSelectedReqId(null)} />
          </div>
        </div>
      ) : null}
    </ClientShell>
  );
}

function ClientRequirementInspector({
  requirement,
  onClose,
}: {
  requirement: ClientRequirement;
  onClose: () => void;
}) {
  return (
    <GlassCard strong className="space-y-4 p-5">
      <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
        <div>
          <span className="text-[11px] font-bold tracking-wider text-[#4F46E5] uppercase">
            {categoryLabel(requirement.category)} · {formatClientVersion(requirement.version)}
          </span>
          <h2 className="mt-1 text-[15px] font-bold text-[#0F172A]">Requirement Details</h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close requirement details"
          className="rounded-lg border border-slate-200 bg-white p-1.5 text-[#64748B] hover:text-[#0F172A]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div>
        <p className="text-[11px] font-bold text-[#64748B] uppercase">Description</p>
        <p className="mt-1 text-[13.5px] leading-relaxed text-[#0F172A]">{requirement.description}</p>
      </div>

      <div className="grid grid-cols-2 gap-2 text-[12px]">
        <div className="rounded-xl border border-white bg-white/80 p-2.5">
          <p className="text-[10.5px] text-[#64748B]">Client Status</p>
          <p className="mt-0.5 font-bold text-[#0F172A]">{requirement.classification}</p>
        </div>
        <div className="rounded-xl border border-white bg-white/80 p-2.5">
          <p className="text-[10.5px] text-[#64748B]">Developer Review</p>
          <p className="mt-0.5 font-bold text-[#0F172A]">{approvalLabel(requirement.approvalStatus)}</p>
        </div>
      </div>

      <div>
        <p className="flex items-center gap-1.5 text-[11px] font-bold text-[#64748B] uppercase">
          <Quote className="h-3.5 w-3.5" /> Original Evidence
        </p>
        {requirement.evidence && requirement.evidence.length > 0 ? (
          <div className="mt-1.5 space-y-2">
            {requirement.evidence.map((ev, idx) => (
              <div key={idx} className="rounded-xl border border-slate-200/80 bg-white/90 p-3">
                <p className="text-[12.5px] italic text-[#334155]">&ldquo;{ev.quotation}&rdquo;</p>
                <p className="mt-1 text-[10.5px] text-[#64748B]">{ev.validationStatus}</p>
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-1 text-[12.5px] text-[#64748B]">No direct source quote attached.</p>
        )}
      </div>

      {requirement.dependencyCandidates && requirement.dependencyCandidates.length > 0 ? (
        <div>
          <p className="flex items-center gap-1.5 text-[11px] font-bold text-[#64748B] uppercase">
            <Link2 className="h-3.5 w-3.5" /> Related Dependencies
          </p>
          <ul className="mt-1.5 space-y-1.5">
            {requirement.dependencyCandidates.map((dep, idx) => (
              <li key={idx} className="rounded-lg border border-blue-100 bg-blue-50/70 px-2.5 py-1.5 text-[12px] text-blue-900">
                {dep.description}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {requirement.unresolvedDecisions && requirement.unresolvedDecisions.length > 0 ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-3 text-[12px] text-amber-900">
          <strong>Unresolved decisions:</strong>{" "}
          {requirement.unresolvedDecisions.map((item) => sanitizeClientFacingText(item)).join(" · ")}
        </div>
      ) : null}
    </GlassCard>
  );
}

function MetricBox({
  label,
  value,
  sub,
  tone,
}: {
  label: string;
  value: number;
  sub: string;
  tone: "emerald" | "indigo" | "amber" | "violet";
}) {
  const accent = {
    emerald: "text-emerald-700",
    indigo: "text-[#4F46E5]",
    amber: "text-amber-700",
    violet: "text-[#7C3AED]",
  }[tone];
  return (
    <GlassCard className="p-4">
      <p className="text-[11.5px] font-semibold text-[#64748B]">{label}</p>
      <p className={`mt-1 text-2xl font-extrabold ${accent}`}>{value}</p>
      <p className="mt-0.5 text-[11px] text-[#64748B]">{sub}</p>
    </GlassCard>
  );
}
