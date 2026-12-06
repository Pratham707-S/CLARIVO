"use client";

import Link from "next/link";
import { ArrowRight, FileText, Inbox, Loader2, MessageSquarePlus, RefreshCw, RotateCcw } from "lucide-react";
import type { ReportJobStatus } from "@/lib/api/portal-endpoints";
import { GlassCard } from "./glass-primitives";

export interface IncomingReportItem {
  projectId: string;
  projectName: string;
  jobId: string | null;
  status: ReportJobStatus;
  updatedAt: string;
  pendingReviewCount: number;
  sourceChannel: string;
}

export interface IncomingReportsCardProps {
  reports: IncomingReportItem[];
  loading?: boolean;
  retryingJobId?: string | null;
  onRetryReport: (projectId: string, jobId: string) => void;
  onRefresh: () => void;
  onStartClientInterview: () => void;
}

const STATUS_META: Record<ReportJobStatus, { label: string; className: string }> = {
  SUCCEEDED: { label: "Ready for Review", className: "bg-emerald-100/85 text-emerald-700" },
  RUNNING: { label: "Generating...", className: "bg-blue-100/85 text-[#2563EB]" },
  PENDING: { label: "Queued", className: "bg-[#EDE9FE] text-[#7047EB]" },
  FAILED_RETRYABLE: { label: "Retry Available", className: "bg-amber-100 text-amber-800" },
  FAILED: { label: "Generation Failed", className: "bg-rose-100 text-rose-700" },
  NOT_STARTED: { label: "Draft", className: "bg-slate-100 text-slate-600" },
};

export function IncomingReportsCard({
  reports,
  loading = false,
  retryingJobId,
  onRetryReport,
  onRefresh,
  onStartClientInterview,
}: IncomingReportsCardProps) {
  const readyCount = reports.filter((r) => r.status === "SUCCEEDED").length;

  return (
    <GlassCard id="incoming-ai-reports" className="flex flex-col p-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <FileText className="h-4 w-4 text-[#7047EB]" />
          <h3 className="text-[15px] font-bold text-[#10152E]">Incoming AI Reports</h3>
          {readyCount > 0 ? (
            <span className="shrink-0 whitespace-nowrap rounded-full bg-[#7047EB] px-2.5 py-0.5 text-[11px] font-semibold text-white">
              {readyCount} Ready
            </span>
          ) : null}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onRefresh}
            aria-label="Refresh reports"
            className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-white/85 bg-white/60 text-[#526080] hover:bg-white hover:text-[#2563EB]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
          <Link
            href="/dashboard/reports"
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[12px] font-semibold text-[#2563EB] hover:underline"
          >
            <span>View All</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {loading && reports.length === 0 ? (
        <div className="mt-4 space-y-2.5">
          {[1, 2, 3].map((idx) => (
            <div key={idx} className="h-16 animate-pulse rounded-xl bg-white/55" />
          ))}
        </div>
      ) : reports.length === 0 ? (
        <div className="mt-4 flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-[#7047EB]/25 bg-white/45 p-6 text-center">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl border border-white/95 bg-violet-50/90 text-[#7047EB] shadow-2xs">
            <Inbox className="h-5 w-5" />
          </span>
          <p className="mt-3 text-[13.5px] font-semibold text-[#10152E]">No reports yet</p>
          <p className="mt-1 max-w-xs text-[12px] text-[#526080]">
            Completed client interviews will appear here automatically.
          </p>
          <button
            type="button"
            onClick={onStartClientInterview}
            className="mt-3.5 inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/95 bg-white/85 px-4 py-1.5 text-[12px] font-semibold text-[#7047EB] shadow-2xs hover:bg-white"
          >
            <MessageSquarePlus className="h-3.5 w-3.5" />
            <span>Create Interview Link</span>
          </button>
        </div>
      ) : (
        <ul className="mt-3.5 space-y-2.5">
          {reports.slice(0, 4).map((item) => {
            const statusMeta = STATUS_META[item.status];
            const isRetrying = Boolean(item.jobId && retryingJobId === item.jobId);
            return (
              <li
                key={item.projectId}
                className="flex flex-col justify-between gap-2.5 rounded-2xl border border-white/85 bg-white/60 p-3.5 transition-colors hover:bg-white/85 sm:flex-row sm:items-center"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/95 bg-violet-50/90 text-[#7047EB] shadow-2xs">
                    {item.status === "RUNNING" || item.status === "PENDING" ? (
                      <Loader2 className="h-4.5 w-4.5 animate-spin text-[#2563EB]" />
                    ) : (
                      <FileText className="h-4.5 w-4.5" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-[13.5px] font-semibold text-[#10152E]">{item.projectName}</p>
                    <p className="truncate text-[11.5px] text-[#526080]">
                      {item.sourceChannel} · Updated {new Date(item.updatedAt).toLocaleDateString()}
                      {item.pendingReviewCount > 0 ? ` · ${item.pendingReviewCount} pending review` : ""}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center justify-end gap-2">
                  <span
                    className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${statusMeta.className}`}
                  >
                    {statusMeta.label}
                  </span>

                  {item.status === "FAILED_RETRYABLE" && item.jobId ? (
                    <button
                      type="button"
                      onClick={() => onRetryReport(item.projectId, item.jobId!)}
                      disabled={isRetrying}
                      aria-label={`Retry report for ${item.projectName}`}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-xl bg-amber-600 px-2.5 py-1.5 text-[11.5px] font-semibold text-white hover:brightness-105 disabled:opacity-60"
                    >
                      <RotateCcw className={`h-3 w-3 ${isRetrying ? "animate-spin" : ""}`} />
                      <span>Retry</span>
                    </button>
                  ) : (
                    <Link
                      href={`/dashboard/reports?projectId=${encodeURIComponent(item.projectId)}`}
                      aria-label={`Open report for ${item.projectName}`}
                      className="inline-flex items-center gap-1 rounded-xl border border-white/90 bg-white/85 px-2.5 py-1.5 text-[11.5px] font-semibold text-[#10152E] hover:bg-white hover:text-[#2563EB]"
                    >
                      <span>Open</span>
                      <ArrowRight className="h-3 w-3" />
                    </Link>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </GlassCard>
  );
}
