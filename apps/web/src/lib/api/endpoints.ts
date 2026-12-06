import type {
  CredentialsSchema,
  DemoDeveloperSessionResponseSchema,
  GuestAnalysisRequestSchema,
  GuestAnalysisResponseSchema,
  HealthResponseSchema,
  ReadinessResponseSchema,
} from "@clarivo/contracts";
import { apiRequest } from "./client";

export type CredentialsInput = (typeof CredentialsSchema)["_output"];
export type DemoDeveloperSessionResult = (typeof DemoDeveloperSessionResponseSchema)["_output"];
export type GuestAnalysisInput = (typeof GuestAnalysisRequestSchema)["_output"];
export type GuestAnalysisResult = (typeof GuestAnalysisResponseSchema)["_output"];
export type HealthStatus = (typeof HealthResponseSchema)["_output"];
export type ReadinessStatus = (typeof ReadinessResponseSchema)["_output"];

export interface AuthUser {
  id: string;
  email: string;
}

export interface AuthResponse {
  user: AuthUser;
}

export interface ProjectSummary {
  id: string;
  name: string;
  createdAt: string;
  role?: string;
}

export interface ProjectListResponse {
  projects: ProjectSummary[];
}

export const clarivoApi = {
  health: {
    live: (signal?: AbortSignal) => apiRequest<HealthStatus>("/health/live", signal ? { signal } : {}),
    ready: (signal?: AbortSignal) => apiRequest<ReadinessStatus>("/health/ready", signal ? { signal } : {}),
  },
  demo: {
    createDeveloperSession: () =>
      apiRequest<DemoDeveloperSessionResult>("/api/v1/demo/developer-session", {
        method: "POST",
        includeCsrf: false,
      }),
  },
  guest: {
    analyze: (input: GuestAnalysisInput, signal?: AbortSignal) =>
      apiRequest<GuestAnalysisResult>("/api/v1/guest/analysis", {
        method: "POST",
        body: input,
        includeCsrf: false,
        ...(signal ? { signal } : {}),
      }),
  },
  auth: {
    register: (input: CredentialsInput) =>
      apiRequest<AuthResponse>("/api/v1/auth/register", {
        method: "POST",
        body: input,
        includeCsrf: false,
      }),
    login: (input: CredentialsInput) =>
      apiRequest<AuthResponse>("/api/v1/auth/login", {
        method: "POST",
        body: input,
        includeCsrf: false,
      }),
    logout: () =>
      apiRequest<void>("/api/v1/auth/logout", {
        method: "POST",
      }),
    me: (signal?: AbortSignal) => apiRequest<AuthResponse>("/api/v1/auth/me", signal ? { signal } : {}),
  },
  projects: {
    list: (signal?: AbortSignal) => apiRequest<ProjectListResponse>("/api/v1/projects", signal ? { signal } : {}),
    create: (name: string, idempotencyKey: string) =>
      apiRequest<{ project: ProjectSummary }>("/api/v1/projects", {
        method: "POST",
        body: { name },
        idempotencyKey,
      }),
    get: (projectId: string, signal?: AbortSignal) =>
      apiRequest<{ project: ProjectSummary }>(
        `/api/v1/projects/${encodeURIComponent(projectId)}`,
        signal ? { signal } : {},
      ),
    addMessage: (projectId: string, content: string, idempotencyKey: string) =>
      apiRequest<{ message: { id: string; content: string; createdAt: string } }>(
        `/api/v1/projects/${encodeURIComponent(projectId)}/messages`,
        {
          method: "POST",
          body: { content },
          idempotencyKey,
        },
      ),
    runAnalysis: (projectId: string, idempotencyKey: string) =>
      apiRequest<unknown>(`/api/v1/projects/${encodeURIComponent(projectId)}/analysis`, {
        method: "POST",
        idempotencyKey,
      }),
    createIntakeLink: (projectId: string, expiresInHours = 72) =>
      apiRequest<{ token: string; expiresAt: string }>(
        `/api/v1/projects/${encodeURIComponent(projectId)}/intake-links`,
        {
          method: "POST",
          body: { expiresInHours },
        },
      ),
    requirements: (projectId: string, signal?: AbortSignal) =>
      apiRequest<{
        requirements: Array<{
          id: string;
          classification: string;
          approvalStatus?: string;
          description?: string;
          version?: number;
          evidence?: Array<{ quotedText?: string; sourceType?: string; createdAt?: string }>;
        }>;
      }>(`/api/v1/projects/${encodeURIComponent(projectId)}/requirements`, signal ? { signal } : {}),
    requirementHistory: (projectId: string, requirementId: string, signal?: AbortSignal) =>
      apiRequest<{
        requirementId: string;
        currentVersion: number;
        versions: Array<{
          id: string;
          version: number;
          description: string;
          createdAt: string;
        }>;
      }>(
        `/api/v1/projects/${encodeURIComponent(projectId)}/requirements/${encodeURIComponent(requirementId)}/history`,
        signal ? { signal } : {},
      ),
    telegramConnections: (projectId: string, signal?: AbortSignal) =>
      apiRequest<{
        connections: Array<{
          id: string;
          projectId: string;
          clientUserId: string;
          telegramChatId: string | null;
          status: string;
          createdAt: string;
          revokedAt: string | null;
        }>;
      }>(`/api/v1/projects/${encodeURIComponent(projectId)}/telegram/connections`, signal ? { signal } : {}),
  },
} as const;
