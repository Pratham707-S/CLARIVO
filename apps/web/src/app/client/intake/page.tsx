"use client";

import { Suspense, useEffect, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import { AlertCircle, ArrowRight, CheckCircle2, KeyRound, Loader2, ShieldCheck, Sparkles } from "lucide-react";
import { DashboardBackground } from "@/components/dashboard/DashboardBackground";
import { GlassCard, GradientButton } from "@/components/dashboard/glass-primitives";
import { ClarivoLogo } from "@/components/shared/ClarivoLogo";
import { publicIntakeApi } from "@/lib/api/intake-endpoints";
import { ClarivoApiError } from "@/lib/api/errors";
import type { PublicIntakeStartPayload } from "@/lib/api/client-portal";
import {
  createIdempotencyKey,
  loadStoredIntakeSession,
  saveStoredIntakeSession,
  type StoredIntakeMessage,
} from "@/lib/client/intake-session-store";

const IDEA_STARTERS = [
  {
    label: "Clothing E-Commerce",
    projectName: "Clothing E-commerce Website",
    content:
      "I want an online store for my clothing business. Customers should be able to browse products by category, choose sizes and colors, add items to a cart, and pay securely online.",
  },
  {
    label: "Clinic Booking App",
    projectName: "Patient Appointment Portal",
    content:
      "We run a dental clinic and need a web portal where patients can book appointments, pick their dentist, receive reminders, and upload insurance details before their visit.",
  },
  {
    label: "B2B Service Portal",
    projectName: "Client Onboarding & Billing Portal",
    content:
      "I run a consulting agency and want a portal where clients can submit project requests, track deliverables, approve milestones, and view invoices in one place.",
  },
];

function IntakeContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlToken = searchParams.get("token")?.trim() ?? "";

  const [linkToken, setLinkToken] = useState(urlToken);
  const [projectName, setProjectName] = useState("");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<{ code?: string; message: string } | null>(null);
  const [existingSessionAvailable, setExistingSessionAvailable] = useState(false);

  useEffect(() => {
    if (urlToken) setLinkToken(urlToken);
    const existing = loadStoredIntakeSession();
    if (existing && existing.session?.status !== "COMPLETED") {
      setExistingSessionAvailable(true);
    }
  }, [urlToken]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    const trimmedToken = linkToken.trim();
    const trimmedName = projectName.trim();
    const trimmedDesc = description.trim();

    if (!trimmedToken) {
      setError({ message: "An authorized intake link token is required to start your project discovery." });
      return;
    }
    if (!trimmedName) {
      setError({ message: "Please enter a name for your project or business." });
      return;
    }
    if (trimmedDesc.length < 20) {
      setError({
        message:
          "Please describe your business or project in at least 20 characters so CLARIVO can understand your goals.",
      });
      return;
    }

    setSubmitting(true);
    const idempotencyKey = createIdempotencyKey("intake-start");

    try {
      const payload = (await publicIntakeApi.start(
        trimmedToken,
        { projectName: trimmedName, content: trimmedDesc },
        idempotencyKey,
      )) as PublicIntakeStartPayload;

      const { sessionToken, response } = payload;
      const now = new Date().toISOString();
      const interpretation = response.response?.interpretation;

      const assistantReply =
        interpretation?.assistantMessage ||
        response.session.currentQuestion?.question ||
        "Thank you for sharing your vision! Let's explore a few key details to shape your project plan.";

      const initialMessages: StoredIntakeMessage[] = [
        {
          id: `welcome-${Date.now()}`,
          role: "ASSISTANT",
          content:
            "Welcome to CLARIVO! I'm your AI Business Analyst. Tell me about your business and what you're looking to build — no technical knowledge needed.",
          createdAt: now,
        },
        {
          id: `client-init-${Date.now()}`,
          role: "CLIENT",
          content: trimmedDesc,
          createdAt: now,
        },
        {
          id: `ai-init-${response.response?.id ?? Date.now()}`,
          role: "ASSISTANT",
          content: assistantReply,
          createdAt: now,
          intent: interpretation?.intent,
          questionPrompt: response.session.currentQuestion?.question ?? null,
          questionPriority: response.session.currentQuestion?.priority ?? null,
        },
      ];

      saveStoredIntakeSession({
        mode: "public",
        linkToken: trimmedToken,
        sessionToken,
        sessionId: response.session.id,
        projectId: response.session.projectId,
        projectName: trimmedName,
        session: response.session,
        requirements: response.requirements ?? [],
        report: response.report ?? null,
        lastInterpretation: interpretation ?? null,
        messages: initialMessages,
        updatedAt: now,
      });

      router.push("/client/interview");
    } catch (err) {
      if (err instanceof ClarivoApiError) {
        if (err.code === "INTAKE_LINK_INVALID" || err.status === 403) {
          setError({
            code: err.code,
            message:
              "This intake link is invalid, expired, or has been revoked. Please request a new authorized link from your developer.",
          });
        } else if (err.code === "INTAKE_ALREADY_STARTED" || err.status === 409) {
          setError({
            code: err.code,
            message:
              "An intake session was already started with this request. You can resume your active session or adjust your description.",
          });
        } else if (err.status === 503 || err.code.startsWith("AI_")) {
          setError({
            code: err.code,
            message:
              "CLARIVO AI is temporarily busy. Your description is preserved below — please click Start Conversation to retry.",
          });
        } else {
          setError({ code: err.code, message: err.message });
        }
      } else {
        setError({ message: "Unable to reach the CLARIVO server. Please check your connection and try again." });
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="relative min-h-dvh overflow-x-hidden text-[#0f172a]">
      <DashboardBackground />

      <header className="mx-auto flex max-w-5xl items-center justify-between px-4 py-5 sm:px-6">
        <div className="flex items-center gap-3">
          <ClarivoLogo href="/" />
          <span className="rounded-full border border-white/85 bg-white/70 px-2.5 py-0.5 text-[11px] font-semibold text-[#5b3fd6] shadow-xs">
            Client Portal
          </span>
        </div>

        {existingSessionAvailable ? (
          <button
            type="button"
            onClick={() => router.push("/client/interview")}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#7047EB]/30 bg-white/85 px-3.5 py-1.5 text-[12.5px] font-semibold text-[#5b3fd6] shadow-xs transition hover:bg-white"
          >
            <span>Resume Active Discovery</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        ) : null}
      </header>

      <main className="mx-auto max-w-3xl px-4 pt-4 pb-16 sm:px-6">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="text-center"
        >
          <div className="mx-auto inline-flex items-center gap-2 rounded-full border border-white/90 bg-white/75 px-3.5 py-1.5 text-[12px] font-semibold text-[#5b3fd6] shadow-xs backdrop-blur-md">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Autonomous AI Business Analyst</span>
          </div>

          <h1 className="mt-4 text-[30px] font-extrabold tracking-tight text-[#0f172a] sm:text-[38px]">
            Tell CLARIVO about your project
          </h1>
          <p className="mx-auto mt-3 max-w-xl text-[15px] leading-relaxed text-[#475569]">
            Describe your business idea in plain language. CLARIVO will ask smart follow-up questions, uncover hidden
            requirements, and prepare a clear project blueprint for your developer.
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
          className="mt-8"
        >
          <GlassCard strong className="p-6 sm:p-8">
            <form onSubmit={handleSubmit} className="space-y-5">
              {!urlToken ? (
                <div>
                  <label
                    htmlFor="intake-token"
                    className="mb-1.5 flex items-center gap-1.5 text-[13px] font-semibold text-[#1e293b]"
                  >
                    <KeyRound className="h-3.5 w-3.5 text-[#7047EB]" />
                    <span>Authorized Intake Token</span>
                  </label>
                  <input
                    id="intake-token"
                    type="text"
                    value={linkToken}
                    onChange={(e) => setLinkToken(e.target.value)}
                    placeholder="Paste the intake token from your developer's link..."
                    className="w-full rounded-[12px] border border-white/90 bg-white/85 px-4 py-2.5 text-[14px] text-[#0f172a] placeholder:text-[#94a3b8] shadow-xs focus:border-[#7047EB] focus:outline-none"
                  />
                </div>
              ) : (
                <div className="flex items-center justify-between rounded-[12px] border border-emerald-200/80 bg-emerald-50/75 px-3.5 py-2.5 text-[12.5px] text-emerald-900">
                  <span className="flex items-center gap-2 font-medium">
                    <ShieldCheck className="h-4 w-4 text-emerald-600" />
                    Authorized intake link verified
                  </span>
                  <span className="font-mono text-[11px] text-emerald-700">Ready to start</span>
                </div>
              )}

              <div>
                <label htmlFor="project-name" className="mb-1.5 block text-[13px] font-semibold text-[#1e293b]">
                  Project or Business Name
                </label>
                <input
                  id="project-name"
                  type="text"
                  maxLength={200}
                  value={projectName}
                  onChange={(e) => setProjectName(e.target.value)}
                  placeholder="e.g., Clothing E-commerce Website"
                  className="w-full rounded-[12px] border border-white/90 bg-white/85 px-4 py-2.5 text-[14px] text-[#0f172a] placeholder:text-[#94a3b8] shadow-xs focus:border-[#7047EB] focus:outline-none"
                />
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label htmlFor="project-description" className="text-[13px] font-semibold text-[#1e293b]">
                    Describe your business or what you want to build
                  </label>
                  <span className="text-[11.5px] text-[#64748b]">{description.trim().length} / 20+ chars</span>
                </div>
                <textarea
                  id="project-description"
                  rows={5}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="I want an online store for my clothing business where customers can browse items, pick sizes and colors, and pay online..."
                  className="w-full resize-y rounded-[14px] border border-white/90 bg-white/85 px-4 py-3 text-[14px] leading-relaxed text-[#0f172a] placeholder:text-[#94a3b8] shadow-xs focus:border-[#7047EB] focus:outline-none"
                />
              </div>

              {/* Example starter chips */}
              <div className="space-y-2">
                <p className="text-[11.5px] font-semibold tracking-wide text-[#64748b] uppercase">
                  Need inspiration? Try an example:
                </p>
                <div className="flex flex-wrap gap-2">
                  {IDEA_STARTERS.map((starter) => (
                    <button
                      key={starter.label}
                      type="button"
                      onClick={() => {
                        setProjectName(starter.projectName);
                        setDescription(starter.content);
                        setError(null);
                      }}
                      className="cursor-pointer rounded-full border border-white/90 bg-white/75 px-3 py-1 text-[12px] font-medium text-[#334155] shadow-xs transition hover:border-[#7047EB]/40 hover:bg-white hover:text-[#5b3fd6]"
                    >
                      + {starter.label}
                    </button>
                  ))}
                </div>
              </div>

              {error ? (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-[12px] border border-rose-200 bg-rose-50/90 p-3.5 text-[13px] text-rose-900"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  <div className="space-y-1">
                    <p className="font-medium">{error.message}</p>
                    {error.code ? <p className="font-mono text-[11px] text-rose-700">Code: {error.code}</p> : null}
                  </div>
                </div>
              ) : null}

              <div className="flex flex-col-reverse items-center justify-between gap-4 border-t border-slate-200/60 pt-4 sm:flex-row">
                <div className="flex items-center gap-4 text-[12px] text-[#475569]">
                  <span className="inline-flex items-center gap-1">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    No technical jargon
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    Auto-saved discovery
                  </span>
                </div>

                <GradientButton type="submit" disabled={submitting} className="w-full px-6 py-2.5 sm:w-auto">
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Initializing Discovery...</span>
                    </>
                  ) : (
                    <>
                      <span>Start Conversation</span>
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </GradientButton>
              </div>
            </form>
          </GlassCard>
        </motion.div>
      </main>
    </div>
  );
}

export default function ClientIntakePage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-[#EEF2FF]" />}>
      <IntakeContent />
    </Suspense>
  );
}
