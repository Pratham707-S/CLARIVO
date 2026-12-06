"use client";

import { AlertCircle, CheckCircle2, FileText, ShieldAlert } from "lucide-react";
import { ClientShell } from "@/components/client/ClientShell";
import { GlassCard } from "@/components/dashboard/glass-primitives";
import { useClientPortalData } from "@/hooks/use-client-portal";

export default function ClientBriefPage() {
  const {
    projects,
    selectedProjectId,
    setSelectedProjectId,
    clientView,
    actions,
    intakeSession,
  } = useClientPortalData();

  const activeProjectName = clientView?.project?.name ?? intakeSession?.projectName ?? "Your Project";
  const activeStatus = clientView?.session?.status ?? intakeSession?.session?.status ?? null;
  const brief = clientView?.brief ?? null;
  const snapshot = clientView?.latestSharedSnapshot ?? null;

  return (
    <ClientShell
      title="Project Brief"
      subtitle="Structured project objective, scope, deliverables, and responsibilities"
      projectName={activeProjectName}
      interviewStatus={activeStatus}
      actionCount={actions.length}
      projects={projects}
      selectedProjectId={selectedProjectId}
      onSelectProject={setSelectedProjectId}
    >
      <div className="mx-auto max-w-5xl space-y-6">
        {!brief && !snapshot ? (
          <GlassCard strong className="p-8 text-center">
            <FileText className="mx-auto h-8 w-8 text-[#7047EB]" />
            <h2 className="mt-3 text-[18px] font-bold text-[#0f172a]">Draft Brief In Progress</h2>
            <p className="mt-2 text-[13.5px] text-[#475569]">
              Your developer&apos;s project brief is automatically prepared once discovery processing completes and is
              shared with your account.
            </p>
          </GlassCard>
        ) : (
          <>
            <GlassCard strong className="p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-[18px] font-extrabold text-[#0f172a]">Project Objective</h2>
                {snapshot ? (
                  <span className="rounded-full bg-[#f5f3ff] px-3 py-1 text-[11.5px] font-bold text-[#5b3fd6]">
                    Shared Snapshot v{snapshot.version}
                  </span>
                ) : null}
              </div>
              <p className="mt-2 text-[14px] leading-relaxed text-[#334155]">
                {brief?.objective || "Objective is being finalized from discovery."}
              </p>
            </GlassCard>

            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              <GlassCard className="p-5">
                <h3 className="flex items-center gap-2 text-[14.5px] font-bold text-[#0f172a]">
                  <CheckCircle2 className="h-4.5 w-4.5 text-emerald-600" />
                  <span>In-Scope Capabilities</span>
                </h3>
                <ul className="mt-3 space-y-2 text-[13px] text-[#334155]">
                  {(brief?.scope ?? []).length === 0 ? (
                    <li className="text-[#64748b]">No scope items listed yet.</li>
                  ) : (
                    (brief?.scope ?? []).map((item) => (
                      <li key={item} className="rounded-lg bg-white/80 px-3 py-2">
                        {item}
                      </li>
                    ))
                  )}
                </ul>
              </GlassCard>

              <GlassCard className="p-5">
                <h3 className="flex items-center gap-2 text-[14.5px] font-bold text-[#0f172a]">
                  <FileText className="h-4.5 w-4.5 text-[#2563EB]" />
                  <span>Deliverables</span>
                </h3>
                <ul className="mt-3 space-y-2 text-[13px] text-[#334155]">
                  {(brief?.deliverables ?? []).length === 0 ? (
                    <li className="text-[#64748b]">No deliverables listed yet.</li>
                  ) : (
                    (brief?.deliverables ?? []).map((item) => (
                      <li key={item} className="rounded-lg bg-white/80 px-3 py-2">
                        {item}
                      </li>
                    ))
                  )}
                </ul>
              </GlassCard>

              <GlassCard className="p-5">
                <h3 className="flex items-center gap-2 text-[14.5px] font-bold text-[#0f172a]">
                  <AlertCircle className="h-4.5 w-4.5 text-[#7047EB]" />
                  <span>Client Responsibilities</span>
                </h3>
                <ul className="mt-3 space-y-2 text-[13px] text-[#334155]">
                  {(brief?.clientResponsibilities ?? []).length === 0 ? (
                    <li className="text-[#64748b]">No client responsibilities listed.</li>
                  ) : (
                    (brief?.clientResponsibilities ?? []).map((item) => (
                      <li key={item} className="rounded-lg bg-white/80 px-3 py-2">
                        {item}
                      </li>
                    ))
                  )}
                </ul>
              </GlassCard>

              <GlassCard className="p-5">
                <h3 className="flex items-center gap-2 text-[14.5px] font-bold text-[#0f172a]">
                  <ShieldAlert className="h-4.5 w-4.5 text-amber-600" />
                  <span>Unresolved Decisions & Ambiguities</span>
                </h3>
                <ul className="mt-3 space-y-2 text-[13px] text-[#334155]">
                  {(brief?.unresolvedDecisions ?? []).length === 0 && (brief?.scopeAmbiguities ?? []).length === 0 ? (
                    <li className="text-[#64748b]">No unresolved decisions.</li>
                  ) : (
                    [...(brief?.unresolvedDecisions ?? []), ...(brief?.scopeAmbiguities ?? [])].map((item) => (
                      <li key={item} className="rounded-lg border border-amber-100 bg-amber-50/60 px-3 py-2">
                        {item}
                      </li>
                    ))
                  )}
                </ul>
              </GlassCard>
            </div>
          </>
        )}
      </div>
    </ClientShell>
  );
}
