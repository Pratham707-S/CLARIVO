"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  FileCheck2,
  HelpCircle,
  Loader2,
  Sparkles,
} from "lucide-react";
import { ClientShell } from "@/components/client/ClientShell";
import { GlassCard, GradientButton } from "@/components/dashboard/glass-primitives";
import { useClientPortalData } from "@/hooks/use-client-portal";

function reportStatusLabel(status: string): string {
  if (status === "SUCCEEDED") return "Report ready";
  if (status === "PENDING" || status === "RUNNING") return "Preparing your report";
  if (status === "FAILED" || status === "RETRYABLE_FAILED") return "Needs developer attention";
  return "Not started";
}

export default function ClientSummaryPage() {
  const { loading, projects, selectedProjectId, setSelectedProjectId, clientView, actions, intakeSession } =
    useClientPortalData();

  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#EEF2FF]">
        <Loader2 className="h-7 w-7 animate-spin text-[#7047EB]" />
      </div>
    );
  }

  const activeProjectId = clientView?.project?.id ?? intakeSession?.projectId ?? null;
  if (!activeProjectId) {
    return (
      <ClientShell title="Discovery Summary" subtitle="Review your completed AI discovery">
        <GlassCard strong className="mx-auto max-w-xl p-8 text-center">
          <Sparkles className="mx-auto h-8 w-8 text-[#7047EB]" />
          <h2 className="mt-3 text-[19px] font-bold text-[#0f172a]">No Discovery Summary Yet</h2>
          <p className="mt-2 text-[13.5px] text-[#475569]">
            Start or complete an AI project discovery session to see your project summary and report status here.
          </p>
          <div className="mt-5 flex justify-center gap-3">
            <Link
              href="/client/intake"
              className="rounded-[10px] bg-gradient-to-r from-[#2563EB] to-[#7047EB] px-4 py-2 text-[13px] font-semibold text-white"
            >
              Start Discovery
            </Link>
            <Link
              href="/client/dashboard"
              className="rounded-[10px] border border-slate-200 bg-white px-4 py-2 text-[13px] font-semibold text-slate-700"
            >
              Open Dashboard
            </Link>
          </div>
        </GlassCard>
      </ClientShell>
    );
  }

  const activeProjectName = clientView?.project?.name ?? intakeSession?.projectName ?? "Your Project";
  const activeStatus = clientView?.session?.status ?? intakeSession?.session?.status ?? "ACTIVE";
  const requirements = clientView?.requirements ?? intakeSession?.requirements ?? [];
  const confirmed = requirements.filter((r) => r.classification === "CONFIRMED");
  const suggested = requirements.filter((r) => r.classification === "SUGGESTED");
  const unclear = requirements.filter((r) => r.classification === "UNCLEAR" || r.classification === "MISSING");
  const unresolvedDecisions = Array.from(new Set(requirements.flatMap((r) => r.unresolvedDecisions ?? [])));

  const reportStatus = clientView?.report?.status ?? intakeSession?.report?.status ?? "NOT_STARTED";
  const summaryText =
    clientView?.brief?.objective ||
    intakeSession?.lastInterpretation?.summary ||
    "CLARIVO has organized your conversation into confirmed requirements, AI suggestions, and open decisions for your developer.";

  return (
    <ClientShell
      title="Discovery Summary"
      subtitle="Collected requirements, unresolved decisions, and developer report status"
      projectName={activeProjectName}
      interviewStatus={activeStatus}
      actionCount={actions.length}
      projects={projects}
      selectedProjectId={selectedProjectId}
      onSelectProject={setSelectedProjectId}
    >
      <div className="mx-auto max-w-5xl space-y-6">
        {/* Top Banner */}
        <GlassCard strong className="p-6">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50/90 px-3 py-1 text-[12px] font-semibold text-emerald-800">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>{activeStatus === "COMPLETED" ? "Discovery Completed" : `Session: ${activeStatus}`}</span>
              </div>
              <h2 className="text-[22px] font-extrabold text-[#0f172a]">{activeProjectName}</h2>
              <p className="max-w-2xl text-[13.5px] leading-relaxed text-[#475569]">{summaryText}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <Link
                href="/client/interview"
                className="inline-flex items-center gap-1.5 rounded-[10px] border border-white/90 bg-white/85 px-4 py-2.5 text-[13px] font-semibold text-[#334155] shadow-xs hover:bg-white"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Continue Conversation</span>
              </Link>
              <Link href="/client/dashboard">
                <GradientButton>
                  <span>Open Project Dashboard</span>
                  <ArrowRight className="h-4 w-4" />
                </GradientButton>
              </Link>
            </div>
          </div>
        </GlassCard>

        {/* Report Processing Status */}
        <GlassCard className="p-5">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#2563EB]/15 to-[#7047EB]/20 text-[#5b3fd6]">
                <FileCheck2 className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-[15px] font-bold text-[#0f172a]">Your project report</h3>
                <p className="text-[13px] text-[#475569]">
                  {reportStatus === "SUCCEEDED"
                    ? "Your draft project report has been automatically prepared and is now available in the Developer Portal."
                    : reportStatus === "PENDING" || reportStatus === "RUNNING"
                      ? "CLARIVO is automatically processing your draft project report. It will appear in the Developer Portal as soon as processing completes."
                      : reportStatus === "FAILED" || reportStatus === "RETRYABLE_FAILED"
                        ? "Report processing encountered an issue. Your developer can retry the report job from their portal."
                        : "Report processing has not started yet."}
                </p>
              </div>
            </div>
            <span className="shrink-0 rounded-full border border-[#7047EB]/25 bg-[#f5f3ff] px-3 py-1 font-mono text-[12px] font-bold text-[#5b3fd6]">
              {reportStatusLabel(reportStatus)}
            </span>
          </div>
        </GlassCard>

        {/* Grid: Confirmed vs Unresolved & Suggested */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <GlassCard className="p-5">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-[15px] font-bold text-[#0f172a]">
                <CheckCircle2 className="h-4.5 w-4.5 text-emerald-600" />
                <span>Confirmed Information ({confirmed.length})</span>
              </h3>
            </div>
            {confirmed.length === 0 ? (
              <p className="mt-3 text-[13px] text-[#64748b]">No confirmed requirements recorded yet.</p>
            ) : (
              <ul className="mt-3 space-y-2.5">
                {confirmed.map((req) => (
                  <li key={req.id} className="rounded-[12px] border border-emerald-100 bg-white/85 p-3 text-[13px]">
                    <p className="font-semibold text-[#0f172a]">{req.description}</p>
                    <p className="mt-1 text-[11px] font-medium text-[#64748b]">Category: {req.category}</p>
                  </li>
                ))}
              </ul>
            )}
          </GlassCard>

          <div className="space-y-6">
            <GlassCard className="p-5">
              <h3 className="flex items-center gap-2 text-[15px] font-bold text-[#0f172a]">
                <AlertTriangle className="h-4.5 w-4.5 text-amber-600" />
                <span>Unresolved Decisions & Open Questions ({unclear.length + unresolvedDecisions.length})</span>
              </h3>
              {unclear.length === 0 && unresolvedDecisions.length === 0 ? (
                <p className="mt-3 text-[13px] text-[#64748b]">No unresolved decisions remaining.</p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {unclear.map((req) => (
                    <li key={req.id} className="rounded-[12px] border border-amber-100 bg-white/85 p-3 text-[13px]">
                      <span className="mr-2 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                        {req.classification}
                      </span>
                      <span className="text-[#0f172a]">{req.description}</span>
                    </li>
                  ))}
                  {unresolvedDecisions.map((d) => (
                    <li
                      key={d}
                      className="flex items-start gap-2 rounded-[12px] border border-amber-100 bg-white/85 p-3 text-[13px] text-[#334155]"
                    >
                      <HelpCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                      <span>{d}</span>
                    </li>
                  ))}
                </ul>
              )}
            </GlassCard>

            <GlassCard className="p-5">
              <h3 className="flex items-center gap-2 text-[15px] font-bold text-[#0f172a]">
                <Sparkles className="h-4.5 w-4.5 text-[#7047EB]" />
                <span>AI Suggestions ({suggested.length})</span>
              </h3>
              <p className="mt-1 text-[12px] text-[#64748b]">
                Suggested features are shared with your developer for review and are not marked as confirmed.
              </p>
              {suggested.length === 0 ? (
                <p className="mt-3 text-[13px] text-[#64748b]">No unconfirmed AI suggestions.</p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {suggested.map((req) => (
                    <li
                      key={req.id}
                      className="rounded-[12px] border border-[#7047EB]/15 bg-white/85 p-3 text-[13px] text-[#1e293b]"
                    >
                      {req.description}
                    </li>
                  ))}
                </ul>
              )}
            </GlassCard>
          </div>
        </div>
      </div>
    </ClientShell>
  );
}
