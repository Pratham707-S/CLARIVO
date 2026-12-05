import { apiRequest } from "./client";

export const projectPortalApi = {
  overview: (projectId: string, signal?: AbortSignal) =>
    apiRequest<unknown>(`/api/v1/projects/${encodeURIComponent(projectId)}/overview`, signal ? { signal } : {}),
  clientView: (projectId: string, signal?: AbortSignal) =>
    apiRequest<unknown>(`/api/v1/projects/${encodeURIComponent(projectId)}/client-view`, signal ? { signal } : {}),
  actions: (projectId: string, signal?: AbortSignal) =>
    apiRequest<{ actions: unknown[] }>(
      `/api/v1/projects/${encodeURIComponent(projectId)}/actions`,
      signal ? { signal } : {},
    ),
  report: (projectId: string, signal?: AbortSignal) =>
    apiRequest<unknown>(`/api/v1/projects/${encodeURIComponent(projectId)}/report`, signal ? { signal } : {}),
  retryReport: (projectId: string, jobId: string, idempotencyKey: string) =>
    apiRequest<unknown>(
      `/api/v1/projects/${encodeURIComponent(projectId)}/report/jobs/${encodeURIComponent(jobId)}/retry`,
      {
        method: "POST",
        idempotencyKey,
      },
    ),
} as const;
