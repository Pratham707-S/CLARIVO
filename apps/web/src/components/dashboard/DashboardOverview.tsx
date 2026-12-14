"use client";

import type { ReactNode, RefObject } from "react";
import { useRouter } from "next/navigation";
import type { AuthUser, ProjectSummary } from "@/lib/api/endpoints";
import type { ProjectOverviewResponse } from "@/lib/api/portal-endpoints";
import { IncomingReportsCard, type IncomingReportItem } from "./IncomingReportsCard";
import { OverviewBottomRow } from "./OverviewBottomRow";
import { OverviewHeroWorkspace, type WorkspaceTab } from "./OverviewHeroWorkspace";
import { OverviewMetricsRow } from "./OverviewMetricsRow";
import { RecentProjectsCard, type RecentProjectItem } from "./RecentProjectsCard";
import { RequirementsAndActivityRow, type RequirementChangeItem } from "./RequirementsAndActivityRow";

export interface DashboardOverviewProps {
  user?: AuthUser | null;
  isDemoWorkspace?: boolean;
  projects: ProjectSummary[];
  overviewsByProject: Record<string, ProjectOverviewResponse>;
  telegramConnectionsByProject?: Record<string, number>;
  requirementChanges?: RequirementChangeItem[];
  selectedProjectId: string | null;
  onSelectProject: (id: string) => void;
  searchQuery: string;
  loadingData: boolean;
  workspaceTab: WorkspaceTab;
  onWorkspaceTabChange: (tab: WorkspaceTab) => void;
  workspaceExpanded: boolean;
  onToggleWorkspace: (open: boolean) => void;
  textareaRef?: RefObject<HTMLTextAreaElement | null>;
  retryingJobId?: string | null;
  onRetryReport: (projectId: string, jobId: string) => void;
  onRefreshWorkspace: () => Promise<void>;
  onNewProject: () => void;
  pendingRequestsSlot?: ReactNode;
}

export function DashboardOverview({
  user,
  isDemoWorkspace = false,
  projects,
  overviewsByProject,
  telegramConnectionsByProject = {},
  requirementChanges = [],
  selectedProjectId,
  onSelectProject,
  searchQuery,
  loadingData,
  workspaceTab,
  onWorkspaceTabChange,
  workspaceExpanded,
  onToggleWorkspace,
  textareaRef,
  retryingJobId,
  onRetryReport,
  onRefreshWorkspace,
  onNewProject,
  pendingRequestsSlot,
}: DashboardOverviewProps) {
  const router = useRouter();

  const overviewList = projects
    .map((p) => ({ project: p, overview: overviewsByProject[p.id] ?? null }))
    .filter((entry) => entry.overview !== null);

  // Real metrics derived strictly from authorized project overviews
  const activeInterviews = overviewList.reduce(
    (sum, { overview }) =>
      sum +
      (overview?.interviews.filter((i) => ["IN_PROGRESS", "ACTIVE", "CREATED"].includes(i.status.toUpperCase()))
        .length ?? 0),
    0,
  );

  const reportsReady = overviewList.filter(
    ({ overview }) => overview?.reportJob?.status === "SUCCEEDED" || overview?.brief !== null,
  ).length;

  const pendingReviews = overviewList.reduce((sum, { overview }) => sum + (overview?.blockers.length ?? 0), 0);

  // Search filter
  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredProjects = normalizedQuery
    ? projects.filter((p) => p.name.toLowerCase().includes(normalizedQuery))
    : projects;

  // Incoming Reports derived from real reportJob or brief records
  const incomingReports: IncomingReportItem[] = filteredProjects
    .map((project): IncomingReportItem | null => {
      const ov = overviewsByProject[project.id];
      if (!ov) return null;
      if (!ov.reportJob && !ov.brief) return null;

      const hasInterview = ov.interviews.length > 0;
      const hasTelegram =
        (telegramConnectionsByProject[project.id] ?? 0) > 0 ||
        ov.activity.some((evt) => evt.action.toUpperCase().includes("TELEGRAM"));
      const sourceChannel = hasTelegram
        ? hasInterview
          ? "Telegram · Client Portal"
          : "Telegram"
        : hasInterview
          ? "Client Portal Interview"
          : "Manual Analysis";
      const status = ov.reportJob?.status ?? (ov.brief ? "SUCCEEDED" : "NOT_STARTED");
      return {
        projectId: project.id,
        projectName: project.name,
        jobId: ov.reportJob?.id ?? null,
        status,
        updatedAt: ov.reportJob?.updatedAt ?? ov.project?.updatedAt ?? project.createdAt,
        pendingReviewCount: ov.blockers.length,
        sourceChannel,
      };
    })
    .filter((item): item is IncomingReportItem => item !== null)
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());

  const latestReportProjectId =
    incomingReports.find((r) => r.status === "SUCCEEDED")?.projectId ?? incomingReports[0]?.projectId ?? null;

  // Recent Projects with real counts
  const recentProjects: RecentProjectItem[] = filteredProjects.map((project) => {
    const ov = overviewsByProject[project.id];
    const hasReadyReport = ov?.reportJob?.status === "SUCCEEDED" || Boolean(ov?.brief);
    const hasActiveInterview = Boolean(
      ov?.interviews.some((i) => ["IN_PROGRESS", "ACTIVE", "CREATED"].includes(i.status.toUpperCase())),
    );
    const requirementCount = ov ? Object.values(ov.requirementCounts).reduce((sum, n) => sum + n, 0) : 0;

    let statusLabel = "Active";
    let statusClass = "bg-slate-100 text-slate-700";

    if (hasReadyReport) {
      statusLabel = "Report Ready";
      statusClass = "bg-emerald-100/85 text-emerald-700";
    } else if (hasActiveInterview) {
      statusLabel = "Interview Active";
      statusClass = "bg-[#EDE9FE] text-[#7047EB]";
    } else if (requirementCount > 0) {
      statusLabel = "In Discovery";
      statusClass = "bg-[#DBEAFE] text-[#2563EB]";
    }

    return {
      id: project.id,
      name: project.name,
      statusLabel,
      statusClass,
      updatedAt: ov?.project?.updatedAt ?? project.createdAt,
      interviewCount: ov?.interviews.length ?? 0,
      reportCount: ov?.reportJob || ov?.brief ? 1 : 0,
      requirementCount,
      isDemoProject: isDemoWorkspace && project.name.toLowerCase().includes("demo"),
    };
  });

  // Activity & Requirement Changes across authorized projects
  const allActivity = overviewList
    .flatMap(({ project, overview }) =>
      (overview?.activity ?? []).map((evt) => ({
        id: evt.id,
        projectName: project.name,
        action: evt.action,
        createdAt: evt.createdAt,
        isRequirementChange: evt.action.includes("REQUIREMENT") || evt.action.includes("BRIEF"),
      })),
    )
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const activeOverview =
    (selectedProjectId ? overviewsByProject[selectedProjectId] : undefined) ??
    (projects[0] ? overviewsByProject[projects[0].id] : undefined) ??
    null;

  const handleViewReportsAction = () => {
    const targetProjectId = latestReportProjectId ?? selectedProjectId;
    if (targetProjectId) {
      router.push(`/dashboard/reports?projectId=${encodeURIComponent(targetProjectId)}`);
      return;
    }
    router.push("/dashboard/reports");
  };

  return (
    <div className="space-y-4 lg:space-y-5">
      <OverviewHeroWorkspace
        user={user ?? null}
        isDemoWorkspace={isDemoWorkspace}
        projects={projects}
        selectedProjectId={selectedProjectId}
        onSelectProject={onSelectProject}
        latestReportProjectId={latestReportProjectId}
        activeTab={workspaceTab}
        onTabChange={onWorkspaceTabChange}
        workspaceExpanded={workspaceExpanded}
        onToggleWorkspace={onToggleWorkspace}
        {...(textareaRef ? { textareaRef } : {})}
        onRefreshWorkspace={onRefreshWorkspace}
        onViewReports={handleViewReportsAction}
      />

      <OverviewMetricsRow
        totalProjects={projects.length}
        activeInterviews={activeInterviews}
        reportsReady={reportsReady}
        pendingReviews={pendingReviews}
        loading={loadingData}
      />

      {pendingRequestsSlot}

      {/* Balanced 2-Column Primary Section: Left = Your Projects, Right = Incoming AI Reports */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:gap-5">
        <RecentProjectsCard
          projects={recentProjects}
          loading={loadingData}
          searchQuery={searchQuery}
          onNewProject={onNewProject}
        />

        <IncomingReportsCard
          reports={incomingReports}
          loading={loadingData}
          {...(retryingJobId ? { retryingJobId } : {})}
          onRetryReport={onRetryReport}
          onRefresh={() => void onRefreshWorkspace()}
          onStartClientInterview={() => {
            onWorkspaceTabChange("interview");
            onToggleWorkspace(true);
          }}
        />
      </div>

      <RequirementsAndActivityRow
        projects={projects}
        selectedProjectId={selectedProjectId}
        onSelectProject={onSelectProject}
        selectedOverview={activeOverview}
        requirementChanges={requirementChanges}
        allActivity={allActivity}
        loading={loadingData}
      />

      <OverviewBottomRow
        activeTelegramConnections={Object.values(telegramConnectionsByProject).reduce((sum, count) => sum + count, 0)}
        loadingTelegram={loadingData && projects.length > 0}
      />
    </div>
  );
}
