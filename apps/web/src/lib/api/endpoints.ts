import type {
  CredentialsSchema,
  DemoDeveloperSessionResponseSchema,
  ExecutionPlanEditSchema,
  ExecutionPlanReadinessSchema,
  ExecutionPlanReviewSchema,
  ExecutionPlanStatusSchema,
  ExecutionPlanVersionsResponseSchema,
  ExecutionPlanViewSchema,
  GuestAnalysisRequestSchema,
  GuestAnalysisResponseSchema,
  HealthResponseSchema,
  ProjectIntelligenceViewSchema,
  ReadinessResponseSchema,
  ScopeChangeImpactSchema,
  ScopeChangeRequestViewSchema,
} from "@clarivo/contracts";
import { apiRequest, resolveRequestUrl } from "./client";
import type { SpeechTranscriptionResponse } from "@clarivo/contracts";
import { ClarivoApiError, isBackendErrorPayload } from "./errors";
import { clearStoredIntakeSession } from "@/lib/client/intake-session-store";

export type CredentialsInput = (typeof CredentialsSchema)["_output"];
export type DemoDeveloperSessionResult = (typeof DemoDeveloperSessionResponseSchema)["_output"];
export type GuestAnalysisInput = (typeof GuestAnalysisRequestSchema)["_output"];
export type GuestAnalysisResult = (typeof GuestAnalysisResponseSchema)["_output"];
export type HealthStatus = (typeof HealthResponseSchema)["_output"];
export type ReadinessStatus = (typeof ReadinessResponseSchema)["_output"];
export type ProjectIntelligence = (typeof ProjectIntelligenceViewSchema)["_output"];
export type ScopeChangeImpact = (typeof ScopeChangeImpactSchema)["_output"];
export type ScopeChangeRequestView = (typeof ScopeChangeRequestViewSchema)["_output"];
export type ExecutionPlanStatus = (typeof ExecutionPlanStatusSchema)["_output"];
export type ExecutionPlanReadiness = (typeof ExecutionPlanReadinessSchema)["_output"];
export type ExecutionPlanView = (typeof ExecutionPlanViewSchema)["_output"];
export type ExecutionPlanVersionSummary = (typeof ExecutionPlanVersionsResponseSchema)["_output"]["versions"][number];
export type ExecutionPlanEditInput = (typeof ExecutionPlanEditSchema)["_input"];
export type ExecutionPlanReviewInput = (typeof ExecutionPlanReviewSchema)["_output"];

export interface AuthUser {
  id: string;
  email: string;
  name?: string | null;
  role?: "DEVELOPER" | "CLIENT";
}

export interface RegisterCredentialsInput extends CredentialsInput {
  role?: "DEVELOPER" | "CLIENT";
  name?: string;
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

export type ProjectPortal = "developer" | "client";
export type BillingCycle = "MONTHLY" | "YEARLY";
export type BillingPlanId = "freelancer" | "agency";

export interface BillingPlanOption {
  planId: BillingPlanId;
  planName: string;
  billingCycle: BillingCycle;
  available: boolean;
  amountSubunits: number | null;
  currency: string | null;
}

export interface BillingOrderResult {
  orderId: string;
  razorpayOrderId: string;
  amount: number;
  currency: string;
  keyId: string;
  status: string;
}

export interface BillingVerificationInput {
  localOrderId: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
}

export interface BillingStatusResult {
  orderId: string;
  status: "pending" | "authorized" | "failed" | "captured" | "refunded";
  subscriptionActivated: boolean;
  retryable: boolean;
}

export interface ProjectInvitation {
  email: string;
  projectName: string;
  expiresAt: string;
}

export interface ProjectSourceMessage {
  id: string;
  projectId: string;
  content: string;
  channel: string;
  createdAt: string;
}

export interface ProjectDetail extends ProjectSummary {
  members?: Array<{ user: AuthUser; role: string }>;
  messages?: ProjectSourceMessage[];
}

export interface ProjectRequirementEvidence {
  id: string;
  sourceMessageId: string;
  quotedText: string;
  quotation?: string;
  version: number;
  startOffset?: number;
  endOffset?: number;
  validationStatus?: string;
  validationReason?: string | null;
}

export interface ProjectRequirementItem {
  id: string;
  projectId: string;
  description: string;
  category: string;
  classification: "CONFIRMED" | "UNCLEAR" | "MISSING" | "SUGGESTED";
  approvalStatus: string;
  validationStatus?: string;
  clarificationStatus?: string;
  version: number;
  createdAt?: string;
  evidence: ProjectRequirementEvidence[];
  dependencyCandidates?: string[];
  contradictionCandidates?: string[];
}

export interface ProjectClarificationItem {
  id: string;
  projectId: string;
  requirementId: string | null;
  question: string;
  priority: "HIGH" | "MEDIUM" | "LOW";
  status: string;
  createdAt: string;
}

export interface ProjectConflictItem {
  id: string;
  projectId: string;
  requirementId: string | null;
  firstMessageId: string;
  secondMessageId: string;
  description: string;
  status: string;
  createdAt: string;
  resolvedAt: string | null;
}

export interface ProjectDependencyItem {
  id: string;
  projectId: string;
  fromRequirementId: string;
  toRequirementId: string | null;
  description: string;
  status: "PROPOSED" | "VALIDATED" | "REJECTED";
  source: "AI" | "HUMAN";
}

export interface ProjectReadinessCheck {
  code: string;
  label: string;
  passed: boolean;
  blocking: boolean;
  details: string;
  requirementIds: string[];
  evidenceIds: string[];
  recommendedAction: string | null;
}

export interface ProjectReadiness {
  id: string;
  projectId: string;
  status: "BLOCKED" | "NEEDS_REVIEW" | "READY";
  checks: ProjectReadinessCheck[];
  blockingRequirementIds: string[];
  recommendedActions: string[];
}

export interface ProjectBriefDraft {
  id: string;
  projectId: string;
  version: number;
  content: Record<string, unknown>;
  analysisRunId?: string | null;
  manuallyEdited?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface ProjectReportView {
  project: { id: string; name: string } | null;
  role: string;
  status: string;
  job: { id: string; status: string; attempts: number; errorCode: string | null; updatedAt: string } | null;
  brief: ProjectBriefDraft | null;
}

export interface ProjectAuditEvent {
  id: string;
  projectId: string;
  actorId: string | null;
  action: string;
  metadata: unknown;
  createdAt: string;
}

export interface BriefSnapshotView {
  id: string;
  projectId: string;
  version: number;
  content: unknown;
  contentHash: string;
  createdByUserId: string;
  createdAt: string;
  agreement?: {
    id: string;
    status: string;
    decisions: Array<{
      id: string;
      party: string;
      decision: string;
      snapshotVersion: number;
      actorId: string;
      createdAt: string;
    }>;
  } | null;
}

export interface TechnicalPlanReference {
  requirementId: string;
  version: number;
}

export interface TechnicalRecommendation {
  recommendation: string;
  reasoning: string;
  alternatives: string[];
  unresolvedDecisions: string[];
  requirementReferences: TechnicalPlanReference[];
}

export interface TechnicalPlanView {
  id: string;
  projectId: string;
  inputHash: string;
  model: string;
  status: "PENDING" | "PROPOSED" | "APPROVED" | "REJECTED";
  recommendations: {
    frontend: TechnicalRecommendation;
    backend: TechnicalRecommendation;
    database: TechnicalRecommendation;
    integrations: Array<TechnicalRecommendation & { name: string }>;
    architecture: TechnicalRecommendation;
    modules: Array<TechnicalRecommendation & { name: string; description: string }>;
    technicalDependencies: Array<{
      fromModule: string;
      toModule: string;
      description: string;
      status: "PROPOSED" | "VALIDATED";
      reasoning: string;
      requirementReferences: TechnicalPlanReference[];
    }>;
    unresolvedTechnicalDecisions: string[];
    requirementReferences: TechnicalPlanReference[];
  };
  requirementReferences: TechnicalPlanReference[];
  createdAt: string;
  updatedAt: string;
}

export interface AnalystConversationMessage {
  id: string;
  role: "USER" | "ASSISTANT";
  content: string;
  citations: Array<{ requirementId: string | null; sourceMessageId: string | null; quotation: string | null }> | null;
  actions: Array<{ type: string; label: string; targetId: string | null }> | null;
  createdAt: string;
}
export interface AnalystResponseView {
  answer: string;
  citations: Array<{ requirementId: string | null; sourceMessageId: string | null; quotation: string | null }>;
  actions: Array<{ type: string; label: string; targetId: string | null }>;
  needsHumanReview: boolean;
}

export interface InterviewQuestionView {
  id: string;
  sequence: number;
  question: string;
  status: string;
  answer: string | null;
  createdAt: string;
}

export interface InterviewTurnView {
  id: string;
  role: "AI" | "CLIENT" | string;
  content: string;
  sequence: number;
  createdAt: string;
  sourceChannel?: string | null;
}

export interface InterviewSessionView {
  id: string;
  projectId: string;
  clientUserId: string | null;
  status: string;
  stateVersion: number;
  currentQuestion: InterviewQuestionView | null;
  remainingCriticalBlockers: number;
  turns?: InterviewTurnView[];
  questions?: InterviewQuestionView[];
  summary?: string | null;
  createdAt: string;
  updatedAt: string;
}

const sessionReadInFlight = new Map<string, Promise<unknown>>();
const sessionReadCache = new Map<string, { value: unknown; expiresAt: number }>();

function clearSessionReadCache() {
  sessionReadInFlight.clear();
  sessionReadCache.clear();
}

function dedupeSessionRead<T>(key: string, fetcher: () => Promise<T>, ttlMs = 2000): Promise<T> {
  const now = Date.now();
  const cached = sessionReadCache.get(key);
  if (cached && cached.expiresAt > now) {
    return Promise.resolve(cached.value as T);
  }
  const existing = sessionReadInFlight.get(key);
  if (existing) {
    return existing as Promise<T>;
  }
  const promise = fetcher()
    .then((value) => {
      sessionReadCache.set(key, { value, expiresAt: Date.now() + ttlMs });
      return value;
    })
    .finally(() => {
      sessionReadInFlight.delete(key);
    });
  sessionReadInFlight.set(key, promise);
  return promise;
}

export const clarivoApi = {
  billing: {
    plans: (signal?: AbortSignal) =>
      apiRequest<{ plans: BillingPlanOption[] }>("/api/v1/billing/plans", signal ? { signal } : {}),
    createOrder: (planId: BillingPlanId, billingCycle: BillingCycle, idempotencyKey: string) =>
      apiRequest<BillingOrderResult>("/api/v1/billing/orders", {
        method: "POST",
        body: { planId, billingCycle },
        idempotencyKey,
        headers: { "X-Clarivo-Portal": "developer" },
      }),
    verifyPayment: (input: BillingVerificationInput) =>
      apiRequest<BillingStatusResult>("/api/v1/billing/verify", {
        method: "POST",
        body: input,
        headers: { "X-Clarivo-Portal": "developer" },
      }),
    orderStatus: (orderId: string, signal?: AbortSignal) =>
      apiRequest<BillingStatusResult>(`/api/v1/billing/orders/${encodeURIComponent(orderId)}/status`, {
        headers: { "X-Clarivo-Portal": "developer" },
        ...(signal ? { signal } : {}),
      }),
  },
  speech: {
    transcribe: (
      audio: Blob,
      signal?: AbortSignal,
      durationMs?: number,
      language: "auto" | "english" | "hindi" | "hinglish" | "marathi" = "hinglish",
    ) => {
      const mimeType = audio.type.split(";")[0]?.trim().toLowerCase() || "audio/webm";
      const normalizedAudio = mimeType === audio.type ? audio : new Blob([audio], { type: mimeType });
      return apiRequest<SpeechTranscriptionResponse>("/api/v1/speech/transcriptions", {
        method: "POST",
        rawBody: normalizedAudio,
        headers: {
          "Content-Type": mimeType,
          "X-Transcription-Language": language,
          ...(durationMs !== undefined ? { "X-Audio-Duration-Ms": String(durationMs) } : {}),
        },
        ...(signal ? { signal } : {}),
      });
    },
  },
  health: {
    live: (signal?: AbortSignal) => apiRequest<HealthStatus>("/health/live", signal ? { signal } : {}),
    ready: (signal?: AbortSignal) => apiRequest<ReadinessStatus>("/health/ready", signal ? { signal } : {}),
  },
  demo: {
    createDeveloperSession: async () => {
      clearStoredIntakeSession();
      clearSessionReadCache();
      return apiRequest<DemoDeveloperSessionResult>("/api/v1/demo/developer-session", {
        method: "POST",
        includeCsrf: false,
      });
    },
    enterSandbox: async (role: "DEVELOPER" | "CLIENT", pairToken?: string) => {
      clearStoredIntakeSession();
      clearSessionReadCache();
      return apiRequest<{
        demo: true;
        role: "DEVELOPER" | "CLIENT";
        user: AuthUser;
        project: { id: string; name: string };
        sessionExpiresAt: string;
      }>("/api/v1/demo/sandbox/enter", {
        method: "POST",
        includeCsrf: false,
        body: { role, ...(pairToken ? { pairToken } : {}) },
      });
    },
    issuePairLink: () =>
      apiRequest<{ pairToken: string; projectId: string; expiresAt: string }>("/api/v1/demo/sandbox/pair-link", {
        method: "POST",
      }),
    active: (projectId?: string | null) => {
      const portalKey =
        typeof window !== "undefined" ? window.location.pathname.split("/")[1] || "root" : "ssr";
      return dedupeSessionRead(`demo:active:${portalKey}:${projectId ?? ""}`, () =>
        apiRequest<{
          active: boolean;
          role?: "DEVELOPER" | "CLIENT";
          user?: AuthUser;
          project?: { id: string; name: string } | null;
          pairedPath?: string | null;
        }>(`/api/v1/demo/active${projectId ? `?projectId=${encodeURIComponent(projectId)}` : ""}`),
      );
    },
    reset: () => {
      clearSessionReadCache();
      return apiRequest<void>("/api/v1/demo/reset", {
        method: "POST",
        includeCsrf: false,
      });
    },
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
    register: async (input: RegisterCredentialsInput) => {
      clearStoredIntakeSession();
      clearSessionReadCache();
      return apiRequest<AuthResponse>("/api/v1/auth/register", {
        method: "POST",
        body: input,
        includeCsrf: false,
      });
    },
    login: async (input: CredentialsInput) => {
      clearStoredIntakeSession();
      clearSessionReadCache();
      return apiRequest<AuthResponse>("/api/v1/auth/login", {
        method: "POST",
        body: input,
        includeCsrf: false,
      });
    },
    logout: async () => {
      clearSessionReadCache();
      try {
        await apiRequest<void>("/api/v1/auth/logout", {
          method: "POST",
        });
      } finally {
        clearStoredIntakeSession();
      }
    },
    me: (signal?: AbortSignal, portal?: "developer" | "client") => {
      const portalKey =
        portal ??
        (typeof window !== "undefined" ? window.location.pathname.split("/")[1] || "root" : "ssr");
      const fetchMe = () =>
        apiRequest<AuthResponse>("/api/v1/auth/me", {
          ...(signal ? { signal } : {}),
          ...(portal ? { headers: { "X-Clarivo-Portal": portal } } : {}),
        });
      return signal ? fetchMe() : dedupeSessionRead(`auth:me:${portalKey}`, fetchMe);
    },
  },
  invitations: {
    exchange: (token: string, exchangeId: string) =>
      apiRequest<{ exchangeId: string; invitation: ProjectInvitation }>("/api/v1/invitations/exchange", {
        method: "POST",
        body: { token, exchangeId },
        includeCsrf: false,
      }),
    current: (exchangeId: string, signal?: AbortSignal) =>
      apiRequest<{ invitation: ProjectInvitation }>("/api/v1/invitations/current", {
        ...(signal ? { signal } : {}),
        headers: { "X-Clarivo-Invitation-Exchange": exchangeId },
      }),
    accept: async (exchangeId: string, password?: string, authenticated = false) => {
      clearStoredIntakeSession();
      return apiRequest<{
        user: AuthUser;
        project: { id: string; name: string };
      }>("/api/v1/invitations/accept", {
        method: "POST",
        body: password ? { password } : {},
        headers: { "X-Clarivo-Invitation-Exchange": exchangeId },
        includeCsrf: authenticated,
      });
    },
    create: (projectId: string, email: string, expiresInHours = 72) =>
      apiRequest<{
        member: { user: AuthUser; role: string } | null;
        invitation: (ProjectInvitation & { token: string; url: string }) | null;
      }>(`/api/v1/projects/${encodeURIComponent(projectId)}/invitations`, {
        method: "POST",
        body: { email, expiresInHours },
      }),
  },
  connections: {
    workspaceDiscoverability: () =>
      apiRequest<{
        workspace: { workspaceName: string | null; workspaceHandle: string | null; workspaceDiscoverable: boolean };
      }>("/api/v1/developer/workspace/discoverability"),
    updateWorkspaceDiscoverability: (
      input: boolean | { discoverable?: boolean; workspaceName?: string; workspaceHandle?: string },
    ) =>
      apiRequest<{
        workspace: { workspaceName: string | null; workspaceHandle: string | null; workspaceDiscoverable: boolean };
      }>("/api/v1/developer/workspace/discoverability", {
        method: "PATCH",
        body: typeof input === "boolean" ? { discoverable: input } : input,
      }),
    createDeveloperLink: () => apiRequest<{ url: string }>("/api/v1/developer/connections/link", { method: "POST" }),
    revokeDeveloperLink: () => apiRequest<void>("/api/v1/developer/connections/link/revoke", { method: "POST" }),
    exchangeDeveloperLink: (token: string, exchangeId: string) =>
      apiRequest<{ exchangeId: string; connection: { developerId: string; status: string } }>(
        "/api/v1/developer/connections/exchange",
        { method: "POST", body: { token, exchangeId }, includeCsrf: false },
      ),
    inspectDeveloperLink: (exchangeId: string) =>
      apiRequest<{ exchangeId: string; connection: { developerId: string; status: string } }>(
        "/api/v1/developer/connections/current",
        { headers: { "X-Clarivo-Connection-Exchange": exchangeId }, includeCsrf: false },
      ),
    acceptDeveloperLink: (
      exchangeId: string,
      email: string,
      password: string,
      projectId?: string,
      consentToShareProject?: boolean,
    ) =>
      apiRequest<{ user: AuthUser; developer: AuthUser }>("/api/v1/developer/connections/accept", {
        method: "POST",
        body: {
          email,
          password,
          exchangeId,
          ...(projectId ? { projectId } : {}),
          ...(consentToShareProject ? { consentToShareProject } : {}),
        },
        headers: { "X-Clarivo-Connection-Exchange": exchangeId },
        includeCsrf: false,
      }),
    clientDeveloperConnections: () =>
      apiRequest<{
        connections: Array<{
          id: string;
          createdAt: string;
          developer: { id: string; name: string | null; workspaceName: string | null; workspaceHandle: string | null };
        }>;
      }>("/api/v1/client/developer-connections"),
    developerClientConnections: () =>
      apiRequest<{
        connections: Array<{ id: string; createdAt: string; client: { id: string; name: string | null } }>;
      }>("/api/v1/developer/client-connections"),
    lookupRegisteredClient: (email: string) =>
      apiRequest<{ client: { id: string; displayName: string } | null }>("/api/v1/developer/clients/lookup", {
        method: "POST",
        body: { email },
      }),
    searchDevelopers: (query = "", page = 1, pageSize = 20) => {
      const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
      if (query.trim()) params.set("query", query.trim());
      return apiRequest<{
        developers: Array<{ id: string; displayName: string; workspaceName: string; handle: string | null }>;
        page: number;
        pageSize: number;
        total: number;
        hasMore: boolean;
      }>(`/api/v1/client/developers/search?${params.toString()}`);
    },
    createDeveloperProjectRequest: (projectId: string, clientId: string, idempotencyKey: string) =>
      apiRequest<{ request: { id: string; projectId: string; developerId: string; clientId: string; status: string } }>(
        `/api/v1/developer/projects/${encodeURIComponent(projectId)}/client-connection-requests`,
        { method: "POST", body: { clientId }, idempotencyKey },
      ),
    createProjectRequest: (projectId: string, developerId: string, idempotencyKey: string) =>
      apiRequest<{ request: { id: string; projectId: string; developerId: string; status: string } }>(
        `/api/v1/client/projects/${encodeURIComponent(projectId)}/connection-requests`,
        { method: "POST", body: { developerId, consent: true }, idempotencyKey },
      ),
    clientRequests: () =>
      apiRequest<{
        requests: Array<{
          id: string;
          status: string;
          createdAt: string;
          project: { id: string; name: string; origin: "CLIENT" | "DEVELOPER" };
          developer: { id: string; name: string | null; workspaceName: string | null; workspaceHandle: string | null };
        }>;
      }>("/api/v1/client/connection-requests"),
    cancelClientRequest: (requestId: string) =>
      apiRequest<{ request: { id: string; status: string } }>(
        `/api/v1/client/connection-requests/${encodeURIComponent(requestId)}`,
        { method: "DELETE" },
      ),
    decideClientProjectRequest: (requestId: string, decision: "ACCEPTED" | "DECLINED", idempotencyKey: string) =>
      apiRequest<{ request: { id: string; status: string } }>(
        `/api/v1/client/connection-requests/${encodeURIComponent(requestId)}/decision`,
        { method: "POST", body: { decision }, idempotencyKey },
      ),
    developerRequests: () =>
      apiRequest<{
        requests: Array<{
          id: string;
          status: string;
          createdAt: string;
          project: { id: string; name: string; origin: "CLIENT" | "DEVELOPER" };
          client: { id: string; name: string | null };
        }>;
      }>("/api/v1/developer/connection-requests"),
    developerOutgoingProjectRequests: () =>
      apiRequest<{
        requests: Array<{
          id: string;
          status: string;
          createdAt: string;
          project: { id: string; name: string; origin: "DEVELOPER" };
          client: { id: string; name: string | null };
        }>;
      }>("/api/v1/developer/outgoing-project-requests"),
    cancelDeveloperProjectRequest: (requestId: string) =>
      apiRequest<{ request: { id: string; status: string } }>(
        `/api/v1/developer/outgoing-project-requests/${encodeURIComponent(requestId)}`,
        { method: "DELETE" },
      ),
    decideProjectRequest: (requestId: string, decision: "ACCEPTED" | "DECLINED", idempotencyKey: string) =>
      apiRequest<{ request: { id: string; status: string } }>(
        `/api/v1/developer/connection-requests/${encodeURIComponent(requestId)}/decision`,
        { method: "POST", body: { decision }, idempotencyKey },
      ),
  },
  discussion: {
    list: (projectId: string) =>
      apiRequest<{
        messages: Array<{
          id: string;
          content: string;
          createdAt: string;
          sender: { id: string; name: string | null; role: string };
        }>;
      }>(`/api/v1/projects/${encodeURIComponent(projectId)}/discussion`),
    send: (projectId: string, content: string, idempotencyKey: string) =>
      apiRequest<{
        message: {
          id: string;
          content: string;
          createdAt: string;
          sender: { id: string; name: string | null; role: string };
        };
      }>(`/api/v1/projects/${encodeURIComponent(projectId)}/discussion`, {
        method: "POST",
        body: { content },
        idempotencyKey,
      }),
  },
  scopeChanges: {
    list: (projectId: string) =>
      apiRequest<{ requests: ScopeChangeRequestView[] }>(
        `/api/v1/projects/${encodeURIComponent(projectId)}/scope-changes`,
      ),
    create: (
      projectId: string,
      body: { requestedChange: string; explanation?: string; affectedRequirementId?: string },
      idempotencyKey: string,
    ) =>
      apiRequest<{ request: ScopeChangeRequestView }>(
        `/api/v1/projects/${encodeURIComponent(projectId)}/scope-changes`,
        {
          method: "POST",
          body,
          idempotencyKey,
        },
      ),
    review: (projectId: string, requestId: string, decision: "ACCEPTED" | "REJECTED") =>
      apiRequest<{ requestId: string; status: string; revisedRequirement: unknown }>(
        `/api/v1/projects/${encodeURIComponent(projectId)}/scope-changes/${encodeURIComponent(requestId)}/review`,
        { method: "POST", body: { decision } },
      ),
  },
  intelligence: {
    get: (projectId: string) =>
      apiRequest<ProjectIntelligence>(`/api/v1/projects/${encodeURIComponent(projectId)}/intelligence`),
  },
  projects: {
    list: (signal?: AbortSignal, portal: ProjectPortal = "developer") =>
      apiRequest<ProjectListResponse>(`/api/v1/projects?portal=${portal}`, signal ? { signal } : {}),
    create: (name: string, idempotencyKey: string) =>
      apiRequest<{ project: ProjectSummary }>("/api/v1/projects", {
        method: "POST",
        body: { name },
        idempotencyKey,
      }),
    createClient: (
      name: string,
      idempotencyKey: string,
      initialIdea?: string,
      titleMode: "AUTO" | "MANUAL" = "MANUAL",
    ) =>
      apiRequest<{ project: ProjectSummary }>("/api/v1/client/projects", {
        method: "POST",
        body: { name, ...(initialIdea ? { initialIdea } : {}), titleMode },
        idempotencyKey,
      }),
    get: (projectId: string, signal?: AbortSignal) =>
      apiRequest<{ project: ProjectDetail }>(
        `/api/v1/projects/${encodeURIComponent(projectId)}`,
        signal ? { signal } : {},
      ),
    brief: (projectId: string, signal?: AbortSignal) =>
      apiRequest<{ brief: ProjectBriefDraft }>(
        `/api/v1/projects/${encodeURIComponent(projectId)}/brief`,
        signal ? { signal } : {},
      ),
    report: (projectId: string, signal?: AbortSignal) =>
      apiRequest<ProjectReportView>(
        `/api/v1/projects/${encodeURIComponent(projectId)}/report`,
        signal ? { signal } : {},
      ),
    activity: (projectId: string, signal?: AbortSignal) =>
      apiRequest<{ activity: ProjectAuditEvent[] }>(
        `/api/v1/projects/${encodeURIComponent(projectId)}/activity`,
        signal ? { signal } : {},
      ),
    snapshots: (projectId: string, signal?: AbortSignal) =>
      apiRequest<{ snapshots: BriefSnapshotView[] }>(
        `/api/v1/projects/${encodeURIComponent(projectId)}/brief-snapshots`,
        signal ? { signal } : {},
      ),
    createSnapshot: (projectId: string, idempotencyKey: string) =>
      apiRequest<{ snapshot: BriefSnapshotView }>(`/api/v1/projects/${encodeURIComponent(projectId)}/brief-snapshots`, {
        method: "POST",
        body: {},
        idempotencyKey,
      }),
    developerApproval: (
      projectId: string,
      snapshotId: string,
      input: { snapshotVersion: number; decision: "APPROVED" | "REJECTED"; reason?: string },
      idempotencyKey: string,
    ) =>
      apiRequest<{
        agreement: {
          id: string;
          status: string;
          snapshotId: string;
          clientUserId?: string | null;
          decisions: Array<{
            id: string;
            party: string;
            decision: string;
            snapshotVersion: number;
            reason: string | null;
            createdAt: string;
          }>;
        };
      }>(
        `/api/v1/projects/${encodeURIComponent(projectId)}/brief-snapshots/${encodeURIComponent(snapshotId)}/approval/developer`,
        {
          method: "POST",
          body: input,
          idempotencyKey,
        },
      ),
    demoClientSession: (projectId: string) =>
      apiRequest<{ ok: boolean; user: AuthUser; projectId: string }>(
        `/api/v1/demo/projects/${encodeURIComponent(projectId)}/client-session`,
        { method: "POST", body: {} },
      ),
    demoDeveloperSession: (projectId: string) =>
      apiRequest<{ ok: boolean; user: AuthUser; projectId: string }>(
        `/api/v1/demo/projects/${encodeURIComponent(projectId)}/developer-session`,
        { method: "POST", body: {} },
      ),
    agreement: (projectId: string, signal?: AbortSignal) =>
      apiRequest<{
        agreement: {
          id: string;
          status: string;
          snapshotId: string;
          clientUserId?: string | null;
          decisions: Array<{
            party: string;
            decision: string;
            snapshotVersion: number;
            actorId: string;
            createdAt: string;
          }>;
        } | null;
      }>(`/api/v1/projects/${encodeURIComponent(projectId)}/agreement`, signal ? { signal } : {}),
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
      apiRequest<{ requirements: ProjectRequirementItem[] }>(
        `/api/v1/projects/${encodeURIComponent(projectId)}/requirements`,
        signal ? { signal } : {},
      ),
    clarifications: (projectId: string, signal?: AbortSignal) =>
      apiRequest<{
        clarifications: ProjectClarificationItem[];
        counts: {
          openBusinessQuestions: number;
          unresolvedRequirements: number;
          pendingApprovals: number;
          openConflicts: number;
        };
      }>(`/api/v1/projects/${encodeURIComponent(projectId)}/clarifications`, signal ? { signal } : {}),
    conflicts: (projectId: string, signal?: AbortSignal) =>
      apiRequest<{ conflicts: ProjectConflictItem[] }>(
        `/api/v1/projects/${encodeURIComponent(projectId)}/conflicts`,
        signal ? { signal } : {},
      ),
    dependencies: (projectId: string, signal?: AbortSignal) =>
      apiRequest<{ dependencies: ProjectDependencyItem[] }>(
        `/api/v1/projects/${encodeURIComponent(projectId)}/dependencies`,
        signal ? { signal } : {},
      ),
    reviewDependency: (projectId: string, dependencyId: string, status: "VALIDATED" | "REJECTED") =>
      apiRequest<{ dependency: ProjectDependencyItem }>(
        `/api/v1/projects/${encodeURIComponent(projectId)}/dependencies/${encodeURIComponent(dependencyId)}`,
        {
          method: "PATCH",
          body: { status },
        },
      ),
    readiness: (projectId: string, signal?: AbortSignal) =>
      apiRequest<{ readiness: ProjectReadiness }>(
        `/api/v1/projects/${encodeURIComponent(projectId)}/readiness`,
        signal ? { signal } : {},
      ),
    technicalPlan: (projectId: string, signal?: AbortSignal) =>
      apiRequest<{ plan: TechnicalPlanView | null }>(
        `/api/v1/projects/${encodeURIComponent(projectId)}/technical-plan`,
        signal ? { signal } : {},
      ),
    generateTechnicalPlan: (projectId: string) =>
      apiRequest<{ plan: TechnicalPlanView }>(`/api/v1/projects/${encodeURIComponent(projectId)}/technical-plan`, {
        method: "POST",
      }),
    reviewTechnicalPlan: (projectId: string, planId: string, decision: "APPROVE" | "REJECT", idempotencyKey: string) =>
      apiRequest<{ plan: TechnicalPlanView }>(
        `/api/v1/projects/${encodeURIComponent(projectId)}/technical-plan/${encodeURIComponent(planId)}/review`,
        { method: "POST", body: { decision }, idempotencyKey },
      ),
    analystConversation: (projectId: string, conversationId?: string, signal?: AbortSignal) =>
      apiRequest<{ conversation: { id: string; messages: AnalystConversationMessage[] } | null }>(
        `/api/v1/projects/${encodeURIComponent(projectId)}/analyst${conversationId ? `?conversationId=${encodeURIComponent(conversationId)}` : ""}`,
        signal ? { signal } : {},
      ),
    askAnalyst: (projectId: string, message: string, idempotencyKey: string, conversationId?: string) =>
      apiRequest<{ conversationId: string; response: AnalystResponseView }>(
        `/api/v1/projects/${encodeURIComponent(projectId)}/analyst/messages`,
        { method: "POST", body: { message, ...(conversationId ? { conversationId } : {}) }, idempotencyKey },
      ),
    detectConflicts: (projectId: string) =>
      apiRequest<{ conflicts: ProjectConflictItem[] }>(
        `/api/v1/projects/${encodeURIComponent(projectId)}/conflicts/detect`,
        { method: "POST" },
      ),
    approveRequirement: (
      projectId: string,
      requirementId: string,
      expectedVersion: number,
      idempotencyKey: string,
      reason?: string,
    ) =>
      apiRequest<unknown>(
        `/api/v1/projects/${encodeURIComponent(projectId)}/requirements/${encodeURIComponent(requirementId)}/approve`,
        {
          method: "POST",
          body: { expectedVersion, ...(reason ? { reason } : {}) },
          idempotencyKey,
        },
      ),
    rejectRequirement: (
      projectId: string,
      requirementId: string,
      expectedVersion: number,
      idempotencyKey: string,
      reason?: string,
    ) =>
      apiRequest<unknown>(
        `/api/v1/projects/${encodeURIComponent(projectId)}/requirements/${encodeURIComponent(requirementId)}/reject`,
        {
          method: "POST",
          body: { expectedVersion, ...(reason ? { reason } : {}) },
          idempotencyKey,
        },
      ),
    requirementHistory: (projectId: string, requirementId: string, signal?: AbortSignal) =>
      apiRequest<{
        requirementId: string;
        currentVersion: number;
        versions: Array<{
          id: string;
          version: number;
          description: string;
          classification: string;
          approvalStatus: string;
          createdAt: string;
        }>;
      }>(
        `/api/v1/projects/${encodeURIComponent(projectId)}/requirements/${encodeURIComponent(requirementId)}/history`,
        signal ? { signal } : {},
      ),
    requirementEvidence: (projectId: string, requirementId: string, signal?: AbortSignal) =>
      apiRequest<{
        requirementId: string;
        evidence: Array<{
          id: string;
          sourceMessageId: string;
          quotation: string;
          startOffset: number;
          endOffset: number;
          validationStatus: string;
          semanticSupport: boolean;
          validationReason: string | null;
        }>;
      }>(
        `/api/v1/projects/${encodeURIComponent(projectId)}/requirements/${encodeURIComponent(requirementId)}/evidence`,
        signal ? { signal } : {},
      ),
    reviseRequirement: (
      projectId: string,
      requirementId: string,
      body: {
        description: string;
        classification: ProjectRequirementItem["classification"];
        evidence: Array<{ sourceMessageId: string; quotation: string; startOffset: number; endOffset: number }>;
        unresolvedDecisions: string[];
        changeReason: string;
        expectedVersion: number;
      },
      idempotencyKey: string,
    ) =>
      apiRequest<unknown>(
        `/api/v1/projects/${encodeURIComponent(projectId)}/requirements/${encodeURIComponent(requirementId)}/revisions`,
        { method: "POST", body, idempotencyKey },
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
    status: (signal?: AbortSignal) =>
      apiRequest<{
        configured: boolean;
        mode: "webhook" | "polling";
        webhookConfigured: boolean;
        bot: { id: number; username: string | null; firstName: string } | null;
      }>("/api/v1/telegram/status", signal ? { signal } : {}),
    createLinkToken: (projectId: string, clientUserId: string) =>
      apiRequest<{ token: string; expiresAt: string }>(
        `/api/v1/projects/${encodeURIComponent(projectId)}/telegram/link-tokens`,
        { method: "POST", body: { clientUserId } },
      ),
    createClientTelegramLink: (projectId: string, idempotencyKey: string) =>
      apiRequest<{
        project: { id: string };
        session: { id: string; status: string };
        telegram: { token: string; expiresAt: string };
      }>(`/api/v1/projects/${encodeURIComponent(projectId)}/telegram/client-link`, {
        method: "POST",
        body: {},
        idempotencyKey,
      }),
    revokeTelegramConnection: (projectId: string, connectionId: string) =>
      apiRequest<{ connection: unknown }>(
        `/api/v1/projects/${encodeURIComponent(projectId)}/telegram/connections/${encodeURIComponent(connectionId)}/revoke`,
        { method: "POST", body: {} },
      ),
    createInterview: (projectId: string, idempotencyKey: string, clientUserId?: string) =>
      apiRequest<{ session: InterviewSessionView }>(`/api/v1/projects/${encodeURIComponent(projectId)}/interviews`, {
        method: "POST",
        body: clientUserId ? { clientUserId } : {},
        idempotencyKey,
      }),
    activeInterview: (projectId: string, signal?: AbortSignal) =>
      apiRequest<{ session: InterviewSessionView | null }>(
        `/api/v1/projects/${encodeURIComponent(projectId)}/interviews/active`,
        signal ? { signal } : {},
      ),
    interview: (projectId: string, sessionId: string, signal?: AbortSignal) =>
      apiRequest<{ session: InterviewSessionView }>(
        `/api/v1/projects/${encodeURIComponent(projectId)}/interviews/${encodeURIComponent(sessionId)}`,
        signal ? { signal } : {},
      ),
    interviewHistory: (projectId: string, sessionId: string, signal?: AbortSignal) =>
      apiRequest<{
        sessionId: string;
        status: string;
        turns: InterviewTurnView[];
        questions: InterviewQuestionView[];
        remainingCriticalBlockers: number;
        summary: string | null;
      }>(
        `/api/v1/projects/${encodeURIComponent(projectId)}/interviews/${encodeURIComponent(sessionId)}/history`,
        signal ? { signal } : {},
      ),
  },
  executionPlan: {
    readiness: (projectId: string, signal?: AbortSignal) =>
      apiRequest<{ readiness: ExecutionPlanReadiness }>(
        `/api/v1/projects/${encodeURIComponent(projectId)}/execution-plan/readiness`,
        signal ? { signal } : {},
      ),
    latest: (projectId: string, signal?: AbortSignal) =>
      apiRequest<{ plan: ExecutionPlanView | null }>(
        `/api/v1/projects/${encodeURIComponent(projectId)}/execution-plan`,
        signal ? { signal } : {},
      ),
    versions: (projectId: string, signal?: AbortSignal) =>
      apiRequest<{ versions: ExecutionPlanVersionSummary[] }>(
        `/api/v1/projects/${encodeURIComponent(projectId)}/execution-plan/versions`,
        signal ? { signal } : {},
      ),
    get: (projectId: string, planId: string, signal?: AbortSignal) =>
      apiRequest<{ plan: ExecutionPlanView }>(
        `/api/v1/projects/${encodeURIComponent(projectId)}/execution-plan/${encodeURIComponent(planId)}`,
        signal ? { signal } : {},
      ),
    generate: (projectId: string, idempotencyKey: string) =>
      apiRequest<{ plan: ExecutionPlanView }>(
        `/api/v1/projects/${encodeURIComponent(projectId)}/execution-plan/generate`,
        { method: "POST", body: {}, idempotencyKey },
      ),
    revise: (projectId: string, planId: string, idempotencyKey: string) =>
      apiRequest<{ plan: ExecutionPlanView }>(
        `/api/v1/projects/${encodeURIComponent(projectId)}/execution-plan/${encodeURIComponent(planId)}/revise`,
        { method: "POST", body: {}, idempotencyKey },
      ),
    edit: (projectId: string, planId: string, body: ExecutionPlanEditInput) =>
      apiRequest<{ plan: ExecutionPlanView }>(
        `/api/v1/projects/${encodeURIComponent(projectId)}/execution-plan/${encodeURIComponent(planId)}`,
        { method: "PUT", body },
      ),
    review: (projectId: string, planId: string, body: ExecutionPlanReviewInput, idempotencyKey: string) =>
      apiRequest<{ plan: ExecutionPlanView }>(
        `/api/v1/projects/${encodeURIComponent(projectId)}/execution-plan/${encodeURIComponent(planId)}/review`,
        { method: "POST", body, idempotencyKey },
      ),
    exportDocument: async (
      projectId: string,
      planId: string,
      format: "json" | "markdown",
    ): Promise<{ contentType: string; filename: string; body: string }> => {
      const url = resolveRequestUrl(
        `/api/v1/projects/${encodeURIComponent(projectId)}/execution-plan/${encodeURIComponent(planId)}/export?format=${format}`,
      );
      const response = await fetch(url, { credentials: "include" });
      if (!response.ok) {
        let payload: unknown = null;
        try {
          payload = await response.json();
        } catch {
          payload = null;
        }
        if (isBackendErrorPayload(payload)) {
          throw new ClarivoApiError({
            status: response.status,
            code: payload.error.code,
            message: payload.error.message,
            requestId: payload.error.requestId,
          });
        }
        throw new ClarivoApiError({
          status: response.status,
          code: "EXPORT_FAILED",
          message: `Export failed with status ${response.status}.`,
        });
      }
      const disposition = response.headers.get("content-disposition") ?? "";
      const match = disposition.match(/filename="?([^"]+)"?/i);
      const fallbackName = `clarivo-handover.${format === "json" ? "json" : "md"}`;
      return {
        contentType: response.headers.get("content-type") ?? (format === "json" ? "application/json" : "text/markdown"),
        filename: match?.[1] ?? fallbackName,
        body: await response.text(),
      };
    },
  },
} as const;
