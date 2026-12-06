"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Code2,
  HelpCircle,
  KeyRound,
  Loader2,
  MessageSquare,
  Play,
  Sparkles,
  Zap,
} from "lucide-react";
import { ClarivoApiError, clarivoApi, type GuestAnalysisResult } from "@/lib/api";
import { cn } from "@/lib/utils/cn";

const SAMPLE_CLIENT_REQUEST =
  "We run a multi-location wellness clinic and need a client booking portal with automated intake forms, practitioner calendar sync, Stripe deposits, and an admin dashboard to track monthly memberships. Launch target is 8 weeks, budget around $18k, though we haven't finalized SMS reminders or insurance PDF exports yet.";

export function DemoAccess() {
  const router = useRouter();
  const prefersReducedMotion = useReducedMotion();
  const [expanded, setExpanded] = useState(false);
  const [activeTab, setActiveTab] = useState<"developer" | "client">("developer");

  // Developer live AI demo state (uses real POST /api/v1/guest/analysis)
  const [rawInput, setRawInput] = useState(SAMPLE_CLIENT_REQUEST);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [analysisResult, setAnalysisResult] = useState<GuestAnalysisResult | null>(null);

  // Client capability-bound intake token state
  const [clientToken, setClientToken] = useState("");
  const [tokenError, setTokenError] = useState<string | null>(null);

  async function handleRunDeveloperDemo() {
    if (rawInput.trim().length < 10) {
      setAnalysisError("Please enter at least 10 characters of a client request to analyze.");
      return;
    }

    setAnalyzing(true);
    setAnalysisError(null);

    try {
      const result = await clarivoApi.guest.analyze({ request: rawInput.trim() });
      setAnalysisResult(result);
    } catch (err) {
      setAnalysisError(
        err instanceof ClarivoApiError || err instanceof Error
          ? err.message
          : "Backend analysis service is currently unreachable.",
      );
    } finally {
      setAnalyzing(false);
    }
  }

  function handleLaunchClientToken() {
    const trimmed = clientToken.trim();
    if (!trimmed) {
      setTokenError("Enter a capability-bound intake token generated from a developer project.");
      return;
    }
    setTokenError(null);
    router.push(`/client/intake?token=${encodeURIComponent(trimmed)}`);
  }

  return (
    <motion.div
      initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.45, delay: 0.24 }}
      className="mx-auto mt-7 w-full max-w-[960px]"
    >
      {/* Floating Glass Capsule */}
      <div className="flex flex-col items-start justify-between gap-4 rounded-[26px] border border-white/85 bg-[linear-gradient(135deg,rgba(238,245,255,0.52)_0%,rgba(235,233,254,0.38)_100%)] px-6 py-4 shadow-[0_18px_44px_-18px_rgba(37,99,235,0.2),inset_0_1px_1px_rgba(255,255,255,0.92)] backdrop-blur-2xl sm:flex-row sm:items-center sm:rounded-full sm:px-7">
        <div className="flex items-center gap-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-white/90 bg-[linear-gradient(135deg,rgba(147,197,253,0.9)_0%,rgba(167,139,250,0.9)_100%)] text-white shadow-[0_8px_20px_-6px_rgba(59,130,246,0.38),inset_0_1px_0_rgba(255,255,255,0.8)]">
            <Zap className="h-4.5 w-4.5" />
          </div>
          <div>
            <h3 className="text-[16px] font-bold text-[#10152E]">Just exploring CLARIVO?</h3>
            <p className="text-[13.5px] text-[#475569]">
              Experience how AI turns client conversations into actionable project requirements.
            </p>
          </div>
        </div>

        <div className="flex w-full items-center gap-5 sm:w-auto">
          <span className="hidden h-8 w-px bg-slate-300/60 sm:inline-block" aria-hidden="true" />
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            aria-expanded={expanded}
            className="inline-flex h-11 w-full shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full border border-white/90 bg-white/65 px-5 text-[14px] font-semibold text-[#10152E] shadow-[0_8px_20px_-10px_rgba(37,99,235,0.22),inset_0_1px_0_rgba(255,255,255,0.95)] backdrop-blur-md transition-all duration-200 hover:-translate-y-0.5 hover:bg-white/90 hover:text-[#2563EB] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB] sm:w-auto"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            <span>{expanded ? "Hide Interactive Demo" : "Experience the Interactive Demo"}</span>
            <ArrowRight className={cn("h-4 w-4 transition-transform duration-200", expanded && "rotate-90")} />
          </button>
        </div>
      </div>

      {/* Expandable Interactive Demo Drawer */}
      <AnimatePresence initial={false}>
        {expanded ? (
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, height: 0, marginTop: 0 }}
            animate={{ opacity: 1, height: "auto", marginTop: 14 }}
            exit={prefersReducedMotion ? {} : { opacity: 0, height: 0, marginTop: 0 }}
            transition={{ duration: 0.25 }}
            className="overflow-hidden rounded-[24px] border border-white/85 bg-white/75 p-5 shadow-[0_20px_48px_-18px_rgba(37,99,235,0.18)] backdrop-blur-2xl sm:p-6"
          >
            {/* Mode Switcher */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/70 pb-4">
              <div className="inline-flex rounded-xl border border-slate-200/80 bg-slate-100/70 p-1">
                <button
                  type="button"
                  onClick={() => setActiveTab("developer")}
                  className={cn(
                    "inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-[13px] font-semibold transition-all",
                    activeTab === "developer"
                      ? "bg-white text-[#2563EB] shadow-xs"
                      : "text-slate-600 hover:text-[#10152E]",
                  )}
                >
                  <Code2 className="h-3.5 w-3.5" />
                  <span>Try as Developer</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("client")}
                  className={cn(
                    "inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-[13px] font-semibold transition-all",
                    activeTab === "client"
                      ? "bg-white text-[#7047EB] shadow-xs"
                      : "text-slate-600 hover:text-[#10152E]",
                  )}
                >
                  <MessageSquare className="h-3.5 w-3.5" />
                  <span>Try as Client</span>
                </button>
              </div>

              <span className="rounded-full bg-[#EEF2FF] px-3 py-1 text-[11.5px] font-semibold text-[#2563EB]">
                Live Backend Connected
              </span>
            </div>

            {activeTab === "developer" ? (
              <div className="mt-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[13px] font-medium text-[#526080]">
                    Run real AI requirement extraction (
                    <code className="font-mono text-xs">/api/v1/guest/analysis</code>) on a sample or custom client
                    request.
                  </p>
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                    Sample Request Preloaded
                  </span>
                </div>

                <textarea
                  value={rawInput}
                  onChange={(e) => setRawInput(e.target.value)}
                  rows={3}
                  aria-label="Demo client request input"
                  className="w-full rounded-xl border border-slate-200/90 bg-white/90 p-3.5 text-[13.5px] leading-relaxed text-[#10152E] focus:border-[#2563EB] focus:outline-none"
                />

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={handleRunDeveloperDemo}
                    disabled={analyzing}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-[linear-gradient(135deg,#2563EB_0%,#7047EB_100%)] px-5 py-2.5 text-[13px] font-semibold text-white shadow-[0_8px_20px_-6px_rgba(37,99,235,0.4)] hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {analyzing ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>Analyzing with CLARIVO AI...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>Analyze Request with AI</span>
                      </>
                    )}
                  </button>

                  <Link
                    href="/signup?next=/dashboard"
                    className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#2563EB] hover:underline"
                  >
                    <span>Create account for full Dashboard &amp; Intake Links</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>

                {analysisError ? (
                  <div
                    role="alert"
                    className="flex items-start justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50/90 p-3.5 text-[13px] text-rose-800"
                  >
                    <div className="flex items-start gap-2">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                      <span>{analysisError}</span>
                    </div>
                    <button
                      type="button"
                      onClick={handleRunDeveloperDemo}
                      className="shrink-0 cursor-pointer font-semibold text-rose-700 underline"
                    >
                      Retry
                    </button>
                  </div>
                ) : null}

                {analysisResult ? (
                  <div className="grid gap-3 pt-1 sm:grid-cols-3">
                    <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/70 p-3.5">
                      <div className="flex items-center gap-1.5 text-[12px] font-bold text-emerald-800">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Confirmed ({analysisResult.confirmedRequirements.length})</span>
                      </div>
                      <ul className="mt-2 space-y-1 text-[12px] text-slate-700">
                        {analysisResult.confirmedRequirements.slice(0, 3).map((item, idx) => (
                          <li key={idx} className="line-clamp-2">
                            • {item.description}
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="rounded-xl border border-amber-200/80 bg-amber-50/70 p-3.5">
                      <div className="flex items-center gap-1.5 text-[12px] font-bold text-amber-800">
                        <HelpCircle className="h-3.5 w-3.5" />
                        <span>Unclear ({analysisResult.unclearRequirements.length})</span>
                      </div>
                      <ul className="mt-2 space-y-1 text-[12px] text-slate-700">
                        {analysisResult.unclearRequirements.slice(0, 3).map((item, idx) => (
                          <li key={idx} className="line-clamp-2">
                            • {item.description}
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="rounded-xl border border-rose-200/80 bg-rose-50/70 p-3.5">
                      <div className="flex items-center gap-1.5 text-[12px] font-bold text-rose-800">
                        <AlertCircle className="h-3.5 w-3.5" />
                        <span>Missing Decisions ({analysisResult.missingDecisions.length})</span>
                      </div>
                      <ul className="mt-2 space-y-1 text-[12px] text-slate-700">
                        {analysisResult.missingDecisions.slice(0, 3).map((item, idx) => (
                          <li key={idx} className="line-clamp-2">
                            • {item}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                ) : null}
              </div>
            ) : (
              <div className="mt-4 space-y-4">
                <div className="rounded-xl border border-indigo-200/80 bg-[#EEF2FF]/75 p-4 text-[13px] leading-relaxed text-[#1e293b]">
                  <p className="font-semibold text-[#10152E]">Authorized Client Intake Session Required</p>
                  <p className="mt-1 text-[#526080]">
                    Client AI interviews require a capability-bound intake token issued by a project workspace (
                    <code className="font-mono text-xs">POST /api/v1/public/intake/:token/start</code>). Isolated
                    unauthenticated demo session provisioning is not currently exposed by the backend.
                  </p>
                </div>

                <div className="flex flex-col gap-2.5 sm:flex-row">
                  <div className="relative flex-1">
                    <KeyRound className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={clientToken}
                      onChange={(e) => setClientToken(e.target.value)}
                      placeholder="Paste an authorized intake link token..."
                      aria-label="Demo intake token"
                      className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pr-3.5 pl-10 text-[13.5px] text-[#10152E] focus:border-[#7047EB] focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleLaunchClientToken}
                    className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-[linear-gradient(135deg,#4F46E5_0%,#7047EB_100%)] px-4 py-2.5 text-[13px] font-semibold text-white shadow-sm hover:brightness-105"
                  >
                    <span>Open Intake Session</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                {tokenError ? <p className="text-[12.5px] font-medium text-rose-600">{tokenError}</p> : null}

                <p className="text-[12.5px] text-[#526080]">
                  Need a fresh intake token?{" "}
                  <Link href="/signup?next=/dashboard" className="font-semibold text-[#2563EB] hover:underline">
                    Sign up as a Developer
                  </Link>{" "}
                  to create a project and generate a live client intake link.
                </p>
              </div>
            )}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </motion.div>
  );
}
