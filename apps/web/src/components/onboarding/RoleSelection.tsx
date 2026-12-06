"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Code2, KeyRound, Sparkles, User } from "lucide-react";
import { CenterLightBeam } from "@/components/backgrounds/CenterLightBeam";
import { ExperimentABackground } from "@/components/backgrounds/ExperimentABackground";
import { clarivoApi } from "@/lib/api";
import { DemoAccess } from "./DemoAccess";
import { OnboardingHeader } from "./OnboardingHeader";
import { RoleCard } from "./RoleCard";

export function RoleSelection() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const prefersReducedMotion = useReducedMotion();

  const [devLoading, setDevLoading] = useState(false);
  const [clientLoading, setClientLoading] = useState(false);
  const [showClientAccessPanel, setShowClientAccessPanel] = useState(false);
  const [intakeTokenInput, setIntakeTokenInput] = useState("");
  const [clientNotice, setClientNotice] = useState<string | null>(null);

  async function handleContinueDeveloper() {
    setDevLoading(true);
    try {
      await clarivoApi.auth.me();
      router.push("/dashboard");
    } catch {
      router.push("/login?next=/dashboard");
    } finally {
      setDevLoading(false);
    }
  }

  async function handleContinueClient() {
    const urlToken = searchParams.get("token")?.trim();
    if (urlToken) {
      router.push(`/client/intake?token=${encodeURIComponent(urlToken)}`);
      return;
    }

    setClientLoading(true);
    setClientNotice(null);
    try {
      await clarivoApi.auth.me();
      const { projects } = await clarivoApi.projects.list();
      if (projects.length > 0) {
        router.push("/client/dashboard");
        return;
      }
      setShowClientAccessPanel(true);
      setClientNotice("No active client project found on your account yet. Enter an intake token or sign in.");
    } catch {
      setShowClientAccessPanel(true);
    } finally {
      setClientLoading(false);
    }
  }

  function handleClientTokenSubmit() {
    const token = intakeTokenInput.trim();
    if (!token) {
      setClientNotice("Please paste your project intake token to start or resume your AI discovery session.");
      return;
    }
    router.push(`/client/intake?token=${encodeURIComponent(token)}`);
  }

  return (
    <div className="relative min-h-dvh w-full overflow-x-hidden">
      <ExperimentABackground paused />
      <CenterLightBeam refined className="top-[180px] sm:top-[220px] z-0" />

      <OnboardingHeader />

      <main className="relative z-10 mx-auto flex w-full max-w-[1120px] flex-col items-center px-5 pt-6 pb-14 sm:px-8 sm:pt-10">
        {/* Eyebrow pill */}
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.35 }}
          className="inline-flex items-center gap-2 rounded-full border border-white/90 bg-white/75 px-3.5 py-1.5 text-[11px] font-bold tracking-[0.14em] text-[#2563EB] uppercase shadow-[0_6px_18px_-8px_rgba(37,99,235,0.2)] backdrop-blur-md"
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span>YOUR JOURNEY STARTS HERE</span>
        </motion.div>

        {/* Main Heading */}
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.42, delay: 0.06 }}
          className="mt-4 text-center"
        >
          <h1 className="font-display text-[clamp(2rem,4.6vw,3.35rem)] font-bold leading-[1.08] tracking-[-0.03em] text-[#10152E]">
            Great projects begin with <span className="clarivo-gradient-accent">clarity.</span>
          </h1>
          <p className="mt-2.5 text-[15px] font-medium text-[#526080] sm:text-[16.5px]">
            Choose how you&apos;d like to experience CLARIVO.
          </p>
        </motion.div>

        {/* Side-by-side Role Cards */}
        <div className="mt-8 grid w-full max-w-[920px] grid-cols-1 gap-6 lg:grid-cols-2">
          <RoleCard
            variant="developer"
            delay={0.12}
            icon={<Code2 className="h-5 w-5" />}
            title="I'm a Developer"
            description="Understand client needs, discover requirements and build with confidence."
            highlights={[
              "AI-powered requirement analysis.",
              "Autonomous client interviews.",
              "Automatic project reports.",
            ]}
            ctaLabel="Continue as Developer"
            loading={devLoading}
            onAction={handleContinueDeveloper}
          />

          <RoleCard
            variant="client"
            delay={0.18}
            icon={<User className="h-5 w-5 text-[#7047EB]" />}
            title="I'm a Client"
            description="Share your vision and let AI turn your ideas into clear project requirements."
            highlights={["Personal AI Business Analyst.", "Intelligent project discovery.", "Clear project scope."]}
            ctaLabel="Continue as Client"
            loading={clientLoading}
            onAction={handleContinueClient}
            footerSlot={
              showClientAccessPanel ? (
                <div className="mt-4 rounded-2xl border border-white/90 bg-white/80 p-3.5 text-left shadow-xs">
                  <p className="text-[12px] font-semibold text-[#10152E]">Client Access Required</p>
                  <p className="mt-0.5 text-[11.5px] text-[#526080]">
                    {clientNotice ?? "Enter your secure intake token or sign in to access your project workspace."}
                  </p>
                  <div className="mt-2.5 flex gap-2">
                    <div className="relative flex-1">
                      <KeyRound className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={intakeTokenInput}
                        onChange={(e) => setIntakeTokenInput(e.target.value)}
                        placeholder="Paste intake token..."
                        aria-label="Client intake token"
                        className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pr-2.5 pl-8 text-[12px] text-[#10152E] focus:border-[#7047EB] focus:outline-none"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleClientTokenSubmit}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[#7047EB] px-3 py-1.5 text-[12px] font-semibold text-white hover:brightness-105"
                    >
                      <span>Open</span>
                      <ArrowRight className="h-3 w-3" />
                    </button>
                  </div>
                  <div className="mt-2 flex items-center justify-between text-[11.5px]">
                    <Link href="/login?next=/client/dashboard" className="font-semibold text-[#2563EB] hover:underline">
                      Sign in as existing client →
                    </Link>
                  </div>
                </div>
              ) : null
            }
          />
        </div>

        {/* Interactive Judge Demo Section */}
        <DemoAccess />
      </main>
    </div>
  );
}
