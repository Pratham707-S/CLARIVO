import { apiRequest } from "./client";
import type {
  ClientClarificationHistoryEntry as SharedClientClarificationHistoryEntry,
  InterviewInterpretation,
} from "@clarivo/contracts";

export type RequirementCategory = "FUNCTIONAL" | "NON_FUNCTIONAL" | "DELIVERABLE";
export type RequirementClassification = "CONFIRMED" | "UNCLEAR" | "MISSING" | "SUGGESTED";
export type InterviewStatus = "ACTIVE" | "PAUSED" | "NEEDS_HUMAN_REVIEW" | "COMPLETED";
export type InterviewPriority = "HIGH" | "MEDIUM" | "LOW";
export type ReportJobStatus = "NOT_STARTED" | "PENDING" | "RUNNING" | "SUCCEEDED" | "RETRYABLE_FAILED" | "FAILED";
export type AgreementStatus = "PENDING" | "PARTIALLY_APPROVED" | "APPROVED" | "REJECTED" | "INVALIDATED";

export interface RequirementEvidence {
  id: string;
  sourceMessageId: string;
  quotation: string;
  startOffset: number;
  endOffset: number;
  validationStatus: "VALID" | "INVALID";
  semanticSupport: boolean;
  validationReason: string | null;
  sourceChannel?: string;
  sourceCreatedAt?: string;
}

export interface DependencyCandidate {
  description: string;
  relatedRequirementDescription?: string;
}

export interface ClientRequirement {
  id: string;
  projectId: string;
  description: string;
  category: RequirementCategory;
  classification: RequirementClassification;
  approvalStatus: "PENDING" | "APPROVED" | "REJECTED";
  validationStatus: "UNVALIDATED" | "VALID" | "INVALID";
  clarificationStatus: "OPEN" | "RESOLVED" | "DISMISSED";
  version: number;
  unresolvedDecisions?: string[];
  evidence?: RequirementEvidence[];
  dependencyCandidates?: DependencyCandidate[];
  contradictionCandidates?: string[];
  createdAt?: string;
  updatedAt?: string;
}

export interface InterviewQuestion {
  id: string;
  sessionId: string;
  requirementId: string | null;
  clarificationId: string | null;
  sequence: number;
  question: string;
  priority: InterviewPriority;
  status: "OPEN" | "ANSWERED" | "SKIPPED" | "SUPERSEDED";
  skipReason: string | null;
}

export interface InterviewTurn {
  id: string;
  sequence: number;
  role: "CLIENT" | "ASSISTANT" | "SYSTEM";
  content: string;
  sourceMessageId: string | null;
  createdAt?: string;
  sourceChannel?: string | null;
  sourceCreatedAt?: string | null;
}

export interface InterviewSessionView {
  id: string;
  projectId: string;
  clientUserId: string | null;
  status: InterviewStatus;
  stateVersion: number;
  pausedReason: string | null;
  currentQuestion: InterviewQuestion | null;
  remainingCriticalBlockers: number;
  questions?: InterviewQuestion[];
  summary?: {
    lastInterpretation?: InterviewInterpretation;
    [key: string]: unknown;
  } | null;
}

export interface ReportStatusView {
  id?: string;
  status: ReportJobStatus;
  attempts?: number;
  errorCode?: string | null;
  updatedAt?: string;
}

export interface PublicIntakeResponsePayload {
  session: InterviewSessionView;
  response: {
    id: string;
    status: string;
    interpretation: InterviewInterpretation;
  };
  requirements: ClientRequirement[];
  report: ReportStatusView | null;
}

export interface PublicIntakeStartPayload {
  sessionToken: string;
  response: PublicIntakeResponsePayload;
}

export interface ClientClarification {
  id: string;
  projectId: string;
  requirementId: string | null;
  question: string;
  priority: InterviewPriority;
  status: "OPEN" | "RESOLVED" | "DISMISSED";
  answer?: string | null;
  createdAt: string;
}

export type ClientClarificationHistoryEntry = SharedClientClarificationHistoryEntry;

export interface BriefDraftView {
  id: string;
  projectId: string;
  objective: string | null;
  objectives?: string[];
  projectType?: string;
  targetPlatforms?: string[];
  targetAudience?: string[];
  targetUsers?: string[];
  budget?: string | null;
  timeline?: string | null;
  exclusions?: string[];
  futureScope?: string[];
  estimatedBudget?: string;
  expectedTimeline?: string;
  technologyPreferences?: string[];
  scope: string[];
  deliverables: string[];
  nonFunctionalRequirements: string[];
  clientResponsibilities: string[];
  unresolvedDecisions: string[];
  scopeAmbiguities: string[];
  updatedAt?: string;
}

export interface BriefSnapshotView {
  id: string;
  projectId: string;
  version: number;
  content: Record<string, unknown>;
  contentHash: string;
  createdByUserId: string;
  createdAt: string;
}

export interface AgreementDecisionView {
  id: string;
  party: "CLIENT" | "DEVELOPER";
  decision: "APPROVED" | "REJECTED";
  snapshotVersion: number;
  reason: string | null;
  actorId: string;
  createdAt: string;
}

export interface ProjectAgreementView {
  id: string;
  projectId: string;
  snapshotId: string;
  status: AgreementStatus;
  clientUserId: string | null;
  developerUserId: string | null;
  decisions: AgreementDecisionView[];
}

export interface ClientAuditEvent {
  id: string;
  projectId: string;
  action: string;
  actorId: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

export interface ClientTechnicalPlanView {
  id: string;
  projectId: string;
  status: "APPROVED";
  model: string;
  recommendations: Record<string, unknown>;
  createdAt?: string;
  updatedAt: string;
}

export interface ClientDependencyView {
  id: string;
  fromRequirementId: string;
  toRequirementId: string | null;
  description: string;
  status: string;
  source: string;
}

export interface ClientRequirementChangeView {
  id: string;
  requirementId: string;
  version: number;
  description: string;
  category: RequirementCategory;
  classification: RequirementClassification;
  changeReason: string | null;
  createdAt: string;
  previousDescription?: string | null;
  requirement?: {
    id: string;
    description: string;
    category: RequirementCategory;
    classification: RequirementClassification;
    approvalStatus: string;
    version: number;
  };
}

export interface ClientViewResponse {
  project: {
    id: string;
    name: string;
    createdAt: string;
    updatedAt: string;
  } | null;
  session: {
    id: string;
    status: InterviewStatus;
    stateVersion: number;
    updatedAt: string;
  } | null;
  requirements: ClientRequirement[];
  clarifications: ClientClarification[];
  clarificationHistory?: ClientClarificationHistoryEntry[];
  brief: (BriefDraftView & { version?: number }) | null;
  latestSharedSnapshot: BriefSnapshotView | null;
  agreement: ProjectAgreementView | null;
  report?: ReportStatusView | null;
  approvedTechnicalPlan?: ClientTechnicalPlanView | null;
  dependencies?: ClientDependencyView[];
  requirementChanges?: ClientRequirementChangeView[];
  readinessSummary?: {
    status: "READY" | "BLOCKED" | "NEEDS_REVIEW";
    blockingCount: number;
    pendingApprovalCount: number;
    blockingChecks?: Array<{ code: string; label: string; details: string }>;
  } | null;
  activity: ClientAuditEvent[];
}

export interface ClientActionItem {
  id: string;
  type: "ANSWER_CLARIFICATION" | "CONTINUE_INTERVIEW" | "REVIEW_AGREEMENT" | string;
  status: string;
  description: string;
  sourceId: string;
  questionId?: string;
  sessionId?: string;
  expectedStateVersion?: number;
}

export const clientAuthenticatedApi = {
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
  createInterview: (projectId: string, idempotencyKey: string) =>
    apiRequest<{ session: InterviewSessionView }>(`/api/v1/projects/${encodeURIComponent(projectId)}/interviews`, {
      method: "POST",
      body: {},
      idempotencyKey,
    }),
  interviewHistory: (projectId: string, sessionId: string, signal?: AbortSignal) =>
    apiRequest<{
      sessionId: string;
      status: InterviewStatus;
      turns: InterviewTurn[];
      questions: InterviewQuestion[];
      remainingCriticalBlockers: number;
      summary: unknown;
    }>(
      `/api/v1/projects/${encodeURIComponent(projectId)}/interviews/${encodeURIComponent(sessionId)}/history`,
      signal ? { signal } : {},
    ),
  submitInterviewResponse: (
    projectId: string,
    sessionId: string,
    input: { content: string; expectedStateVersion: number; questionId?: string },
    idempotencyKey: string,
  ) =>
    apiRequest<PublicIntakeResponsePayload>(
      `/api/v1/projects/${encodeURIComponent(projectId)}/interviews/${encodeURIComponent(sessionId)}/responses`,
      {
        method: "POST",
        body: input,
        idempotencyKey,
      },
    ),
  skipQuestion: (projectId: string, sessionId: string, input: { reason: string; expectedStateVersion: number }) =>
    apiRequest<InterviewSessionView>(
      `/api/v1/projects/${encodeURIComponent(projectId)}/interviews/${encodeURIComponent(sessionId)}/skip`,
      {
        method: "POST",
        body: input,
      },
    ),
  completeInterview: (projectId: string, sessionId: string, expectedStateVersion: number) =>
    apiRequest<{ session: InterviewSessionView; report: ReportStatusView }>(
      `/api/v1/projects/${encodeURIComponent(projectId)}/interviews/${encodeURIComponent(sessionId)}/complete`,
      {
        method: "POST",
        body: { expectedStateVersion },
      },
    ),
  answerClarification: (
    projectId: string,
    clarificationId: string,
    input: { status: "RESOLVED" | "DISMISSED"; answer?: string },
  ) =>
    apiRequest<{ clarification: ClientClarification }>(
      `/api/v1/projects/${encodeURIComponent(projectId)}/clarifications/${encodeURIComponent(clarificationId)}`,
      {
        method: "PATCH",
        body: input,
      },
    ),
  submitClientApproval: (
    projectId: string,
    snapshotId: string,
    input: { snapshotVersion: number; decision: "APPROVED" | "REJECTED"; reason?: string },
    idempotencyKey?: string,
  ) =>
    apiRequest<{ agreement: ProjectAgreementView }>(
      `/api/v1/projects/${encodeURIComponent(projectId)}/brief-snapshots/${encodeURIComponent(snapshotId)}/approval/client`,
      {
        method: "POST",
        body: input,
        idempotencyKey:
          idempotencyKey ??
          (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
            ? `client-approval-${crypto.randomUUID()}`
            : `client-approval-${Date.now()}`),
      },
    ),
  reviseRequirement: (
    projectId: string,
    requirementId: string,
    input: {
      description: string;
      classification: RequirementClassification;
      changeReason: string;
      expectedVersion: number;
    },
  ) =>
    apiRequest<{ requirement: ClientRequirement }>(
      `/api/v1/projects/${encodeURIComponent(projectId)}/requirements/${encodeURIComponent(requirementId)}/revisions`,
      {
        method: "POST",
        body: {
          ...input,
          evidence: [],
          unresolvedDecisions: [],
        },
      },
    ),
} as const;
