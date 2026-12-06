import { apiRequest } from "./client";

export type ReportJobStatus = "PENDING" | "RUNNING" | "SUCCEEDED" | "FAILED_RETRYABLE" | "FAILED" | "NOT_STARTED";

export interface ProjectOverviewResponse {
  project: {
    id: string;
    name: string;
    createdAt: string;
    updatedAt: string;
  } | null;
  requirementCounts: Record<string, number>;
  interviews: Array<{
    id: string;
    status: string;
    channel: string;
    stateVersion: number;
    updatedAt: string;
  }>;
  blockers: Array<{
    id: string;
    requirementId: string | null;
    kind: string;
    description: string;
  }>;
  brief: {
    id: string;
    updatedAt?: string;
  } | null;
  reportJob: {
    id: string;
    status: Exclude<ReportJobStatus, "NOT_STARTED">;
    attempts: number;
    errorCode: string | null;
    updatedAt: string;
  } | null;
  activity: Array<{
    id: string;
    action: string;
    actorId?: string | null;
    metadata?: Record<string, unknown> | null;
    createdAt: string;
  }>;
}

export interface ProjectReportResponse {
  project: { id: string; name: string } | null;
  role: string;
  status: ReportJobStatus;
  job: {
    id: string;
    status: Exclude<ReportJobStatus, "NOT_STARTED">;
    attempts: number;
    errorCode: string | null;
    updatedAt: string;
  } | null;
  brief: unknown | null;
}

export const projectPortalApi = {
  overview: (projectId: string, signal?: AbortSignal) =>
    apiRequest<ProjectOverviewResponse>(
      `/api/v1/projects/${encodeURIComponent(projectId)}/overview`,
      signal ? { signal } : {},
    ),
  clientView: (projectId: string, signal?: AbortSignal) =>
    apiRequest<unknown>(`/api/v1/projects/${encodeURIComponent(projectId)}/client-view`, signal ? { signal } : {}),
  actions: (projectId: string, signal?: AbortSignal) =>
    apiRequest<{ actions: unknown[] }>(
      `/api/v1/projects/${encodeURIComponent(projectId)}/actions`,
      signal ? { signal } : {},
    ),
  report: (projectId: string, signal?: AbortSignal) =>
    apiRequest<ProjectReportResponse>(
      `/api/v1/projects/${encodeURIComponent(projectId)}/report`,
      signal ? { signal } : {},
    ),
  retryReport: (projectId: string, jobId: string, idempotencyKey: string) =>
    apiRequest<unknown>(
      `/api/v1/projects/${encodeURIComponent(projectId)}/report/jobs/${encodeURIComponent(jobId)}/retry`,
      {
        method: "POST",
        idempotencyKey,
      },
    ),
} as const;
