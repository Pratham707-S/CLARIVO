"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, Copy, Loader2, Target } from "lucide-react";
import type { ProjectClarificationItem, ProjectRequirementItem } from "@/lib/api/endpoints";
import { GlassCard, GradientButton } from "@/components/dashboard/glass-primitives";

export interface KeyQuestionsBarProps {
  projectId: string;
  clarifications: ProjectClarificationItem[];
  requirements: ProjectRequirementItem[];
  hasActiveInterview: boolean;
  onGenerateInterviewLink: () => Promise<{ url: string; expiresAt: string }>;
}

const PRIORITY_WEIGHT: Record<ProjectClarificationItem["priority"], number> = {
  HIGH: 0,
  MEDIUM: 1,
  LOW: 2,
};

export function KeyQuestionsBar({
  projectId,
  clarifications,
  requirements,
  hasActiveInterview,
  onGenerateInterviewLink,
}: KeyQuestionsBarProps) {
  const [selectedQuestionId, setSelectedQuestionId] = useState<string | null>(null);
  const [generatingLink, setGeneratingLink] = useState(false);
  const [generatedUrl, setGeneratedUrl] = useState<{ url: string; expiresAt: string } | null>(null);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const unresolved = clarifications
    .filter((q) => q.status === "OPEN")
    .sort((a, b) => PRIORITY_WEIGHT[a.priority] - PRIORITY_WEIGHT[b.priority]);

  const topQuestions = unresolved.slice(0, 3);
  const inspected = topQuestions.find((q) => q.id === selectedQuestionId) ?? null;
  const relatedReq = inspected?.requirementId
    ? (requirements.find((r) => r.id === inspected.requirementId) ?? null)
    : null;

  async function handleAskClient() {
    setGeneratingLink(true);
    setLinkError(null);
    setCopied(false);
    try {
      const link = await onGenerateInterviewLink();
      setGeneratedUrl(link);
    } catch (err) {
      setLinkError(err instanceof Error ? err.message : "Could not generate client interview link.");
    } finally {
      setGeneratingLink(false);
    }
  }

  async function handleCopy() {
    if (!generatedUrl) return;
    try {
      await navigator.clipboard.writeText(generatedUrl.url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setLinkError("Copy blocked by browser permissions. Please copy the link manually.");
    }
  }

  return (
    <GlassCard className="p-5">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        {/* Left Title */}
        <div className="flex items-center gap-3.5 lg:max-w-[270px]">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/95 bg-violet-50/90 text-[#7047EB] shadow-2xs">
            <Target className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-[15px] font-bold text-[#10152E]">Key Questions to Clarify</h2>
            <p className="text-[12px] text-[#526080]">
              {unresolved.length} unresolved of {clarifications.length} total clarification
              {clarifications.length === 1 ? "" : "s"}.
            </p>
          </div>
        </div>

        {/* Center Top Unresolved Questions */}
        <div className="min-w-0 flex-1 space-y-2">
          {topQuestions.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200/90 bg-white/50 px-4 py-2.5 text-[12.5px] text-[#526080]">
              No unresolved clarification questions right now.
            </p>
          ) : (
            topQuestions.map((q, index) => (
              <button
                key={q.id}
                type="button"
                onClick={() => setSelectedQuestionId((prev) => (prev === q.id ? null : q.id))}
                className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border px-3.5 py-2 text-left transition-colors ${
                  selectedQuestionId === q.id
                    ? "border-[#7047EB]/45 bg-white/95"
                    : "border-white/85 bg-white/65 hover:bg-white/90"
                }`}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-[#EEF2FF] text-[11px] font-bold text-[#2563EB]">
                    {index + 1}
                  </span>
                  <span className="truncate text-[13px] font-medium text-[#10152E]">{q.question}</span>
                </div>
                <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10.5px] font-semibold text-[#526080]">
                  {q.priority}
                </span>
              </button>
            ))
          )}
        </div>

        {/* Right Ask Client Action */}
        <div className="flex shrink-0 flex-col items-stretch gap-1.5 sm:items-end">
          {hasActiveInterview ? (
            <Link
              href={`/dashboard/interviews?projectId=${encodeURIComponent(projectId)}`}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[linear-gradient(135deg,#2563EB_0%,#7047EB_100%)] px-5 py-2.5 text-[13px] font-semibold text-white shadow-[0_10px_24px_-6px_rgba(37,99,235,0.42)] hover:brightness-105"
            >
              <span>Active Interview</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          ) : (
            <GradientButton size="md" onClick={handleAskClient} disabled={generatingLink} className="rounded-xl px-5">
              {generatingLink ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Preparing Link...</span>
                </>
              ) : (
                <>
                  <span>Ask Client</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </GradientButton>
          )}
        </div>
      </div>

      {/* Progressive Question Context */}
      {inspected ? (
        <div className="mt-3 rounded-xl border border-white/90 bg-white/80 p-3.5 text-[12px] text-[#526080]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold text-[#10152E]">{inspected.question}</p>
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10.5px] font-semibold text-amber-800">
              {inspected.status} · {inspected.priority} priority
            </span>
          </div>
          <p className="mt-1">Why it matters: Unresolved ambiguity blocks final scope confirmation before agreement.</p>
          {relatedReq ? (
            <p className="mt-1 text-[#10152E]">
              Related requirement: <span className="font-medium">{relatedReq.description}</span>
            </p>
          ) : null}
        </div>
      ) : null}

      {linkError ? (
        <p role="alert" className="mt-3 text-[12px] font-medium text-rose-600">
          {linkError}
        </p>
      ) : null}

      {generatedUrl ? (
        <div className="mt-3 rounded-xl border border-blue-200/80 bg-white/90 p-3 text-[12px]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-[#10152E]">
              Secure Client Interview Link Ready (AI will handle follow-up clarification automatically)
            </span>
            <span className="text-[11px] text-[#526080]">
              Expires {new Date(generatedUrl.expiresAt).toLocaleDateString()}
            </span>
          </div>
          <div className="mt-2 flex items-center gap-2">
            <input
              type="text"
              readOnly
              value={generatedUrl.url}
              aria-label="Client clarification interview link"
              className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 font-mono text-[11.5px] text-[#10152E]"
            />
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#2563EB] px-3 py-1.5 font-semibold text-white hover:brightness-105"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? "Copied" : "Copy"}</span>
            </button>
          </div>
        </div>
      ) : null}
    </GlassCard>
  );
}
