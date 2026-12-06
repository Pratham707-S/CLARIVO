"use client";

import { useState } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  FileText,
  HelpCircle,
  Layers,
  ListChecks,
  ShieldAlert,
  Sparkles,
  XCircle,
} from "lucide-react";
import { ClientShell } from "@/components/client/ClientShell";
import { GlassCard, GradientButton } from "@/components/dashboard/glass-primitives";
import { useClientPortalData } from "@/hooks/use-client-portal";
import { cn } from "@/lib/utils/cn";

const TOC_SECTIONS = [
  { id: "executive-summary", num: "01", label: "Executive Summary" },
  { id: "project-scope", num: "02", label: "Project Scope" },
  { id: "deliverables", num: "03", label: "Deliverables" },
  { id: "constraints", num: "04", label: "Constraints & Quality" },
  { id: "responsibilities", num: "05", label: "Client Responsibilities" },
  { id: "open-questions", num: "06", label: "Open Questions" },
] as const;

export default function ClientBriefPage() {
  const prefersReducedMotion = useReducedMotion();
  const { loading, projects, selectedProjectId, setSelectedProjectId, clientView, actions, intakeSession } =
    useClientPortalData();

  const [activeSection, setActiveSection] = useState<string>("executive-summary");
  const [copied, setCopied] = useState(false);

  const activeProjectName = clientView?.project?.name ?? intakeSession?.projectName ?? "Your Project";
  const activeStatus = clientView?.session?.status ?? intakeSession?.session?.status ?? null;
  const brief = clientView?.brief ?? null;
  const snapshot = clientView?.latestSharedSnapshot ?? null;

  function buildMarkdown(): string {
    const lines = [
      `# ${activeProjectName} — Project Brief`,
      snapshot ? `Version: ${snapshot.version}` : "Status: Draft",
      "",
      "## 01. Executive Summary",
      brief?.objective || "Objective is being finalized from discovery.",
      "",
      "## 02. In-Scope Capabilities",
      ...(brief?.scope?.length ? brief.scope.map((s) => `- ${s}`) : ["- None listed yet."]),
      "",
      "## 03. Scope Ambiguities / Exclusions",
      ...(brief?.scopeAmbiguities?.length ? brief.scopeAmbiguities.map((s) => `- ${s}`) : ["- None listed."]),
      "",
      "## 04. Deliverables",
      ...(brief?.deliverables?.length ? brief.deliverables.map((s) => `- ${s}`) : ["- None listed yet."]),
      "",
      "## 05. Non-Functional Requirements",
      ...(brief?.nonFunctionalRequirements?.length
        ? brief.nonFunctionalRequirements.map((s) => `- ${s}`)
        : ["- None listed."]),
      "",
      "## 06. Client Responsibilities",
      ...(brief?.clientResponsibilities?.length
        ? brief.clientResponsibilities.map((s) => `- ${s}`)
        : ["- None listed."]),
      "",
      "## 07. Open Questions",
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

  return (
    <ClientShell
      title="Project Brief"
      subtitle="Your idea, transformed into an actionable project document."
      projectName={activeProjectName}
      interviewStatus={activeStatus}
      actionCount={actions.length}
      projects={projects}
      selectedProjectId={selectedProjectId}
      onSelectProject={setSelectedProjectId}
      headerRight={
        <div className="flex items-center gap-2">
          {brief ? (
            <button
              type="button"
              onClick={handleDownloadMarkdown}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-[10px] border border-white/90 bg-white/85 px-3 py-1.5 text-[12.5px] font-semibold text-[#334155] shadow-xs transition hover:bg-white"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Download MD</span>
            </button>
          ) : null}
          <Link
            href="/client/agreement"
            className="hidden items-center gap-1.5 rounded-[10px] border border-[#ddd6fe] bg-[#f5f3ff] px-3 py-1.5 text-[12.5px] font-semibold text-[#5b21b6] transition hover:bg-white sm:inline-flex"
          >
            <span>Review the plan</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      }
    >
      <div className="mx-auto max-w-6xl space-y-6">
        {loading ? (
          <GlassCard className="h-72 animate-pulse p-6">
            <div className="h-5 w-48 rounded bg-slate-200/75" />
            <div className="mt-4 h-36 w-full rounded-xl bg-slate-200/60" />
          </GlassCard>
        ) : !brief && !snapshot ? (
          <GlassCard strong className="p-8 text-center">
            <FileText className="mx-auto h-9 w-9 text-[#7C3AED]" />
            <h2 className="mt-3 text-[19px] font-bold text-[#0f172a]">Draft Brief In Progress</h2>
            <p className="mx-auto mt-2 max-w-md text-[13.5px] leading-relaxed text-[#475569]">
              Your developer-ready Project Brief is automatically prepared once discovery processing completes and is
              shared with your account.
            </p>
            <Link href="/client/interview" className="mt-5 inline-block">
              <GradientButton>
                <Sparkles className="h-4 w-4" />
                <span>Continue AI Discovery</span>
                <ArrowRight className="h-4 w-4" />
              </GradientButton>
            </Link>
          </GlassCard>
        ) : (
          <>
            {/* Document Summary Banner */}
            <motion.section
              initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35 }}
              className="flex flex-col justify-between gap-4 rounded-[22px] border border-white/95 bg-[linear-gradient(135deg,rgba(245,243,255,0.94)_0%,rgba(238,242,255,0.88)_55%,rgba(221,214,254,0.72)_100%)] p-6 shadow-[0_20px_50px_-20px_rgba(91,33,182,0.22),inset_0_1px_0_rgba(255,255,255,0.95)] sm:flex-row sm:items-center"
            >
              <div className="flex items-start gap-4">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[linear-gradient(135deg,#2563EB_0%,#7C3AED_100%)] text-white shadow-[0_10px_24px_-8px_rgba(124,58,237,0.5)]">
                  <FileText className="h-6 w-6" />
                </div>
                <div>
                  <h2 className="text-[20px] font-extrabold text-[#0f172a]">{activeProjectName}</h2>
                  <p className="mt-0.5 text-[13px] font-medium text-[#475569]">
                    A shared plan for you and your developer
                  </p>
                  <div className="mt-2.5 flex flex-wrap items-center gap-4 text-[12px] text-[#475569]">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[#5b21b6]">
                      <Layers className="h-3.5 w-3.5" />
                      {snapshot ? `Version ${snapshot.version}` : "Draft"}
                    </span>
                    {snapshot?.createdAt ? (
                      <span className="inline-flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5" />
                        Shared {new Date(snapshot.createdAt).toLocaleDateString()}
                      </span>
                    ) : null}
                    {brief?.updatedAt ? (
                      <span className="inline-flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5" />
                        Updated {new Date(brief.updatedAt).toLocaleDateString()}
                      </span>
                    ) : null}
                  </div>
                </div>
              </div>

              <span className="self-start rounded-full border border-amber-200 bg-amber-50 px-3.5 py-1 text-[12px] font-bold text-amber-800 sm:self-center">
                {snapshot ? "Shared Snapshot" : "Draft"}
              </span>
            </motion.section>

            {/* Two-Column Document Layout: TOC + Document Reader */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-[240px_1fr]">
              {/* Compact Table of Contents */}
              <GlassCard className="h-fit p-4 lg:sticky lg:top-24">
                <p className="flex items-center gap-2 px-2 pb-2 text-[13px] font-bold text-[#0f172a]">
                  <ListChecks className="h-4 w-4 text-[#7C3AED]" />
                  <span>Contents</span>
                </p>
                <nav aria-label="Document sections" className="space-y-1">
                  {TOC_SECTIONS.map((sec) => (
                    <a
                      key={sec.id}
                      href={`#${sec.id}`}
                      onClick={() => setActiveSection(sec.id)}
                      className={cn(
                        "flex items-center gap-2 rounded-xl px-3 py-2 text-[12.5px] font-medium transition",
                        activeSection === sec.id
                          ? "bg-[#f3efff] font-semibold text-[#5b21b6]"
                          : "text-[#475569] hover:bg-white/80 hover:text-[#0f172a]",
                      )}
                    >
                      <span className="font-mono text-[11px]">{sec.num}.</span>
                      <span>{sec.label}</span>
                    </a>
                  ))}
                </nav>
              </GlassCard>

              {/* Spacious Stable Document Panel */}
              <div className="space-y-5 rounded-[22px] border border-white/95 bg-white/92 p-6 shadow-[0_14px_38px_-16px_rgba(37,99,235,0.14)] sm:p-7">
                <section id="executive-summary" className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="rounded-lg bg-[#f3efff] px-2 py-1 font-mono text-[12px] font-bold text-[#5b21b6]">
                        01
                      </span>
                      <h3 className="text-[17px] font-bold text-[#0f172a]">Executive Summary</h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleCopy()}
                      aria-label="Copy brief markdown"
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11.5px] font-semibold text-[#475569] hover:bg-white"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      <span>{copied ? "Copied" : "Copy"}</span>
                    </button>
                  </div>
                  <p className="text-[14px] leading-relaxed text-[#334155]">
                    {brief?.objective || "Project objective is being finalized from discovery."}
                  </p>
                </section>

                {/* In Scope vs Scope Ambiguities */}
                <section id="project-scope" className="grid grid-cols-1 gap-4 pt-2 md:grid-cols-2">
                  <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/55 p-4">
                    <h4 className="flex items-center gap-2 text-[14px] font-bold text-emerald-900">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      <span>In Scope</span>
                    </h4>
                    {(brief?.scope ?? []).length === 0 ? (
                      <p className="mt-2 text-[12.5px] text-emerald-800/80">No scope items listed yet.</p>
                    ) : (
                      <ul className="mt-2.5 space-y-1.5 text-[13px] text-[#1e293b]">
                        {(brief?.scope ?? []).map((item) => (
                          <li key={item} className="flex items-start gap-2">
                            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="rounded-2xl border border-rose-200/80 bg-rose-50/55 p-4">
                    <h4 className="flex items-center gap-2 text-[14px] font-bold text-rose-900">
                      <XCircle className="h-4 w-4 text-rose-600" />
                      <span>Scope Ambiguities / Out of Scope</span>
                    </h4>
                    {(brief?.scopeAmbiguities ?? []).length === 0 ? (
                      <p className="mt-2 text-[12.5px] text-rose-800/80">No exclusions or scope ambiguities flagged.</p>
                    ) : (
                      <ul className="mt-2.5 space-y-1.5 text-[13px] text-[#1e293b]">
                        {(brief?.scopeAmbiguities ?? []).map((item) => (
                          <li key={item} className="flex items-start gap-2">
                            <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-500" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </section>

                {/* Deliverables & Constraints */}
                <div className="grid grid-cols-1 gap-4 pt-2 md:grid-cols-2">
                  <section id="deliverables" className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4">
                    <h4 className="flex items-center gap-2 text-[14px] font-bold text-[#0f172a]">
                      <Layers className="h-4 w-4 text-[#7C3AED]" />
                      <span>Deliverables</span>
                    </h4>
                    {(brief?.deliverables ?? []).length === 0 ? (
                      <p className="mt-2 text-[12.5px] text-[#64748b]">No deliverables listed yet.</p>
                    ) : (
                      <ul className="mt-2.5 space-y-1.5 text-[13px] text-[#334155]">
                        {(brief?.deliverables ?? []).map((item) => (
                          <li key={item} className="flex items-start gap-2">
                            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#7C3AED]" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>

                  <section id="constraints" className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4">
                    <h4 className="flex items-center gap-2 text-[14px] font-bold text-[#0f172a]">
                      <ShieldAlert className="h-4 w-4 text-[#2563EB]" />
                      <span>Constraints &amp; Non-Functional</span>
                    </h4>
                    {(brief?.nonFunctionalRequirements ?? []).length === 0 ? (
                      <p className="mt-2 text-[12.5px] text-[#64748b]">No constraints specified yet.</p>
                    ) : (
                      <ul className="mt-2.5 space-y-1.5 text-[13px] text-[#334155]">
                        {(brief?.nonFunctionalRequirements ?? []).map((item) => (
                          <li key={item} className="flex items-start gap-2">
                            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#2563EB]" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                </div>

                {/* Client Responsibilities */}
                <section id="responsibilities" className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4">
                  <h4 className="text-[14px] font-bold text-[#0f172a]">Client Responsibilities</h4>
                  {(brief?.clientResponsibilities ?? []).length === 0 ? (
                    <p className="mt-1.5 text-[12.5px] text-[#64748b]">No client responsibilities recorded.</p>
                  ) : (
                    <ul className="mt-2 space-y-1.5 text-[13px] text-[#334155]">
                      {(brief?.clientResponsibilities ?? []).map((item) => (
                        <li key={item} className="flex items-start gap-2">
                          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#7C3AED]" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                {/* Open Questions */}
                <section id="open-questions" className="rounded-2xl border border-amber-200/80 bg-amber-50/50 p-4">
                  <h4 className="flex items-center gap-2 text-[14px] font-bold text-[#0f172a]">
                    <HelpCircle className="h-4 w-4 text-amber-600" />
                    <span>Open Questions</span>
                  </h4>
                  {(brief?.unresolvedDecisions ?? []).length === 0 ? (
                    <p className="mt-1.5 text-[12.5px] text-[#64748b]">No open questions remaining.</p>
                  ) : (
                    <ul className="mt-2 space-y-1.5 text-[13px] text-[#334155]">
                      {(brief?.unresolvedDecisions ?? []).map((item) => (
                        <li key={item} className="flex items-start gap-2">
                          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-600" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>
            </div>
          </>
        )}
      </div>
    </ClientShell>
  );
}
