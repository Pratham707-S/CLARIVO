"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { AlertCircle, ArrowRight, FolderKanban, Lock, RefreshCw, Sparkles } from "lucide-react";
import { ClientShell } from "@/components/client/ClientShell";
import { ClientStepGuide } from "@/components/client/ClientStepGuide";
import { ProjectConversationPanel } from "@/components/shared/ProjectConversationPanel";
import { GlassCard, GradientButton } from "@/components/dashboard/glass-primitives";
import { ProjectJourneyStepper, PROJECT_STAGES } from "@/components/client/overview/ProjectJourneyStepper";
import { ProjectOverviewSkeleton } from "@/components/client/overview/ProjectOverviewSkeleton";
import {
  CoreFeaturesCard,
  ProjectNextActionCard,
  RecentActivityCard,
} from "@/components/client/overview/ProjectSections";
import { ProjectStatsGrid } from "@/components/client/overview/ProjectStatsGrid";
import { ProjectSummaryHero } from "@/components/client/overview/ProjectSummaryHero";
import { useClientPortalData } from "@/hooks/use-client-portal";
import { computeClientOpenCounts } from "@/lib/client/clarification-counts";
import { extractRecordedProjectFacts } from "@/lib/client/extract-project-facts";

export default function ClientDashboardPage() {
  const prefersReducedMotion = useReducedMotion();
  const {
    loading,
    error,
    user,
    projects,
    selectedProjectId,
    setSelectedProjectId,
    clientView,
    actions,
    intakeSession,
    refresh,
  } = useClientPortalData();

  const selectedProject = projects.find((p) => p.id === selectedProjectId) ?? null;
  const activeProjectName =
    clientView?.project?.name ?? selectedProject?.name ?? intakeSession?.projectName ?? "Your Project";
  const activeStatus = clientView?.session?.status ?? intakeSession?.session?.status ?? null;
  const requirements = clientView?.requirements ?? intakeSession?.requirements ?? [];
  const brief = clientView?.brief ?? null;
  const agreement = clientView?.agreement ?? null;
  const latestSharedSnapshot = clientView?.latestSharedSnapshot ?? null;
  const activity = clientView?.activity ?? [];
  const aiSummary = intakeSession?.lastInterpretation?.summary ?? brief?.objective ?? null;
  const reportStatus = clientView?.report?.status ?? intakeSession?.report?.status ?? null;
  const facts = extractRecordedProjectFacts({
    briefContent: brief ? (brief as unknown as Record<string, unknown>) : null,
    messages:
      intakeSession?.projectId === selectedProjectId
        ? intakeSession.messages.filter((message) => message.role === "CLIENT")
        : [],
    requirements,
  });

  const totalRequirements = requirements.length;
  const confirmedRequirements = requirements.filter((r) => r.classification === "CONFIRMED").length;
  const aiSuggestions = requirements.filter((r) => r.classification === "SUGGESTED").length;
  const openCounts = computeClientOpenCounts(clientView, actions, selectedProjectId);
  const pendingDecisions = openCounts.openQuestionsCount;
  const totalNextStepsCount = openCounts.totalNextStepsCount;

  // Derive lifecycle stage index strictly from backend states
  const activeStageIndex =
    agreement?.status === "APPROVED"
      ? 5
      : latestSharedSnapshot
        ? 4
        : reportStatus === "SUCCEEDED"
          ? 3
          : activeStatus === "COMPLETED" || reportStatus === "PENDING" || reportStatus === "RUNNING"
            ? 2
            : activeStatus || intakeSession
              ? 1
              : 0;

  const stageLabels: readonly string[] = PROJECT_STAGES;
  const stageLabel =
    activeStageIndex >= stageLabels.length ? "Agreement Complete" : (stageLabels[activeStageIndex] ?? "Discovery");

  const categoryLabel = requirements.some((r) => r.category === "FUNCTIONAL")
    ? "Software Discovery"
    : "AI Project Discovery";

  const createdAt = clientView?.project?.createdAt ?? selectedProject?.createdAt ?? null;
  const timestamps = [
    clientView?.project?.updatedAt,
    clientView?.session?.updatedAt,
    clientView?.brief?.updatedAt,
    clientView?.report?.updatedAt,
    activity[0]?.createdAt,
    intakeSession?.updatedAt,
  ].filter((t): t is string => Boolean(t));
  const updatedAt = timestamps.sort((a, b) => new Date(b).getTime() - new Date(a).getTime())[0] ?? null;

  const refreshButton = (
    <button
      type="button"
      onClick={() => void refresh()}
      aria-label="Refresh project overview"
      className="inline-flex cursor-pointer items-center gap-1.5 rounded-[10px] border border-white/90 bg-white/85 px-3 py-1.5 text-[12.5px] font-semibold text-[#334155] shadow-xs transition hover:bg-white"
    >
      <RefreshCw className="h-3.5 w-3.5" />
      <span className="hidden sm:inline">Refresh</span>
    </button>
  );

  if (loading) {
    return (
      <ClientShell
        title="Project Overview"
        subtitle="Everything about your project in one place."
        headerRight={
          <div className="flex items-center gap-2">
            {selectedProjectId ? (
              <Link
                href={`/client/entry?projectId=${encodeURIComponent(selectedProjectId)}`}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#cdd8ff] bg-white/90 px-3 py-1.5 text-[12px] font-semibold text-[#2563EB] shadow-xs transition hover:border-[#2563EB]"
              >
                <span>Website / Telegram</span>
              </Link>
            ) : null}
            {refreshButton}
          </div>
        }
      >
        <ProjectOverviewSkeleton />
      </ClientShell>
    );
  }

  if (error) {
    return (
      <ClientShell
        title="Project Overview"
        subtitle="Everything about your project in one place."
        headerRight={
          <div className="flex items-center gap-2">
            {selectedProjectId ? (
              <Link
                href={`/client/entry?projectId=${encodeURIComponent(selectedProjectId)}`}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#cdd8ff] bg-white/90 px-3 py-1.5 text-[12px] font-semibold text-[#2563EB] shadow-xs transition hover:border-[#2563EB]"
              >
                <span>Website / Telegram</span>
              </Link>
            ) : null}
            {refreshButton}
          </div>
        }
      >
        <div className="flex min-h-[calc(100dvh-160px)] items-center justify-center px-2">
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className="w-full max-w-lg"
          >
            <GlassCard strong className="p-8 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
                <AlertCircle className="h-6 w-6" />
              </div>
              <h2 className="mt-4 text-[20px] font-bold text-[#0f172a]">Unable to load your project</h2>
              <p className="mt-2 text-[14px] leading-relaxed text-[#475569]">
                {error || "We couldn't load your project information. Please try again."}
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <GradientButton onClick={() => void refresh()} className="rounded-full px-6 py-2.5">
                  <RefreshCw className="h-4 w-4" />
                  <span>Try Again</span>
                </GradientButton>
                <Link
                  href="/client/home"
                  className="inline-flex items-center rounded-full border border-slate-200 bg-white px-5 py-2.5 text-[13px] font-semibold text-[#0f172a] hover:bg-slate-50"
                >
                  My Workspace
                </Link>
              </div>
            </GlassCard>
          </motion.div>
        </div>
      </ClientShell>
    );
  }

  if (!user && !intakeSession) {
    return (
      <ClientShell title="Project Overview" subtitle="Everything about your project in one place.">
        <div className="flex min-h-[calc(100dvh-160px)] items-center justify-center px-2">
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className="w-full max-w-lg"
          >
            <GlassCard strong className="p-8 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[linear-gradient(135deg,#EEF2FF_0%,#F3E8FF_100%)] text-[#7C3AED] shadow-xs">
                <Lock className="h-6 w-6" />
              </div>
              <h2 className="mt-4 text-[20px] font-bold text-[#0f172a]">Sign in to view your project</h2>
              <p className="mt-2 text-[14px] leading-relaxed text-[#475569]">
                You&apos;re currently not signed in. Sign in to access your project overview, requirements, and project
                progress.
              </p>
              <div className="mt-6 flex justify-center">
                <Link href="/login?next=/client/dashboard">
                  <GradientButton className="rounded-full px-6 py-2.5">
                    <span>Sign In</span>
                    <ArrowRight className="h-4 w-4" />
                  </GradientButton>
                </Link>
              </div>
              <p className="mt-4 text-[12px] text-[#64748b]">
                Your project workspace will be available after signing in.
              </p>
            </GlassCard>
          </motion.div>
        </div>
      </ClientShell>
    );
  }

  if (user && projects.length === 0 && !intakeSession) {
    return (
      <ClientShell
        title="Project Overview"
        subtitle="Everything about your project in one place."
        headerRight={
          <div className="flex items-center gap-2">
            {selectedProjectId ? (
              <Link
                href={`/client/entry?projectId=${encodeURIComponent(selectedProjectId)}`}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#cdd8ff] bg-white/90 px-3 py-1.5 text-[12px] font-semibold text-[#2563EB] shadow-xs transition hover:border-[#2563EB]"
              >
                <span>Website / Telegram</span>
              </Link>
            ) : null}
            {refreshButton}
          </div>
        }
      >
        <div className="flex min-h-[calc(100dvh-160px)] items-center justify-center px-2">
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className="w-full max-w-lg"
          >
            <GlassCard strong className="p-8 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[linear-gradient(135deg,#EEF2FF_0%,#F3E8FF_100%)] text-[#7C3AED] shadow-xs">
                <FolderKanban className="h-6 w-6" />
              </div>
              <h2 className="mt-4 text-[20px] font-bold text-[#0f172a]">
                {user.name ? `Welcome, ${user.name}!` : "Your Client Account Is Active"}
              </h2>
              <p className="mt-2 text-[14px] leading-relaxed text-[#475569]">
                You are signed in to your personal Client Portal ({user.email}). Start a private project or open a
                developer invitation link whenever you are ready.
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <Link
                  href="/client"
                  className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#2563EB] to-[#7047EB] px-6 py-2.5 text-[13.5px] font-semibold text-white shadow-[0_10px_24px_-6px_rgba(37,99,235,0.45)] transition hover:brightness-105"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>Start a Project</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/client/intake"
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-5 py-2.5 text-[13px] font-semibold text-[#0f172a] hover:bg-slate-50"
                >
                  <span>Have an Invitation Link?</span>
                </Link>
              </div>
              <p className="mt-4 text-[12px] text-[#64748b]">
                Your project overview will appear here once a project is available.
              </p>
            </GlassCard>
          </motion.div>
        </div>
      </ClientShell>
    );
  }

  return (
    <ClientShell
      title="Project Overview"
      subtitle="Everything about your project in one place."
      projectName={activeProjectName}
      interviewStatus={activeStatus}
      actionCount={totalNextStepsCount}
      projects={projects}
      selectedProjectId={selectedProjectId}
      onSelectProject={setSelectedProjectId}
      headerRight={
        <div className="flex items-center gap-2">
          {selectedProjectId ? (
            <Link
              href={`/client/entry?projectId=${encodeURIComponent(selectedProjectId)}`}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#cdd8ff] bg-white/90 px-3 py-1.5 text-[12px] font-semibold text-[#2563EB] shadow-xs transition hover:border-[#2563EB]"
            >
              <span>Website / Telegram</span>
            </Link>
          ) : null}
          {refreshButton}
        </div>
      }
    >
      <div className="space-y-4">
        <ClientStepGuide
          pageTitle="Project Overview"
          purpose="Shows your project's current stage, recorded scope, and any pending decisions in one plain-language dashboard."
          actionRequired={
            totalNextStepsCount > 0
              ? `Complete your ${totalNextStepsCount} open next step(s) so your developer has everything needed.`
              : latestSharedSnapshot && agreement?.status !== "APPROVED"
                ? "Review the shared project brief on the Agreement page."
                : "Check your project summary or continue discovery if anything is missing."
          }
          reachesDeveloper="Everything you confirm in discovery, requirements, and next steps syncs automatically to your developer's workspace."
          nextStep={
            agreement?.status === "APPROVED"
              ? "Both parties have approved the final brief. You can download the Final Approved PDF anytime."
              : latestSharedSnapshot
                ? "Your developer shared a snapshot for review. Once both sides approve, the agreement is finalized."
                : activeStatus === "COMPLETED"
                  ? "Your developer is reviewing your requirements to prepare an official agreement snapshot."
                  : "Finish your AI discovery conversation so your developer receives a complete project brief."
          }
          nextActor={
            agreement?.status === "APPROVED"
              ? "Complete"
              : totalNextStepsCount > 0 || Boolean(latestSharedSnapshot)
                ? "You (Client)"
                : "Your Developer"
          }
          primaryActionHref={
            latestSharedSnapshot
              ? `/client/agreement${selectedProjectId ? `?projectId=${encodeURIComponent(selectedProjectId)}` : ""}`
              : totalNextStepsCount > 0
                ? `/client/actions${selectedProjectId ? `?projectId=${encodeURIComponent(selectedProjectId)}` : ""}`
                : `/client/interview${selectedProjectId ? `?projectId=${encodeURIComponent(selectedProjectId)}` : ""}`
          }
          primaryActionLabel={
            latestSharedSnapshot ? "Open Agreement" : totalNextStepsCount > 0 ? "Review Next Steps" : "Continue Discovery"
          }
        />
        <ProjectSummaryHero
          projectName={activeProjectName}
          description={facts.objective ?? aiSummary}
          categoryLabel={categoryLabel}
          interviewStatus={activeStatus}
          stageLabel={stageLabel}
          createdAt={createdAt}
          updatedAt={updatedAt}
        />

        {/* Structured Recorded Facts (Budget, Timeline, Platform, Target Users) */}
        <div data-tour-target="client-overview-facts" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-[14px] border border-white/95 bg-white/80 p-3.5 shadow-2xs">
            <p className="text-[11px] font-bold tracking-wider text-[#64748b] uppercase">Budget</p>
            <p className="mt-1 truncate text-[14px] font-bold text-[#0f172a]">{facts.budget ?? "Not recorded yet"}</p>
          </div>
          <div className="rounded-[14px] border border-white/95 bg-white/80 p-3.5 shadow-2xs">
            <p className="text-[11px] font-bold tracking-wider text-[#64748b] uppercase">Timeline</p>
            <p className="mt-1 truncate text-[14px] font-bold text-[#0f172a]">{facts.timeline ?? "Not recorded yet"}</p>
          </div>
          <div className="rounded-[14px] border border-white/95 bg-white/80 p-3.5 shadow-2xs">
            <p className="text-[11px] font-bold tracking-wider text-[#64748b] uppercase">Target Platform</p>
            <p className="mt-1 truncate text-[14px] font-bold text-[#0f172a]">{facts.platform ?? "Web Application"}</p>
          </div>
          <div className="rounded-[14px] border border-white/95 bg-white/80 p-3.5 shadow-2xs">
            <p className="text-[11px] font-bold tracking-wider text-[#64748b] uppercase">Target Users</p>
            <p className="mt-1 truncate text-[14px] font-bold text-[#0f172a]">
              {facts.targetAudience.length > 0 ? facts.targetAudience.slice(0, 3).join(", ") : "Not specified yet"}
            </p>
          </div>
        </div>

        <ProjectStatsGrid
          totalRequirements={totalRequirements}
          confirmedRequirements={confirmedRequirements}
          pendingDecisions={pendingDecisions}
          aiSuggestions={aiSuggestions}
        />

        <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1.25fr)_minmax(300px,0.75fr)]">
          <ProjectJourneyStepper activeStageIndex={activeStageIndex} />
          <ProjectNextActionCard
            interviewStatus={activeStatus}
            agreementStatus={agreement?.status ?? null}
            hasSharedSnapshot={Boolean(latestSharedSnapshot)}
            projectId={selectedProjectId ?? intakeSession?.projectId ?? null}
          />
        </div>

        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
          <CoreFeaturesCard requirements={requirements} />
          <RecentActivityCard activity={activity} />
        </div>

        {user ? (
          <div id="project-conversation">
            <ProjectConversationPanel
              projectId={selectedProjectId ?? intakeSession?.projectId ?? null}
              currentUserId={user.id}
              currentRole="CLIENT"
            />
          </div>
        ) : null}
      </div>
    </ClientShell>
  );
}
