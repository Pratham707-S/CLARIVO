"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Code2, KeyRound, Sparkles, User } from "lucide-react";
import { CenterLightBeam } from "@/components/backgrounds/CenterLightBeam";
import { ExperimentABackground } from "@/components/backgrounds/ExperimentABackground";
import { clarivoApi } from "@/lib/api";
import { resolveClientInvitationTarget } from "@/lib/client/resolve-client-invitation";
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
      const me = await clarivoApi.auth.me();
      if (me.user.role === "CLIENT") {
        router.push("/login?role=developer&next=/dashboard");
      } else {
        router.push("/dashboard");
      }
    } catch {
      router.push("/login?role=developer&next=/dashboard");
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
      const me = await clarivoApi.auth.me();
      const { projects } = await clarivoApi.projects.list(undefined, "client");
      if (projects.length > 0) {
        router.push("/client/entry");
        return;
      }
      if (me.user.role === "CLIENT") {
        router.push("/client/dashboard");
        return;
      }
      setShowClientAccessPanel(true);
      setClientNotice(
        "Create a Client account or paste a project invitation link from your developer below.",
      );
    } catch {
      setShowClientAccessPanel(true);
    } finally {
      setClientLoading(false);
    }
  }

  function handleClientTokenSubmit() {
    const target = resolveClientInvitationTarget(intakeTokenInput);
    if (!target) {
      setClientNotice("Please paste a valid project invitation link or code from your developer.");
      return;
    }
    router.push(target);
  }

  return (
    <div className="relative min-h-dvh w-full overflow-x-hidden">
      <ExperimentABackground paused />
      <CenterLightBeam refined className="top-[160px] sm:top-[195px] z-0" />

      <OnboardingHeader />

      <main className="relative z-10 mx-auto flex w-full max-w-[1360px] flex-col items-center px-5 pt-4 pb-10 sm:px-8 sm:pt-7">
        {/* Eyebrow pill */}
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.35 }}
          className="inline-flex items-center gap-2 rounded-full border border-white/85 bg-white/55 px-4 py-1.5 text-[11.5px] font-bold tracking-[0.14em] text-[#2563EB] uppercase shadow-[0_6px_18px_-8px_rgba(37,99,235,0.2),inset_0_1px_0_rgba(255,255,255,0.9)] backdrop-blur-xl"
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
          <h1 className="font-display text-[clamp(2.15rem,4.4vw,3.65rem)] font-bold leading-[1.06] tracking-[-0.03em] text-[#10152E]">
            Great projects begin with <span className="clarivo-gradient-accent">clarity.</span>
          </h1>
          <p className="mt-2.5 text-[16px] font-medium text-[#475569] sm:text-[18px]">
            Choose how you&apos;d like to experience CLARIVO.
          </p>
        </motion.div>

        {/* Wide Side-by-Side Glass Role Cards */}
        <div className="mt-8 grid w-full max-w-[1260px] grid-cols-1 gap-6 lg:grid-cols-2 lg:gap-7">
          <RoleCard
            variant="developer"
            delay={0.12}
            icon={<Code2 className="h-5 w-5" />}
            title="I build things for clients"
            description="Understand client needs, discover requirements and build with confidence in one central Developer Portal."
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
            icon={<User className="h-5 w-5" />}
            title="I want to build something"
            description="Share your vision and let AI turn your ideas into clear project requirements."
            highlights={["Personal AI Business Analyst.", "Intelligent project discovery.", "Clear project scope."]}
            ctaLabel="Continue as Client"
            loading={clientLoading}
            onAction={handleContinueClient}
            footerSlot={
              showClientAccessPanel ? (
                <div className="mt-5 rounded-2xl border border-white/85 bg-white/70 p-4 text-left shadow-xs backdrop-blur-md">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200/70">
                    <div>
                      <p className="text-[12.5px] font-semibold text-[#10152E]">Independent Client Account</p>
                      <p className="text-[11.5px] text-[#526080]">No developer invitation required to register.</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Link
                        href="/signup?role=client&next=/client/dashboard"
                        className="rounded-lg bg-[#7047EB] px-3 py-1.5 text-[12px] font-semibold text-white hover:brightness-105"
                      >
                        Create Client Account
                      </Link>
                      <Link
                        href="/login?role=client&next=/client/dashboard"
                        className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[12px] font-semibold text-[#10152E] hover:bg-slate-50"
                      >
                        Sign In
                      </Link>
                    </div>
                  </div>

                  <p className="mt-3 text-[12.5px] font-semibold text-[#10152E]">Or Open a Project Invitation</p>
                  <p className="mt-0.5 text-[12px] text-[#526080]">
                    {clientNotice ??
                      "If a developer already sent you a project invitation link or code, paste it here."}
                  </p>
                  <div className="mt-2.5 flex gap-2">
                    <div className="relative flex-1">
                      <KeyRound className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={intakeTokenInput}
                        onChange={(e) => setIntakeTokenInput(e.target.value)}
                        placeholder="Paste your invitation link or code..."
                        aria-label="Project invitation link or code"
                        className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pr-2.5 pl-8 text-[12.5px] text-[#10152E] focus:border-[#7047EB] focus:outline-none"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleClientTokenSubmit}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[#0f172a] px-3.5 py-1.5 text-[12.5px] font-semibold text-white hover:bg-slate-800"
                    >
                      <span>Open Project</span>
                      <ArrowRight className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              ) : null
            }
          />
        </div>

        {/* Floating Interactive Judge Demo Capsule */}
        <DemoAccess />
      </main>
    </div>
  );
}
