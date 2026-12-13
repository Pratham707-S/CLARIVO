"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, useReducedMotion } from "framer-motion";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Code2,
  Download,
  FileText,
  Handshake,
  Layers,
  ListChecks,
  Loader2,
  ShieldCheck,
  User,
  XCircle,
} from "lucide-react";
import { ClientShell } from "@/components/client/ClientShell";
import { ClientStepGuide } from "@/components/client/ClientStepGuide";
import { GlassCard, GradientButton } from "@/components/dashboard/glass-primitives";
import { useClientPortalData } from "@/hooks/use-client-portal";
import { clientAuthenticatedApi } from "@/lib/api/client-portal";
import { publicIntakeApi } from "@/lib/api/intake-endpoints";
import { clarivoApi } from "@/lib/api/endpoints";
import { ClarivoApiError } from "@/lib/api/errors";
import { downloadSnapshotBriefPdf } from "@/lib/client/download-brief-pdf";
import { savePendingClientAuthContext, saveStoredIntakeSession } from "@/lib/client/intake-session-store";
import { cn } from "@/lib/utils/cn";
import { humanizeCode } from "@/lib/utils/humanize";

function decisionLabel(decision?: string | null): string {
  if (decision === "APPROVED") return "Approved";
  if (decision === "REJECTED") return "Changes requested";
  return "Waiting for review";
}

function agreementStatusLabel(status?: string | null): string {
  if (status === "APPROVED") return "Ready to move forward";
  if (status === "REJECTED" || status === "INVALIDATED") return "Needs an updated plan";
  if (status === "PARTIALLY_APPROVED") return "Waiting for one more review";
  return "Ready for your review";
}

export default function ClientAgreementPage() {
  const router = useRouter();
  const prefersReducedMotion = useReducedMotion();
  const { loading, user, projects, selectedProjectId, setSelectedProjectId, clientView, actions, intakeSession, refresh } =
    useClientPortalData();

  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [linkingAccount, setLinkingAccount] = useState(false);
  const [switchingDeveloper, setSwitchingDeveloper] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isDemoClient = Boolean(user?.email.startsWith("judge-client-") && user?.email.endsWith("@demo.clarivo.invalid"));

  const activeProjectName = clientView?.project?.name ?? intakeSession?.projectName ?? "Your Project";
  const activeStatus = clientView?.session?.status ?? intakeSession?.session?.status ?? null;
  const snapshot = clientView?.latestSharedSnapshot ?? null;
  const agreement = clientView?.agreement ?? null;
  const requirements = clientView?.requirements ?? intakeSession?.requirements ?? [];
  const clarifications = clientView?.clarifications ?? [];
  const brief = clientView?.brief ?? null;

  const confirmedCount = requirements.filter((r) => r.classification === "CONFIRMED").length;

  const latestClientDecision = agreement?.decisions.find((d) => d.party === "CLIENT") ?? null;
  const latestDeveloperDecision = agreement?.decisions.find((d) => d.party === "DEVELOPER") ?? null;

  const lifecycleStep = agreement?.status === "APPROVED" ? 4 : snapshot ? 2 : brief ? 1 : 0;

  const checklist = [
    { label: "Important project details confirmed", passed: confirmedCount > 0 },
    { label: "Project plan prepared", passed: Boolean(brief) },
    { label: "A fixed plan shared for review", passed: Boolean(snapshot) },
    {
      label: "Client & developer approvals recorded",
      passed: latestClientDecision?.decision === "APPROVED" && latestDeveloperDecision?.decision === "APPROVED",
    },
  ];
  const passedChecks = checklist.filter((c) => c.passed).length;

  const blockers: string[] = [];
  if (clarifications.length > 0) {
    blockers.push(`${clarifications.length} question(s) still need your answer.`);
  }
  if (snapshot && latestClientDecision?.decision !== "APPROVED") {
    blockers.push("Your review has not been recorded for the current plan.");
  }
  if (snapshot && latestDeveloperDecision?.decision !== "APPROVED") {
    blockers.push("Your developer is still reviewing the current plan.");
  }
  if (agreement?.status === "REJECTED" || agreement?.status === "INVALIDATED") {
    blockers.push("The plan changed, so a new version needs review.");
  }

  function handleDownloadSnapshot() {
    if (!snapshot) return;
    const blob = new Blob([JSON.stringify({ project: activeProjectName, snapshot, agreement }, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${activeProjectName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-agreement-v${snapshot.version}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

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

  async function handleDownloadBriefPdf() {
    if (!selectedProjectId || !snapshot) return;
    setDownloadingPdf(true);
    setError(null);
    try {
      await downloadSnapshotBriefPdf({
        projectId: selectedProjectId,
        snapshotId: snapshot.id,
        snapshotVersion: snapshot.version,
        projectName: activeProjectName,
        publicSession:
          !user && intakeSession?.mode === "public" && intakeSession.sessionToken
            ? { sessionId: intakeSession.sessionId, sessionToken: intakeSession.sessionToken }
            : null,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not download the project brief PDF.");
    } finally {
      setDownloadingPdf(false);
    }
  }

  async function handleLinkAccount() {
    if (!intakeSession?.sessionId || !intakeSession?.sessionToken || !selectedProjectId) return;
    setLinkingAccount(true);
    setError(null);
    try {
      const claimed = await publicIntakeApi.claim(
        intakeSession.sessionId,
        intakeSession.sessionToken,
        `/client/agreement?projectId=${encodeURIComponent(selectedProjectId)}`,
      );
      const rest = { ...intakeSession };
      delete rest.sessionToken;
      saveStoredIntakeSession({
        ...rest,
        mode: "authenticated",
        projectId: claimed.projectId,
        updatedAt: new Date().toISOString(),
      });
      await refresh();
    } catch (err) {
      setError(err instanceof ClarivoApiError ? err.message : "Could not link your account to this agreement.");
    } finally {
      setLinkingAccount(false);
    }
  }

  async function handleReturnToDemoDeveloper() {
    if (!selectedProjectId) return;
    setSwitchingDeveloper(true);
    setError(null);
    try {
      await clarivoApi.projects.demoDeveloperSession(selectedProjectId);
      router.push(`/dashboard/brief?projectId=${encodeURIComponent(selectedProjectId)}`);
    } catch (err) {
      setError(err instanceof ClarivoApiError ? err.message : "Could not switch back to demo developer.");
      setSwitchingDeveloper(false);
    }
  }

  const bannerTitle =
    agreement?.status === "APPROVED"
      ? "Agreement Finalized"
      : latestClientDecision?.decision === "APPROVED" && latestDeveloperDecision?.decision !== "APPROVED"
        ? "Awaiting Developer Approval"
        : snapshot
          ? "Awaiting Your Scope Review"
          : "No Shared Snapshot Yet";

  return (
    <ClientShell
      title="Project Agreement"
      subtitle="Align expectations and finalize your project scope."
      projectName={activeProjectName}
      interviewStatus={activeStatus}
      actionCount={actions.length}
      projects={projects}
      selectedProjectId={selectedProjectId}
      onSelectProject={setSelectedProjectId}
      headerRight={
        snapshot ? (
          <button
            type="button"
            onClick={handleDownloadSnapshot}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-[10px] border border-white/90 bg-white/85 px-3 py-1.5 text-[12.5px] font-semibold text-[#334155] shadow-xs transition hover:bg-white"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Download</span>
          </button>
        ) : null
      }
    >
      <div className="mx-auto max-w-6xl space-y-5">
        {loading ? (
          <GlassCard className="h-64 animate-pulse p-6">
            <div className="h-5 w-44 rounded bg-slate-200/75" />
            <div className="mt-4 h-24 w-full rounded-xl bg-slate-200/60" />
          </GlassCard>
        ) : !snapshot ? (
          <div className="space-y-4">
            <ClientStepGuide
              pageTitle="Project Agreement"
              purpose="This is where you and your developer officially review and sign off on the same locked project scope."
              actionRequired="No sign-off action is needed from you yet. While you wait, you can check your Draft Brief or answer any open questions."
              reachesDeveloper="Everything you confirmed in AI Discovery and Next Steps is already visible to your developer to prepare Snapshot v1."
              nextStep="Your developer is reviewing your requirements and readiness checks to publish Snapshot v1. Once shared, you can approve or request changes here."
              nextActor="Your Developer"
              primaryActionHref={`/client/brief${selectedProjectId ? `?projectId=${encodeURIComponent(selectedProjectId)}` : ""}`}
              primaryActionLabel="Review Draft Brief"
            />
            <GlassCard strong className="space-y-5 p-6 sm:p-8">
            <div className="text-center">
              <ShieldCheck className="mx-auto h-9 w-9 text-[#4F46E5]" />
              <h2 className="mt-3 text-[19px] font-bold text-[#0f172a]">No Shared Snapshot Yet</h2>
              <p className="mx-auto mt-1.5 max-w-lg text-[13.5px] leading-relaxed text-[#475569]">
                Your project is currently waiting for your developer to review requirements and share an immutable
                scope snapshot for two-party approval.
              </p>
            </div>

            <div data-tour-target="client-agreement-card" className="grid gap-2.5 sm:grid-cols-5">
              {(() => {
                const discoveryDone = activeStatus === "COMPLETED" || confirmedCount > 0 || Boolean(brief);
                const devReviewDone =
                  Boolean(snapshot) ||
                  (requirements.length > 0 &&
                    requirements.every((r) => r.approvalStatus === "APPROVED" || r.approvalStatus === "REJECTED"));
                const steps = [
                  { label: "1. Discovery complete", done: discoveryDone, current: !discoveryDone },
                  { label: "2. Developer review", done: devReviewDone, current: discoveryDone && !devReviewDone },
                  { label: "3. Developer shares snapshot", done: false, current: devReviewDone },
                  { label: "4. Two-party approval", done: false, current: false },
                  { label: "5. Finalized agreement", done: false, current: false },
                ];
                return steps.map((step) => (
                  <div
                    key={step.label}
                    className={cn(
                      "rounded-xl border p-3 text-left text-[12px]",
                      step.done
                        ? "border-emerald-200 bg-emerald-50/75 text-emerald-900"
                        : step.current
                          ? "border-indigo-200 bg-indigo-50/80 font-semibold text-[#4F46E5]"
                          : "border-white/90 bg-white/70 text-[#64748B]",
                    )}
                  >
                    <p className="font-bold">{step.label}</p>
                    <p className="mt-0.5 text-[11px]">
                      {step.done ? "Completed" : step.current ? "Current stage" : "Upcoming"}
                    </p>
                  </div>
                ));
              })()}
            </div>

            <div className="flex flex-wrap justify-center gap-2.5 pt-1">
              <Link
                href={selectedProjectId ? `/client/brief?projectId=${encodeURIComponent(selectedProjectId)}` : "/client/brief"}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-[12.5px] font-semibold text-[#0F172A] hover:bg-slate-50"
              >
                Review Draft Brief
              </Link>
              <Link
                href={selectedProjectId ? `/client/actions?projectId=${encodeURIComponent(selectedProjectId)}` : "/client/actions"}
                className="rounded-xl bg-[linear-gradient(135deg,#2563EB_0%,#7C3AED_100%)] px-4 py-2 text-[12.5px] font-semibold text-white"
              >
                Check Your Next Steps
              </Link>
            </div>
          </GlassCard>
          </div>
        ) : (
          <>
            {/* Status Hero Banner */}
            <motion.section
              initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35 }}
              className="flex flex-col justify-between gap-4 rounded-[22px] border border-white/95 bg-[linear-gradient(135deg,rgba(245,243,255,0.94)_0%,rgba(238,242,255,0.88)_55%,rgba(221,214,254,0.72)_100%)] p-6 shadow-[0_20px_50px_-20px_rgba(91,33,182,0.22),inset_0_1px_0_rgba(255,255,255,0.95)] sm:flex-row sm:items-center"
            >
              <div className="flex items-start gap-4">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[linear-gradient(135deg,#2563EB_0%,#7C3AED_100%)] text-white shadow-[0_10px_24px_-8px_rgba(124,58,237,0.5)]">
                  <Handshake className="h-6 w-6" />
                </div>
                <div>
                  <h2 className="text-[19px] font-extrabold text-[#0f172a]">{bannerTitle}</h2>
                  <p className="mt-0.5 text-[13px] text-[#475569]">
                    The agreement is finalized once both the client and developer approve the same snapshot version (v
                    {snapshot.version}).
                  </p>
                </div>
              </div>

              <span className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-full border border-amber-200 bg-amber-50 px-3.5 py-1 text-[12px] font-bold text-amber-800 sm:self-center">
                <Clock className="h-3.5 w-3.5" />
                <span>{agreementStatusLabel(agreement?.status)}</span>
              </span>
            </motion.section>

            {/* Lifecycle Stepper */}
            <GlassCard className="p-5">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {["Project Brief", "Scope Review", "Approval", "Agreement"].map((label, idx) => {
                  const done = idx < lifecycleStep;
                  const current = idx === lifecycleStep;
                  return (
                    <div key={label} className="flex items-center gap-2.5">
                      <span
                        className={cn(
                          "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold",
                          done
                            ? "bg-[#7C3AED] text-white"
                            : current
                              ? "bg-[linear-gradient(135deg,#2563EB_0%,#7C3AED_100%)] text-white ring-4 ring-[#7C3AED]/20"
                              : "border border-slate-300 bg-white text-slate-400",
                        )}
                      >
                        {done ? <Check className="h-3.5 w-3.5" /> : idx + 1}
                      </span>
                      <div>
                        <p className="text-[12.5px] font-bold text-[#0f172a]">{label}</p>
                        <p className="text-[11px] text-[#64748b]">
                          {done ? "Completed" : current ? "In Progress" : "Not Started"}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </GlassCard>

            {/* Two-Party Approval Cards */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <GlassCard
                className={cn(
                  "flex items-center justify-between gap-3 p-5",
                  latestClientDecision?.decision === "APPROVED" ? "border-emerald-200 bg-emerald-50/45" : "",
                )}
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#f3efff] text-[#7C3AED]">
                    <User className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-[14.5px] font-bold text-[#0f172a]">Client Approval</h3>
                    <p className="text-[12px] text-[#64748b]">
                      {latestClientDecision
                        ? `${decisionLabel(latestClientDecision.decision)} on ${new Date(latestClientDecision.createdAt).toLocaleString()}`
                        : "Awaiting your review and decision"}
                    </p>
                  </div>
                </div>
                <span
                  className={cn(
                    "rounded-full border px-3 py-1 text-[11.5px] font-bold",
                    latestClientDecision?.decision === "APPROVED"
                      ? "border-emerald-200 bg-emerald-100 text-emerald-800"
                      : latestClientDecision?.decision === "REJECTED"
                        ? "border-rose-200 bg-rose-100 text-rose-800"
                        : "border-amber-200 bg-amber-50 text-amber-800",
                  )}
                >
                  {decisionLabel(latestClientDecision?.decision)}
                </span>
              </GlassCard>

              <GlassCard
                className={cn(
                  "flex items-center justify-between gap-3 p-5",
                  latestDeveloperDecision?.decision === "APPROVED" ? "border-emerald-200 bg-emerald-50/45" : "",
                )}
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-blue-50 text-[#2563EB]">
                    <Code2 className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-[14.5px] font-bold text-[#0f172a]">Developer Approval</h3>
                    <p className="text-[12px] text-[#64748b]">
                      {latestDeveloperDecision
                        ? `${decisionLabel(latestDeveloperDecision.decision)} on ${new Date(latestDeveloperDecision.createdAt).toLocaleString()}`
                        : "Awaiting developer review and approval"}
                    </p>
                  </div>
                </div>
                <span
                  className={cn(
                    "rounded-full border px-3 py-1 text-[11.5px] font-bold",
                    latestDeveloperDecision?.decision === "APPROVED"
                      ? "border-emerald-200 bg-emerald-100 text-emerald-800"
                      : latestDeveloperDecision?.decision === "REJECTED"
                        ? "border-rose-200 bg-rose-100 text-rose-800"
                        : "border-amber-200 bg-amber-50 text-amber-800",
                  )}
                >
                  {decisionLabel(latestDeveloperDecision?.decision)}
                </span>
              </GlassCard>
            </div>

            {/* Agreement Summary + Deliverables (Client-First Simplified View) */}
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <GlassCard className="p-5">
                <div className="flex items-center justify-between">
                  <h3 className="flex items-center gap-2 text-[15px] font-bold text-[#0f172a]">
                    <FileText className="h-4.5 w-4.5 text-[#7C3AED]" />
                    <span>What You Are Agreeing To</span>
                  </h3>
                  <span className="text-[12px] font-semibold text-[#64748b]">Version {snapshot.version}</span>
                </div>
                <dl className="mt-4 space-y-3 text-[13px]">
                  <div className="flex justify-between gap-4 border-b border-white/80 pb-2">
                    <dt className="text-[#64748b]">Project</dt>
                    <dd className="font-semibold text-[#0f172a]">{activeProjectName}</dd>
                  </div>
                  <div className="flex justify-between gap-4 border-b border-white/80 pb-2">
                    <dt className="text-[#64748b]">Confirmed Scope</dt>
                    <dd className="font-semibold text-[#0f172a]">{confirmedCount} confirmed requirements</dd>
                  </div>
                  <div className="flex justify-between gap-4 border-b border-white/80 pb-2">
                    <dt className="text-[#64748b]">Budget &amp; Timeline</dt>
                    <dd className="text-right font-medium text-[#334155]">
                      {brief?.budget || brief?.timeline
                        ? `${brief?.budget ?? "Budget undecided"} · ${brief?.timeline ?? "Timeline undecided"}`
                        : "Not yet specified"}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4 border-b border-white/80 pb-2">
                    <dt className="text-[#64748b]">Deliverables</dt>
                    <dd className="text-right font-medium text-[#334155]">
                      {brief?.deliverables?.length ? brief.deliverables.join(", ") : "Not specified"}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-[#64748b]">Constraints</dt>
                    <dd className="text-right font-medium text-[#334155]">
                      {brief?.nonFunctionalRequirements?.length
                        ? brief.nonFunctionalRequirements.join(", ")
                        : "Not specified"}
                    </dd>
                  </div>
                </dl>
              </GlassCard>

              <div className="space-y-4">
                {blockers.length > 0 ? (
                  <GlassCard className="border-rose-200/80 bg-rose-50/55 p-5">
                    <div className="flex items-center justify-between">
                      <h3 className="flex items-center gap-2 text-[14.5px] font-bold text-rose-900">
                        <AlertTriangle className="h-4.5 w-4.5 text-rose-600" />
                        <span>What Must Be Resolved Before Final Approval</span>
                      </h3>
                      <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-bold text-rose-800">
                        {blockers.length}
                      </span>
                    </div>
                    <ul className="mt-2.5 space-y-1.5 text-[12.5px] text-rose-900">
                      {blockers.map((b) => (
                        <li key={b} className="flex items-start gap-2">
                          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-rose-600" />
                          <span>{humanizeCode(b)}</span>
                        </li>
                      ))}
                    </ul>
                  </GlassCard>
                ) : (
                  <GlassCard className="border-emerald-200/80 bg-emerald-50/55 p-5">
                    <h3 className="flex items-center gap-2 text-[14.5px] font-bold text-emerald-900">
                      <CheckCircle2 className="h-4.5 w-4.5 text-emerald-600" />
                      <span>
                        {agreement?.status === "APPROVED" ? "Agreement Finalized" : "Ready for Approval"}
                      </span>
                    </h3>
                    <p className="mt-1.5 text-[12.5px] text-emerald-800">
                      {agreement?.status === "APPROVED"
                        ? "Both parties have co-signed this exact project snapshot."
                        : "All readiness checks passed. Review the scope and submit your decision below."}
                    </p>
                  </GlassCard>
                )}

                <GlassCard className="p-4">
                  <details>
                    <summary className="flex cursor-pointer items-center justify-between text-[13px] font-bold text-[#0f172a]">
                      <span className="flex items-center gap-2">
                        <ListChecks className="h-4 w-4 text-[#7C3AED]" />
                        <span>Technical Verification &amp; Readiness Details</span>
                      </span>
                      <span className="text-[11.5px] font-semibold text-[#64748b]">
                        {passedChecks} of {checklist.length} passed
                      </span>
                    </summary>
                    <ul className="mt-3 space-y-2 border-t border-slate-200/70 pt-3 text-[12.5px]">
                      {checklist.map((item) => (
                        <li key={item.label} className="flex items-center gap-2.5">
                          <span
                            className={cn(
                              "flex h-4 w-4 items-center justify-center rounded-full",
                              item.passed ? "bg-emerald-500 text-white" : "border border-slate-300 bg-white",
                            )}
                          >
                            {item.passed ? <Check className="h-2.5 w-2.5" /> : null}
                          </span>
                          <span className={item.passed ? "text-[#0f172a]" : "text-[#64748b]"}>{item.label}</span>
                        </li>
                      ))}
                    </ul>
                    <p className="mt-3 font-mono text-[11px] break-all text-[#64748b]">
                      Snapshot v{snapshot.version} · SHA-256: {snapshot.contentHash}
                    </p>
                  </details>
                </GlassCard>
              </div>
            </div>

            {/* Snapshot Action Bar */}
            <GlassCard strong className="p-6">
              <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#f3efff] text-[#7C3AED]">
                    <Layers className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-[14.5px] font-bold text-[#0f172a]">
                      {agreement?.status === "APPROVED"
                        ? `Final Approved Project Plan (v${snapshot.version})`
                        : `Shared Project Plan (v${snapshot.version})`}
                    </h3>
                    <p className="text-[12px] text-[#475569]">
                      {agreement?.status === "APPROVED"
                        ? "Both parties approved this exact plan. Download the finalized PDF below."
                        : "Both you and your developer must approve this exact plan version before it becomes finalized."}
                    </p>
                    <details className="mt-1 text-[11.5px] text-[#64748b]">
                      <summary className="cursor-pointer font-semibold text-[#5b3fd6] hover:underline">
                        Technical Verification Details
                      </summary>
                      <p className="mt-1 font-mono break-all">
                        Snapshot v{snapshot.version} · SHA-256: {snapshot.contentHash}
                      </p>
                    </details>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    disabled={downloadingPdf}
                    onClick={() => void handleDownloadBriefPdf()}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-[10px] border border-indigo-200 bg-white px-3.5 py-2 text-[12.5px] font-semibold text-[#1e293b] hover:bg-indigo-50 disabled:opacity-50"
                  >
                    {downloadingPdf ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
                    <span>
                      {agreement?.status === "APPROVED"
                        ? "Download Final Approved Agreement (PDF)"
                        : "Download Shared Review Copy (PDF)"}
                    </span>
                  </button>
                  {isDemoClient && selectedProjectId ? (
                    <button
                      type="button"
                      disabled={switchingDeveloper}
                      onClick={() => void handleReturnToDemoDeveloper()}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-[10px] border border-indigo-200 bg-white px-3.5 py-2 text-[12.5px] font-semibold text-[#5b21b6] hover:bg-indigo-50 disabled:opacity-50"
                    >
                      {switchingDeveloper ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                      <span>Switch to Demo Developer</span>
                    </button>
                  ) : null}
                  <button
                    type="button"
                    disabled={submitting || !user || Boolean(agreement && agreement.clientUserId !== user.id)}
                    title={
                      !user
                        ? "Link or sign in with a registered client account to request changes."
                        : agreement && agreement.clientUserId !== user.id
                          ? "Only the linked registered client account can submit agreement decisions."
                          : undefined
                    }
                    onClick={() => void handleDecision("REJECTED")}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-[10px] border border-rose-200 bg-white px-4 py-2 text-[13px] font-semibold text-rose-700 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <XCircle className="h-4 w-4" />
                    <span>Request Changes</span>
                  </button>
                  <GradientButton
                    disabled={
                      submitting ||
                      !user ||
                      Boolean(agreement && agreement.clientUserId !== user.id) ||
                      agreement?.status === "APPROVED" ||
                      Boolean(agreement?.decisions?.some((d) => d.party === "CLIENT" && d.decision === "APPROVED")) ||
                      clientView?.readinessSummary?.status === "BLOCKED"
                    }
                    title={
                      agreement?.status === "APPROVED" ||
                      Boolean(agreement?.decisions?.some((d) => d.party === "CLIENT" && d.decision === "APPROVED"))
                        ? "You have already approved this agreement."
                        : !user
                          ? "Link or sign in with a registered client account to approve."
                          : agreement && agreement.clientUserId !== user.id
                            ? "Only the linked registered client account can approve."
                            : clientView?.readinessSummary?.status === "BLOCKED"
                              ? "Approve Agreement is disabled until readiness blockers are resolved."
                              : undefined
                    }
                    onClick={() => void handleDecision("APPROVED")}
                  >
                    {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                    <span>
                      {agreement?.status === "APPROVED" ||
                      Boolean(agreement?.decisions?.some((d) => d.party === "CLIENT" && d.decision === "APPROVED"))
                        ? "Approved"
                        : "Approve Agreement"}
                    </span>
                  </GradientButton>
                </div>
              </div>

              {!user ? (
                <div className="mt-3 flex flex-col justify-between gap-3 rounded-[10px] border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[12.5px] text-amber-900 sm:flex-row sm:items-center">
                  <span>
                    Official agreement sign-off requires a registered, linked client account and is unavailable in guest
                    mode. Link a client account to approve Snapshot v{snapshot.version} while preserving your discovery
                    progress.
                  </span>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    <Link
                      href={`/login?next=${encodeURIComponent(`/client/agreement${selectedProjectId ? `?projectId=${selectedProjectId}` : ""}`)}&claimIntake=1`}
                      onClick={() =>
                        savePendingClientAuthContext({
                          next: `/client/agreement${selectedProjectId ? `?projectId=${selectedProjectId}` : ""}`,
                          ...(intakeSession?.sessionId ? { sessionId: intakeSession.sessionId } : {}),
                          ...(intakeSession?.sessionToken ? { sessionToken: intakeSession.sessionToken } : {}),
                          ...(selectedProjectId ?? intakeSession?.projectId
                            ? { projectId: (selectedProjectId ?? intakeSession?.projectId)! }
                            : {}),
                        })
                      }
                      className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-[12px] font-semibold text-[#0f172a] hover:bg-amber-100/50"
                    >
                      Sign In to Link
                    </Link>
                    <Link
                      href={`/signup?next=${encodeURIComponent(`/client/agreement${selectedProjectId ? `?projectId=${selectedProjectId}` : ""}`)}&claimIntake=1`}
                      onClick={() =>
                        savePendingClientAuthContext({
                          next: `/client/agreement${selectedProjectId ? `?projectId=${selectedProjectId}` : ""}`,
                          ...(intakeSession?.sessionId ? { sessionId: intakeSession.sessionId } : {}),
                          ...(intakeSession?.sessionToken ? { sessionToken: intakeSession.sessionToken } : {}),
                          ...(selectedProjectId ?? intakeSession?.projectId
                            ? { projectId: (selectedProjectId ?? intakeSession?.projectId)! }
                            : {}),
                        })
                      }
                      className="rounded-lg bg-[#7C3AED] px-3 py-1.5 text-[12px] font-semibold text-white hover:brightness-105"
                    >
                      Create Account & Link
                    </Link>
                  </div>
                </div>
              ) : agreement && agreement.clientUserId !== user.id ? (
                <div className="mt-3 flex flex-col justify-between gap-3 rounded-[10px] border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[12.5px] text-amber-900 sm:flex-row sm:items-center">
                  <span>
                    {agreement.clientUserId
                      ? "This agreement is linked to a different registered client account."
                      : "Your account is signed in, but not yet linked as the registered client participant on this agreement."}
                  </span>
                  {!agreement.clientUserId && intakeSession?.sessionId && intakeSession?.sessionToken ? (
                    <button
                      type="button"
                      disabled={linkingAccount}
                      onClick={() => void handleLinkAccount()}
                      className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg bg-[#7C3AED] px-3 py-1.5 text-[12px] font-semibold text-white hover:brightness-105 disabled:opacity-50"
                    >
                      {linkingAccount ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                      <span>Link My Account to Agreement</span>
                    </button>
                  ) : null}
                </div>
              ) : null}

              {clientView?.readinessSummary && clientView.readinessSummary.blockingCount > 0 ? (
                <div className="mt-3 rounded-[10px] border border-rose-200 bg-rose-50/80 px-3.5 py-2.5 text-[12.5px] text-rose-900">
                  <p className="font-bold">
                    Approve Agreement is disabled ({clientView.readinessSummary.blockingCount} readiness blocker
                    {clientView.readinessSummary.blockingCount === 1 ? "" : "s"} remaining):
                  </p>
                  {clientView.readinessSummary.blockingChecks?.length ? (
                    <ul className="mt-1 space-y-1 text-[12px] text-rose-800">
                      {clientView.readinessSummary.blockingChecks.map((check) => (
                        <li key={check.code}>• {check.details}</li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              ) : null}

              {error ? (
                <div className="mt-3 rounded-[10px] border border-rose-200 bg-rose-50 px-3.5 py-2 text-[12.5px] text-rose-900">
                  {error}
                </div>
              ) : null}

              <div className="mt-4 rounded-xl border border-slate-200/80 bg-white/75 p-3.5 text-[12px] leading-relaxed text-[#475569]">
                <p className="font-bold text-[#0f172a]">How this agreement works</p>
                <ul className="mt-1.5 space-y-1">
                  <li>• <strong>What you are approving:</strong> The fixed v{snapshot.version} project requirements, scope, budget, and timeline shown above.</li>
                  <li>• <strong>After both parties approve:</strong> The plan becomes finalized and you can download the official signed-off Project Brief PDF.</li>
                  <li>• <strong>If scope changes later:</strong> Any new scope revision invalidates prior approvals and requires a fresh snapshot review by both parties.</li>
                </ul>
              </div>

              <div className="mt-4">
                <label htmlFor="agreement-notes" className="block text-[12px] font-semibold text-[#475569]">
                  Optional comment or change request note
                </label>
                <textarea
                  id="agreement-notes"
                  rows={2}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Add approval notes or requested scope adjustments..."
                  className="mt-1.5 w-full rounded-[12px] border border-white/90 bg-white/85 px-3.5 py-2 text-[13px] text-[#0f172a] focus:border-[#7C3AED] focus:outline-none"
                />
              </div>
            </GlassCard>
          </>
        )}
      </div>
    </ClientShell>
  );
}
