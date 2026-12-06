"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, History, Loader2, MessageSquare, Quote, Sparkles, X, XCircle } from "lucide-react";
import {
  clarivoApi,
  type ProjectClarificationItem,
  type ProjectRequirementItem,
  type ProjectSourceMessage,
} from "@/lib/api/endpoints";

interface RequirementDetailsDrawerProps {
  projectId: string;
  requirement: ProjectRequirementItem | null;
  clarifications: ProjectClarificationItem[];
  onClose: () => void;
  onUpdated: () => Promise<void>;
}

export function RequirementDetailsDrawer({
  projectId,
  requirement,
  clarifications,
  onClose,
  onUpdated,
}: RequirementDetailsDrawerProps) {
  const [versions, setVersions] = useState<
    Array<{ id: string; version: number; description: string; createdAt: string }>
  >([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [reviewing, setReviewing] = useState<"APPROVE" | "REJECT" | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    if (!requirement) {
      setVersions([]);
      return;
    }

    const reqId = requirement.id;
    const controller = new AbortController();
    setLoadingHistory(true);
    setActionError(null);

    async function load() {
      try {
        const res = await clarivoApi.projects.requirementHistory(projectId, reqId, controller.signal);
        setVersions(res.versions);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setVersions([]);
      } finally {
        setLoadingHistory(false);
      }
    }

    void load();
    return () => controller.abort();
  }, [projectId, requirement]);

  if (!requirement) return null;

  const currentRequirement = requirement;
  const relatedQuestions = clarifications.filter((q) => q.requirementId === currentRequirement.id);

  async function handleReview(decision: "APPROVE" | "REJECT") {
    setReviewing(decision);
    setActionError(null);
    const idempotencyKey = `rev-${decision.toLowerCase()}-${currentRequirement.id}-${currentRequirement.version}-${Date.now()}`;
    try {
      if (decision === "APPROVE") {
        await clarivoApi.projects.approveRequirement(
          projectId,
          currentRequirement.id,
          currentRequirement.version,
          idempotencyKey,
        );
      } else {
        await clarivoApi.projects.rejectRequirement(
          projectId,
          currentRequirement.id,
          currentRequirement.version,
          idempotencyKey,
        );
      }
      await onUpdated();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Could not record requirement review.");
    } finally {
      setReviewing(null);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Requirement Details"
    >
      <div aria-hidden="true" onClick={onClose} className="fixed inset-0 bg-[#10152E]/25 backdrop-blur-xs" />

      <div className="relative z-10 flex h-full w-full max-w-lg flex-col border-l border-white/90 bg-[linear-gradient(160deg,rgba(248,250,255,0.96)_0%,rgba(238,242,255,0.92)_100%)] p-6 shadow-2xl backdrop-blur-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-200/70 pb-4">
          <div>
            <span className="rounded-full bg-[#EEF2FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#2563EB]">
              {requirement.classification === "SUGGESTED" ? "AI Suggested" : requirement.classification} ·{" "}
              {requirement.category.replaceAll("_", " ")}
            </span>
            <h2 className="mt-2 text-lg font-bold text-[#10152E]">Requirement Details</h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close requirement details"
            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border border-white bg-white/80 text-[#526080] hover:text-[#10152E]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 flex-1 space-y-5 overflow-y-auto pr-1 text-[13px]">
          <div>
            <p className="text-[11px] font-bold tracking-wider text-[#526080] uppercase">Description</p>
            <p className="mt-1.5 rounded-xl border border-white bg-white/80 p-3.5 font-medium text-[#10152E]">
              {requirement.description}
            </p>
          </div>

          {requirement.classification === "SUGGESTED" ? (
            <div className="rounded-xl border border-violet-200 bg-violet-50/75 p-3.5 text-[12px] text-[#4c1d95]">
              <div className="flex items-center gap-1.5 font-bold">
                <Sparkles className="h-3.5 w-3.5 text-[#7047EB]" />
                <span>AI Suggestion Notice</span>
              </div>
              <p className="mt-1">
                AI surfaced this as a potentially valuable addition. It remains separate from confirmed project scope
                until verified with the client or reviewed by a developer.
              </p>
            </div>
          ) : null}

          <div className="grid grid-cols-2 gap-3 text-[12px]">
            <div className="rounded-xl border border-white bg-white/75 p-3">
              <p className="text-[11px] text-[#526080]">Review Status</p>
              <p className="mt-0.5 font-bold text-[#10152E]">{requirement.approvalStatus}</p>
            </div>
            <div className="rounded-xl border border-white bg-white/75 p-3">
              <p className="text-[11px] text-[#526080]">Current Revision</p>
              <p className="mt-0.5 font-bold text-[#10152E]">Version {requirement.version}</p>
            </div>
          </div>

          {/* Exact Source Evidence */}
          <div>
            <p className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-[#526080] uppercase">
              <Quote className="h-3.5 w-3.5" />
              <span>Exact Source Evidence ({requirement.evidence.length})</span>
            </p>
            {requirement.evidence.length === 0 ? (
              <p className="mt-1.5 rounded-xl border border-dashed border-slate-200 bg-white/60 p-3 text-[12px] text-[#526080]">
                No direct client quote cited yet for this item.
              </p>
            ) : (
              <ul className="mt-1.5 space-y-2">
                {requirement.evidence.map((ev) => (
                  <li key={ev.id} className="rounded-xl border border-white bg-white/80 p-3 text-[12px]">
                    <p className="italic text-[#10152E]">&ldquo;{ev.quotedText}&rdquo;</p>
                    {ev.validationReason ? (
                      <p className="mt-1 text-[11px] text-[#526080]">Reasoning: {ev.validationReason}</p>
                    ) : null}
                    <p className="mt-1 font-mono text-[10.5px] text-[#526080]">Message ID: {ev.sourceMessageId}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Related Clarifications */}
          <div>
            <p className="text-[11px] font-bold tracking-wider text-[#526080] uppercase">
              Related Clarification Questions ({relatedQuestions.length})
            </p>
            {relatedQuestions.length === 0 ? (
              <p className="mt-1.5 text-[12px] text-[#526080]">No linked clarification questions.</p>
            ) : (
              <ul className="mt-1.5 space-y-2">
                {relatedQuestions.map((q) => (
                  <li key={q.id} className="rounded-xl border border-white bg-white/80 p-3 text-[12px]">
                    <p className="font-medium text-[#10152E]">{q.question}</p>
                    <p className="mt-1 text-[11px] text-[#526080]">
                      Priority: {q.priority} · Status: {q.status}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Revision History */}
          <div>
            <p className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-[#526080] uppercase">
              <History className="h-3.5 w-3.5" />
              <span>Revision History</span>
            </p>
            {loadingHistory ? (
              <div className="mt-2 flex items-center gap-2 text-[12px] text-[#526080]">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Loading revisions...</span>
              </div>
            ) : versions.length <= 1 ? (
              <p className="mt-1.5 text-[12px] text-[#526080]">Initial version (no prior revisions).</p>
            ) : (
              <ul className="mt-1.5 space-y-2">
                {versions.map((v) => (
                  <li key={v.id} className="rounded-xl border border-white bg-white/80 p-3 text-[12px]">
                    <div className="flex items-center justify-between text-[11px] font-semibold text-[#526080]">
                      <span>Version {v.version}</span>
                      <span>{new Date(v.createdAt).toLocaleString()}</span>
                    </div>
                    <p className="mt-1 text-[#10152E]">{v.description}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {actionError ? <p className="text-[12px] font-medium text-rose-600">{actionError}</p> : null}
        </div>

        {/* Review Actions */}
        <div className="mt-4 flex items-center justify-end gap-2.5 border-t border-slate-200/70 pt-4">
          <button
            type="button"
            disabled={reviewing !== null}
            onClick={() => void handleReview("REJECT")}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-[12.5px] font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-60"
          >
            <XCircle className="h-4 w-4" />
            <span>{reviewing === "REJECT" ? "Rejecting..." : "Reject"}</span>
          </button>
          <button
            type="button"
            disabled={reviewing !== null}
            onClick={() => void handleReview("APPROVE")}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[linear-gradient(135deg,#2563EB_0%,#7047EB_100%)] px-4 py-2 text-[12.5px] font-semibold text-white shadow-sm hover:brightness-105 disabled:opacity-60"
          >
            <CheckCircle2 className="h-4 w-4" />
            <span>{reviewing === "APPROVE" ? "Approving..." : "Approve Scope"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

interface ConversationDrawerProps {
  open: boolean;
  projectName: string;
  messages: ProjectSourceMessage[];
  onClose: () => void;
}

export function ConversationDrawer({ open, projectName, messages, onClose }: ConversationDrawerProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Full Client Conversation"
    >
      <div aria-hidden="true" onClick={onClose} className="fixed inset-0 bg-[#10152E]/25 backdrop-blur-xs" />

      <div className="relative z-10 flex h-full w-full max-w-lg flex-col border-l border-white/90 bg-[linear-gradient(160deg,rgba(248,250,255,0.96)_0%,rgba(238,242,255,0.92)_100%)] p-6 shadow-2xl backdrop-blur-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-200/70 pb-4">
          <div>
            <span className="inline-flex items-center gap-1 text-[11px] font-bold tracking-wider text-[#2563EB] uppercase">
              <MessageSquare className="h-3.5 w-3.5" />
              <span>Stored Conversation History</span>
            </span>
            <h2 className="mt-1 text-lg font-bold text-[#10152E]">{projectName}</h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close conversation drawer"
            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border border-white bg-white/80 text-[#526080] hover:text-[#10152E]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 flex-1 space-y-3 overflow-y-auto pr-1">
          {messages.length === 0 ? (
            <p className="text-[13px] text-[#526080]">No stored source messages found for this project.</p>
          ) : (
            messages.map((msg) => (
              <div key={msg.id} className="rounded-2xl border border-white bg-white/80 p-4 shadow-2xs">
                <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-[#526080]">
                  <span className="rounded-full bg-[#EEF2FF] px-2 py-0.5 text-[#2563EB]">
                    {msg.channel.toUpperCase()}
                  </span>
                  <span>{new Date(msg.createdAt).toLocaleString()}</span>
                </div>
                <p className="mt-2 whitespace-pre-wrap text-[13.5px] leading-relaxed text-[#10152E]">{msg.content}</p>
                <p className="mt-2 font-mono text-[10px] text-[#526080]">Source ID: {msg.id}</p>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
