"use client";

import { useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CloudCheck,
  Compass,
  FileCheck2,
  HelpCircle,
  Layers,
  Lightbulb,
  Link2,
  ListChecks,
  Loader2,
  ShieldAlert,
  Sparkles,
  Target,
} from "lucide-react";
import type { InterviewSessionView } from "@/lib/api/client-portal";
import type { StructuredDiscoveryResponse } from "@/lib/discovery/types";
import { cn } from "@/lib/utils/cn";

export interface LiveDiscoveryPanelProps {
  discovery: StructuredDiscoveryResponse;
  session: InterviewSessionView | null;
  syncing?: boolean;
  confirmingId?: string | null;
  onConfirmSuggestion?: (requirementId: string, description: string, version: number) => void;
}

type DiscoveryTab = "all" | "insights" | "decisions";

interface ExpandableSectionProps {
  title: string;
  count?: number;
  icon: ReactNode;
  headerClass: string;
  badgeClass: string;
  defaultOpen?: boolean;
  children: ReactNode;
}

function ExpandableSection({
  title,
  count,
  icon,
  headerClass,
  badgeClass,
  defaultOpen = true,
  children,
}: ExpandableSectionProps) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="overflow-hidden rounded-[14px] border border-slate-200/70 bg-white/90 shadow-[0_4px_14px_-8px_rgba(37,99,235,0.12)]">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={cn(
          "flex w-full cursor-pointer items-center justify-between px-3.5 py-2.5 text-left transition",
          headerClass,
        )}
      >
        <div className="flex items-center gap-2">
          {icon}
          <span className="text-[12.5px] font-bold text-[#0f172a]">{title}</span>
          {typeof count === "number" ? (
            <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-bold", badgeClass)}>{count}</span>
          ) : null}
        </div>
        {open ? <ChevronUp className="h-4 w-4 text-[#475569]" /> : <ChevronDown className="h-4 w-4 text-[#475569]" />}
      </button>

      <AnimatePresence initial={false}>
        {open ? (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="space-y-2 border-t border-slate-100 bg-white/95 p-3">{children}</div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

function formatReportStatus(status?: string | null): {
  label: string;
  tone: string;
  detail: string;
} {
  switch (status) {
    case "SUCCEEDED":
      return {
        label: "Draft Report Ready",
        tone: "border-emerald-200 bg-emerald-50/85 text-emerald-800",
        detail: "Automatically prepared and synced for your developer.",
      };
    case "RUNNING":
      return {
        label: "Generating Report",
        tone: "border-blue-200 bg-blue-50/85 text-blue-800",
        detail: "Backend is refreshing the project report from this conversation.",
      };
    case "PENDING":
      return {
        label: "Queued for Processing",
        tone: "border-indigo-200 bg-indigo-50/85 text-indigo-800",
        detail: "Report refresh is queued and will run automatically.",
      };
    case "RETRYABLE_FAILED":
    case "FAILED":
      return {
        label: "Processing Failed",
        tone: "border-rose-200 bg-rose-50/85 text-rose-800",
        detail: "Report generation encountered an error. Your developer can retry it.",
      };
    default:
      return {
        label: "Not Started",
        tone: "border-slate-200 bg-slate-50/85 text-slate-700",
        detail: "Will begin automatically as requirements are discovered.",
      };
  }
}

export function LiveDiscoveryPanel({
  discovery,
  session,
  syncing = false,
  confirmingId = null,
  onConfirmSuggestion,
}: LiveDiscoveryPanelProps) {
  const [tab, setTab] = useState<DiscoveryTab>("all");

  const {
    projectUnderstanding,
    confirmedRequirements,
    suggestions,
    needsClarification,
    missingInformation,
    insights,
    decisions,
    reportStatus,
  } = discovery;

  const dependencies = insights.filter((i) => i.kind === "dependency");
  const contradictions = insights.filter((i) => i.kind === "contradiction");
  const reportInfo = formatReportStatus(reportStatus?.status);

  const totalRequirementsCount = confirmedRequirements.length + suggestions.length + needsClarification.length;

  return (
    <aside className="flex h-full flex-col overflow-hidden rounded-[22px] border border-white/90 bg-white/82 shadow-[0_20px_50px_-20px_rgba(37,99,235,0.18)] backdrop-blur-xl">
      {/* Header */}
      <div className="px-4 pt-4 pb-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-[#2563EB]/15 to-[#7047EB]/20 text-[#5b3fd6]">
              <Layers className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="text-[15px] font-bold text-[#0f172a]">Live Discovery</h2>
              <p className="text-[11px] text-[#64748b]">Updating in real time from our conversation</p>
            </div>
          </div>

          <span
            className={cn(
              "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold",
              syncing
                ? "border-blue-200 bg-blue-50 text-blue-700"
                : "border-emerald-200 bg-emerald-50 text-emerald-700",
            )}
          >
            {syncing ? <Loader2 className="h-3 w-3 animate-spin" /> : <CloudCheck className="h-3.5 w-3.5" />}
            <span>{syncing ? "Syncing" : "Auto-Saving"}</span>
          </span>
        </div>

        {/* Project Understanding Hero Banner */}
        <div className="mt-3.5 rounded-[16px] border border-[#ddd6fe]/70 bg-gradient-to-r from-[#eef2ff] via-[#ede9fe] to-[#e0e7ff] p-3.5 shadow-xs">
          <div className="flex items-start gap-2.5">
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/85 text-[#5b3fd6] shadow-xs">
              <Target className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-bold text-[#0f172a]">Project Understanding</p>
              <p className="mt-0.5 text-[12px] leading-relaxed text-[#334155]">{projectUnderstanding.summary}</p>
              {projectUnderstanding.intent ? (
                <div className="mt-1.5 flex items-center gap-1 text-[11px] font-medium text-[#5b3fd6]">
                  <Compass className="h-3 w-3" />
                  <span>Signal: {projectUnderstanding.intent}</span>
                </div>
              ) : null}
            </div>
          </div>
        </div>

        {/* Pill Filter Tabs */}
        <div className="mt-3.5 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTab("all")}
            className={cn(
              "inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full px-2.5 py-1.5 text-[11.5px] font-semibold transition",
              tab === "all"
                ? "bg-[linear-gradient(135deg,#2563EB_0%,#7047EB_100%)] text-white shadow-[0_6px_16px_-6px_rgba(112,71,235,0.5)]"
                : "border border-slate-200/80 bg-white text-[#334155] hover:bg-slate-50",
            )}
          >
            <ListChecks className="h-3.5 w-3.5" />
            <span>Requirements ({totalRequirementsCount})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab("insights")}
            className={cn(
              "inline-flex cursor-pointer items-center justify-center gap-1 rounded-full px-3 py-1.5 text-[11.5px] font-semibold transition",
              tab === "insights"
                ? "bg-[linear-gradient(135deg,#2563EB_0%,#7047EB_100%)] text-white shadow-[0_6px_16px_-6px_rgba(112,71,235,0.5)]"
                : "border border-slate-200/80 bg-white text-[#334155] hover:bg-slate-50",
            )}
          >
            <Lightbulb className="h-3.5 w-3.5" />
            <span>Insights ({insights.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab("decisions")}
            className={cn(
              "inline-flex cursor-pointer items-center justify-center gap-1 rounded-full px-3 py-1.5 text-[11.5px] font-semibold transition",
              tab === "decisions"
                ? "bg-[linear-gradient(135deg,#2563EB_0%,#7047EB_100%)] text-white shadow-[0_6px_16px_-6px_rgba(112,71,235,0.5)]"
                : "border border-slate-200/80 bg-white text-[#334155] hover:bg-slate-50",
            )}
          >
            <HelpCircle className="h-3.5 w-3.5" />
            <span>Decisions ({decisions.length})</span>
          </button>
        </div>
      </div>

      {/* Scrollable Accordion Cards */}
      <div className="flex-1 space-y-2.5 overflow-y-auto px-4 pb-4">
        {/* Confirmed Requirements */}
        {(tab === "all" || tab === "insights") && (
          <ExpandableSection
            title="Confirmed Requirements"
            count={confirmedRequirements.length}
            icon={<CheckCircle2 className="h-4 w-4 text-emerald-600" />}
            headerClass="bg-emerald-50/90 hover:bg-emerald-50"
            badgeClass="bg-emerald-200/75 text-emerald-900"
            defaultOpen
          >
            {confirmedRequirements.length === 0 ? (
              <p className="text-[12px] text-[#64748b]">
                Confirmed requirements will appear here with evidence as you confirm features in chat.
              </p>
            ) : (
              <ul className="space-y-2">
                {confirmedRequirements.map((req) => (
                  <li key={req.id} className="flex items-start gap-2 text-[12.5px]">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 fill-emerald-500 text-white" />
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-[#0f172a]">{req.description}</p>
                      {req.evidenceQuotation ? (
                        <p className="mt-0.5 truncate text-[11px] italic text-[#64748b]">
                          &ldquo;{req.evidenceQuotation}&rdquo;
                        </p>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </ExpandableSection>
        )}

        {/* AI Suggestions */}
        {(tab === "all" || tab === "insights") && (
          <ExpandableSection
            title="AI Suggestions"
            count={suggestions.length}
            icon={<Sparkles className="h-4 w-4 text-[#7047EB]" />}
            headerClass="bg-[#f3e8ff]/85 hover:bg-[#f3e8ff]"
            badgeClass="bg-[#ddd6fe] text-[#4c1d95]"
            defaultOpen
          >
            {suggestions.length === 0 ? (
              <p className="text-[12px] text-[#64748b]">
                AI-suggested features appear here and remain suggestions until you confirm them.
              </p>
            ) : (
              <ul className="space-y-2">
                {suggestions.map((req) => {
                  const isConfirming = confirmingId === req.id;
                  return (
                    <li key={req.id} className="flex items-center justify-between gap-2 text-[12.5px]">
                      <div className="flex min-w-0 flex-1 items-start gap-2">
                        {onConfirmSuggestion ? (
                          <button
                            type="button"
                            disabled={isConfirming}
                            title="Confirm this suggested requirement"
                            onClick={() => onConfirmSuggestion(req.id, req.description, req.version)}
                            className="mt-0.5 flex h-4 w-4 shrink-0 cursor-pointer items-center justify-center rounded-[4px] border border-[#a78bfa] bg-white text-[#7047EB] transition hover:bg-[#f5f3ff] disabled:opacity-50"
                          >
                            {isConfirming ? (
                              <Loader2 className="h-2.5 w-2.5 animate-spin" />
                            ) : (
                              <Check className="h-2.5 w-2.5 opacity-0 hover:opacity-100" />
                            )}
                          </button>
                        ) : (
                          <span className="mt-0.5 h-3.5 w-3.5 shrink-0 rounded-[4px] border border-[#a78bfa] bg-white" />
                        )}
                        <span className="font-medium text-[#1e293b]">{req.description}</span>
                      </div>
                      <span className="shrink-0 rounded-md border border-[#ddd6fe] bg-[#f5f3ff] px-2 py-0.5 text-[10.5px] font-semibold text-[#5b3fd6]">
                        Recommended
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </ExpandableSection>
        )}

        {/* Needs Clarification */}
        {(tab === "all" || tab === "decisions") && (
          <ExpandableSection
            title="Needs Clarification"
            count={needsClarification.length}
            icon={<HelpCircle className="h-4 w-4 text-amber-600" />}
            headerClass="bg-amber-50/90 hover:bg-amber-50"
            badgeClass="bg-amber-200/80 text-amber-900"
            defaultOpen
          >
            {needsClarification.length === 0 ? (
              <p className="text-[12px] text-[#64748b]">No open ambiguities right now.</p>
            ) : (
              <ul className="space-y-1.5">
                {needsClarification.map((item) => (
                  <li key={item.id} className="flex items-start gap-2 text-[12.5px] text-[#1e293b]">
                    <span className="mt-0.5 h-3.5 w-3.5 shrink-0 rounded-[4px] border border-amber-400 bg-white" />
                    <div>
                      {item.source === "question" ? (
                        <span className="mr-1.5 text-[10px] font-bold text-amber-800 uppercase">[{item.priority}]</span>
                      ) : null}
                      <span>{item.question}</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </ExpandableSection>
        )}

        {/* Missing Information */}
        {(tab === "all" || tab === "decisions") && (
          <ExpandableSection
            title="Missing Information"
            count={missingInformation.length}
            icon={<AlertTriangle className="h-4 w-4 text-rose-600" />}
            headerClass="bg-rose-50/90 hover:bg-rose-50"
            badgeClass="bg-rose-200/80 text-rose-900"
            defaultOpen
          >
            {missingInformation.length === 0 ? (
              <p className="text-[12px] text-[#64748b]">No missing information flagged.</p>
            ) : (
              <ul className="space-y-1.5">
                {missingInformation.map((item) => (
                  <li key={item} className="flex items-start gap-2 text-[12.5px] text-[#1e293b]">
                    <span className="mt-0.5 h-3.5 w-3.5 shrink-0 rounded-[4px] border border-rose-400 bg-white" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            )}
          </ExpandableSection>
        )}

        {/* Discovered Dependencies (Insights) */}
        {(tab === "all" || tab === "insights") && (
          <ExpandableSection
            title="Discovered Dependencies"
            count={dependencies.length}
            icon={<Link2 className="h-4 w-4 text-[#2563EB]" />}
            headerClass="bg-blue-50/85 hover:bg-blue-50"
            badgeClass="bg-blue-200/75 text-blue-900"
            defaultOpen={dependencies.length > 0}
          >
            {dependencies.length === 0 ? (
              <p className="text-[12px] text-[#64748b]">Dependencies discovered from your features will appear here.</p>
            ) : (
              <ul className="space-y-1.5">
                {dependencies.map((dep) => (
                  <li key={dep.id} className="text-[12px]">
                    <p className="font-medium text-[#0f172a]">{dep.title}</p>
                    {dep.detail ? <p className="text-[11px] text-[#64748b]">{dep.detail}</p> : null}
                  </li>
                ))}
              </ul>
            )}
          </ExpandableSection>
        )}

        {/* Contradictions & Decisions */}
        {(tab === "all" || tab === "decisions") && (
          <ExpandableSection
            title="Contradictions & Decisions"
            count={contradictions.length + (session?.remainingCriticalBlockers ?? 0)}
            icon={<ShieldAlert className="h-4 w-4 text-orange-600" />}
            headerClass="bg-orange-50/85 hover:bg-orange-50"
            badgeClass="bg-orange-200/75 text-orange-900"
            defaultOpen={contradictions.length > 0 || session?.status === "NEEDS_HUMAN_REVIEW"}
          >
            {session?.status === "NEEDS_HUMAN_REVIEW" ? (
              <div className="rounded-[10px] border border-orange-200 bg-orange-50/80 p-2 text-[12px] font-medium text-orange-900">
                Session flagged for human/developer review due to a contradiction or complex decision.
              </div>
            ) : null}
            {contradictions.length === 0 && (session?.remainingCriticalBlockers ?? 0) === 0 ? (
              <p className="text-[12px] text-[#64748b]">No contradictions detected in your requirements.</p>
            ) : (
              <ul className="space-y-1.5">
                {contradictions.map((item) => (
                  <li key={item.id} className="text-[12px]">
                    <p className="font-medium text-[#0f172a]">{item.title}</p>
                    {item.detail ? <p className="text-[11px] text-[#64748b]">{item.detail}</p> : null}
                  </li>
                ))}
                {(session?.remainingCriticalBlockers ?? 0) > 0 ? (
                  <li className="text-[11.5px] font-medium text-orange-800">
                    Open critical blockers: {session?.remainingCriticalBlockers}
                  </li>
                ) : null}
              </ul>
            )}
          </ExpandableSection>
        )}

        {/* Draft Report Status */}
        <ExpandableSection
          title="Draft Report Status"
          icon={<FileCheck2 className="h-4 w-4 text-[#2563EB]" />}
          headerClass="bg-slate-50/90 hover:bg-slate-100/70"
          badgeClass="bg-slate-200 text-slate-800"
          defaultOpen={Boolean(reportStatus && reportStatus.status !== "NOT_STARTED")}
        >
          <div className={cn("rounded-[10px] border p-2.5 text-[12px]", reportInfo.tone)}>
            <p className="font-bold">{reportInfo.label}</p>
            <p className="mt-0.5 text-[11.5px] opacity-90">{reportInfo.detail}</p>
            {reportStatus?.errorCode ? (
              <p className="mt-1 font-mono text-[10.5px]">Error: {reportStatus.errorCode}</p>
            ) : null}
          </div>
        </ExpandableSection>
      </div>
    </aside>
  );
}
