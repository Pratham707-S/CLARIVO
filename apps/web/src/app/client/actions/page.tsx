"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BellDot,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  HelpCircle,
  Loader2,
  Send,
  Sparkles,
} from "lucide-react";
import { ClientShell } from "@/components/client/ClientShell";
import { ClientStepGuide } from "@/components/client/ClientStepGuide";
import { GlassCard, GradientButton } from "@/components/dashboard/glass-primitives";
import { useClientPortalData } from "@/hooks/use-client-portal";
import { computeClientOpenCounts } from "@/lib/client/clarification-counts";
import { clientAuthenticatedApi } from "@/lib/api/client-portal";
import { publicIntakeApi } from "@/lib/api/intake-endpoints";
import { ClarivoApiError } from "@/lib/api/errors";
import { createIdempotencyKey } from "@/lib/client/intake-session-store";

type ActionFilter = "ALL" | "QUESTIONS" | "SUGGESTIONS" | "DEFERRED" | "AGREEMENT";

export default function ClientActionsPage() {
  const { loading, projects, selectedProjectId, setSelectedProjectId, clientView, actions, intakeSession, refresh } =
    useClientPortalData();

  const [filter, setFilter] = useState<ActionFilter>("ALL");
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const pageSize = 6;

  const activeProjectName = clientView?.project?.name ?? intakeSession?.projectName ?? "Your Project";
  const activeStatus = clientView?.session?.status ?? intakeSession?.session?.status ?? null;
  const requirements = useMemo(
    () => clientView?.requirements ?? intakeSession?.requirements ?? [],
    [clientView?.requirements, intakeSession?.requirements],
  );
  const {
    openBusinessQuestions: businessQuestions,
    deferredQuestions,
    reviewActions,
    totalNextStepsCount: totalPendingCount,
  } = useMemo(() => computeClientOpenCounts(clientView, actions, selectedProjectId), [actions, clientView, selectedProjectId]);
  const optionalSuggestions = useMemo(
    () => requirements.filter((r) => r.classification === "SUGGESTED"),
    [requirements],
  );
  const qs = selectedProjectId ? `?projectId=${encodeURIComponent(selectedProjectId)}` : "";

  async function handleAnswerClarification(clarificationId: string) {
    if (!selectedProjectId) return;
    const answer = (answers[clarificationId] ?? "").trim();
    if (!answer) return;

    setSubmittingId(clarificationId);
    setError(null);
    setSuccessMessage(null);
    try {
      if (intakeSession?.mode === "public" && intakeSession.sessionToken) {
        await publicIntakeApi.answerClarification(
          intakeSession.sessionId,
          intakeSession.sessionToken,
          clarificationId,
          answer,
        );
      } else {
        await clientAuthenticatedApi.answerClarification(selectedProjectId, clarificationId, {
          status: "RESOLVED",
          answer,
        });
      }
      setAnswers((prev) => ({ ...prev, [clarificationId]: "" }));
      await refresh();
      setSuccessMessage("Your answer was saved and synced with your developer.");
    } catch (err) {
      setError(err instanceof ClarivoApiError ? err.message : "Could not submit your answer.");
    } finally {
      setSubmittingId(null);
    }
  }

  async function handleAnswerSkippedQuestion(action: (typeof actions)[number]) {
    if (!selectedProjectId || !action.questionId || !action.sessionId || !action.expectedStateVersion) return;
    const answer = (answers[action.id] ?? "").trim();
    if (!answer) return;
    setSubmittingId(action.id);
    setError(null);
    setSuccessMessage(null);
    try {
      if (intakeSession?.mode === "public" && intakeSession.sessionToken) {
        await publicIntakeApi.message(
          intakeSession.sessionId,
          intakeSession.sessionToken,
          {
            content: answer,
            expectedStateVersion: action.expectedStateVersion,
            questionId: action.questionId,
          },
          createIdempotencyKey("revisit-public-question"),
        );
      } else {
        await clientAuthenticatedApi.submitInterviewResponse(
          selectedProjectId,
          action.sessionId,
          {
            content: answer,
            expectedStateVersion: action.expectedStateVersion,
            questionId: action.questionId,
          },
          createIdempotencyKey("revisit-question"),
        );
      }
      setAnswers((prev) => ({ ...prev, [action.id]: "" }));
      await refresh();
      setSuccessMessage("Deferred question answered and saved.");
    } catch (err) {
      setError(err instanceof ClarivoApiError ? err.message : "Could not save that answer.");
    } finally {
      setSubmittingId(null);
    }
  }

  const showQuestions = filter === "ALL" || filter === "QUESTIONS";
  const showDeferred = filter === "ALL" || filter === "DEFERRED";
  const showAgreement = filter === "ALL" || filter === "AGREEMENT";
  const showSuggestions = filter === "SUGGESTIONS";

  const paginatedQuestions = businessQuestions.slice((page - 1) * pageSize, page * pageSize);
  const totalQuestionPages = Math.max(1, Math.ceil(businessQuestions.length / pageSize));

  return (
    <ClientShell
      title="Your Next Steps"
      subtitle="Clear business questions, deferred items, and approvals waiting for your input"
      projectName={activeProjectName}
      interviewStatus={activeStatus}
      actionCount={totalPendingCount}
      projects={projects}
      selectedProjectId={selectedProjectId}
      onSelectProject={setSelectedProjectId}
    >
      <div className="space-y-4">
        <ClientStepGuide
          pageTitle="Your Next Steps"
          purpose="Collects every open business question, skipped interview prompt, and pending review action in one place."
          actionRequired={
            totalPendingCount > 0
              ? `Answer the ${totalPendingCount} open item(s) below using plain language.`
              : "You have no open questions right now."
          }
          reachesDeveloper="Every answer is saved with evidence, updates related requirements automatically, and notifies your developer."
          nextStep={
            totalPendingCount > 0
              ? "Once you submit your answers, CLARIVO reconciles open blockers so your developer can share the agreement."
              : "Your developer can now finalize the brief and share an official snapshot for your approval."
          }
          nextActor={totalPendingCount > 0 ? "You (Client)" : "Your Developer"}
          primaryActionHref={`/client/brief${qs}`}
          primaryActionLabel="Open Project Brief"
        />
        {/* Category Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/95 bg-white/75 p-2.5 shadow-2xs">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ["ALL", `All Open (${totalPendingCount})`],
                ["QUESTIONS", `Business Questions (${businessQuestions.length})`],
                ["DEFERRED", `Deferred (${deferredQuestions.length})`],
                ["SUGGESTIONS", `Optional Suggestions (${optionalSuggestions.length})`],
                ["AGREEMENT", `Review & Agreement (${reviewActions.length})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setFilter(key);
                  setPage(1);
                }}
                className={`cursor-pointer rounded-xl px-3 py-1.5 text-[12px] font-semibold transition ${
                  filter === key
                    ? "bg-[linear-gradient(135deg,#2563EB_0%,#7047EB_100%)] text-white shadow-2xs"
                    : "text-[#64748B] hover:bg-white hover:text-[#0F172A]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <span className="px-2 text-[11.5px] font-semibold text-[#64748B]">
            Technical decisions are reviewed by your developer
          </span>
        </div>

        {error ? (
          <div className="rounded-[12px] border border-rose-200 bg-rose-50 px-4 py-3 text-[13px] text-rose-900">
            {error}
          </div>
        ) : null}
        {successMessage ? (
          <div className="rounded-[12px] border border-emerald-200 bg-emerald-50 px-4 py-3 text-[13px] font-semibold text-emerald-900">
            {successMessage}
          </div>
        ) : null}

        {loading ? (
          <GlassCard className="p-8 text-center">
            <Loader2 className="mx-auto h-6 w-6 animate-spin text-[#4F46E5]" />
          </GlassCard>
        ) : totalPendingCount === 0 && !showSuggestions ? (
          <GlassCard strong className="p-8 text-center">
            <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-600" />
            <h2 data-tour-target="client-actions-empty" className="mt-3 text-[18px] font-bold text-[#0f172a]">
              Nothing needed from you right now
            </h2>
            <p className="mt-1.5 text-[13.5px] text-[#475569]">
              All business questions are answered. Your developer can review the plan and share the final agreement.
            </p>
            <Link href={`/client/interview${qs}`} className="mt-4 inline-block">
              <GradientButton>
                <span>Open AI Discovery</span>
                <ArrowRight className="h-4 w-4" />
              </GradientButton>
            </Link>
          </GlassCard>
        ) : (
          <div data-tour-target="client-actions-list" className="space-y-4">
            {/* Business Questions */}
            {showQuestions && businessQuestions.length > 0 ? (
              <div className="space-y-3">
                {paginatedQuestions.map((item) => {
                  const linkedReq = item.requirementId
                    ? requirements.find((r) => r.id === item.requirementId) ?? null
                    : null;
                  const evidenceQuote = linkedReq?.evidence?.[0]?.quotation;
                  return (
                    <GlassCard key={item.id} strong className="p-4 sm:p-5">
                      <div className="flex items-start gap-3">
                        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                          <HelpCircle className="h-4 w-4" />
                        </div>
                        <div className="min-w-0 flex-1 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[11px] font-bold tracking-wide text-amber-800 uppercase">
                              Business Decision Needed
                            </span>
                            <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10.5px] font-semibold text-amber-800">
                              {item.priority} priority
                            </span>
                          </div>
                          <p className="text-[14.5px] font-semibold text-[#0f172a]">{item.question}</p>
                          {linkedReq || evidenceQuote ? (
                            <p className="rounded-lg border border-slate-100 bg-white/75 px-3 py-2 text-[12px] text-[#475569]">
                              <strong>Why this matters:</strong>{" "}
                              {evidenceQuote ? `Related to "${evidenceQuote}"` : linkedReq?.description}
                            </p>
                          ) : null}
                          <div className="space-y-2">
                            <textarea
                              rows={2}
                              value={answers[item.id] ?? ""}
                              onChange={(e) => setAnswers((prev) => ({ ...prev, [item.id]: e.target.value }))}
                              placeholder="Type your decision or preference..."
                              className="w-full rounded-[10px] border border-slate-200/80 bg-white/95 px-3.5 py-2 text-[13px] text-[#0f172a] focus:border-[#4F46E5] focus:outline-none"
                            />
                            <div className="flex justify-end">
                              <GradientButton
                                size="sm"
                                data-tour-target="client-actions-save"
                                disabled={submittingId === item.id || !(answers[item.id] ?? "").trim()}
                                onClick={() => void handleAnswerClarification(item.id)}
                              >
                                {submittingId === item.id ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Send className="h-3.5 w-3.5" />
                                )}
                                <span>Save answer</span>
                              </GradientButton>
                            </div>
                          </div>
                        </div>
                      </div>
                    </GlassCard>
                  );
                })}

                {businessQuestions.length > pageSize ? (
                  <div className="flex items-center justify-between px-1 text-[12px] text-[#64748B]">
                    <span>
                      Page {page} of {totalQuestionPages} ({businessQuestions.length} questions)
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={page <= 1}
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                        className="rounded-lg border border-white bg-white px-2 py-1 disabled:opacity-40"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        disabled={page >= totalQuestionPages}
                        onClick={() => setPage((p) => Math.min(totalQuestionPages, p + 1))}
                        className="rounded-lg border border-white bg-white px-2 py-1 disabled:opacity-40"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}

            {/* Deferred Questions */}
            {showDeferred && deferredQuestions.length > 0 ? (
              <div className="space-y-2.5">
                {deferredQuestions.map((action) => (
                  <GlassCard key={action.id} className="p-4 sm:p-5">
                    <div className="space-y-3">
                      <div>
                        <span className="text-[11px] font-bold tracking-wide text-[#4F46E5] uppercase">
                          Deferred Question
                        </span>
                        <p className="mt-0.5 text-[14px] font-semibold text-[#0f172a]">{action.description}</p>
                      </div>
                      <textarea
                        rows={2}
                        value={answers[action.id] ?? ""}
                        onChange={(e) => setAnswers((prev) => ({ ...prev, [action.id]: e.target.value }))}
                        placeholder="Add your answer whenever ready..."
                        className="w-full rounded-[10px] border border-slate-200/80 bg-white/95 px-3.5 py-2 text-[13px] text-[#0f172a] focus:border-[#4F46E5] focus:outline-none"
                      />
                      <div className="flex justify-end">
                        <GradientButton
                          size="sm"
                          disabled={submittingId === action.id || !(answers[action.id] ?? "").trim()}
                          onClick={() => void handleAnswerSkippedQuestion(action)}
                        >
                          {submittingId === action.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Send className="h-3.5 w-3.5" />
                          )}
                          <span>Save answer</span>
                        </GradientButton>
                      </div>
                    </div>
                  </GlassCard>
                ))}
              </div>
            ) : null}

            {/* Review & Agreement Actions */}
            {showAgreement && reviewActions.length > 0 ? (
              <div className="space-y-2.5">
                {reviewActions.map((action) => (
                  <GlassCard
                    key={action.id}
                    className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center"
                  >
                    <div className="flex items-start gap-3">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-[#4F46E5]">
                        <BellDot className="h-4 w-4" />
                      </div>
                      <div>
                        <span className="text-[11px] font-bold tracking-wide text-[#4F46E5] uppercase">
                          {action.type === "REVIEW_AGREEMENT" ? "Project Plan Review" : "Discovery Step"}
                        </span>
                        <p className="mt-0.5 text-[14px] font-semibold text-[#0f172a]">{action.description}</p>
                      </div>
                    </div>
                    <Link
                      href={
                        action.type === "REVIEW_AGREEMENT"
                          ? `/client/agreement${qs}`
                          : `/client/interview${qs}`
                      }
                      className="shrink-0"
                    >
                      <GradientButton size="sm">
                        <span>{action.type === "REVIEW_AGREEMENT" ? "Open Agreement" : "Continue Discovery"}</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </GradientButton>
                    </Link>
                  </GlassCard>
                ))}
              </div>
            ) : null}

            {/* Optional Suggestions */}
            {showSuggestions ? (
              <GlassCard className="p-5">
                <h2 className="flex items-center gap-2 text-[15px] font-bold text-[#0F172A]">
                  <Sparkles className="h-4 w-4 text-[#4F46E5]" /> Optional AI Suggestions ({optionalSuggestions.length})
                </h2>
                {optionalSuggestions.length === 0 ? (
                  <p className="mt-2 text-[13px] text-[#64748B]">No optional suggestions right now.</p>
                ) : (
                  <div className="mt-3 space-y-2">
                    {optionalSuggestions.map((req) => (
                      <div
                        key={req.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white bg-white/85 p-3 text-[13px]"
                      >
                        <span className="text-[#0F172A]">{req.description}</span>
                        <Link
                          href={`/client/requirements${qs}`}
                          className="text-[12px] font-semibold text-[#4F46E5] hover:underline"
                        >
                          Review in Requirements →
                        </Link>
                      </div>
                    ))}
                  </div>
                )}
              </GlassCard>
            ) : null}

            {/* Resolved Clarification History (UX-13) */}
            {(clientView?.clarificationHistory?.filter((h) => h.status === "RESOLVED").length ?? 0) > 0 ? (
              <GlassCard className="p-5">
                <h2 className="flex items-center gap-2 text-[15px] font-bold text-[#0F172A]">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  <span>
                    Resolved Clarification Answers (
                    {clientView!.clarificationHistory!.filter((h) => h.status === "RESOLVED").length})
                  </span>
                </h2>
                <div className="mt-3 space-y-2.5">
                  {clientView!
                    .clarificationHistory!.filter((h) => h.status === "RESOLVED")
                    .map((entry) => (
                      <div
                        key={entry.id}
                        className="rounded-xl border border-emerald-200/80 bg-emerald-50/45 p-3.5 text-[12.5px]"
                      >
                        <p className="font-semibold text-[#0F172A]">{entry.question}</p>
                        {entry.answer ? (
                          <p className="mt-1 text-[#1E293B]">
                            <strong>Your answer:</strong> {entry.answer}
                          </p>
                        ) : null}
                        <p className="mt-1.5 text-[11px] text-[#64748B]">
                          {entry.evidence
                            ? `Source: ${entry.evidence.channel.toLowerCase().includes("telegram") ? "Telegram" : "Website"} · `
                            : ""}
                          {entry.resolvedAt
                            ? `Resolved ${new Date(entry.resolvedAt).toLocaleString()}`
                            : `Recorded ${new Date(entry.createdAt).toLocaleString()}`}
                        </p>
                      </div>
                    ))}
                </div>
              </GlassCard>
            ) : null}
          </div>
        )}
      </div>
    </ClientShell>
  );
}
