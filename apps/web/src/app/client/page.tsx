"use client";

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, useReducedMotion } from "framer-motion";
import {
  AlertCircle,
  ArrowRight,
  ChevronRight,
  FileText,
  Handshake,
  Layers,
  LayoutDashboard,
  Lightbulb,
  Loader2,
  LogOut,
  MessageSquare,
  Mic,
  MicOff,
  Paperclip,
  Sparkles,
  X,
} from "lucide-react";
import { DashboardBackground } from "@/components/dashboard/DashboardBackground";
import { CenterLightBeam } from "@/components/backgrounds/CenterLightBeam";
import { GradientButton } from "@/components/dashboard/glass-primitives";
import { ClarivoLogo } from "@/components/shared/ClarivoLogo";
import { clarivoApi, type AuthUser, type ProjectSummary } from "@/lib/api/endpoints";
import { ClarivoApiError } from "@/lib/api/errors";
import { clientAuthenticatedApi } from "@/lib/api/client-portal";
import {
  createIdempotencyKey,
  loadStoredIntakeSession,
  saveStoredIntakeSession,
  type StoredIntakeMessage,
} from "@/lib/client/intake-session-store";

interface SpeechRecognitionEventLike {
  results: {
    [index: number]: {
      [index: number]: {
        transcript: string;
      };
    };
  };
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

const EXAMPLE_IDEAS = [
  {
    title: "Clothing E-Commerce Store",
    prompt:
      "I want an online store for my clothing business. Customers should be able to browse products by category, choose sizes and colors, add items to a cart, pay online, and track delivery.",
  },
  {
    title: "Dental Clinic Booking Portal",
    prompt:
      "We run a dental clinic and need a web portal where patients can book appointments, pick their dentist, receive reminders, and upload insurance details before their visit.",
  },
  {
    title: "B2B Client Service Portal",
    prompt:
      "I run a consulting agency and want a portal where clients can submit project requests, track deliverables, approve milestones, and view invoices in one place.",
  },
];

function deriveProjectName(text: string): string {
  const cleaned = text
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^(hi|hello|hey)[,!.\s]+/i, "")
    .replace(
      /^(i\s+want\s+to\s+(build|create|make)|i\s+want|we\s+need\s+to\s+(build|create)|we\s+need|build|create)\s+(?:(an|a|the)\s+)?/i,
      "",
    );
  if (!cleaned) return "New Client Project";
  const words = cleaned
    .split(" ")
    .slice(0, 5)
    .join(" ")
    .replace(/[.,!?;:]+$/, "");
  const titled = words.charAt(0).toUpperCase() + words.slice(1);
  return titled.length > 48 ? `${titled.slice(0, 45).trimEnd()}...` : titled;
}

export default function ClientHomePage() {
  const router = useRouter();
  const prefersReducedMotion = useReducedMotion();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const [checkingAuth, setCheckingAuth] = useState(true);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [existingProjects, setExistingProjects] = useState<ProjectSummary[]>([]);
  const [portalAccessDenied, setPortalAccessDenied] = useState(false);
  const [prompt, setPrompt] = useState("");
  const [attachments, setAttachments] = useState<Array<{ name: string; contentSnippet?: string }>>([]);
  const [showExamples, setShowExamples] = useState(false);
  const [listening, setListening] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [hasPendingStart, setHasPendingStart] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pendingStartRef = useRef<{
    projectId: string;
    sessionId: string;
    content: string;
    expectedStateVersion: number;
    idempotencyKey: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    clarivoApi.auth
      .me()
      .then(async (res) => {
        if (!active) return;
        setUser(res.user);
        try {
          const list = await clarivoApi.projects.list(undefined, "client");
          if (active) {
            setExistingProjects(list.projects ?? []);
            setPortalAccessDenied(false);
          }
        } catch (cause) {
          if (active && cause instanceof ClarivoApiError && cause.status === 403) {
            setPortalAccessDenied(true);
          }
        }
        if (active) setCheckingAuth(false);
      })
      .catch(() => {
        if (!active) return;
        const stored = loadStoredIntakeSession();
        if (stored?.mode === "public" && stored.sessionToken) {
          router.replace("/client/dashboard");
          return;
        }
        router.replace("/login?next=/client");
      });
    return () => {
      active = false;
    };
  }, [router]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(Math.max(el.scrollHeight, 104), 240)}px`;
  }, [prompt]);

  async function handleLogout() {
    try {
      await clarivoApi.auth.logout();
    } catch {
      // ignore
    }
    router.replace("/login?next=/client");
  }

  function handleAttachClick() {
    fileInputRef.current?.click();
  }

  async function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const nextAttachments: Array<{ name: string; contentSnippet?: string }> = [];
    for (const file of Array.from(files)) {
      if (file.type.startsWith("text/") || /\.(txt|md|json|csv)$/i.test(file.name)) {
        try {
          const text = await file.text();
          nextAttachments.push({ name: file.name, contentSnippet: text.slice(0, 1500) });
        } catch {
          nextAttachments.push({ name: file.name });
        }
      } else {
        nextAttachments.push({ name: file.name });
      }
    }

    setAttachments((prev) => [...prev, ...nextAttachments]);
    e.target.value = "";
  }

  function handleVoiceToggle() {
    setError(null);
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechRec = win.SpeechRecognition ?? win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setError("Voice input is not supported in this browser. Please type your project idea or attach notes.");
      return;
    }

    const rec = new SpeechRec();
    rec.lang = "en-US";
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript ?? "";
      if (transcript) {
        setPrompt((prev) => (prev.trim() ? `${prev.trim()} ${transcript}` : transcript));
      }
    };
    rec.onerror = () => {
      setListening(false);
      setError("Could not capture voice input. Please check microphone permissions.");
    };
    rec.onend = () => {
      setListening(false);
    };

    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  }

  async function handleStartConversation(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const trimmed = prompt.trim();
    const attachmentText = attachments
      .map((a) =>
        a.contentSnippet ? `\n\n[Attached: ${a.name}]\n${a.contentSnippet}` : `\n\n[Attached file: ${a.name}]`,
      )
      .join("");
    const fullContent = `${trimmed}${attachmentText}`.trim();

    if (fullContent.length < 10) {
      setError("Please tell CLARIVO a little more about your business or project idea to start.");
      return;
    }

    setSubmitting(true);
    try {
      const pending = pendingStartRef.current;
      const project = pending
        ? { id: pending.projectId, name: deriveProjectName(trimmed || attachments[0]?.name || "New Project") }
        : (
            await clarivoApi.projects.createClient(
              deriveProjectName(trimmed || attachments[0]?.name || "New Project"),
              createIdempotencyKey("proj"),
              fullContent,
              "AUTO",
            )
          ).project;
      const session = pending
        ? { id: pending.sessionId, stateVersion: pending.expectedStateVersion }
        : (await clientAuthenticatedApi.createInterview(project.id, createIdempotencyKey("int"))).session;
      const responseKey = pending?.idempotencyKey ?? createIdempotencyKey("msg-init");
      pendingStartRef.current = {
        projectId: project.id,
        sessionId: session.id,
        content: pending?.content ?? fullContent,
        expectedStateVersion: session.stateVersion,
        idempotencyKey: responseKey,
      };
      const responsePayload = await clientAuthenticatedApi.submitInterviewResponse(
        project.id,
        session.id,
        { content: pending?.content ?? fullContent, expectedStateVersion: session.stateVersion },
        responseKey,
      );

      const now = new Date().toISOString();
      const interpretation = responsePayload.response?.interpretation ?? null;
      const assistantReply =
        interpretation?.assistantMessage ||
        responsePayload.session.currentQuestion?.question ||
        "Great! Let's explore your project requirements together.";

      const initialMessages: StoredIntakeMessage[] = [
        {
          id: `ai-welcome-${Date.now()}`,
          role: "ASSISTANT",
          content:
            "Great! Let's build your project plan together. I'll ask a few smart questions, suggest important features, and help define a clear scope for your developer.",
          createdAt: now,
        },
        {
          id: `client-start-${Date.now()}`,
          role: "CLIENT",
          content: fullContent,
          createdAt: now,
        },
        {
          id: `ai-resp-${responsePayload.response?.id ?? Date.now()}`,
          role: "ASSISTANT",
          content: assistantReply,
          createdAt: now,
          intent: interpretation?.intent,
          questionPrompt: responsePayload.session.currentQuestion?.question ?? null,
          questionPriority: responsePayload.session.currentQuestion?.priority ?? null,
        },
      ];

      saveStoredIntakeSession({
        mode: "authenticated",
        sessionId: responsePayload.session.id,
        projectId: project.id,
        projectName: project.name,
        session: responsePayload.session,
        requirements: responsePayload.requirements ?? [],
        report: responsePayload.report ?? null,
        lastInterpretation: interpretation,
        messages: initialMessages,
        updatedAt: now,
      });

      pendingStartRef.current = null;
      setHasPendingStart(false);
      router.push("/client/interview");
    } catch (err) {
      if (err instanceof ClarivoApiError) {
        if (err.code === "AI_NOT_CONFIGURED") {
          setHasPendingStart(true);
          setError(
            "AI Discovery is not configured on this local server yet. Ask the workspace owner to add the Gemini API key. Your request is saved.",
          );
        } else if (err.code === "AI_QUOTA_EXCEEDED") {
          setHasPendingStart(true);
          setError("AI Discovery has reached its current usage limit. Your request is saved; please try again later.");
        } else if (["AI_UNAVAILABLE", "AI_TIMEOUT"].includes(err.code)) {
          setHasPendingStart(true);
          setError(
            "CLARIVO AI could not complete the request right now. Your request is saved; click Retry Conversation to continue without creating another project.",
          );
        } else {
          setError(err.message);
        }
      } else {
        setError("Unable to start your AI discovery conversation right now. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (checkingAuth) {
    return (
      <div className="relative flex min-h-dvh items-center justify-center">
        <DashboardBackground />
        <div className="flex items-center gap-2.5 rounded-2xl border border-white/85 bg-white/80 px-6 py-4 shadow-lg backdrop-blur-xl">
          <Loader2 className="h-5 w-5 animate-spin text-[#7047EB]" />
          <span className="text-[13.5px] font-semibold text-[#0f172a]">Loading your workspace...</span>
        </div>
      </div>
    );
  }

  if (portalAccessDenied) {
    return (
      <div className="relative flex min-h-dvh items-center justify-center p-4">
        <DashboardBackground />
        <div className="relative z-10 w-full max-w-md rounded-3xl border border-white/85 bg-white/85 p-7 text-center shadow-xl backdrop-blur-xl">
          <h1 className="text-xl font-bold text-[#10152E]">Client Portal access required</h1>
          <p className="mt-2 text-[13.5px] leading-relaxed text-[#526080]">
            This account is not authorized for a client project. Ask the project owner to connect your account.
          </p>
          <Link
            href="/dashboard"
            className="mt-6 inline-flex rounded-xl bg-[linear-gradient(135deg,#2563EB_0%,#7047EB_100%)] px-5 py-2.5 text-[13.5px] font-semibold text-white"
          >
            Open Developer Portal
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden text-[#0f172a]">
      <DashboardBackground />
      <CenterLightBeam refined className="top-[320px] z-0 opacity-85" />

      {/* Minimal Authenticated Header (NO marketing links, NO Sign In / Login) */}
      <header className="relative z-20 mx-auto flex w-full max-w-[1320px] items-center justify-between px-5 py-5 sm:px-8">
        <ClarivoLogo href="/client" />

        <div className="flex items-center gap-2.5">
          {existingProjects.length > 0 ? (
            <Link
              href="/client/interview"
              className="hidden items-center gap-1.5 rounded-full border border-[#ddd6fe] bg-[#f5f3ff]/90 px-3.5 py-1.5 text-[12px] font-semibold text-[#5b3fd6] shadow-xs backdrop-blur-md transition hover:bg-white sm:inline-flex"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Resume Discovery</span>
            </Link>
          ) : null}
          <Link
            href="/client/dashboard"
            className="inline-flex items-center gap-1.5 rounded-full border border-white/90 bg-white/75 px-3.5 py-1.5 text-[12.5px] font-semibold text-[#1e293b] shadow-xs backdrop-blur-md transition hover:bg-white hover:text-[#5b3fd6]"
          >
            <LayoutDashboard className="h-3.5 w-3.5 text-[#7047EB]" />
            <span>My Dashboard</span>
          </Link>
          {user?.email ? (
            <span className="hidden rounded-full border border-white/90 bg-white/70 px-3 py-1.5 text-[12px] font-medium text-[#475569] backdrop-blur-md md:inline-block">
              {user.email}
            </span>
          ) : null}
          <button
            type="button"
            aria-label="Sign out"
            onClick={() => void handleLogout()}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/90 bg-white/75 px-3 py-1.5 text-[12px] font-semibold text-[#475569] shadow-xs backdrop-blur-md transition hover:bg-white hover:text-rose-600"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Sign Out</span>
          </button>
        </div>
      </header>

      {/* Main Hero & Floating Cards */}
      <main className="relative z-10 mx-auto flex w-full max-w-[1280px] flex-1 flex-col items-center justify-center px-4 pt-2 pb-10 sm:px-8">
        {/* Eyebrow Pill */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
          className="inline-flex items-center gap-2 rounded-full border border-white/90 bg-white/80 px-4 py-1.5 text-[12.5px] font-semibold text-[#334155] shadow-[0_6px_20px_-8px_rgba(37,99,235,0.2)] backdrop-blur-xl"
        >
          <Sparkles className="h-3.5 w-3.5 text-[#7047EB]" />
          <span>AI Project Discovery</span>
        </motion.div>

        {/* Central Heading & Description */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.42, delay: 0.05 }}
          className="mt-5 max-w-2xl text-center"
        >
          <h1 className="text-[clamp(2.15rem,4.3vw,3.55rem)] font-extrabold leading-[1.08] tracking-[-0.03em] text-[#0f172a]">
            Turn your idea into a <br className="hidden sm:inline" />
            clear{" "}
            <span className="bg-[linear-gradient(135deg,#2563EB_0%,#7047EB_100%)] bg-clip-text text-transparent">
              project plan
            </span>
          </h1>
          <p className="mx-auto mt-3.5 max-w-xl text-[15px] leading-relaxed text-[#475569] sm:text-[16px]">
            An AI business analyst that understands your idea, discovers real requirements, and prepares a
            developer-ready project brief.
          </p>
        </motion.div>

        {/* Prompt Stage + Surrounding Floating Glass Cards */}
        <div className="relative mt-8 flex w-full max-w-[1120px] items-center justify-center">
          {/* Decorative Connector Arcs on Desktop */}
          <svg
            aria-hidden="true"
            viewBox="0 0 1120 340"
            className="pointer-events-none absolute inset-0 hidden h-full w-full lg:block"
            fill="none"
          >
            <path d="M170 70 C 120 140, 120 210, 165 265" stroke="rgba(148,163,184,0.35)" strokeWidth="1.5" />
            <path d="M950 75 C 1005 140, 1005 215, 955 270" stroke="rgba(148,163,184,0.35)" strokeWidth="1.5" />
          </svg>

          {/* Left Floating Glass Cards */}
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, x: -16 }}
            animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, x: 0, y: [0, -5, 0] }}
            transition={
              prefersReducedMotion
                ? { duration: 0 }
                : { opacity: { duration: 0.5, delay: 0.12 }, y: { duration: 5, repeat: Infinity, ease: "easeInOut" } }
            }
            className="absolute top-3 left-2 hidden w-[148px] -rotate-2 rounded-[18px] border border-white/95 bg-white/75 p-4 text-center shadow-[0_16px_36px_-14px_rgba(37,99,235,0.22)] backdrop-blur-xl lg:block"
          >
            <div className="mx-auto flex h-9 w-9 items-center justify-center rounded-xl bg-[#eef2ff] text-[#2563EB]">
              <MessageSquare className="h-4.5 w-4.5" />
            </div>
            <p className="mt-2 text-[12.5px] font-bold leading-snug text-[#0f172a]">Discuss Your Idea</p>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, x: -16 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.5, delay: 0.18 }}
            className="absolute bottom-0 left-0 hidden w-[166px] rotate-1 rounded-[18px] border border-white/95 bg-white/78 p-4 text-center shadow-[0_16px_36px_-14px_rgba(112,71,235,0.22)] backdrop-blur-xl lg:block"
          >
            <div className="mx-auto flex h-9 w-9 items-center justify-center rounded-xl bg-[#f3e8ff] text-[#7047EB]">
              <Sparkles className="h-4.5 w-4.5" />
            </div>
            <p className="mt-2 text-[12.5px] font-bold leading-snug text-[#0f172a]">Discover Real Requirements</p>
          </motion.div>

          {/* Right Floating Glass Cards */}
          <motion.div
            initial={{ opacity: 0, x: 16 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.5, delay: 0.15 }}
            className="absolute top-2 right-2 hidden w-[150px] rotate-2 rounded-[18px] border border-white/95 bg-white/75 p-4 text-center shadow-[0_16px_36px_-14px_rgba(37,99,235,0.22)] backdrop-blur-xl lg:block"
          >
            <div className="mx-auto flex h-9 w-9 items-center justify-center rounded-xl bg-[#eef2ff] text-[#4F46E5]">
              <Layers className="h-4.5 w-4.5" />
            </div>
            <p className="mt-2 text-[12.5px] font-bold leading-snug text-[#0f172a]">Get a Project Report</p>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, x: 16 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.5, delay: 0.22 }}
            className="absolute right-0 bottom-0 hidden w-[166px] -rotate-1 rounded-[18px] border border-white/95 bg-white/78 p-4 text-center shadow-[0_16px_36px_-14px_rgba(112,71,235,0.22)] backdrop-blur-xl lg:block"
          >
            <div className="mx-auto flex h-9 w-9 items-center justify-center rounded-xl bg-[#f3e8ff] text-[#7047EB]">
              <Handshake className="h-4.5 w-4.5" />
            </div>
            <p className="mt-2 text-[12.5px] font-bold leading-snug text-[#0f172a]">Align with Your Developer</p>
          </motion.div>

          {/* Center Prompt Input Card */}
          <motion.form
            onSubmit={handleStartConversation}
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.08 }}
            className="relative z-10 w-full max-w-[680px] rounded-[24px] border border-white/95 bg-white/85 p-5 shadow-[0_24px_60px_-20px_rgba(37,99,235,0.24),inset_0_1px_0_rgba(255,255,255,0.95)] backdrop-blur-2xl sm:p-6"
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".txt,.md,.json,.csv,.pdf,.doc,.docx"
              onChange={handleFileChange}
              className="hidden"
            />

            <textarea
              ref={textareaRef}
              rows={4}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder={
                "Tell me about your business or project idea...\n(e.g. an online store for clothing with delivery, payments and inventory)"
              }
              className="w-full resize-none overflow-y-auto bg-transparent text-[15px] leading-relaxed text-[#0f172a] placeholder:text-[#64748b] focus:outline-none"
            />

            {attachments.length > 0 ? (
              <div className="mt-2 flex flex-wrap gap-2">
                {attachments.map((file, idx) => (
                  <span
                    key={`${file.name}-${idx}`}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#ddd6fe] bg-[#f5f3ff] px-3 py-1 text-[11.5px] font-semibold text-[#5b3fd6]"
                  >
                    <FileText className="h-3 w-3" />
                    <span>{file.name}</span>
                    <button
                      type="button"
                      onClick={() => setAttachments((prev) => prev.filter((_, i) => i !== idx))}
                      className="cursor-pointer rounded-full p-0.5 hover:bg-white/80"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            ) : null}

            {showExamples ? (
              <div className="mt-3 space-y-1.5 rounded-[14px] border border-slate-200/80 bg-white/95 p-3 shadow-md">
                <div className="flex items-center justify-between px-1">
                  <span className="text-[11px] font-bold tracking-wide text-[#64748b] uppercase">Example Ideas</span>
                  <button
                    type="button"
                    onClick={() => setShowExamples(false)}
                    className="cursor-pointer text-[11px] font-semibold text-[#64748b] hover:text-[#0f172a]"
                  >
                    Close
                  </button>
                </div>
                {EXAMPLE_IDEAS.map((ex) => (
                  <button
                    key={ex.title}
                    type="button"
                    onClick={() => {
                      setPrompt(ex.prompt);
                      setShowExamples(false);
                      setError(null);
                    }}
                    className="block w-full cursor-pointer rounded-lg px-2.5 py-2 text-left transition hover:bg-[#f5f3ff]"
                  >
                    <p className="text-[12.5px] font-bold text-[#0f172a]">{ex.title}</p>
                    <p className="line-clamp-1 text-[11.5px] text-[#475569]">{ex.prompt}</p>
                  </button>
                ))}
              </div>
            ) : null}

            {error ? (
              <div className="mt-3 flex items-center gap-2 rounded-[10px] border border-rose-200 bg-rose-50 px-3 py-2 text-[12.5px] text-rose-900">
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
                <span>{error}</span>
              </div>
            ) : null}

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleAttachClick}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-slate-200/90 bg-slate-50/90 px-3.5 py-1.5 text-[12.5px] font-semibold text-[#334155] transition hover:bg-white hover:text-[#0f172a]"
                >
                  <Paperclip className="h-3.5 w-3.5" />
                  <span>Attach</span>
                </button>
                <button
                  type="button"
                  onClick={handleVoiceToggle}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[12.5px] font-semibold transition ${
                    listening
                      ? "border-rose-300 bg-rose-50 text-rose-700"
                      : "border-slate-200/90 bg-slate-50/90 text-[#334155] hover:bg-white hover:text-[#0f172a]"
                  }`}
                >
                  {listening ? <MicOff className="h-3.5 w-3.5 animate-pulse" /> : <Mic className="h-3.5 w-3.5" />}
                  <span>{listening ? "Listening..." : "Voice"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowExamples((v) => !v)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-slate-200/90 bg-slate-50/90 px-3.5 py-1.5 text-[12.5px] font-semibold text-[#334155] transition hover:bg-white hover:text-[#0f172a]"
                >
                  <Lightbulb className="h-3.5 w-3.5" />
                  <span>Example Ideas</span>
                </button>
              </div>

              <GradientButton type="submit" disabled={submitting} className="rounded-full px-5 py-2.5">
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Starting...</span>
                  </>
                ) : (
                  <>
                    <span>{hasPendingStart ? "Retry Conversation" : "Start Conversation"}</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </GradientButton>
            </div>
          </motion.form>
        </div>

        {/* Bottom Discovery Process Strip */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.25 }}
          className="mt-10 flex flex-wrap items-center justify-center gap-3 sm:gap-4"
        >
          <div className="inline-flex items-center gap-2 rounded-full border border-white/90 bg-white/75 px-4 py-2 text-[12.5px] font-semibold text-[#1e293b] shadow-xs backdrop-blur-md">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#f3e8ff] text-[#7047EB]">
              <MessageSquare className="h-3.5 w-3.5" />
            </span>
            <span>Discuss with AI</span>
          </div>
          <ChevronRight className="h-4 w-4 text-[#94a3b8]" />
          <div className="inline-flex items-center gap-2 rounded-full border border-white/90 bg-white/75 px-4 py-2 text-[12.5px] font-semibold text-[#1e293b] shadow-xs backdrop-blur-md">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#eef2ff] text-[#2563EB]">
              <Layers className="h-3.5 w-3.5" />
            </span>
            <span>Get a Project Report</span>
          </div>
          <ChevronRight className="h-4 w-4 text-[#94a3b8]" />
          <div className="inline-flex items-center gap-2 rounded-full border border-white/90 bg-white/75 px-4 py-2 text-[12.5px] font-semibold text-[#1e293b] shadow-xs backdrop-blur-md">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#f3e8ff] text-[#7047EB]">
              <Handshake className="h-3.5 w-3.5" />
            </span>
            <span>Confirm &amp; Build</span>
          </div>
        </motion.div>
      </main>
    </div>
  );
}
