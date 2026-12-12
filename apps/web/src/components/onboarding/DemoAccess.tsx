"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { AlertCircle, ArrowRight, Code2, Compass, KeyRound, Loader2, MessageSquare, Play, Sparkles, Zap } from "lucide-react";
import { useJudgeGuide } from "@/components/judge-guide/JudgeGuideProvider";
import { ClarivoApiError, clarivoApi } from "@/lib/api";
import { cn } from "@/lib/utils/cn";

export const DEMO_SESSION_STORAGE_KEY = "clarivo_demo_session";

export function DemoAccess() {
  const router = useRouter();
  const prefersReducedMotion = useReducedMotion();
  const { startGuide, state: guideState, resumeGuide, clearGuide, markActionCorroborated, nextStep } = useJudgeGuide();
  const [expanded, setExpanded] = useState(false);
  const [activeTab, setActiveTab] = useState<"developer" | "client">("developer");

  // One-click backend demo provisioning state
  const [launchingDeveloper, setLaunchingDeveloper] = useState(false);
  const [launchingClient, setLaunchingClient] = useState(false);
  const [coldStartNotice, setColdStartNotice] = useState(false);
  const [demoError, setDemoError] = useState<string | null>(null);

  // Optional existing intake token or sandbox pairing code
  const [clientToken, setClientToken] = useState("");
  const [tokenError, setTokenError] = useState<string | null>(null);
  const [pairCodeInput, setPairCodeInput] = useState("");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const demoPair = params.get("demoPair")?.trim();
    const rawRole = params.get("demoRole")?.trim().toUpperCase();
    if (!demoPair || (rawRole !== "DEVELOPER" && rawRole !== "CLIENT")) return;
    void clarivoApi.demo.enterSandbox(rawRole, demoPair).then((res) => {
      router.push(
        rawRole === "CLIENT" ? `/client/intake?projectId=${encodeURIComponent(res.project.id)}` : "/dashboard",
      );
    });
  }, [router]);

  function resolvePairTokenFromInput(): string | undefined {
    const raw = pairCodeInput.trim();
    if (!raw) return undefined;
    try {
      const parsed = new URL(raw, window.location.origin);
      const fromQuery = parsed.searchParams.get("demoPair")?.trim();
      if (fromQuery) return fromQuery;
    } catch {
      // Not a URL; treat as raw 6-char sandbox code or pair token
    }
    return raw.replace(/^#/, "");
  }

  async function handleTryAsDeveloper(guided = false) {
    if (!guided) {
      clearGuide();
    }
    setLaunchingDeveloper(true);
    setColdStartNotice(false);
    setDemoError(null);
    const timer = setTimeout(() => setColdStartNotice(true), 4000);

    try {
      await clarivoApi.demo.enterSandbox("DEVELOPER", resolvePairTokenFromInput());
      clearTimeout(timer);
      router.push("/dashboard");
    } catch (err) {
      clearTimeout(timer);
      setColdStartNotice(false);
      setLaunchingDeveloper(false);
      setDemoError(
        err instanceof ClarivoApiError || err instanceof Error
          ? err.message
          : "Unable to start demo developer workspace. If the backend is waking up from cold start, please retry.",
      );
    }
  }

  async function handleTryAsClient() {
    clearGuide();
    setLaunchingClient(true);
    setColdStartNotice(false);
    setDemoError(null);
    const timer = setTimeout(() => setColdStartNotice(true), 4000);

    try {
      const session = await clarivoApi.demo.enterSandbox("CLIENT", resolvePairTokenFromInput());
      clearTimeout(timer);
      router.push(`/client/intake?projectId=${encodeURIComponent(session.project.id)}`);
    } catch (err) {
      clearTimeout(timer);
      setColdStartNotice(false);
      setLaunchingClient(false);
      setDemoError(
        err instanceof ClarivoApiError || err instanceof Error
          ? err.message
          : "Unable to start demo client workspace. Please retry.",
      );
    }
  }

  function handleLaunchClientToken() {
    const trimmed = clientToken.trim();
    if (!trimmed) {
      setTokenError("Paste a valid intake link token or click Try as Client above for an instant demo session.");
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
            data-tour-target="entry-demo-toggle"
            onClick={() => {
              const next = !expanded;
              setExpanded(next);
              if (next && guideState?.active && guideState.currentStepId === "step-01") {
                markActionCorroborated("step-01", "Demo role choices expanded");
                nextStep();
              }
            }}
            aria-expanded={expanded}
            className="inline-flex h-11 w-full shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full border border-white/90 bg-white/65 px-5 text-[14px] font-semibold text-[#10152E] shadow-[0_8px_20px_-10px_rgba(37,99,235,0.22),inset_0_1px_0_rgba(255,255,255,0.95)] backdrop-blur-md transition-all duration-200 hover:-translate-y-0.5 hover:bg-white/90 hover:text-[#2563EB] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB] sm:w-auto"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            <span>{expanded ? "Hide Interactive Demo" : "Experience the Interactive Demo"}</span>
            <ArrowRight className={cn("h-4 w-4 transition-transform duration-200", expanded && "rotate-90")} />
          </button>
        </div>
      </div>

      {/* Expandable One-Click Judge Demo Drawer */}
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
                  onClick={() => {
                    setActiveTab("developer");
                    setDemoError(null);
                  }}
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
                  onClick={() => {
                    setActiveTab("client");
                    setDemoError(null);
                  }}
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
                Isolated Judge Sandbox · No Sign-up Required
              </span>
            </div>

            <div className="mt-3 flex flex-col gap-2 rounded-xl border border-slate-200/80 bg-slate-50/75 px-3.5 py-2.5 sm:flex-row sm:items-center">
              <label htmlFor="demo-sandbox-code" className="shrink-0 text-[12px] font-semibold text-[#334155]">
                Pair across browsers (optional):
              </label>
              <input
                id="demo-sandbox-code"
                type="text"
                value={pairCodeInput}
                onChange={(e) => setPairCodeInput(e.target.value)}
                placeholder="Enter 6-char sandbox code (e.g. 46C633) or paste paired link"
                className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[12.5px] text-[#10152E] focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            {coldStartNotice ? (
              <div className="mt-4 rounded-xl border border-blue-200/80 bg-blue-50/85 p-3 text-[12.5px] text-[#1e3a8a]">
                Backend instance is waking up from cold start — provisioning your isolated demo workspace...
              </div>
            ) : null}

            {demoError ? (
              <div
                role="alert"
                className="mt-4 flex items-start justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50/90 p-3.5 text-[13px] text-rose-800"
              >
                <div className="flex items-start gap-2">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  <span>{demoError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (activeTab === "developer") void handleTryAsDeveloper(false);
                    else void handleTryAsClient();
                  }}
                  className="shrink-0 cursor-pointer font-semibold text-rose-700 underline"
                >
                  Retry
                </button>
              </div>
            ) : null}

            {/* Guided Walkthrough Modes (Interactive Demo Only) */}
            <div className="mt-4 flex flex-col justify-between gap-3 rounded-2xl border border-[#DBEAFE] bg-[linear-gradient(135deg,rgba(239,246,255,0.9)_0%,rgba(245,243,255,0.85)_100%)] p-3.5 sm:flex-row sm:items-center">
              <div className="flex items-start gap-2.5">
                <Compass className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB]" />
                <div>
                  <p className="text-[12.5px] font-bold text-[#0F172A]">Guided Judge Walkthrough</p>
                  <p className="text-[11.5px] text-[#475569]">
                    Step-by-step arrows across Developer and Client portals using real AI and persisted data.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {guideState?.active ? (
                  <button
                    type="button"
                    onClick={resumeGuide}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#2563EB]/30 bg-white px-3 py-1.5 text-[12px] font-semibold text-[#2563EB] shadow-xs hover:bg-blue-50"
                  >
                    <Compass className="h-3.5 w-3.5" />
                    <span>Resume Guide</span>
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => {
                    startGuide("quick", "step-03");
                    setActiveTab("developer");
                    void handleTryAsDeveloper(true);
                  }}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[linear-gradient(135deg,#2563EB_0%,#7C3AED_100%)] px-3.5 py-1.5 text-[12px] font-semibold text-white shadow-xs hover:brightness-105"
                >
                  <Zap className="h-3.5 w-3.5" />
                  <span>Quick Guided Demo (4–6 min)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    startGuide("complete", "step-03");
                    setActiveTab("developer");
                    void handleTryAsDeveloper(true);
                  }}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#7C3AED]/30 bg-white px-3.5 py-1.5 text-[12px] font-semibold text-[#7C3AED] shadow-xs hover:bg-violet-50"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Complete Guided Demo</span>
                </button>
              </div>
            </div>

            {activeTab === "developer" ? (
              <div className="mt-4 flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
                <div className="max-w-xl">
                  <h4 className="text-[15px] font-bold text-[#10152E]">Isolated Demo Developer Workspace</h4>
                  <p className="mt-1 text-[13px] leading-relaxed text-[#526080]">
                    Instantly provision a real backend demo session and open the full Developer Dashboard to create
                    projects, analyze requests with Gemini AI, generate client interview links, and inspect incoming
                    reports.
                  </p>
                </div>

                <button
                  type="button"
                  data-tour-target="entry-open-dev-demo"
                  onClick={() => void handleTryAsDeveloper(false)}
                  disabled={launchingDeveloper}
                  className="inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-full bg-[linear-gradient(135deg,#2563EB_0%,#7047EB_100%)] px-6 py-3 text-[13.5px] font-semibold text-white shadow-[0_10px_24px_-6px_rgba(37,99,235,0.45)] transition-all hover:-translate-y-0.5 hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-65 disabled:hover:translate-y-0"
                >
                  {launchingDeveloper ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Starting Demo Workspace...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" />
                      <span>Open Developer Demo</span>
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>
              </div>
            ) : (
              <div className="mt-4 space-y-4">
                <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
                  <div className="max-w-xl">
                    <h4 className="text-[15px] font-bold text-[#10152E]">Isolated Demo Client AI Interview</h4>
                    <p className="mt-1 text-[13px] leading-relaxed text-[#526080]">
                      Launch an authorized capability-bound Client Portal intake session right away—share a business
                      idea, chat with the AI Business Analyst, and trigger automatic report generation.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleTryAsClient}
                    disabled={launchingClient}
                    className="inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-full bg-[linear-gradient(135deg,#4F46E5_0%,#7047EB_100%)] px-6 py-3 text-[13.5px] font-semibold text-white shadow-[0_10px_24px_-6px_rgba(112,71,235,0.42)] transition-all hover:-translate-y-0.5 hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-65 disabled:hover:translate-y-0"
                  >
                    {launchingClient ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Starting Client Session...</span>
                      </>
                    ) : (
                      <>
                        <MessageSquare className="h-4 w-4" />
                        <span>Open Client Demo</span>
                        <ArrowRight className="h-4 w-4" />
                      </>
                    )}
                  </button>
                </div>

                <div className="border-t border-slate-200/70 pt-3">
                  <p className="mb-2 text-[12px] font-medium text-[#526080]">
                    Or resume with an existing intake token:
                  </p>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <div className="relative flex-1">
                      <KeyRound className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={clientToken}
                        onChange={(e) => setClientToken(e.target.value)}
                        placeholder="Paste an existing intake link token..."
                        aria-label="Demo intake token"
                        className="w-full rounded-xl border border-slate-200 bg-white py-2 pr-3.5 pl-10 text-[13px] text-[#10152E] focus:border-[#7047EB] focus:outline-none"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleLaunchClientToken}
                      className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-[12.5px] font-semibold text-[#10152E] hover:bg-slate-50"
                    >
                      <span>Open Token</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  {tokenError ? <p className="mt-1.5 text-[12px] font-medium text-rose-600">{tokenError}</p> : null}
                </div>
              </div>
            )}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </motion.div>
  );
}
