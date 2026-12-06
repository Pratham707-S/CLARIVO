"use client";

import { useState } from "react";
import { CheckCircle2, Loader2, ShieldCheck, XCircle } from "lucide-react";
import { ClientShell } from "@/components/client/ClientShell";
import { GlassCard, GradientButton } from "@/components/dashboard/glass-primitives";
import { useClientPortalData } from "@/hooks/use-client-portal";
import { clientAuthenticatedApi } from "@/lib/api/client-portal";
import { ClarivoApiError } from "@/lib/api/errors";

export default function ClientAgreementPage() {
  const {
    projects,
    selectedProjectId,
    setSelectedProjectId,
    clientView,
    actions,
    intakeSession,
    refresh,
  } = useClientPortalData();

  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeProjectName = clientView?.project?.name ?? intakeSession?.projectName ?? "Your Project";
  const activeStatus = clientView?.session?.status ?? intakeSession?.session?.status ?? null;
  const snapshot = clientView?.latestSharedSnapshot ?? null;
  const agreement = clientView?.agreement ?? null;

  async function handleDecision(decision: "APPROVED" | "REJECTED") {
    if (!selectedProjectId || !snapshot) return;
    setSubmitting(true);
    setError(null);

    try {
      await clientAuthenticatedApi.submitClientApproval(selectedProjectId, snapshot.id, {
        snapshotVersion: snapshot.version,
        decision,
        ...(reason.trim() ? { reason: reason.trim() } : {}),
      });
      setReason("");
      await refresh();
    } catch (err) {
      setError(err instanceof ClarivoApiError ? err.message : "Could not record your agreement decision.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ClientShell
      title="Agreement & Approvals"
      subtitle="Review and approve shared project brief snapshots with your developer"
      projectName={activeProjectName}
      interviewStatus={activeStatus}
      actionCount={actions.length}
      projects={projects}
      selectedProjectId={selectedProjectId}
      onSelectProject={setSelectedProjectId}
    >
      <div className="mx-auto max-w-4xl space-y-5">
        {!snapshot ? (
          <GlassCard strong className="p-8 text-center">
            <ShieldCheck className="mx-auto h-8 w-8 text-[#7047EB]" />
            <h2 className="mt-3 text-[18px] font-bold text-[#0f172a]">No Shared Snapshot Yet</h2>
            <p className="mt-2 text-[13.5px] text-[#475569]">
              Once your developer reviews the AI-generated report and shares a brief snapshot, you can approve or request
              changes here.
            </p>
          </GlassCard>
        ) : (
          <>
            <GlassCard strong className="p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="text-[11px] font-bold tracking-wider text-[#5b3fd6] uppercase">
                    Shared Brief Snapshot v{snapshot.version}
                  </span>
                  <h2 className="mt-1 text-[19px] font-extrabold text-[#0f172a]">{activeProjectName}</h2>
                </div>
                <span className="rounded-full border border-[#7047EB]/25 bg-[#f5f3ff] px-3 py-1 text-[12px] font-bold text-[#5b3fd6]">
                  Status: {agreement?.status ?? "PENDING"}
                </span>
              </div>

              {error ? (
                <div className="mt-4 rounded-[10px] border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[12.5px] text-rose-900">
                  {error}
                </div>
              ) : null}

              <div className="mt-5 space-y-3">
                <label htmlFor="agreement-notes" className="block text-[12.5px] font-semibold text-[#334155]">
                  Optional comment or change request note
                </label>
                <textarea
                  id="agreement-notes"
                  rows={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Add any feedback or approval notes for your developer..."
                  className="w-full rounded-[12px] border border-white/90 bg-white/85 px-3.5 py-2.5 text-[13px] text-[#0f172a] focus:border-[#7047EB] focus:outline-none"
                />

                <div className="flex flex-wrap gap-3 pt-1">
                  <GradientButton disabled={submitting} onClick={() => void handleDecision("APPROVED")}>
                    {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                    <span>Approve Scope Snapshot</span>
                  </GradientButton>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleDecision("REJECTED")}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-[10px] border border-rose-200 bg-white px-4 py-2 text-[13px] font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                  >
                    <XCircle className="h-4 w-4" />
                    <span>Request Changes</span>
                  </button>
                </div>
              </div>
            </GlassCard>

            {agreement && agreement.decisions.length > 0 ? (
              <GlassCard className="p-5">
                <h3 className="text-[15px] font-bold text-[#0f172a]">Decision History</h3>
                <ul className="mt-3 space-y-2">
                  {agreement.decisions.map((d) => (
                    <li
                      key={d.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] bg-white/80 px-3.5 py-2.5 text-[12.5px]"
                    >
                      <div>
                        <span className="font-bold text-[#0f172a]">{d.party}</span>{" "}
                        <span className="font-semibold text-[#5b3fd6]">{d.decision}</span>{" "}
                        <span className="text-[#64748b]">(Snapshot v{d.snapshotVersion})</span>
                        {d.reason ? <p className="mt-0.5 text-[#475569]">&ldquo;{d.reason}&rdquo;</p> : null}
                      </div>
                      <span className="text-[11px] text-[#64748b]">{new Date(d.createdAt).toLocaleString()}</span>
                    </li>
                  ))}
                </ul>
              </GlassCard>
            ) : null}
          </>
        )}
      </div>
    </ClientShell>
  );
}
