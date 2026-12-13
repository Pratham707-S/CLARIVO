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
  brief: {
    id: string;
    projectId: string;
    version: number;
    content: ReportContent;
    updatedAt?: string;
  } | null;
}

export interface ReportContent {
  projectTitle?: string | null;
  projectSummary?: string | null;
  confirmedRequirements?: ReportRequirement[];
  unclearRequirements?: ReportRequirement[];
  suggestedRequirements?: ReportRequirement[];
  missingDecisions?: string[];
  clarifications?: Array<{ id: string; question: string; priority: string; status: string }>;
  conflicts?: Array<{ id: string; requirementId: string | null; description: string; status: string }>;
  dependencies?: Array<{ id: string; fromRequirementId: string; toRequirementId: string; description: string; status: string }>;
  blockers?: Array<{ id: string; requirementId: string | null; kind: string; description: string }>;
  interviewSessionId?: string | null;
  interviewStatus?: string | null;
  generatedBy?: string;
  [key: string]: unknown;
}

export interface ReportRequirement {
  requirementId: string;
  description: string;
  category: string;
  classification: string;
  approvalStatus: string;
  validationStatus: string;
  version: number;
  evidence: Array<{ id: string; sourceMessageId: string; quotation: string }>;
  unresolvedDecisions: string[];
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
