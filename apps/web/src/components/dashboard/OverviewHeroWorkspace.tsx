"use client";

import { useState, type RefObject } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  FileText,
  FolderPlus,
  Loader2,
  MessageSquarePlus,
  Plus,
  Sparkles,
  Upload,
} from "lucide-react";
import { RoleIllustration } from "@/components/onboarding/RoleIllustration";
import { ClarivoApiError, clarivoApi } from "@/lib/api";
import type { AuthUser, ProjectSummary } from "@/lib/api/endpoints";
import { cn } from "@/lib/utils/cn";
import { GlassCard, GradientButton } from "./glass-primitives";

export type WorkspaceTab = "paste" | "upload" | "interview";

export interface OverviewHeroWorkspaceProps {
  user?: AuthUser | null;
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
}

function makeIdempotencyKey(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function OverviewHeroWorkspace({
  user,
  projects,
  selectedProjectId,
  onSelectProject,
  latestReportProjectId,
  activeTab,
  onTabChange,
  workspaceExpanded,
  onToggleWorkspace,
  textareaRef,
  onRefreshWorkspace,
}: OverviewHeroWorkspaceProps) {
  const prefersReducedMotion = useReducedMotion();

  // Paste Request state
  const [rawRequest, setRawRequest] = useState("");
  const [newProjectName, setNewProjectName] = useState("");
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

  async function resolveTargetProjectId(): Promise<{ id: string; name: string }> {
    const trimmedNewName = newProjectName.trim();
    if (trimmedNewName) {
      const { project } = await clarivoApi.projects.create(trimmedNewName, makeIdempotencyKey("proj"));
      setNewProjectName("");
      onSelectProject(project.id);
      return { id: project.id, name: project.name };
    }

    if (effectiveProjectId) {
      const existing = projects.find((p) => p.id === effectiveProjectId);
      return { id: effectiveProjectId, name: existing?.name ?? "Selected Project" };
    }

    const fallbackName = `Discovery ${new Date().toLocaleDateString("en-US", { month: "short", day: "numeric" })}`;
    const { project } = await clarivoApi.projects.create(fallbackName, makeIdempotencyKey("proj"));
    onSelectProject(project.id);
    return { id: project.id, name: project.name };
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

    const fingerprint = `${effectiveProjectId}:${newProjectName.trim()}:${trimmed}`;
    if (fingerprint === lastSubmissionFingerprint && analysisSuccess) {
      setAnalysisError("This exact request was already analyzed for the selected project.");
      return;
    }

    setAnalyzing(true);
    setAnalysisError(null);
    setAnalysisSuccess(null);

    try {
      const target = await resolveTargetProjectId();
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
      const target = await resolveTargetProjectId();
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
      {/* Reference-Matching Hero Glass Banner */}
      <GlassCard strong className="overflow-hidden p-5 sm:p-7">
        {/* Ambient silk highlight */}
        <div
          aria-hidden="true"
          className="pointer-events-none -right-12 -top-12 absolute h-64 w-80 rounded-full bg-[radial-gradient(circle,rgba(59,130,246,0.22)_0%,rgba(112,71,235,0.16)_55%,transparent_75%)] blur-2xl"
        />

        <div className="relative z-10 flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/90 bg-white/75 px-3 py-1 text-[11.5px] font-semibold text-[#2563EB] shadow-2xs">
                <Code2 className="h-3.5 w-3.5" />
                <span>Developer Portal</span>
              </span>
              {user?.email ? (
                <span className="text-[12px] font-medium text-[#526080]">
                  Welcome back, <strong className="font-semibold text-[#10152E]">{user.email.split("@")[0]}</strong>
                </span>
              ) : null}
            </div>

            <h2 className="mt-3.5 font-display text-[clamp(1.65rem,2.8vw,2.25rem)] font-bold leading-[1.12] tracking-[-0.025em] text-[#10152E]">
              What are we building today?
            </h2>

            <p className="mt-2 text-[14px] leading-relaxed text-[#526080] sm:text-[15px]">
              Turn client conversations into clear, actionable project requirements.
            </p>

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <GradientButton
                size="md"
                onClick={() => {
                  onTabChange("paste");
                  onToggleWorkspace(true);
                  setTimeout(() => textareaRef?.current?.focus(), 60);
                }}
                className="rounded-full px-5"
              >
                <span>Start New Discovery</span>
                <Plus className="h-4 w-4" />
              </GradientButton>

              {latestReportProjectId ? (
                <Link
                  href={`/dashboard/reports?projectId=${encodeURIComponent(latestReportProjectId)}`}
                  className="inline-flex items-center gap-2 rounded-full border border-white/90 bg-white/80 px-5 py-2 text-[13.5px] font-semibold text-[#10152E] shadow-2xs transition-all hover:-translate-y-0.5 hover:bg-white hover:text-[#2563EB]"
                >
                  <span>View Report</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    onTabChange("interview");
                    onToggleWorkspace(true);
                  }}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-white/90 bg-white/80 px-5 py-2 text-[13.5px] font-semibold text-[#10152E] shadow-2xs transition-all hover:-translate-y-0.5 hover:bg-white hover:text-[#2563EB]"
                >
                  <span>Create Client Interview</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          <div className="hidden items-center justify-end lg:flex">
            <RoleIllustration variant="developer" />
          </div>
        </div>
      </GlassCard>

      {/* 3-Tab AI Intake & Discovery Workspace */}
      {workspaceExpanded ? (
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22 }}
        >
          <GlassCard className="p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/75 pb-3">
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
                        "inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12.5px] font-semibold transition-all",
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
                className="cursor-pointer text-[12px] font-semibold text-[#526080] hover:text-[#10152E]"
              >
                Collapse
              </button>
            </div>

            {/* Project Target Selector (shared by Paste Request and Start Interview) */}
            {activeTab !== "upload" ? (
              <div className="mt-3.5 grid gap-2.5 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="workspace-project-select"
                    className="block text-[11.5px] font-semibold text-[#526080]"
                  >
                    Target Project
                  </label>
                  <select
                    id="workspace-project-select"
                    value={effectiveProjectId}
                    onChange={(e) => onSelectProject(e.target.value)}
                    disabled={projects.length === 0 || Boolean(newProjectName.trim())}
                    className="mt-1 w-full rounded-xl border border-white/90 bg-white/85 px-3 py-2 text-[12.5px] text-[#10152E] focus:border-[#2563EB] focus:outline-none disabled:opacity-60"
                  >
                    {projects.length === 0 ? (
                      <option value="">No existing projects — enter a new name on the right</option>
                    ) : (
                      projects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div>
                  <label htmlFor="workspace-new-project" className="block text-[11.5px] font-semibold text-[#526080]">
                    Or Create New Project
                  </label>
                  <div className="relative mt-1">
                    <FolderPlus className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#526080]" />
                    <input
                      id="workspace-new-project"
                      type="text"
                      value={newProjectName}
                      onChange={(e) => setNewProjectName(e.target.value)}
                      placeholder="e.g. Clinic Booking Platform"
                      className="w-full rounded-xl border border-white/90 bg-white/85 py-2 pr-3 pl-8 text-[12.5px] text-[#10152E] placeholder:text-slate-400 focus:border-[#2563EB] focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            ) : null}

            {/* Tab 1: Paste Request */}
            {activeTab === "paste" ? (
              <div className="mt-3.5 space-y-3">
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
                  The backend API currently accepts text messages and live client interviews. Switch to Paste Request or
                  Start Interview to analyze requirements now.
                </p>
              </div>
            ) : null}

            {/* Tab 3: Start Interview (Real Capability-Bound Intake Link) */}
            {activeTab === "interview" ? (
              <div className="mt-4 space-y-3">
                <p className="text-[12.5px] text-[#526080]">
                  Generate a secure capability-bound Client Portal interview link. Your client interacts directly with
                  CLARIVO AI, and the automatic report will appear under Incoming Reports when finished.
                </p>

                <div className="flex flex-wrap items-center gap-3">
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
                </div>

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
                        <span>{copied ? "Copied" : "Copy"}</span>
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}
          </GlassCard>
        </motion.div>
      ) : null}
    </div>
  );
}
