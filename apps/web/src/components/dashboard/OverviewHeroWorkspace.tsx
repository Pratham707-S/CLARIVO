"use client";

import { useState, type RefObject } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  FileCheck2,
  FileText,
  FolderPlus,
  Loader2,
  MessageSquarePlus,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import { ClarivoApiError, clarivoApi } from "@/lib/api";
import type { AuthUser, ProjectSummary } from "@/lib/api/endpoints";
import { cn } from "@/lib/utils/cn";
import { GlassCard, GradientButton } from "./glass-primitives";

export type WorkspaceTab = "paste" | "upload" | "interview";

export interface OverviewHeroWorkspaceProps {
  user?: AuthUser | null;
  isDemoWorkspace?: boolean;
  projects: ProjectSummary[];
  selectedProjectId: string | null;
  onSelectProject: (id: string) => void;
  latestReportProjectId: string | null;
  activeTab: WorkspaceTab;
  onTabChange: (tab: WorkspaceTab) => void;
  workspaceExpanded: boolean;
  onToggleWorkspace: (open: boolean) => void;
  textareaRef?: RefObject<HTMLTextAreaElement | null>;
  onRefreshWorkspace: () => Promise<void>;
  onViewReports: () => void;
}

function makeIdempotencyKey(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function HeroDimensionalIllustration() {
  const prefersReducedMotion = useReducedMotion();

  return (
    <div
      aria-hidden="true"
      className="relative hidden h-[178px] w-[300px] shrink-0 items-center justify-center select-none lg:flex"
      style={{ perspective: "1000px" }}
    >
      {/* Ambient ice-blue + lavender aura */}
      <div className="pointer-events-none absolute inset-4 rounded-full bg-[radial-gradient(circle,rgba(96,165,250,0.28)_0%,rgba(139,92,246,0.18)_55%,transparent_75%)] blur-2xl" />

      {/* Back Right Analytics Panel */}
      <motion.div
        animate={prefersReducedMotion ? {} : { y: [0, -4, 0] }}
        transition={{ duration: 5.4, repeat: Infinity, ease: "easeInOut" }}
        style={{ transform: "rotateY(-14deg) rotateX(6deg)" }}
        className="absolute right-2 top-3 h-[126px] w-[176px] rounded-[18px] border border-white/90 bg-[linear-gradient(145deg,rgba(255,255,255,0.72)_0%,rgba(224,238,255,0.52)_100%)] p-3 shadow-[0_18px_38px_-14px_rgba(37,99,235,0.24),inset_0_1px_1px_rgba(255,255,255,0.95)] backdrop-blur-xl"
      >
        <div className="flex items-center justify-between">
          <div className="h-1.5 w-14 rounded-full bg-blue-400/50" />
          <span className="h-2 w-2 rounded-full bg-emerald-400" />
        </div>
        <div className="mt-2.5 space-y-1.5">
          <div className="h-1.5 w-4/5 rounded-full bg-slate-300/75" />
          <div className="h-1.5 w-3/5 rounded-full bg-slate-200/80" />
        </div>
        <div className="mt-4 flex items-end gap-2 px-1">
          <div className="h-6 w-3 rounded-t bg-blue-300/75" />
          <div className="h-9 w-3 rounded-t bg-blue-400/80" />
          <div className="h-7 w-3 rounded-t bg-indigo-400/80" />
          <div className="h-11 w-3 rounded-t bg-indigo-500/85" />
          <div className="h-8 w-3 rounded-t bg-violet-400/85" />
        </div>
      </motion.div>

      {/* Mid Left Requirements Card */}
      <motion.div
        animate={prefersReducedMotion ? {} : { y: [0, 3, 0] }}
        transition={{ duration: 4.8, repeat: Infinity, ease: "easeInOut", delay: 0.25 }}
        style={{ transform: "rotateY(-10deg) rotateX(4deg)" }}
        className="absolute top-6 left-4 h-[108px] w-[142px] rounded-[16px] border border-white/95 bg-[linear-gradient(145deg,rgba(255,255,255,0.86)_0%,rgba(238,242,255,0.68)_100%)] p-3 shadow-[0_18px_36px_-14px_rgba(99,102,241,0.22),inset_0_1px_1px_rgba(255,255,255,0.95)] backdrop-blur-xl"
      >
        <div className="mb-2 flex items-center gap-1">
          <span className="h-1.5 w-1.5 rounded-full bg-blue-400" />
          <span className="h-1.5 w-1.5 rounded-full bg-indigo-400" />
          <span className="h-1.5 w-1.5 rounded-full bg-violet-400" />
        </div>
        <div className="space-y-2">
          <div className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            <span className="h-1.5 flex-1 rounded-full bg-slate-300/80" />
          </div>
          <div className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-amber-400" />
            <span className="h-1.5 w-4/5 rounded-full bg-slate-200/90" />
          </div>
          <div className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-blue-500" />
            <span className="h-1.5 w-3/4 rounded-full bg-slate-200/85" />
          </div>
        </div>
      </motion.div>

      {/* Foreground 3D AI Sparkle Cube */}
      <motion.div
        animate={prefersReducedMotion ? {} : { y: [0, -5, 0] }}
        transition={{ duration: 4.2, repeat: Infinity, ease: "easeInOut", delay: 0.5 }}
        className="relative top-5 -left-1 flex h-16 w-16 items-center justify-center rounded-[20px] border border-white/95 bg-[linear-gradient(135deg,#60A5FA_0%,#6366F1_52%,#8B5CF6_100%)] shadow-[0_18px_38px_-10px_rgba(79,70,229,0.5),inset_0_1.5px_1.5px_rgba(255,255,255,0.75)]"
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" className="h-8 w-8 text-white" fill="currentColor">
          <path d="M12 2L14.6 9.4L22 12L14.6 14.6L12 22L9.4 14.6L2 12L9.4 9.4L12 2Z" />
        </svg>
      </motion.div>
    </div>
  );
}

export function OverviewHeroWorkspace({
  user,
  isDemoWorkspace = false,
  projects,
  selectedProjectId,
  onSelectProject,
  activeTab,
  onTabChange,
  workspaceExpanded,
  onToggleWorkspace,
  textareaRef,
  onRefreshWorkspace,
  onViewReports,
}: OverviewHeroWorkspaceProps) {
  const prefersReducedMotion = useReducedMotion();

  // Simplified project target toggle: "existing" vs "new"
  const [projectMode, setProjectMode] = useState<"existing" | "new">(projects.length > 0 ? "existing" : "new");
  const [newProjectName, setNewProjectName] = useState("");

  // Paste Request state
  const [rawRequest, setRawRequest] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [analysisSuccess, setAnalysisSuccess] = useState<{ projectId: string; projectName: string } | null>(null);
  const [lastSubmissionFingerprint, setLastSubmissionFingerprint] = useState<string | null>(null);

  // Start Interview state
  const [creatingLink, setCreatingLink] = useState(false);
  const [interviewError, setInterviewError] = useState<string | null>(null);
  const [generatedLink, setGeneratedLink] = useState<{ url: string; expiresAt: string; projectName: string } | null>(
    null,
  );
  const [copied, setCopied] = useState(false);

  const effectiveProjectId = selectedProjectId ?? projects[0]?.id ?? "";
  const effectiveMode = projects.length === 0 ? "new" : projectMode;
  const welcomeName = isDemoWorkspace ? "Guest Developer" : (user?.email?.split("@")[0] ?? "Developer");

  async function resolveTargetProject(): Promise<{ id: string; name: string }> {
    if (effectiveMode === "new" || !effectiveProjectId) {
      const candidateName =
        newProjectName.trim() ||
        `Discovery ${new Date().toLocaleDateString("en-US", { month: "short", day: "numeric" })}`;
      const { project } = await clarivoApi.projects.create(candidateName, makeIdempotencyKey("proj"));
      setNewProjectName("");
      setProjectMode("existing");
      onSelectProject(project.id);
      return { id: project.id, name: project.name };
    }

    const existing = projects.find((p) => p.id === effectiveProjectId);
    return { id: effectiveProjectId, name: existing?.name ?? "Selected Project" };
  }

  async function handleAnalyzeRequest() {
    const trimmed = rawRequest.trim();
    if (!trimmed) {
      setAnalysisError("Please paste a client request or conversation before running analysis.");
      return;
    }
    if (trimmed.length < 15) {
      setAnalysisError("Please enter at least 15 characters so CLARIVO AI has enough context to analyze.");
      return;
    }

    const fingerprint = `${effectiveMode}:${effectiveProjectId}:${newProjectName.trim()}:${trimmed}`;
    if (fingerprint === lastSubmissionFingerprint && analysisSuccess) {
      setAnalysisError("This exact request was already analyzed for the selected project.");
      return;
    }

    setAnalyzing(true);
    setAnalysisError(null);
    setAnalysisSuccess(null);

    try {
      const target = await resolveTargetProject();
      await clarivoApi.projects.addMessage(target.id, trimmed, makeIdempotencyKey("msg"));
      await clarivoApi.projects.runAnalysis(target.id, makeIdempotencyKey("analysis"));
      setLastSubmissionFingerprint(fingerprint);
      setAnalysisSuccess({ projectId: target.id, projectName: target.name });
      setRawRequest("");
      await onRefreshWorkspace();
    } catch (err) {
      setAnalysisError(
        err instanceof ClarivoApiError || err instanceof Error
          ? err.message
          : "Unable to complete analysis. If the backend is waking up from cold start, please retry.",
      );
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleGenerateInterviewLink() {
    setCreatingLink(true);
    setInterviewError(null);
    setCopied(false);

    try {
      const target = await resolveTargetProject();
      const { token, expiresAt } = await clarivoApi.projects.createIntakeLink(target.id, 72);
      const origin = typeof window !== "undefined" ? window.location.origin : "";
      const url = `${origin}/client/intake?token=${encodeURIComponent(token)}`;
      setGeneratedLink({ url, expiresAt, projectName: target.name });
      await onRefreshWorkspace();
    } catch (err) {
      setInterviewError(
        err instanceof ClarivoApiError || err instanceof Error
          ? err.message
          : "Could not create client interview link. Please retry.",
      );
    } finally {
      setCreatingLink(false);
    }
  }

  async function handleCopyLink() {
    if (!generatedLink) return;
    try {
      await navigator.clipboard.writeText(generatedLink.url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setInterviewError("Clipboard access was blocked. Please copy the link manually.");
    }
  }

  return (
    <div className="space-y-4">
      {/* Compact Welcome Hero */}
      <GlassCard strong className="overflow-hidden px-6 py-5 sm:px-8 sm:py-6">
        <div
          aria-hidden="true"
          className="pointer-events-none -right-12 -top-12 absolute h-64 w-80 rounded-full bg-[radial-gradient(circle,rgba(59,130,246,0.22)_0%,rgba(112,71,235,0.16)_55%,transparent_75%)] blur-2xl"
        />

        <div className="relative z-10 flex items-center justify-between gap-6">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/90 bg-white/75 px-3 py-1 text-[11.5px] font-semibold text-[#2563EB] shadow-2xs">
                <Code2 className="h-3.5 w-3.5" />
                <span>Developer Portal</span>
              </span>
              {projects.length > 0 && selectedProjectId ? (
                <span className="truncate rounded-full border border-white/80 bg-white/60 px-3 py-1 text-[11.5px] font-medium text-[#526080]">
                  Active:{" "}
                  <strong className="font-semibold text-[#10152E]">
                    {projects.find((p) => p.id === selectedProjectId)?.name ?? projects[0]?.name}
                  </strong>
                </span>
              ) : null}
            </div>

            <h2 className="mt-3 font-display text-[clamp(1.6rem,2.6vw,2.15rem)] font-bold leading-[1.12] tracking-[-0.025em] text-[#10152E]">
              Welcome back, {welcomeName}.
            </h2>

            <p className="mt-1.5 max-w-2xl text-[14px] leading-relaxed text-[#526080] sm:text-[15px]">
              Turn client conversations into clear, actionable project requirements.
            </p>
          </div>

          <HeroDimensionalIllustration />
        </div>
      </GlassCard>

      {/* Three Distinct Primary Workflow Action Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {/* Card 1: Analyze a Request */}
        <motion.div
          whileHover={prefersReducedMotion ? {} : { y: -2 }}
          transition={{ duration: 0.18 }}
          className="h-full"
        >
          <GlassCard className="flex h-full flex-col justify-between p-5 transition-shadow hover:shadow-[0_18px_38px_-14px_rgba(37,99,235,0.2)]">
            <div>
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/90 bg-blue-50/85 text-[#2563EB] shadow-2xs">
                <Sparkles className="h-5 w-5" />
              </span>
              <h3 className="mt-3.5 text-[16px] font-bold text-[#10152E]">Analyze a Request</h3>
              <p className="mt-1.5 text-[13px] leading-relaxed text-[#526080]">
                Already have a client message? Turn it into clear project requirements.
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                onTabChange("paste");
                onToggleWorkspace(true);
                setTimeout(() => textareaRef?.current?.focus(), 80);
              }}
              className="group mt-4 inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[linear-gradient(135deg,#2563EB_0%,#4F46E5_100%)] px-4 py-2.5 text-[13px] font-semibold text-white shadow-[0_8px_20px_-6px_rgba(37,99,235,0.42)] transition-all hover:brightness-105"
            >
              <span>Start Analysis</span>
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </button>
          </GlassCard>
        </motion.div>

        {/* Card 2: Interview a Client */}
        <motion.div
          whileHover={prefersReducedMotion ? {} : { y: -2 }}
          transition={{ duration: 0.18 }}
          className="h-full"
        >
          <GlassCard className="flex h-full flex-col justify-between p-5 transition-shadow hover:shadow-[0_18px_38px_-14px_rgba(112,71,235,0.2)]">
            <div>
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/90 bg-violet-50/85 text-[#7047EB] shadow-2xs">
                <MessageSquarePlus className="h-5 w-5" />
              </span>
              <h3 className="mt-3.5 text-[16px] font-bold text-[#10152E]">Interview a Client</h3>
              <p className="mt-1.5 text-[13px] leading-relaxed text-[#526080]">
                Share a secure link and let AI independently discover your client&apos;s requirements.
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                onTabChange("interview");
                onToggleWorkspace(true);
              }}
              className="group mt-4 inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-white/90 bg-white/85 px-4 py-2.5 text-[13px] font-semibold text-[#10152E] shadow-2xs transition-all hover:bg-white hover:text-[#7047EB]"
            >
              <span>Create Interview Link</span>
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </button>
          </GlassCard>
        </motion.div>

        {/* Card 3: Review AI Reports */}
        <motion.div
          whileHover={prefersReducedMotion ? {} : { y: -2 }}
          transition={{ duration: 0.18 }}
          className="h-full"
        >
          <GlassCard className="flex h-full flex-col justify-between p-5 transition-shadow hover:shadow-[0_18px_38px_-14px_rgba(20,184,166,0.2)]">
            <div>
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/90 bg-emerald-50/85 text-emerald-600 shadow-2xs">
                <FileCheck2 className="h-5 w-5" />
              </span>
              <h3 className="mt-3.5 text-[16px] font-bold text-[#10152E]">Review AI Reports</h3>
              <p className="mt-1.5 text-[13px] leading-relaxed text-[#526080]">
                Review automatically prepared reports from completed client conversations.
              </p>
            </div>

            <button
              type="button"
              onClick={onViewReports}
              className="group mt-4 inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-white/90 bg-white/85 px-4 py-2.5 text-[13px] font-semibold text-[#10152E] shadow-2xs transition-all hover:bg-white hover:text-emerald-700"
            >
              <span>View Reports</span>
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </button>
          </GlassCard>
        </motion.div>
      </div>

      {/* Expandable Manual Analysis & Intake Workspace (Opens Only When Requested) */}
      <AnimatePresence initial={false}>
        {workspaceExpanded ? (
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={prefersReducedMotion ? {} : { opacity: 0, height: 0 }}
            transition={{ duration: 0.22 }}
            className="overflow-hidden"
          >
            <GlassCard strong className="p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/75 pb-3.5">
                <div className="inline-flex flex-wrap gap-1.5 rounded-xl border border-white/85 bg-white/55 p-1">
                  {(
                    [
                      { id: "paste", label: "Paste Request", icon: FileText },
                      { id: "upload", label: "Upload Files", icon: Upload },
                      { id: "interview", label: "Start Interview", icon: MessageSquarePlus },
                    ] as const
                  ).map((tab) => {
                    const Icon = tab.icon;
                    const active = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => onTabChange(tab.id)}
                        className={cn(
                          "inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-[12.5px] font-semibold transition-all",
                          active ? "bg-white text-[#2563EB] shadow-2xs" : "text-[#526080] hover:text-[#10152E]",
                        )}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        <span>{tab.label}</span>
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => onToggleWorkspace(false)}
                  aria-label="Close workspace panel"
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-white/85 bg-white/65 px-2.5 py-1 text-[12px] font-semibold text-[#526080] hover:bg-white hover:text-[#10152E]"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>Close</span>
                </button>
              </div>

              {/* Clean Single Choice Project Target (No competing inputs) */}
              {activeTab !== "upload" ? (
                <div className="mt-4 space-y-2.5">
                  {projects.length > 0 ? (
                    <div className="inline-flex rounded-lg border border-white/90 bg-white/60 p-0.5 text-[12px]">
                      <button
                        type="button"
                        onClick={() => setProjectMode("existing")}
                        className={cn(
                          "cursor-pointer rounded-md px-3 py-1 font-semibold transition-colors",
                          effectiveMode === "existing"
                            ? "bg-white text-[#2563EB] shadow-2xs"
                            : "text-[#526080] hover:text-[#10152E]",
                        )}
                      >
                        Select Existing Project
                      </button>
                      <button
                        type="button"
                        onClick={() => setProjectMode("new")}
                        className={cn(
                          "cursor-pointer rounded-md px-3 py-1 font-semibold transition-colors",
                          effectiveMode === "new"
                            ? "bg-white text-[#2563EB] shadow-2xs"
                            : "text-[#526080] hover:text-[#10152E]",
                        )}
                      >
                        Create New Project
                      </button>
                    </div>
                  ) : null}

                  {effectiveMode === "existing" && projects.length > 0 ? (
                    <div>
                      <label
                        htmlFor="workspace-project-select"
                        className="block text-[11.5px] font-semibold text-[#526080]"
                      >
                        Project Workspace
                      </label>
                      <select
                        id="workspace-project-select"
                        value={effectiveProjectId}
                        onChange={(e) => onSelectProject(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-white/90 bg-white/85 px-3 py-2 text-[13px] text-[#10152E] focus:border-[#2563EB] focus:outline-none sm:max-w-md"
                      >
                        {projects.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <div>
                      <label
                        htmlFor="workspace-new-project"
                        className="block text-[11.5px] font-semibold text-[#526080]"
                      >
                        New Project Name
                      </label>
                      <div className="relative mt-1 sm:max-w-md">
                        <FolderPlus className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#526080]" />
                        <input
                          id="workspace-new-project"
                          type="text"
                          value={newProjectName}
                          onChange={(e) => setNewProjectName(e.target.value)}
                          placeholder="e.g. Clinic Booking Platform"
                          className="w-full rounded-xl border border-white/90 bg-white/85 py-2 pr-3 pl-8 text-[13px] text-[#10152E] placeholder:text-slate-400 focus:border-[#2563EB] focus:outline-none"
                        />
                      </div>
                    </div>
                  )}
                </div>
              ) : null}

              {/* Tab 1: Paste Request */}
              {activeTab === "paste" ? (
                <div className="mt-4 space-y-3">
                  <textarea
                    ref={textareaRef}
                    value={rawRequest}
                    onChange={(e) => setRawRequest(e.target.value)}
                    rows={4}
                    maxLength={20000}
                    aria-label="Client request input"
                    placeholder="Paste your client's requirements, conversation or project idea here..."
                    className="w-full rounded-xl border border-white/90 bg-white/90 p-3.5 text-[13.5px] leading-relaxed text-[#10152E] placeholder:text-slate-400 focus:border-[#2563EB] focus:outline-none"
                  />

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="font-mono text-[11.5px] text-[#526080]">
                      {rawRequest.length} / 20,000 characters
                    </span>

                    <GradientButton
                      size="sm"
                      onClick={handleAnalyzeRequest}
                      disabled={analyzing}
                      className="rounded-full px-5"
                    >
                      {analyzing ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          <span>Analyzing with Gemini AI...</span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="h-3.5 w-3.5" />
                          <span>Analyze Request</span>
                        </>
                      )}
                    </GradientButton>
                  </div>

                  {analysisError ? (
                    <div
                      role="alert"
                      className="flex items-start justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50/90 p-3 text-[12.5px] text-rose-800"
                    >
                      <div className="flex items-start gap-2">
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                        <span>{analysisError}</span>
                      </div>
                      <button
                        type="button"
                        onClick={handleAnalyzeRequest}
                        className="shrink-0 cursor-pointer font-semibold text-rose-700 underline"
                      >
                        Retry
                      </button>
                    </div>
                  ) : null}

                  {analysisSuccess ? (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/90 p-3 text-[12.5px] text-emerald-900">
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                        <span>
                          Requirements analyzed and saved to <strong>{analysisSuccess.projectName}</strong>.
                        </span>
                      </div>
                      <Link
                        href={`/dashboard/discovery?projectId=${encodeURIComponent(analysisSuccess.projectId)}`}
                        className="font-semibold text-emerald-800 underline"
                      >
                        Open Discovery Studio →
                      </Link>
                    </div>
                  ) : null}
                </div>
              ) : null}

              {/* Tab 2: Upload Files (Honest Unavailable State) */}
              {activeTab === "upload" ? (
                <div className="mt-4 rounded-xl border border-dashed border-slate-300/80 bg-white/60 p-6 text-center">
                  <Upload className="mx-auto h-6 w-6 text-[#526080]" />
                  <p className="mt-2 text-[13.5px] font-semibold text-[#10152E]">
                    Document Upload Parsing Not Yet Available
                  </p>
                  <p className="mx-auto mt-1 max-w-md text-[12px] text-[#526080]">
                    The backend API currently accepts pasted text requests and live client interviews. Switch to Paste
                    Request or Start Interview to analyze requirements now.
                  </p>
                </div>
              ) : null}

              {/* Tab 3: Start Interview */}
              {activeTab === "interview" ? (
                <div className="mt-4 space-y-3">
                  <p className="text-[12.5px] text-[#526080]">
                    Generate a secure capability-bound Client Portal interview link. Your client interacts directly with
                    CLARIVO AI, and the automatic report appears under Incoming AI Reports when completed.
                  </p>

                  <GradientButton
                    size="sm"
                    onClick={handleGenerateInterviewLink}
                    disabled={creatingLink}
                    className="rounded-full px-5"
                  >
                    {creatingLink ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>Generating Secure Link...</span>
                      </>
                    ) : (
                      <>
                        <MessageSquarePlus className="h-3.5 w-3.5" />
                        <span>Generate Client Interview Link</span>
                      </>
                    )}
                  </GradientButton>

                  {interviewError ? (
                    <div
                      role="alert"
                      className="flex items-start justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50/90 p-3 text-[12.5px] text-rose-800"
                    >
                      <span>{interviewError}</span>
                      <button
                        type="button"
                        onClick={handleGenerateInterviewLink}
                        className="cursor-pointer font-semibold text-rose-700 underline"
                      >
                        Retry
                      </button>
                    </div>
                  ) : null}

                  {generatedLink ? (
                    <div className="rounded-xl border border-blue-200/80 bg-white/90 p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[12px] font-semibold text-[#10152E]">
                          Active Interview Link for {generatedLink.projectName}
                        </span>
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-700">
                          Expires {new Date(generatedLink.expiresAt).toLocaleDateString()}
                        </span>
                      </div>
                      <div className="mt-2 flex items-center gap-2">
                        <input
                          type="text"
                          readOnly
                          value={generatedLink.url}
                          aria-label="Generated client interview URL"
                          className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 font-mono text-[11.5px] text-[#10152E]"
                        />
                        <button
                          type="button"
                          onClick={handleCopyLink}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#2563EB] px-3 py-1.5 text-[12px] font-semibold text-white hover:brightness-105"
                        >
                          {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                          <span>{copied ? "Copied" : "Copy Link"}</span>
                        </button>
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </GlassCard>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
