"use client";

import { Sparkles } from "lucide-react";
import type { GuestAnalysisResult, ProjectSummary } from "@/lib/api/endpoints";
import type { DashboardNavId } from "./DashboardSidebar";
import { ProjectInsights } from "./ProjectInsights";
import { QuickActions } from "./QuickActions";
import { RequestComposer } from "./RequestComposer";
import { WorkspaceActivity } from "./WorkspaceActivity";

export interface DashboardOverviewProps {
  projects: readonly ProjectSummary[];
  projectsLoading: boolean;
  projectsError: string | null;
  analysisResult: GuestAnalysisResult | null;
  onAnalysisComplete: (result: GuestAnalysisResult) => void;
  onSelectNav: (nav: DashboardNavId) => void;
  onCreateProject?: () => void;
  previewMode?: boolean;
}

export function DashboardOverview({
  projects,
  projectsLoading,
  projectsError,
  analysisResult,
  onAnalysisComplete,
  onSelectNav,
  onCreateProject,
  previewMode = false,
}: DashboardOverviewProps) {
  return (
    <div className="space-y-3.5">
      {/* Centered Welcome Section */}
      <section className="mx-auto max-w-2xl px-1 pt-0.5 text-center">
        <div className="inline-flex items-center gap-1.5 rounded-full border border-white/85 bg-[#F5F7FF]/80 px-3 py-0.5 text-[11px] font-semibold text-[#2563EB] shadow-2xs backdrop-blur-md">
          <Sparkles className="h-3 w-3 text-[#7047EB]" />
          <span>AI Project Command Center</span>
        </div>

        <h2 className="mt-2 font-display text-[clamp(1.55rem,2.6vw,2.05rem)] font-extrabold leading-[1.12] tracking-[-0.03em] text-[#10152E]">
          What are we{" "}
          <span className="bg-[linear-gradient(135deg,#2563EB_0%,#7047EB_65%,#0EA5E9_100%)] bg-clip-text text-transparent">
            building
          </span>{" "}
          today?
        </h2>

        <p className="mt-1 text-[13px] text-[#526080] sm:text-[13.5px]">
          Paste a client request, upload a conversation, or start an AI interview.
        </p>
      </section>

      {/* Request Input Workspace */}
      <RequestComposer onAnalysisComplete={onAnalysisComplete} onStartInterview={() => onSelectNav("interviews")} />

      {/* Quick Action Cards */}
      <QuickActions onSelectAction={onSelectNav} />

      {/* Project Insights + Workspace Activity */}
      <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
        <ProjectInsights analysisResult={analysisResult} projectCount={projects.length} previewMode={previewMode} />
        <WorkspaceActivity
          projects={projects}
          loading={projectsLoading}
          error={projectsError}
          previewMode={previewMode}
          onSelectProject={() => onSelectNav("discovery")}
          onViewAll={() => onSelectNav("requirements")}
          {...(onCreateProject ? { onCreateProject } : {})}
        />
      </div>
    </div>
  );
}
