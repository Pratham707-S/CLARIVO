import type {
  CredentialsSchema,
  GuestAnalysisRequestSchema,
  GuestAnalysisResponseSchema,
  HealthResponseSchema,
  ReadinessResponseSchema,
} from "@clarivo/contracts";
import { apiRequest } from "./client";

export type CredentialsInput = (typeof CredentialsSchema)["_output"];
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
  },
} as const;
