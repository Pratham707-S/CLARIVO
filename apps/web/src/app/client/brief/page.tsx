"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Copy,
  Download,
  FileText,
  Layers,
  ListChecks,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { ClientShell } from "@/components/client/ClientShell";
import { ClientStepGuide } from "@/components/client/ClientStepGuide";
import { GlassCard, GradientButton } from "@/components/dashboard/glass-primitives";
import { useClientPortalData } from "@/hooks/use-client-portal";
import { extractRecordedProjectFacts } from "@/lib/client/extract-project-facts";
import { downloadSnapshotBriefPdf, downloadWorkingDraftBriefPdf } from "@/lib/client/download-brief-pdf";
import { cn } from "@/lib/utils/cn";

type BriefTab =
  | "overview"
  | "scope"
  | "requirements"
  | "deliverables"
  | "constraints"
  | "responsibilities"
  | "questions"
  | "technical";

function isExcluded(text: string): boolean {
  return /\b(exclude|excluded|out of scope|not needed now)\b/i.test(text);
}

function isFuturePhase(text: string): boolean {
  return /\b(future phase|phase 2|later phase|roadmap|future)\b/i.test(text);
}

export default function ClientBriefPage() {
  const { loading, projects, selectedProjectId, setSelectedProjectId, clientView, actions, intakeSession } =
    useClientPortalData();

  const [activeTab, setActiveTab] = useState<BriefTab>("overview");
  const [copied, setCopied] = useState(false);
  const [expandedWarningGroup, setExpandedWarningGroup] = useState<string | null>(null);

  const activeProjectName = clientView?.project?.name ?? intakeSession?.projectName ?? "Your Project";
  const activeStatus = clientView?.session?.status ?? intakeSession?.session?.status ?? null;
  const brief = clientView?.brief ?? null;
  const snapshot = clientView?.latestSharedSnapshot ?? null;
  const requirements = useMemo(
    () => clientView?.requirements ?? intakeSession?.requirements ?? [],
    [clientView?.requirements, intakeSession?.requirements],
  );
  const clarifications = useMemo(() => clientView?.clarifications ?? [], [clientView?.clarifications]);
  const technicalPlan = clientView?.approvedTechnicalPlan ?? null;
  const qs = selectedProjectId ? `?projectId=${encodeURIComponent(selectedProjectId)}` : "";

  const facts = useMemo(
    () =>
      extractRecordedProjectFacts({
        briefContent: brief ? (brief as unknown as Record<string, unknown>) : null,
        messages:
          intakeSession?.projectId === selectedProjectId
            ? intakeSession.messages.filter((message) => message.role === "CLIENT")
            : [],
        requirements,
      }),
    [brief, intakeSession, requirements, selectedProjectId],
  );

  // Separate In Scope, Explicitly Excluded, Future Phase, Unresolved Scope
  const scopeBreakdown = useMemo(() => {
    const rawScope = brief?.scope ?? [];
    const excluded = Array.from(new Set([...(brief?.exclusions ?? []), ...rawScope.filter(isExcluded)]));
    const future = Array.from(
      new Set([...(brief?.futureScope ?? []), ...rawScope.filter((s) => !isExcluded(s) && isFuturePhase(s))]),
    );
    const inScope = rawScope.filter((s) => !isExcluded(s) && !isFuturePhase(s));
    const ambiguities = brief?.scopeAmbiguities ?? [];
    return { inScope, excluded, future, ambiguities };
  }, [brief]);

  const warningGroups = useMemo(() => {
    const awaitingDev = requirements.filter((r) => r.approvalStatus === "PENDING");
    const openQs = clarifications.filter((c) => c.status === "OPEN");
    const unresolvedReqs = requirements.filter((r) => r.classification === "UNCLEAR" || r.classification === "MISSING");
    return [
      { id: "dev", title: "Requirements awaiting developer review", count: awaitingDev.length, items: awaitingDev.map((r) => r.description) },
      { id: "qs", title: "Open client questions", count: openQs.length, items: openQs.map((q) => q.question) },
      { id: "ambig", title: "Scope ambiguities to clarify", count: scopeBreakdown.ambiguities.length + unresolvedReqs.length, items: [...scopeBreakdown.ambiguities, ...unresolvedReqs.map((r) => r.description)] },
    ];
  }, [clarifications, requirements, scopeBreakdown.ambiguities]);

  function buildMarkdown(): string {
    const lines = [
      `# ${activeProjectName} — Project Brief`,
      snapshot ? `Shared Immutable Snapshot: v${snapshot.version}` : "Status: Working Draft (Not Yet Shared)",
      "",
      "## Overview",
      facts.objective || "Objective is being finalized from discovery.",
      ...(facts.budget ? [`- Budget: ${facts.budget}`] : []),
      ...(facts.timeline ? [`- Timeline: ${facts.timeline}`] : []),
      "",
      "## In Scope",
      ...(scopeBreakdown.inScope.length ? scopeBreakdown.inScope.map((s) => `- ${s}`) : ["- None listed yet."]),
      "",
      "## Explicitly Excluded",
      ...(scopeBreakdown.excluded.length ? scopeBreakdown.excluded.map((s) => `- ${s}`) : ["- None recorded."]),
      "",
      "## Future Phase",
      ...(scopeBreakdown.future.length ? scopeBreakdown.future.map((s) => `- ${s}`) : ["- None recorded."]),
      "",
      "## Deliverables",
      ...(brief?.deliverables?.length ? brief.deliverables.map((s) => `- ${s}`) : ["- None listed yet."]),
      "",
      "## Quality & Constraints",
      ...(brief?.nonFunctionalRequirements?.length
        ? brief.nonFunctionalRequirements.map((s) => `- ${s}`)
        : ["- None listed."]),
      "",
      "## Responsibilities",
      ...(brief?.clientResponsibilities?.length
        ? brief.clientResponsibilities.map((s) => `- Client: ${s}`)
        : ["- Client responsibilities pending final review."]),
      "",
      "## Open Questions",
      ...(brief?.unresolvedDecisions?.length ? brief.unresolvedDecisions.map((s) => `- ${s}`) : ["- None."]),
    ];
    return lines.join("\n");
  }

  function handleDownloadMarkdown() {
    const blob = new Blob([buildMarkdown()], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${activeProjectName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-brief.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(buildMarkdown());
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  }

  const tabs: Array<{ id: BriefTab; label: string; show: boolean }> = [
    { id: "overview", label: "Overview", show: true },
    { id: "scope", label: "Scope", show: true },
    { id: "requirements", label: `Requirements (${requirements.length})`, show: true },
    { id: "deliverables", label: "Deliverables", show: true },
    { id: "constraints", label: "Quality & Constraints", show: true },
    { id: "responsibilities", label: "Responsibilities", show: true },
    { id: "questions", label: `Open Questions (${clarifications.length + (brief?.unresolvedDecisions?.length ?? 0)})`, show: true },
    { id: "technical", label: "Technical Plan", show: Boolean(technicalPlan) },
  ];

  return (
    <ClientShell
      title="Project Brief"
      subtitle="Structured project document with clear draft vs shared snapshot status"
      projectName={activeProjectName}
      interviewStatus={activeStatus}
      actionCount={actions.length}
      projects={projects}
      selectedProjectId={selectedProjectId}
      onSelectProject={setSelectedProjectId}
      headerRight={
        brief ? (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-[10px] border border-white/90 bg-white/85 px-3 text-[12px] font-semibold text-[#334155] shadow-2xs hover:bg-white"
            >
              <Copy className="h-3.5 w-3.5" />
              <span>{copied ? "Copied!" : "Copy"}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (snapshot && selectedProjectId) {
                  void downloadSnapshotBriefPdf({
                    projectId: selectedProjectId,
                    snapshotId: snapshot.id,
                    snapshotVersion: snapshot.version,
                    projectName: activeProjectName,
                    publicSession:
                      intakeSession?.mode === "public" && intakeSession.sessionToken
                        ? { sessionId: intakeSession.sessionId, sessionToken: intakeSession.sessionToken }
                        : null,
                  });
                } else {
                  downloadWorkingDraftBriefPdf({
                    projectName: activeProjectName,
                    summary: facts.objective,
                    objective: facts.objective,
                    targetUsers: facts.targetAudience,
                    requirements: requirements.map((r) => ({
                      description: r.description,
                      classification: r.classification,
                      approvalStatus: r.approvalStatus,
                      version: r.version,
                    })),
                    includedScope: scopeBreakdown.inScope,
                    excludedScope: scopeBreakdown.excluded,
                    futureScope: scopeBreakdown.future,
                    deliverables: brief?.deliverables ?? [],
                    budget: facts.budget,
                    timeline: facts.timeline,
                    constraints: brief?.nonFunctionalRequirements ?? [],
                    clientResponsibilities: brief?.clientResponsibilities ?? [],
                    agreementStatus: clientView?.agreement?.status ?? "DRAFT",
                  });
                }
              }}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-[10px] border border-indigo-200 bg-white px-3 text-[12px] font-semibold text-[#4F46E5] shadow-2xs hover:bg-indigo-50"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">
                {clientView?.agreement?.status === "APPROVED" ? "Download Final PDF" : "Download PDF"}
              </span>
            </button>
            <button
              type="button"
              onClick={handleDownloadMarkdown}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-[10px] border border-white/90 bg-white/85 px-3 text-[12px] font-semibold text-[#334155] shadow-2xs hover:bg-white"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Download MD</span>
            </button>
          </div>
        ) : null
      }
    >
      <div className="space-y-4">
        <ClientStepGuide
          pageTitle="Project Brief"
          purpose="Shows your complete structured scope document, clearly separating a working draft from an officially shared snapshot."
          actionRequired="Review each section (Scope, Deliverables, Constraints, Responsibilities) and download a PDF copy if needed."
          reachesDeveloper="Your developer generates and shares an immutable snapshot from this brief once readiness checks pass."
          nextStep={
            clientView?.agreement?.status === "APPROVED"
              ? "Your brief is officially approved by both parties. Download the Final Approved Brief PDF above."
              : snapshot
                ? "A shared snapshot is ready for review on the Agreement page."
                : "Your developer will resolve any remaining review checks and share Snapshot v1 for your sign-off."
          }
          nextActor={
            clientView?.agreement?.status === "APPROVED"
              ? "Complete"
              : snapshot
                ? "You (Client)"
                : "Your Developer"
          }
          primaryActionHref={`/client/agreement${qs}`}
          primaryActionLabel={snapshot ? "Review & Sign Agreement" : "Check Agreement Status"}
        />
        {loading ? (
          <GlassCard className="h-64 animate-pulse p-6">
            <div />
          </GlassCard>
        ) : !brief ? (
          <GlassCard strong className="p-8 text-center">
            <FileText className="mx-auto h-9 w-9 text-[#4F46E5]" />
            <h2 className="mt-3 text-[19px] font-bold text-[#0f172a]">Project Brief Not Generated Yet</h2>
            <p className="mx-auto mt-2 max-w-md text-[13.5px] leading-relaxed text-[#475569]">
              Finish or continue your AI Discovery conversation so CLARIVO can prepare a structured draft brief for you
              and your developer.
            </p>
            <Link href={`/client/interview${qs}`} className="mt-5 inline-block">
              <GradientButton className="rounded-full px-6 py-2.5">
                <Sparkles className="h-4 w-4" />
                <span>Open AI Discovery</span>
                <ArrowRight className="h-4 w-4" />
              </GradientButton>
            </Link>
          </GlassCard>
        ) : (
          <>
            {/* Compact Brief Header clearly distinguishing Working Draft vs Shared Immutable Snapshot */}
            <GlassCard strong className="p-5">
              <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold",
                        snapshot
                          ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                          : "border-amber-200 bg-amber-50 text-amber-800",
                      )}
                    >
                      {snapshot ? <ShieldCheck className="h-3.5 w-3.5" /> : <FileText className="h-3.5 w-3.5" />}
                      <span>
                        {snapshot
                          ? `Shared Immutable Snapshot v${snapshot.version}`
                          : `Working Draft v${brief.version} (Not Yet Shared for Sign-off)`}
                      </span>
                    </span>
                  </div>
                  <h2 className="text-[20px] font-extrabold text-[#0f172a]">{activeProjectName}</h2>
                  <p className="max-w-3xl text-[13px] leading-relaxed text-[#475569]">
                    {facts.objective || "Objective is being finalized from discovery."}
                  </p>
                </div>

                <Link href={`/client/agreement${qs}`} className="shrink-0">
                  <GradientButton className="px-4 py-2 text-[12.5px]">
                    <ShieldCheck className="h-4 w-4" />
                    <span>{snapshot ? "Review Shared Agreement" : "Check Agreement Stage"}</span>
                  </GradientButton>
                </Link>
              </div>
            </GlassCard>

            {/* Real Section Tabs — clicking a tab switches the active content view */}
            <div className="flex flex-wrap gap-1.5 rounded-2xl border border-white/95 bg-white/75 p-2 shadow-2xs" role="tablist">
              {tabs
                .filter((t) => t.show)
                .map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={activeTab === tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={cn(
                      "cursor-pointer rounded-xl px-3 py-1.5 text-[12px] font-semibold transition",
                      activeTab === tab.id
                        ? "bg-[linear-gradient(135deg,#2563EB_0%,#7047EB_100%)] text-white shadow-2xs"
                        : "text-[#64748B] hover:bg-white hover:text-[#0F172A]",
                    )}
                  >
                    {tab.label}
                  </button>
                ))}
            </div>

            {activeTab === "overview" ? (
              <div data-tour-target="client-brief-header" className="grid items-start gap-4 lg:grid-cols-2">
                <GlassCard className="space-y-4 p-5">
                  <h3 className="text-[15.5px] font-bold text-[#0F172A]">Recorded Project Summary</h3>
                  <p className="text-[13px] leading-relaxed text-[#334155]">
                    {facts.objective || "No objective recorded yet."}
                  </p>
                  <div className="grid grid-cols-2 gap-2.5 text-[12px]">
                    <FactBox label="Budget" value={facts.budget ?? "Not recorded yet"} />
                    <FactBox label="Timeline" value={facts.timeline ?? "Not recorded yet"} />
                    <FactBox label="Platform" value={facts.platform ?? "Web Application"} />
                    <FactBox
                      label="Target Users"
                      value={facts.targetAudience.length > 0 ? facts.targetAudience.join(", ") : "Not specified"}
                    />
                  </div>
                </GlassCard>

                <GlassCard className="space-y-3 p-5">
                  <h3 className="flex items-center gap-2 text-[15.5px] font-bold text-[#0F172A]">
                    <AlertTriangle className="h-4 w-4 text-amber-600" />
                    <span>Grouped Risks &amp; Review Items</span>
                  </h3>
                  {warningGroups.map((g) => {
                    const isOpen = expandedWarningGroup === g.id;
                    return (
                      <div key={g.id} className="rounded-xl border border-white/90 bg-white/80 p-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[13px] font-semibold text-[#0F172A]">{g.title}</span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                              g.count > 0 ? "bg-amber-50 text-amber-800" : "bg-emerald-50 text-emerald-700"
                            }`}
                          >
                            {g.count}
                          </span>
                        </div>
                        {g.count > 0 ? (
                          <button
                            type="button"
                            onClick={() => setExpandedWarningGroup(isOpen ? null : g.id)}
                            className="mt-1.5 cursor-pointer text-[11.5px] font-semibold text-[#4F46E5] hover:underline"
                          >
                            {isOpen ? "Hide details" : `View details (${g.count})`}
                          </button>
                        ) : null}
                        {isOpen ? (
                          <ul className="mt-2 max-h-36 space-y-1 overflow-y-auto border-t border-slate-100 pt-2 text-[12px] text-[#334155]">
                            {g.items.map((it, idx) => (
                              <li key={idx}>• {it}</li>
                            ))}
                          </ul>
                        ) : null}
                      </div>
                    );
                  })}
                </GlassCard>
              </div>
            ) : null}

            {activeTab === "scope" ? (
              <div className="grid items-start gap-4 md:grid-cols-2">
                <BriefListCard title="In Scope (Current Release)" items={scopeBreakdown.inScope} empty="No in-scope items listed." tone="emerald" />
                <BriefListCard title="Explicitly Excluded" items={scopeBreakdown.excluded} empty="No explicit exclusions recorded." tone="rose" />
                <BriefListCard title="Future Phase / Roadmap" items={scopeBreakdown.future} empty="No future-phase items separated." tone="violet" />
                <BriefListCard title="Unresolved Scope Ambiguities" items={scopeBreakdown.ambiguities} empty="No scope ambiguities recorded." tone="amber" />
              </div>
            ) : null}

            {activeTab === "requirements" ? (
              <GlassCard className="p-5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="flex items-center gap-2 text-[15.5px] font-bold text-[#0F172A]">
                    <ListChecks className="h-4.5 w-4.5 text-[#4F46E5]" />
                    <span>Requirements Summary ({requirements.length})</span>
                  </h3>
                  <Link href={`/client/requirements${qs}`} className="text-[12px] font-semibold text-[#4F46E5] hover:underline">
                    Open Full Requirements Explorer →
                  </Link>
                </div>
                <div className="mt-3 grid gap-2.5 md:grid-cols-2">
                  {requirements.slice(0, 10).map((req) => (
                    <div key={req.id} className="rounded-xl border border-white bg-white/85 p-3 text-[12.5px]">
                      <p className="font-semibold text-[#0F172A]">{req.description}</p>
                      <p className="mt-1 text-[11px] text-[#64748B]">
                        {req.classification} · {req.approvalStatus} · v{req.version}
                      </p>
                    </div>
                  ))}
                </div>
              </GlassCard>
            ) : null}

            {activeTab === "deliverables" ? (
              <BriefListCard title="Expected Deliverables" items={brief.deliverables ?? []} empty="Deliverables have not been listed yet." tone="indigo" />
            ) : null}

            {activeTab === "constraints" ? (
              <BriefListCard title="Quality, Security & Non-Functional Constraints" items={brief.nonFunctionalRequirements ?? []} empty="No constraints recorded yet." tone="indigo" />
            ) : null}

            {activeTab === "responsibilities" ? (
              <div className="grid items-start gap-4 md:grid-cols-2">
                <BriefListCard
                  title="Client Responsibilities"
                  items={brief.clientResponsibilities ?? []}
                  empty="No specific client responsibilities recorded yet."
                  tone="indigo"
                />
                <GlassCard className="p-5">
                  <h3 className="flex items-center gap-2 text-[15px] font-bold text-[#0F172A]">
                    <Users className="h-4 w-4 text-[#4F46E5]" /> Developer Responsibilities
                  </h3>
                  <ul className="mt-3 space-y-2 text-[13px] text-[#334155]">
                    <li>• Review and validate confirmed requirements before engineering begins.</li>
                    <li>• Propose technical architecture, stack, and milestones for shared agreement.</li>
                    <li>• Publish an immutable scope snapshot when ready for two-party sign-off.</li>
                  </ul>
                </GlassCard>
              </div>
            ) : null}

            {activeTab === "questions" ? (
              <BriefListCard
                title="Open Questions & Decisions"
                items={[
                  ...clarifications.filter((c) => c.status === "OPEN").map((c) => c.question),
                  ...(brief.unresolvedDecisions ?? []),
                ]}
                empty="No open questions remain."
                tone="amber"
              />
            ) : null}

            {activeTab === "technical" && technicalPlan ? (
              <GlassCard className="p-5">
                <h3 className="flex items-center gap-2 text-[15.5px] font-bold text-[#0F172A]">
                  <Layers className="h-4.5 w-4.5 text-[#4F46E5]" /> Approved Technical Plan
                </h3>
                <div className="mt-3 grid gap-3 sm:grid-cols-3">
                  <FactBox
                    label="Frontend"
                    value={(technicalPlan.recommendations?.frontend as { recommendation?: string } | undefined)?.recommendation ?? "Pending"}
                  />
                  <FactBox
                    label="Backend"
                    value={(technicalPlan.recommendations?.backend as { recommendation?: string } | undefined)?.recommendation ?? "Pending"}
                  />
                  <FactBox
                    label="Database"
                    value={(technicalPlan.recommendations?.database as { recommendation?: string } | undefined)?.recommendation ?? "Pending"}
                  />
                </div>
              </GlassCard>
            ) : null}
          </>
        )}
      </div>
    </ClientShell>
  );
}

function FactBox({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-white/90 bg-white/80 p-3">
      <p className="text-[10.5px] font-bold tracking-wider text-[#64748B] uppercase">{label}</p>
      <p className="mt-0.5 text-[13px] font-semibold text-[#0F172A]">{value}</p>
    </div>
  );
}

function BriefListCard({
  title,
  items,
  empty,
  tone,
}: {
  title: string;
  items: string[];
  empty: string;
  tone: "emerald" | "rose" | "violet" | "amber" | "indigo";
}) {
  const dotColor = {
    emerald: "bg-emerald-500",
    rose: "bg-rose-500",
    violet: "bg-violet-500",
    amber: "bg-amber-500",
    indigo: "bg-[#4F46E5]",
  }[tone];

  return (
    <GlassCard className="p-5">
      <h3 className="flex items-center gap-2 text-[15px] font-bold text-[#0F172A]">
        <CheckCircle2 className="h-4 w-4 text-[#4F46E5]" />
        <span>{title}</span>
      </h3>
      {items.length === 0 ? (
        <p className="mt-3 text-[13px] text-[#64748B]">{empty}</p>
      ) : (
        <ul className="mt-3 space-y-2 text-[13px] text-[#334155]">
          {items.map((item, idx) => (
            <li key={idx} className="flex items-start gap-2 rounded-lg bg-white/80 px-3 py-2">
              <span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${dotColor}`} />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      )}
    </GlassCard>
  );
}
