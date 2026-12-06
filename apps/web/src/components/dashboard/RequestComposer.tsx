"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  FileUp,
  Loader2,
  MessageSquarePlus,
  Paperclip,
  Sparkles,
  Zap,
} from "lucide-react";
import GlassSurface from "@/components/ui/GlassSurface";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { clarivoApi, type GuestAnalysisResult } from "@/lib/api/endpoints";
import { ClarivoApiError } from "@/lib/api/errors";
import { cn } from "@/lib/utils/cn";
import { GradientButton } from "./glass-primitives";

type ComposerTab = "paste" | "upload" | "interview";

const SAMPLE_CLIENT_REQUEST =
  "We need a client portal for our consulting studio where clients can log in, submit project requests, review milestone deliverables, and pay deposits via Stripe. Coaches should manage availability and send session recaps, and we want Telegram notifications when a client replies to a clarification question.";

export interface RequestComposerProps {
  onAnalysisComplete?: (result: GuestAnalysisResult) => void;
  onStartInterview?: () => void;
}

export function RequestComposer({ onAnalysisComplete, onStartInterview }: RequestComposerProps) {
  const [activeTab, setActiveTab] = useState<ComposerTab>("paste");
  const [requestText, setRequestText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [analysisResult, setAnalysisResult] = useState<GuestAnalysisResult | null>(null);
  const [copiedBrief, setCopiedBrief] = useState(false);
  const prefersReducedMotion = useReducedMotion();

  const trimmedLength = requestText.trim().length;
  const isValid = trimmedLength >= 20 && trimmedLength <= 20000;

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (trimmedLength < 20) {
      setError("Please enter at least 20 characters describing the client request.");
      return;
    }

    setLoading(true);
    try {
      const result = await clarivoApi.guest.analyze({ request: requestText.trim() });
      setAnalysisResult(result);
      onAnalysisComplete?.(result);
    } catch (err) {
      if (err instanceof ClarivoApiError) {
        setError(err.message);
      } else {
        setError("Unable to reach the analysis service. Verify the API server is running.");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleCopyBrief = async () => {
    if (!analysisResult?.copyReadyBrief) return;
    try {
      await navigator.clipboard.writeText(analysisResult.copyReadyBrief);
      setCopiedBrief(true);
      setTimeout(() => setCopiedBrief(false), 2000);
    } catch {
      setCopiedBrief(false);
    }
  };

  return (
    <GlassSurface
      width="100%"
      height="auto"
      borderRadius={20}
      refraction={false}
      backgroundOpacity={0.22}
      className="!block !overflow-visible bg-[linear-gradient(145deg,rgba(255,255,255,0.52)_0%,rgba(238,242,255,0.42)_58%,rgba(221,214,254,0.28)_100%)] shadow-[0_14px_40px_rgba(99,102,241,0.10)]"
    >
      <div className="w-full p-2 sm:p-2.5">
        {/* Tabs with Framer Motion Sliding Indicator */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5">
          <div
            role="tablist"
            aria-label="Request input mode"
            className="flex flex-wrap gap-1 rounded-[11px] border border-white/75 bg-white/35 p-1"
          >
            {[
              { id: "paste" as const, label: "Paste Request", icon: FileText },
              { id: "upload" as const, label: "Upload Files", icon: FileUp },
              { id: "interview" as const, label: "Start Interview", icon: MessageSquarePlus },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setActiveTab(tab.id);
                    setError(null);
                  }}
                  className={cn(
                    "relative inline-flex cursor-pointer items-center gap-1.5 rounded-[8px] px-3 py-1 text-[12px] font-semibold transition-colors",
                    active ? "text-[#2563EB]" : "text-[#526080] hover:text-[#10152E]",
                  )}
                >
                  {active ? (
                    <motion.span
                      layoutId="composer-active-tab"
                      transition={
                        prefersReducedMotion ? { duration: 0 } : { type: "spring", stiffness: 360, damping: 32 }
                      }
                      aria-hidden="true"
                      className="absolute inset-0 rounded-[8px] border border-white/95 bg-white/90 shadow-[0_4px_12px_-4px_rgba(37,99,235,0.22)]"
                    />
                  ) : null}
                  <Icon className="relative z-10 h-3.5 w-3.5" />
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => {
              setActiveTab("paste");
              setRequestText(SAMPLE_CLIENT_REQUEST);
              setError(null);
            }}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-[10px] border border-white/85 bg-white/60 px-3 py-1.5 text-[11.5px] font-semibold text-[#526080] transition-colors hover:bg-white hover:text-[#2563EB]"
          >
            <Zap className="h-3.5 w-3.5 text-[#7047EB]" />
            <span>Try an example</span>
          </button>
        </div>

        {/* Tab Body */}
        {activeTab === "paste" ? (
          <form onSubmit={handleAnalyze} className="space-y-2.5">
            <textarea
              value={requestText}
              onChange={(e) => {
                setRequestText(e.target.value);
                if (error) setError(null);
              }}
              rows={3}
              maxLength={20000}
              placeholder="Paste your client's requirements, conversation or project idea here..."
              aria-label="Client request input"
              className="w-full resize-y rounded-[14px] border border-white/80 bg-white/65 p-3.5 text-[13px] leading-relaxed text-[#10152E] placeholder:text-[#526080]/70 focus:border-[#2563EB]/45 focus:bg-white/90 focus:outline-none"
            />

            {error ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-[10px] border border-rose-200 bg-rose-50/90 px-3 py-2 text-[12px] text-rose-700"
              >
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{error}</span>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab("upload")}
                  aria-label="Attach text context"
                  title="Attach text context"
                  className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-[10px] border border-white/85 bg-white/65 text-[#526080] transition-colors hover:bg-white hover:text-[#10152E]"
                >
                  <Paperclip className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("upload")}
                  aria-label="Document upload status"
                  title="Document upload status"
                  className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-[10px] border border-white/85 bg-white/65 text-[#526080] transition-colors hover:bg-white hover:text-[#10152E]"
                >
                  <FileText className="h-3.5 w-3.5" />
                </button>
                <span className="ml-1 font-mono text-[11px] text-[#526080]">
                  {trimmedLength.toLocaleString()} / 20,000 characters
                  {trimmedLength > 0 && trimmedLength < 20 ? " (min 20)" : ""}
                </span>
              </div>

              <GradientButton
                type="submit"
                size="sm"
                disabled={loading || (!isValid && trimmedLength === 0)}
                className="group rounded-[11px] px-4 py-2"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Analyzing...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Analyze Request</span>
                    <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
                  </>
                )}
              </GradientButton>
            </div>
          </form>
        ) : activeTab === "upload" ? (
          <div className="mt-1 rounded-[14px] border border-dashed border-[#2563EB]/30 bg-white/55 p-4 text-center">
            <FileUp className="mx-auto h-6 w-6 text-[#2563EB]" />
            <p className="mt-1.5 text-[13px] font-semibold text-[#10152E]">Document Upload Pending Backend Support</p>
            <p className="mx-auto mt-1 max-w-md text-[11.5px] text-[#526080]">
              The current API accepts text-based client requests and Telegram messages. Paste your transcript in Paste
              Request to run live extraction.
            </p>
            <button
              type="button"
              onClick={() => setActiveTab("paste")}
              className="mt-2.5 cursor-pointer rounded-[10px] border border-white/90 bg-white px-3 py-1 text-[11.5px] font-semibold text-[#2563EB] shadow-2xs hover:bg-[#EEF2FF]"
            >
              Switch to Paste Request
            </button>
          </div>
        ) : (
          <div className="mt-1 rounded-[14px] border border-white/90 bg-white/65 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-[13.5px] font-bold text-[#10152E]">Adaptive Client Interview</p>
                <p className="mt-0.5 text-[12px] text-[#526080]">
                  Run a structured follow-up interview inside a project to resolve unclear or missing decisions.
                </p>
              </div>
              <GradientButton size="sm" onClick={onStartInterview}>
                <MessageSquarePlus className="h-3.5 w-3.5" />
                <span>Open Client Interviews</span>
              </GradientButton>
            </div>
          </div>
        )}

        {/* Real Backend Analysis Result */}
        {analysisResult ? (
          <div className="mt-3 rounded-[14px] border border-white/90 bg-white/85 p-3.5 shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/70 pb-2">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                <span className="text-[12.5px] font-bold text-[#10152E]">Analysis Complete</span>
              </div>
              <button
                type="button"
                onClick={handleCopyBrief}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-[8px] border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#2563EB] hover:bg-[#EEF2FF]"
              >
                <ClipboardCheck className="h-3.5 w-3.5" />
                <span>{copiedBrief ? "Copied Brief" : "Copy Brief"}</span>
              </button>
            </div>

            {analysisResult.projectObjective ? (
              <p className="mt-2 text-[12px] leading-relaxed text-[#10152E]">
                <span className="font-semibold">Objective: </span>
                {analysisResult.projectObjective}
              </p>
            ) : null}

            <div className="mt-2.5 grid gap-2 sm:grid-cols-3">
              <div className="rounded-[12px] border border-emerald-200/80 bg-emerald-50/75 px-3 py-1.5">
                <p className="text-[10.5px] font-semibold text-emerald-800">Confirmed</p>
                <p className="text-base font-bold text-emerald-700">{analysisResult.confirmedRequirements.length}</p>
              </div>
              <div className="rounded-[12px] border border-amber-200/80 bg-amber-50/75 px-3 py-1.5">
                <p className="text-[10.5px] font-semibold text-amber-800">Unclear</p>
                <p className="text-base font-bold text-amber-700">{analysisResult.unclearRequirements.length}</p>
              </div>
              <div className="rounded-[12px] border border-rose-200/80 bg-rose-50/75 px-3 py-1.5">
                <p className="text-[10.5px] font-semibold text-rose-800">Missing Decisions</p>
                <p className="text-base font-bold text-rose-700">{analysisResult.missingDecisions.length}</p>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </GlassSurface>
  );
}
