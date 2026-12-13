import { z } from "zod";

export { findExplicitProjectBudget } from "./project-budget.js";
export {
  buildProjectBriefPdf,
  type BriefDocumentStage,
  type BriefPdfDecision,
  type BriefPdfInput,
  type BriefPdfRequirement,
} from "./brief-pdf.js";

export const ApiErrorSchema = z.object({
  error: z.object({ code: z.string(), message: z.string(), requestId: z.string() }),
});

export const HealthResponseSchema = z.object({ status: z.literal("ok"), service: z.string() });
export const ReadinessResponseSchema = z.object({ status: z.enum(["ok", "not_ready"]), service: z.string() });
export const AccountRoleSchema = z.enum(["DEVELOPER", "CLIENT"]);
export const CredentialsSchema = z.object({
  email: z.string().email().max(320),
  password: z.string().min(12).max(128),
});
export const RegisterCredentialsSchema = CredentialsSchema.extend({
  role: AccountRoleSchema.default("DEVELOPER"),
  name: z.string().trim().min(1).max(120).optional(),
});
export const CreateProjectSchema = z.object({ name: z.string().trim().min(1).max(200) });
export const CreateClientProjectSchema = z.object({ name: z.string().trim().min(1).max(200) });
export const DeveloperSearchSchema = z.object({
  query: z.string().trim().max(80).optional().default(""),
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
});
export const WorkspaceDiscoverabilitySchema = z
  .object({
    discoverable: z.boolean().optional(),
    workspaceName: z.string().trim().min(2).max(80).optional(),
    workspaceHandle: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/, "Handle must be 3-40 lowercase letters, numbers, or hyphens.")
      .optional(),
  })
  .refine(
    (value) =>
      value.discoverable !== undefined || value.workspaceName !== undefined || value.workspaceHandle !== undefined,
    { message: "Provide at least one workspace field to update." },
  );
export const CreateProjectConnectionRequestSchema = z.object({
  developerId: z.string().min(1),
  consent: z.literal(true),
});
export const CreateDeveloperProjectRequestSchema = z.object({ clientId: z.string().min(1) });
export const DeveloperClientLookupSchema = z.object({ email: z.string().trim().email().max(320) });
export const ProjectConnectionDecisionSchema = z.object({ decision: z.enum(["ACCEPTED", "DECLINED"]) });
export const DirectProjectMessageSchema = z.object({ content: z.string().trim().min(1).max(5000) });
export const CreateScopeChangeRequestSchema = z.object({
  requestedChange: z.string().trim().min(10).max(2000),
  explanation: z.string().trim().max(1000).optional(),
  affectedRequirementId: z.string().min(1).optional(),
});
export const ScopeChangeImpactSchema = z.object({
  sourceMessageId: z.string().min(1),
  evidenceQuotation: z.string().min(1).max(1000),
  summary: z.string().min(1).max(1000),
  affectedRequirementIds: z.array(z.string().min(1)).max(100),
  affectedModules: z.array(z.string().min(1).max(200)).max(50),
  proposedModules: z.array(z.string().min(1).max(200)).max(50).default([]),
  proposedRequirements: z
    .array(
      z.object({
        kind: z.enum(["NEW", "REVISION"]),
        targetRequirementId: z.string().min(1).nullable(),
        targetRequirementVersion: z.number().int().positive().nullable().default(null),
        description: z.string().min(1).max(2000),
        category: z.enum(["FUNCTIONAL", "NON_FUNCTIONAL", "DELIVERABLE"]),
        classification: z.enum(["CONFIRMED", "UNCLEAR", "MISSING", "SUGGESTED"]),
        evidence: z
          .array(
            z.object({
              sourceMessageId: z.string().min(1),
              quotation: z.string().min(1),
              startOffset: z.number().int().nonnegative(),
              endOffset: z.number().int().nonnegative(),
            }),
          )
          .max(20),
        unresolvedDecisions: z.array(z.string().max(500)).max(30).default([]),
      }),
    )
    .max(100)
    .default([]),
  affectedTechnicalPlanIds: z.array(z.string().min(1)).max(50),
  deliveryConstraints: z.array(z.string().min(1).max(500)).max(50),
});
export const ScopeChangeRequestViewSchema = z.object({
  id: z.string(),
  projectId: z.string(),
  requestedById: z.string(),
  requestedChange: z.string(),
  explanation: z.string().nullable(),
  status: z.string(),
  affectedRequirementId: z.string().nullable(),
  sourceMessageId: z.string().nullable(),
  reviewedById: z.string().nullable(),
  createdAt: z.string().or(z.date()),
  reviewedAt: z.string().or(z.date()).nullable(),
  updatedAt: z.string().or(z.date()),
  impact: ScopeChangeImpactSchema.nullable(),
  affectedRequirement: z.object({ id: z.string(), description: z.string(), version: z.number().int() }).nullable(),
  sourceMessage: z
    .object({ id: z.string(), content: z.string(), createdAt: z.string().or(z.date()), channel: z.string() })
    .nullable(),
});
export const ReviewScopeChangeRequestSchema = z.object({ decision: z.enum(["ACCEPTED", "REJECTED"]) });
export const DemoDeveloperSessionResponseSchema = z.object({
  demo: z.literal(true),
  user: z.object({ id: z.string(), email: z.string().email() }),
  project: z.object({ id: z.string(), name: z.string(), role: z.literal("OWNER") }),
  intakeLink: z.object({ token: z.string().min(1), expiresAt: z.string().or(z.date()) }),
  sessionExpiresAt: z.string().or(z.date()),
});
export const CreateSourceMessageSchema = z.object({
  content: z.string().trim().min(1).max(100_000),
  channel: z.string().trim().min(1).max(40).default("website"),
});
export const GuestAnalysisRequestSchema = z.object({
  request: z.string().trim().min(20).max(20_000),
});
export const GuestEvidenceSchema = z.object({
  sourceMessageId: z.string(),
  quotation: z.string(),
  startOffset: z.number().int().nonnegative(),
  endOffset: z.number().int().nonnegative(),
  validationStatus: z.enum(["VALID", "INVALID"]),
  semanticSupport: z.boolean(),
  validationReason: z.string().nullable(),
});
export const GuestRequirementSchema = z.object({
  description: z.string(),
  category: z.enum(["FUNCTIONAL", "NON_FUNCTIONAL", "DELIVERABLE"]),
  classification: z.enum(["CONFIRMED", "UNCLEAR", "MISSING", "SUGGESTED"]),
  evidence: z.array(GuestEvidenceSchema),
  unresolvedDecisions: z.array(z.string()),
});
export const GuestAnalysisResponseSchema = z.object({
  originalRequest: z.string(),
  projectObjective: z.string().nullable(),
  confirmedRequirements: z.array(GuestRequirementSchema),
  unclearRequirements: z.array(GuestRequirementSchema),
  missingDecisions: z.array(z.string()),
  suggestedRequirements: z.array(GuestRequirementSchema),
  deliverablesChecklist: z.array(z.string()),
  clarificationQuestions: z.array(z.object({ question: z.string(), priority: z.enum(["HIGH", "MEDIUM", "LOW"]) })),
  editableBrief: z.object({
    objective: z.string().nullable(),
    scope: z.array(z.string()),
    deliverables: z.array(z.string()),
    nonFunctionalRequirements: z.array(z.string()),
    clientResponsibilities: z.array(z.string()),
    unresolvedDecisions: z.array(z.string()),
    scopeAmbiguities: z.array(z.string()),
  }),
  copyReadyBrief: z.string(),
});
export const AddProjectMemberSchema = z.object({
  email: z.string().email().max(320),
  role: z.enum(["COLLABORATOR", "CLIENT"]),
});
export const CreateProjectInvitationSchema = z.object({
  email: z.string().email().max(320),
  expiresInHours: z.number().int().min(1).max(168).default(72),
});
export const AcceptProjectInvitationSchema = z.object({ password: z.string().min(12).max(128).optional() });
export const AcceptDeveloperConnectionSchema = z.object({
  email: z.string().email().max(320),
  password: z.string().min(12).max(128),
  projectId: z.string().min(1).optional(),
  consentToShareProject: z.boolean().optional(),
});
export const CreateIntakeLinkSchema = z.object({
  projectId: z.string().min(1).optional(),
  expiresInHours: z
    .number()
    .int()
    .min(1)
    .max(24 * 30)
    .default(168),
});
export const PublicIntakeStartSchema = z.object({
  projectName: z.string().trim().min(1).max(200),
  content: z.string().trim().min(20).max(100_000),
});
export const PublicIntakeMessageSchema = z.object({
  content: z.string().trim().min(1).max(100_000),
  expectedStateVersion: z.number().int().positive(),
  questionId: z.string().min(1).optional(),
});
export const CompleteInterviewSchema = z.object({ expectedStateVersion: z.number().int().positive() });
export const ReportJobStatusSchema = z.enum(["PENDING", "RUNNING", "SUCCEEDED", "RETRYABLE_FAILED", "FAILED"]);
export const ReportJobViewSchema = z.object({
  id: z.string(),
  status: ReportJobStatusSchema,
  attempts: z.number().int().nonnegative(),
  errorCode: z.string().nullable(),
  updatedAt: z.string().or(z.date()),
});
export const ClientActionSchema = z.object({
  id: z.string(),
  type: z.string(),
  status: z.string(),
  description: z.string(),
  sourceId: z.string(),
});
export const RequirementCategorySchema = z.enum(["FUNCTIONAL", "NON_FUNCTIONAL", "DELIVERABLE"]);
export const RequirementClassificationSchema = z.enum(["CONFIRMED", "UNCLEAR", "MISSING", "SUGGESTED"]);
export const EvidenceCandidateSchema = z.object({
  sourceMessageId: z.string().min(1),
  quotation: z.string().min(1),
  startOffset: z.number().int().nonnegative(),
  endOffset: z.number().int().nonnegative(),
});
export const DependencyCandidateSchema = z.object({
  description: z.string().min(1).max(500),
  relatedRequirementDescription: z.string().max(500).optional(),
});
export const AIRequirementSchema = z.object({
  description: z.string().min(1).max(2000),
  category: RequirementCategorySchema,
  classification: RequirementClassificationSchema,
  evidence: z.array(EvidenceCandidateSchema).default([]),
  unresolvedDecisions: z.array(z.string().max(500)).default([]),
  dependencyCandidates: z.array(DependencyCandidateSchema).default([]),
  contradictionCandidates: z.array(z.string().max(500)).default([]),
});
export const RequirementIntelligenceSchema = z.object({
  contradictions: z
    .array(
      z.object({
        kind: z.enum(["CONTRADICTION", "REVISION"]),
        requirementId: z.string().min(1),
        proposedDescription: z.string().max(2000).nullable(),
        sourceMessageId: z.string().min(1),
        evidenceQuotation: z.string().min(1).max(1000),
        rationale: z.string().min(1).max(1000),
      }),
    )
    .max(100)
    .default([]),
  dependencies: z
    .array(
      z.object({
        fromRequirementId: z.string().min(1),
        toRequirementId: z.string().min(1),
        sourceMessageId: z.string().min(1),
        evidenceQuotation: z.string().min(1).max(1000),
        rationale: z.string().min(1).max(1000),
      }),
    )
    .max(200)
    .default([]),
  scopeImpacts: z.array(ScopeChangeImpactSchema).max(100).default([]),
  facts: z
    .array(
      z.object({
        kind: z.enum([
          "BUDGET",
          "TIMELINE",
          "SCALE",
          "AUDIENCE",
          "CONSTRAINT",
          "EXCLUSION",
          "FUTURE_SCOPE",
          "BUSINESS_RULE",
        ]),
        value: z.string().min(1).max(500),
        sourceMessageId: z.string().min(1),
        evidenceQuotation: z.string().min(1).max(1000),
      }),
    )
    .max(200)
    .default([]),
});
export const AnalysisOutputSchema = z.object({
  projectObjective: z.string().max(2000).nullable(),
  requirements: z.array(AIRequirementSchema).max(200),
  clarificationQuestions: z
    .array(
      z.object({
        question: z.string().min(1).max(1000),
        priority: z.enum(["HIGH", "MEDIUM", "LOW"]),
      }),
    )
    .max(100),
  clientResponsibilities: z.array(z.string().max(500)).max(100),
  scopeAmbiguities: z.array(z.string().max(500)).max(100),
  intelligence: RequirementIntelligenceSchema.default({}),
  briefDraft: z.object({
    objective: z.string().max(2000).nullable(),
    scope: z.array(z.string().max(500)).max(100),
    deliverables: z.array(z.string().max(500)).max(100),
    nonFunctionalRequirements: z.array(z.string().max(500)).max(100),
    clientResponsibilities: z.array(z.string().max(500)).max(100),
    unresolvedDecisions: z.array(z.string().max(500)).max(100),
  }),
});
export const ProjectIntelligenceViewSchema = z.object({
  analysisRunId: z.string(),
  requestHash: z.string(),
  sourceMessageCount: z.number().int().nonnegative(),
  generatedAt: z.string().or(z.date()),
  result: RequirementIntelligenceSchema,
  openConflicts: z.number().int().nonnegative(),
  proposedDependencies: z.number().int().nonnegative(),
});
export const RequirementViewSchema = z.object({
  id: z.string(),
  projectId: z.string(),
  description: z.string(),
  category: RequirementCategorySchema,
  classification: RequirementClassificationSchema,
  approvalStatus: z.enum(["PENDING", "APPROVED", "REJECTED"]),
  validationStatus: z.enum(["UNVALIDATED", "VALID", "INVALID"]),
  clarificationStatus: z.enum(["OPEN", "RESOLVED", "DISMISSED"]),
  version: z.number().int().positive(),
  evidence: z.array(
    z.object({
      id: z.string(),
      sourceMessageId: z.string(),
      quotation: z.string(),
      startOffset: z.number(),
      endOffset: z.number(),
      validationStatus: z.enum(["VALID", "INVALID"]),
      semanticSupport: z.boolean(),
      validationReason: z.string().nullable(),
    }),
  ),
  dependencyCandidates: z.array(DependencyCandidateSchema),
  contradictionCandidates: z.array(z.string()),
});
export const RequirementRevisionSchema = z.object({
  description: z.string().min(1).max(2000),
  classification: RequirementClassificationSchema,
  evidence: z.array(EvidenceCandidateSchema).default([]),
  unresolvedDecisions: z.array(z.string().max(500)).default([]),
  changeReason: z.string().min(1).max(1000),
  expectedVersion: z.number().int().positive(),
});
export const RequirementReviewSchema = z.object({
  expectedVersion: z.number().int().positive(),
  reason: z.string().max(1000).optional(),
});
export const ClarificationUpdateSchema = z.object({
  status: z.enum(["RESOLVED", "DISMISSED"]),
  answer: z.string().max(2000).optional(),
  sourceMessageId: z.string().optional(),
});
export const DependencyCreateSchema = z.object({
  toRequirementId: z.string().optional(),
  description: z.string().min(1).max(500),
  status: z.enum(["PROPOSED", "VALIDATED"]).default("PROPOSED"),
});
export const DependencyEdgeSchema = z.object({
  id: z.string(),
  projectId: z.string(),
  fromRequirementId: z.string(),
  toRequirementId: z.string().nullable(),
  description: z.string(),
  status: z.enum(["PROPOSED", "VALIDATED", "REJECTED"]),
  source: z.enum(["AI", "HUMAN"]),
});

export const TechnicalPlanningRequirementReferenceSchema = z.object({
  requirementId: z.string(),
  version: z.number().int().positive(),
});
export const AnalystMessageRequestSchema = z.object({
  conversationId: z.string().min(1).optional(),
  message: z.string().trim().min(1).max(4000),
});
export const AnalystCitationSchema = z.object({
  requirementId: z.string().nullable(),
  sourceMessageId: z.string().nullable(),
  quotation: z.string().nullable(),
});
export const AnalystActionSchema = z.object({
  type: z.enum(["VIEW_EVIDENCE", "VIEW_REQUIREMENT", "VIEW_BLUEPRINT", "VIEW_TECHNICAL_PLAN", "START_INTERVIEW"]),
  label: z.string().min(1).max(80),
  targetId: z.string().nullable(),
});
export const AnalystResponseSchema = z.object({
  answer: z.string().min(1).max(4000),
  citations: z.array(AnalystCitationSchema).max(20),
  actions: z.array(AnalystActionSchema).max(8),
  needsHumanReview: z.boolean(),
});
export const TechnicalRecommendationSchema = z.object({
  recommendation: z.string().min(1).max(500),
  reasoning: z.string().min(1).max(1500),
  alternatives: z.array(z.string().max(500)).max(5),
  unresolvedDecisions: z.array(z.string().max(500)).max(10),
  requirementReferences: z.array(z.string().regex(/^req-[1-9][0-9]*$/)).max(50),
});
export const TechnicalModuleRecommendationSchema = TechnicalRecommendationSchema.extend({
  name: z.string().min(1).max(200),
  description: z.string().min(1).max(1000),
});
export const TechnicalDependencyRecommendationSchema = z.object({
  fromModule: z.string().min(1).max(200),
  toModule: z.string().min(1).max(200),
  description: z.string().min(1).max(500),
  status: z.enum(["PROPOSED", "VALIDATED"]),
  reasoning: z.string().min(1).max(1000),
  requirementReferences: z.array(z.string().regex(/^req-[1-9][0-9]*$/)).max(50),
});
export const TechnicalPlanOutputSchema = z.object({
  frontend: TechnicalRecommendationSchema,
  backend: TechnicalRecommendationSchema,
  database: TechnicalRecommendationSchema,
  integrations: z.array(TechnicalRecommendationSchema.extend({ name: z.string().min(1).max(200) })).max(20),
  architecture: TechnicalRecommendationSchema,
  modules: z.array(TechnicalModuleRecommendationSchema).max(50),
  technicalDependencies: z.array(TechnicalDependencyRecommendationSchema).max(100),
  unresolvedTechnicalDecisions: z.array(z.string().max(500)).max(30),
});
export const TechnicalPlanReviewSchema = z.object({
  decision: z.enum(["APPROVE", "REJECT"]),
  reason: z.string().max(1000).optional(),
});

export const InterviewStatusSchema = z.enum(["ACTIVE", "PAUSED", "NEEDS_HUMAN_REVIEW", "COMPLETED"]);
export const InterviewQuestionStatusSchema = z.enum(["OPEN", "ANSWERED", "SKIPPED", "SUPERSEDED"]);
export const InterviewPrioritySchema = z.enum(["HIGH", "MEDIUM", "LOW"]);
export const CreateInterviewSessionSchema = z.object({
  clientUserId: z.string().min(1).optional(),
});
export const SubmitInterviewResponseSchema = z.object({
  content: z.string().trim().min(1).max(100_000),
  expectedStateVersion: z.number().int().positive(),
  questionId: z.string().min(1).optional(),
});
export const SkipInterviewQuestionSchema = z.object({
  reason: z.string().trim().min(1).max(500),
  expectedStateVersion: z.number().int().positive(),
});
export const PauseInterviewSchema = z.object({
  reason: z.string().trim().min(1).max(500),
  expectedStateVersion: z.number().int().positive(),
});
export const InterviewRequirementProposalSchema = z.object({
  requirementId: z.string().min(1),
  description: z.string().min(1).max(2000),
  classification: RequirementClassificationSchema,
  evidence: z.array(EvidenceCandidateSchema).default([]),
  unresolvedDecisions: z.array(z.string().max(500)).default([]),
  changeReason: z.string().min(1).max(1000),
});
export const ConversationActionSchema = z.enum([
  "ASK_QUESTION",
  "ANSWER_ONLY",
  "ACKNOWLEDGE_ONLY",
  "DEFER_QUESTION",
  "PAUSE",
  "COMPLETE",
  "HUMAN_REVIEW",
]);
export const InterviewInterpretationSchema = z.object({
  intent: z.enum(["ANSWER", "QUESTION", "MIXED", "UNCLEAR", "UNRELATED", "CONTRADICTORY"]),
  summary: z.string().max(2000),
  assistantMessage: z.string().min(1).max(1200).optional(),
  requirementProposals: z.array(InterviewRequirementProposalSchema).max(20),
  nextQuestion: z
    .object({
      question: z.string().min(1).max(1000),
      priority: InterviewPrioritySchema,
      requirementIds: z.array(z.string()).max(20),
    })
    .nullable(),
  conversationAction: ConversationActionSchema.default("ASK_QUESTION"),
  answersCurrentQuestion: z.boolean().default(true),
  requiresHumanReview: z.boolean(),
});
export type InterviewInterpretation = z.infer<typeof InterviewInterpretationSchema>;
export type InterviewRequirementProposal = z.infer<typeof InterviewRequirementProposalSchema>;

export const InterviewQuestionViewSchema = z.object({
  id: z.string(),
  sessionId: z.string(),
  requirementId: z.string().nullable(),
  clarificationId: z.string().nullable(),
  sequence: z.number().int().positive(),
  question: z.string(),
  priority: InterviewPrioritySchema,
  status: InterviewQuestionStatusSchema,
  skipReason: z.string().nullable(),
});
export const InterviewTurnViewSchema = z.object({
  id: z.string(),
  sequence: z.number().int().positive(),
  role: z.enum(["CLIENT", "ASSISTANT", "SYSTEM"]),
  content: z.string(),
  sourceMessageId: z.string().nullable(),
});
export const InterviewSessionViewSchema = z.object({
  id: z.string(),
  projectId: z.string(),
  clientUserId: z.string().nullable(),
  status: InterviewStatusSchema,
  stateVersion: z.number().int().positive(),
  pausedReason: z.string().nullable(),
  currentQuestion: InterviewQuestionViewSchema.nullable(),
  remainingCriticalBlockers: z.number().int().nonnegative(),
});
export const InterviewSummarySchema = z.object({
  sessionId: z.string(),
  status: InterviewStatusSchema,
  turns: z.array(InterviewTurnViewSchema),
  questions: z.array(InterviewQuestionViewSchema),
  remainingCriticalBlockers: z.number().int().nonnegative(),
  summary: z.unknown().nullable(),
});
export const TelegramLinkTokenSchema = z.object({ clientUserId: z.string().min(1) });
export const TelegramWebhookUpdateSchema = z.object({
  update_id: z.number().int().nonnegative(),
  message: z
    .object({
      message_id: z.number().int().positive(),
      text: z.string().max(4096).optional(),
      chat: z.object({ id: z.union([z.number().int(), z.string()]) }),
      from: z.object({ id: z.number().int() }).optional(),
    })
    .optional(),
});
export const TelegramConnectionSchema = z.object({
  id: z.string(),
  projectId: z.string(),
  clientUserId: z.string(),
  telegramChatId: z.string(),
  status: z.enum(["ACTIVE", "REVOKED"]),
});

export const ReadinessStatusSchema = z.enum(["READY", "NEEDS_REVIEW", "BLOCKED"]);
export const ReadinessCheckSchema = z.object({
  code: z.string(),
  label: z.string(),
  passed: z.boolean(),
  blocking: z.boolean(),
  details: z.string(),
  requirementIds: z.array(z.string()),
  evidenceIds: z.array(z.string()),
  recommendedAction: z.string().nullable(),
});
export const ReadinessEvaluationSchema = z.object({
  id: z.string(),
  projectId: z.string(),
  status: ReadinessStatusSchema,
  checks: z.array(ReadinessCheckSchema),
  blockingRequirementIds: z.array(z.string()),
  recommendedActions: z.array(z.string()),
  createdAt: z.string().or(z.date()),
});
export const SnapshotApprovalSchema = z.object({
  snapshotVersion: z.number().int().positive(),
  decision: z.enum(["APPROVED", "REJECTED"]),
  reason: z.string().max(1000).optional(),
});
export const SnapshotGenerateSchema = z.object({});
export const BriefSnapshotSchema = z.object({
  id: z.string(),
  projectId: z.string(),
  version: z.number().int().positive(),
  content: z.unknown(),
  contentHash: z.string(),
  createdByUserId: z.string(),
  createdAt: z.string().or(z.date()),
});
export const AgreementDecisionSchema = z.object({
  id: z.string(),
  party: z.enum(["CLIENT", "DEVELOPER"]),
  decision: z.enum(["APPROVED", "REJECTED"]),
  snapshotVersion: z.number().int().positive(),
  reason: z.string().nullable(),
  actorId: z.string(),
  createdAt: z.string().or(z.date()),
});
export const AgreementStatusSchema = z.enum(["PENDING", "PARTIALLY_APPROVED", "APPROVED", "REJECTED", "INVALIDATED"]);
export const AgreementSchema = z.object({
  id: z.string(),
  projectId: z.string(),
  snapshotId: z.string(),
  status: AgreementStatusSchema,
  clientUserId: z.string().nullable(),
  developerUserId: z.string().nullable(),
  decisions: z.array(AgreementDecisionSchema),
});
export const ConflictIndicatorSchema = z.object({
  id: z.string(),
  projectId: z.string(),
  requirementId: z.string().nullable(),
  firstMessageId: z.string(),
  secondMessageId: z.string(),
  description: z.string(),
  status: z.enum(["OPEN", "RESOLVED", "DISMISSED"]),
});
export const BlockerIndicatorSchema = z.object({
  id: z.string(),
  projectId: z.string(),
  requirementId: z.string().nullable(),
  conflictId: z.string().nullable(),
  kind: z.string(),
  description: z.string(),
  status: z.enum(["OPEN", "RESOLVED"]),
});
export const RequirementVersionViewSchema = z.object({
  id: z.string(),
  requirementId: z.string(),
  version: z.number().int().positive(),
  description: z.string(),
  classification: RequirementClassificationSchema,
  validationStatus: z.enum(["UNVALIDATED", "VALID", "INVALID"]),
  approvalStatus: z.enum(["PENDING", "APPROVED", "REJECTED"]),
  decision: z.enum(["PENDING", "APPROVED", "REJECTED"]),
  createdAt: z.string().or(z.date()),
});
export const ActivityEventSchema = z.object({
  id: z.string(),
  projectId: z.string(),
  action: z.string(),
  actorId: z.string().nullable(),
  metadata: z.unknown().nullable(),
  createdAt: z.string().or(z.date()),
});

export type ApiError = z.infer<typeof ApiErrorSchema>;
export type HealthResponse = z.infer<typeof HealthResponseSchema>;
export type ReadinessResponse = z.infer<typeof ReadinessResponseSchema>;
export type Credentials = z.infer<typeof CredentialsSchema>;
export type CreateProject = z.infer<typeof CreateProjectSchema>;
export type CreateSourceMessage = z.infer<typeof CreateSourceMessageSchema>;
export type AddProjectMember = z.infer<typeof AddProjectMemberSchema>;
export type CreateIntakeLink = z.infer<typeof CreateIntakeLinkSchema>;
export type PublicIntakeStart = z.infer<typeof PublicIntakeStartSchema>;
export type TechnicalPlanOutput = z.infer<typeof TechnicalPlanOutputSchema>;
export type TechnicalRecommendation = z.infer<typeof TechnicalRecommendationSchema>;
export type AnalystMessageRequest = z.infer<typeof AnalystMessageRequestSchema>;
export type AnalystResponse = z.infer<typeof AnalystResponseSchema>;
export type PublicIntakeMessage = z.infer<typeof PublicIntakeMessageSchema>;
export type CompleteInterview = z.infer<typeof CompleteInterviewSchema>;
export type ReportJobView = z.infer<typeof ReportJobViewSchema>;
export type ClientAction = z.infer<typeof ClientActionSchema>;
export type EvidenceCandidate = z.infer<typeof EvidenceCandidateSchema>;
export type AnalysisOutput = z.infer<typeof AnalysisOutputSchema>;
export type RequirementView = z.infer<typeof RequirementViewSchema>;
export type RequirementRevision = z.infer<typeof RequirementRevisionSchema>;
export type RequirementReview = z.infer<typeof RequirementReviewSchema>;
export type ClarificationUpdate = z.infer<typeof ClarificationUpdateSchema>;
export type DependencyCreate = z.infer<typeof DependencyCreateSchema>;
export type DependencyEdge = z.infer<typeof DependencyEdgeSchema>;
export type ConflictIndicator = z.infer<typeof ConflictIndicatorSchema>;
export type BlockerIndicator = z.infer<typeof BlockerIndicatorSchema>;
export type RequirementVersionView = z.infer<typeof RequirementVersionViewSchema>;
export type ActivityEvent = z.infer<typeof ActivityEventSchema>;
export type ReadinessCheck = z.infer<typeof ReadinessCheckSchema>;
export type ReadinessEvaluation = z.infer<typeof ReadinessEvaluationSchema>;
export type BriefSnapshot = z.infer<typeof BriefSnapshotSchema>;
export type Agreement = z.infer<typeof AgreementSchema>;
export type AgreementDecision = z.infer<typeof AgreementDecisionSchema>;
