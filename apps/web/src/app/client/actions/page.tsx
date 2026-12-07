"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, BellDot, CheckCircle2, HelpCircle, Loader2, Send } from "lucide-react";
import { ClientShell } from "@/components/client/ClientShell";
import { GlassCard, GradientButton } from "@/components/dashboard/glass-primitives";
import { useClientPortalData } from "@/hooks/use-client-portal";
import { clientAuthenticatedApi } from "@/lib/api/client-portal";
import { publicIntakeApi } from "@/lib/api/intake-endpoints";
import { ClarivoApiError } from "@/lib/api/errors";
import { createIdempotencyKey } from "@/lib/client/intake-session-store";

export default function ClientActionsPage() {
  const { loading, projects, selectedProjectId, setSelectedProjectId, clientView, actions, intakeSession, refresh } =
    useClientPortalData();

  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const activeProjectName = clientView?.project?.name ?? intakeSession?.projectName ?? "Your Project";
  const activeStatus = clientView?.session?.status ?? intakeSession?.session?.status ?? null;
  const clarifications = clientView?.clarifications ?? [];
  const clarificationIds = new Set(clarifications.map((item) => item.id));
  const pendingClarifications = [
    ...clarifications,
    ...actions
      .filter((action) => action.type === "ANSWER_CLARIFICATION" && !clarificationIds.has(action.sourceId))
      .map((action) => ({
        id: action.sourceId,
        projectId: selectedProjectId ?? "",
        requirementId: null,
        question: action.description,
        priority: "MEDIUM" as const,
        status: "OPEN" as const,
        answer: null,
        createdAt: new Date(0).toISOString(),
      })),
  ];
  const nonClarificationActions = actions.filter((action) => action.type !== "ANSWER_CLARIFICATION");

  function actionLabel(type: string): string {
    if (type === "CONTINUE_INTERVIEW") return "Continue your project conversation";
    if (type === "REVISIT_SKIPPED_QUESTION") return "Revisit an unanswered question";
    if (type === "REVIEW_AGREEMENT") return "Review the project plan";
    return "Next step";
  }

  async function handleAnswerClarification(clarificationId: string) {
    if (!selectedProjectId) return;
    const answer = (answers[clarificationId] ?? "").trim();
    if (!answer) return;

    setSubmittingId(clarificationId);
    setError(null);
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
    } catch (err) {
      setError(err instanceof ClarivoApiError ? err.message : "Could not save that answer.");
    } finally {
      setSubmittingId(null);
    }
  }

  return (
    <ClientShell
      title="Action Required"
      subtitle="Pending decisions, clarifications, and approvals waiting for your input"
      projectName={activeProjectName}
      interviewStatus={activeStatus}
      actionCount={actions.length}
      projects={projects}
      selectedProjectId={selectedProjectId}
      onSelectProject={setSelectedProjectId}
    >
      <div className="mx-auto max-w-4xl space-y-5">
        <GlassCard className="border-[#ddd6fe] bg-[#f5f3ff]/70 p-4">
          <p className="text-[13px] leading-relaxed text-[#334155]">
            These are the choices that still need your input. Answer one at a time; CLARIVO will keep the item open
            until your answer is saved.
          </p>
        </GlassCard>
        {error ? (
          <div className="rounded-[12px] border border-rose-200 bg-rose-50 px-4 py-3 text-[13px] text-rose-900">
            {error}
          </div>
        ) : null}

        {loading ? (
          <GlassCard className="p-8 text-center">
            <Loader2 className="mx-auto h-6 w-6 animate-spin text-[#7047EB]" />
          </GlassCard>
        ) : pendingClarifications.length === 0 && nonClarificationActions.length === 0 ? (
          <GlassCard strong className="p-8 text-center">
            <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-600" />
            <h2 className="mt-3 text-[18px] font-bold text-[#0f172a]">Nothing needed from you right now</h2>
            <p className="mt-1.5 text-[13.5px] text-[#475569]">
              Your project can keep moving. We&apos;ll show a clear question here if your developer or CLARIVO needs a
              decision.
            </p>
            <Link href="/client/interview" className="mt-4 inline-block">
              <GradientButton>
                <span>Open AI Discovery</span>
                <ArrowRight className="h-4 w-4" />
              </GradientButton>
            </Link>
          </GlassCard>
        ) : (
          <>
            {pendingClarifications.map((item) => (
              <GlassCard key={item.id} strong className="p-5">
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                    <HelpCircle className="h-4.5 w-4.5" />
                  </div>
                  <div className="flex-1 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold tracking-wide text-amber-800 uppercase">
                        Question for you
                      </span>
                      <span className="text-[11px] text-[#64748b]">Still open</span>
                    </div>
                    <p className="text-[14.5px] font-semibold text-[#0f172a]">{item.question}</p>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <input
                        type="text"
                        value={answers[item.id] ?? ""}
                        onChange={(e) => setAnswers((prev) => ({ ...prev, [item.id]: e.target.value }))}
                        placeholder="Tell us what you prefer..."
                        className="flex-1 rounded-[10px] border border-white/90 bg-white/90 px-3.5 py-2 text-[13px] text-[#0f172a] focus:border-[#7047EB] focus:outline-none"
                      />
                      <GradientButton
                        size="sm"
                        disabled={submittingId === item.id || !(answers[item.id] ?? "").trim()}
                        onClick={() => void handleAnswerClarification(item.id)}
                      >
                        {submittingId === item.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Send className="h-3.5 w-3.5" />
                        )}
                        <span>Save my answer</span>
                      </GradientButton>
                    </div>
                  </div>
                </div>
              </GlassCard>
            ))}

            {nonClarificationActions.map((action) => (
              <GlassCard
                key={action.id}
                className="flex flex-col justify-between gap-3 p-5 sm:flex-row sm:items-center"
              >
                <div className="flex items-start gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#f5f3ff] text-[#5b3fd6]">
                    <BellDot className="h-4.5 w-4.5" />
                  </div>
                  <div>
                    <span className="text-[11px] font-bold tracking-wide text-[#5b3fd6] uppercase">
                      {actionLabel(action.type)}
                    </span>
                    <p className="mt-0.5 text-[14px] font-semibold text-[#0f172a]">{action.description}</p>
                  </div>
                </div>
                {action.type === "REVISIT_SKIPPED_QUESTION" ? (
                  <div className="flex w-full flex-col gap-2 sm:w-auto sm:min-w-[300px]">
                    <input
                      type="text"
                      value={answers[action.id] ?? ""}
                      onChange={(e) => setAnswers((prev) => ({ ...prev, [action.id]: e.target.value }))}
                      placeholder="Answer this open question..."
                      className="rounded-[10px] border border-white/90 bg-white/90 px-3.5 py-2 text-[13px] text-[#0f172a] focus:border-[#7047EB] focus:outline-none"
                    />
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
                      <span>Save my answer</span>
                    </GradientButton>
                  </div>
                ) : (
                  <Link
                    href={
                      action.type === "REVIEW_AGREEMENT"
                        ? `/client/agreement?projectId=${encodeURIComponent(selectedProjectId ?? "")}`
                        : `/client/interview?projectId=${encodeURIComponent(selectedProjectId ?? "")}`
                    }
                    className="shrink-0"
                  >
                    <GradientButton size="sm">
                      <span>Take Action</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </GradientButton>
                  </Link>
                )}
              </GlassCard>
            ))}
          </>
        )}
      </div>
    </ClientShell>
  );
}
