"use client";

import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  FileCheck2,
  FolderKanban,
  HelpCircle,
  Loader2,
  Sparkles,
} from "lucide-react";
import { ClientShell } from "@/components/client/ClientShell";
import { ClientStepGuide } from "@/components/client/ClientStepGuide";
import { GlassCard, GradientButton } from "@/components/dashboard/glass-primitives";
import { useClientPortalData } from "@/hooks/use-client-portal";
import { extractRecordedProjectFacts } from "@/lib/client/extract-project-facts";

function reportStatusLabel(status: string): string {
  if (status === "SUCCEEDED") return "Report ready";
  if (status === "PENDING" || status === "RUNNING") return "Preparing your report";
  if (status === "FAILED" || status === "RETRYABLE_FAILED") return "Needs developer attention";
  return "Not started";
}

function prettyCategory(category: string): string {
  return category
    .replaceAll("_", " ")
    .toLowerCase()
    .replace(/(^|\s)\S/g, (c) => c.toUpperCase());
}

export default function ClientSummaryPage() {
  const { loading, projects, selectedProjectId, setSelectedProjectId, clientView, actions, intakeSession } =
    useClientPortalData();

  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#EEF2FF]">
        <Loader2 className="h-7 w-7 animate-spin text-[#4F46E5]" />
      </div>
    );
  }

  const activeProjectId = clientView?.project?.id ?? intakeSession?.projectId ?? null;
  const qs = activeProjectId ? `?projectId=${encodeURIComponent(activeProjectId)}` : "";

  if (!activeProjectId) {
    return (
      <ClientShell title="Discovery Summary" subtitle="Review your completed AI discovery">
        <GlassCard strong className="mx-auto max-w-xl p-8 text-center">
          <Sparkles className="mx-auto h-8 w-8 text-[#4F46E5]" />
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
  const excludedOrFuture = requirements.filter(
    (r) =>
      r.description.toLowerCase().includes("exclude") ||
      r.description.toLowerCase().includes("out of scope") ||
      r.description.toLowerCase().includes("future phase"),
  );
  const unclear = requirements.filter((r) => r.classification === "UNCLEAR" || r.classification === "MISSING");
  const unresolvedDecisions = Array.from(new Set(requirements.flatMap((r) => r.unresolvedDecisions ?? [])));

  const reportStatus = clientView?.report?.status ?? intakeSession?.report?.status ?? "NOT_STARTED";
  const facts = extractRecordedProjectFacts({
    briefContent: clientView?.brief ? (clientView.brief as unknown as Record<string, unknown>) : null,
    messages:
      intakeSession?.projectId === selectedProjectId
        ? intakeSession.messages.filter((message) => message.role === "CLIENT")
        : [],
    requirements,
  });
  const recordedScope = [
    ...(clientView?.brief?.exclusions ?? []),
    ...(clientView?.brief?.futureScope ?? []),
    ...facts.exclusions,
    ...facts.futureScope,
  ];
  const excludedOrFutureCount = Math.max(
    excludedOrFuture.length,
    new Set(recordedScope).size,
  );
  const summaryText =
    facts.objective ||
    intakeSession?.lastInterpretation?.summary ||
    "CLARIVO has organized your conversation into confirmed requirements, AI suggestions, and open decisions for your developer.";

  // Group confirmed requirements by category/module for a compact preview (max 6 total)
  const groupedConfirmed = new Map<string, typeof confirmed>();
  for (const req of confirmed) {
    const bucket = groupedConfirmed.get(req.category) ?? [];
    bucket.push(req);
    groupedConfirmed.set(req.category, bucket);
  }
  const previewGroups = Array.from(groupedConfirmed.entries()).slice(0, 3);

  return (
    <ClientShell
      title="Discovery Summary"
      subtitle="Compact completion overview, recorded facts, and developer report status"
      projectName={activeProjectName}
      interviewStatus={activeStatus}
      actionCount={actions.length}
      projects={projects}
      selectedProjectId={selectedProjectId}
      onSelectProject={setSelectedProjectId}
    >
      <div className="space-y-4">
        <ClientStepGuide
          pageTitle="Discovery Summary"
          purpose="Summarizes the goals, budget, timeline, and scope captured from your AI discovery conversation."
          actionRequired="Check that your project goals, budget, timeline, and out-of-scope items look accurate."
          reachesDeveloper="Your developer sees this exact summary alongside your confirmed requirements and supporting quotes."
          nextStep={
            unresolvedDecisions.length > 0 || unclear.length > 0
              ? "Answer any open clarifications on Next Steps so your developer can finalize the brief."
              : "Your developer reviews your confirmed scope and prepares an official brief snapshot for agreement."
          }
          nextActor={unresolvedDecisions.length > 0 || unclear.length > 0 ? "You (Client)" : "Your Developer"}
          primaryActionHref={
            unresolvedDecisions.length > 0 || unclear.length > 0 ? `/client/actions${qs}` : `/client/requirements${qs}`
          }
          primaryActionLabel={
            unresolvedDecisions.length > 0 || unclear.length > 0 ? "Answer Open Questions" : "Inspect Requirements"
          }
        />
        {/* Compact Completion Banner */}
        <GlassCard data-tour-target="client-discovery-summary" strong className="p-5">
          <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50/90 px-2.5 py-0.5 text-[11.5px] font-semibold text-emerald-800">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>{activeStatus === "COMPLETED" ? "Discovery Completed" : `Session: ${activeStatus}`}</span>
                </span>
                <span className="rounded-full border border-[#7047EB]/20 bg-[#f5f3ff] px-2.5 py-0.5 text-[11.5px] font-semibold text-[#5b3fd6]">
                  {reportStatusLabel(reportStatus)}
                </span>
              </div>
              <h2 className="text-[20px] font-extrabold text-[#0f172a]">{activeProjectName}</h2>
              <p className="max-w-3xl text-[13px] leading-relaxed text-[#475569]">{summaryText}</p>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <Link
                href={`/client/interview${qs}`}
                className="inline-flex items-center gap-1.5 rounded-[10px] border border-white/90 bg-white/85 px-3.5 py-2 text-[12.5px] font-semibold text-[#334155] shadow-2xs hover:bg-white"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Continue Conversation</span>
              </Link>
              <Link href={`/client/dashboard${qs}`}>
                <GradientButton className="px-4 py-2 text-[12.5px]">
                  <span>Open Project Overview</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </GradientButton>
              </Link>
            </div>
          </div>

          {/* Recorded Project Facts */}
          {facts.budget || facts.timeline || facts.scale || facts.targetAudience.length > 0 || facts.platform ? (
            <div className="mt-4 grid grid-cols-2 gap-2.5 border-t border-white/80 pt-3.5 sm:grid-cols-3 lg:grid-cols-5">
              {facts.budget ? (
                <FactChip label="Budget" value={facts.budget} />
              ) : null}
              {facts.timeline ? (
                <FactChip label="Timeline" value={facts.timeline} />
              ) : null}
              {facts.scale ? (
                <FactChip label="Scale" value={facts.scale} />
              ) : null}
              {facts.platform ? (
                <FactChip label="Platform" value={facts.platform} />
              ) : null}
              {facts.targetAudience.length > 0 ? (
                <FactChip label="Target Users" value={facts.targetAudience.join(", ")} />
              ) : null}
            </div>
          ) : null}
        </GlassCard>

        {/* Compact KPI Strip */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <SummaryMetric label="Confirmed Features" value={confirmed.length} tone="emerald" />
          <SummaryMetric
            label="Unresolved Questions"
            value={unclear.length + unresolvedDecisions.length}
            tone="amber"
          />
          <SummaryMetric label="AI Suggestions" value={suggested.length} tone="violet" />
          <SummaryMetric label="Excluded / Future" value={excludedOrFutureCount} tone="slate" />
        </div>

        {/* Report Status Strip */}
        <GlassCard className="p-4">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-[#4F46E5]">
                <FileCheck2 className="h-4.5 w-4.5" />
              </div>
              <div>
                <h3 className="text-[14px] font-bold text-[#0f172a]">Developer Draft Report Status</h3>
                <p className="text-[12.5px] text-[#475569]">
                  {reportStatus === "SUCCEEDED"
                    ? "Your draft project report is ready in the Developer Portal."
                    : reportStatus === "PENDING" || reportStatus === "RUNNING"
                      ? "CLARIVO is preparing your draft project report in the background."
                      : reportStatus === "FAILED" || reportStatus === "RETRYABLE_FAILED"
                        ? "Report generation encountered an issue. Your developer can retry it."
                        : "Report generation has not started yet."}
                </p>
              </div>
            </div>
            <Link
              href={`/client/brief${qs}`}
              className="inline-flex shrink-0 items-center gap-1 rounded-[10px] border border-indigo-200 bg-white px-3 py-1.5 text-[12px] font-semibold text-[#4F46E5] hover:bg-indigo-50"
            >
              <span>View Project Brief</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </GlassCard>

        {/* Compact Preview Grid (items-start so neither column stretches awkwardly) */}
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
          <GlassCard className="p-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-[15px] font-bold text-[#0f172a]">
                <FolderKanban className="h-4.5 w-4.5 text-emerald-600" />
                <span>Confirmed Scope Preview ({confirmed.length})</span>
              </h3>
              <Link
                href={`/client/requirements${qs}`}
                className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#4F46E5] hover:underline"
              >
                <span>View All Requirements</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
            {confirmed.length === 0 ? (
              <p className="mt-3 text-[13px] text-[#64748b]">No confirmed requirements recorded yet.</p>
            ) : (
              <div className="mt-3 space-y-3">
                {previewGroups.map(([category, items]) => (
                  <div key={category} className="rounded-[12px] border border-emerald-100 bg-white/85 p-3">
                    <div className="flex items-center justify-between text-[11.5px] font-bold text-emerald-800">
                      <span>{prettyCategory(category)}</span>
                      <span>{items.length}</span>
                    </div>
                    <ul className="mt-1.5 space-y-1">
                      {items.slice(0, 2).map((req) => (
                        <li key={req.id} className="line-clamp-2 text-[12.5px] text-[#0f172a]">
                          • {req.description}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
                {confirmed.length > 6 ? (
                  <Link
                    href={`/client/requirements${qs}`}
                    className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#2563EB] hover:underline"
                  >
                    <span>See all {confirmed.length} confirmed requirements</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                ) : null}
              </div>
            )}
          </GlassCard>

          <div className="space-y-4">
            <GlassCard className="p-5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 text-[15px] font-bold text-[#0f172a]">
                  <AlertTriangle className="h-4.5 w-4.5 text-amber-600" />
                  <span>Unresolved Questions ({unclear.length + unresolvedDecisions.length})</span>
                </h3>
                <Link
                  href={`/client/actions${qs}`}
                  className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#4F46E5] hover:underline"
                >
                  <span>Answer in Next Steps</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
              {unclear.length === 0 && unresolvedDecisions.length === 0 ? (
                <p className="mt-3 text-[13px] text-[#64748b]">No unresolved decisions remaining.</p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {unclear.slice(0, 3).map((req) => (
                    <li key={req.id} className="rounded-[12px] border border-amber-100 bg-white/85 p-2.5 text-[12.5px]">
                      <span className="mr-2 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                        {req.classification}
                      </span>
                      <span className="line-clamp-2 text-[#0f172a]">{req.description}</span>
                    </li>
                  ))}
                  {unresolvedDecisions.slice(0, 3).map((d) => (
                    <li
                      key={d}
                      className="flex items-start gap-2 rounded-[12px] border border-amber-100 bg-white/85 p-2.5 text-[12.5px] text-[#334155]"
                    >
                      <HelpCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                      <span className="line-clamp-2">{d}</span>
                    </li>
                  ))}
                </ul>
              )}
            </GlassCard>

            <GlassCard className="p-5">
              <h3 className="flex items-center gap-2 text-[15px] font-bold text-[#0f172a]">
                <Sparkles className="h-4.5 w-4.5 text-[#4F46E5]" />
                <span>AI Suggestions ({suggested.length})</span>
              </h3>
              <p className="mt-1 text-[12px] text-[#64748b]">
                Optional ideas shared with your developer; not marked as confirmed scope.
              </p>
              {suggested.length === 0 ? (
                <p className="mt-2.5 text-[12.5px] text-[#64748b]">No unconfirmed AI suggestions.</p>
              ) : (
                <ul className="mt-2.5 space-y-1.5">
                  {suggested.slice(0, 4).map((req) => (
                    <li
                      key={req.id}
                      className="line-clamp-2 rounded-[10px] border border-[#4F46E5]/15 bg-white/85 p-2.5 text-[12.5px] text-[#1e293b]"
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

function FactChip({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[10px] border border-white/90 bg-white/80 px-3 py-2">
      <p className="text-[10.5px] font-bold tracking-wider text-[#64748b] uppercase">{label}</p>
      <p className="mt-0.5 truncate text-[12.5px] font-semibold text-[#0f172a]" title={value}>
        {value}
      </p>
    </div>
  );
}

function SummaryMetric({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: "emerald" | "amber" | "violet" | "slate";
}) {
  const styles = {
    emerald: "text-emerald-700 bg-emerald-50/75 border-emerald-200/80",
    amber: "text-amber-700 bg-amber-50/75 border-amber-200/80",
    violet: "text-indigo-700 bg-indigo-50/75 border-indigo-200/80",
    slate: "text-slate-700 bg-white/75 border-white/90",
  }[tone];
  return (
    <div className={`rounded-[14px] border p-3.5 ${styles}`}>
      <p className="text-[11.5px] font-semibold opacity-85">{label}</p>
      <p className="mt-1 text-2xl font-extrabold text-[#0f172a]">{value}</p>
    </div>
  );
}
