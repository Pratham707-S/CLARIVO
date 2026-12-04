import { z } from "zod";

export const ApiErrorSchema = z.object({
  error: z.object({ code: z.string(), message: z.string(), requestId: z.string() }),
});

export const HealthResponseSchema = z.object({ status: z.literal("ok"), service: z.string() });
export const ReadinessResponseSchema = z.object({ status: z.enum(["ok", "not_ready"]), service: z.string() });
export const CredentialsSchema = z.object({
  email: z.string().email().max(320),
  password: z.string().min(12).max(128),
});
export const CreateProjectSchema = z.object({ name: z.string().trim().min(1).max(200) });
export const CreateSourceMessageSchema = z.object({
  content: z.string().trim().min(1).max(100_000),
  channel: z.string().trim().min(1).max(40).default("website"),
});
export const AddProjectMemberSchema = z.object({
  email: z.string().email().max(320),
  role: z.enum(["COLLABORATOR", "CLIENT"]),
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
  briefDraft: z.object({
    objective: z.string().max(2000).nullable(),
    scope: z.array(z.string().max(500)).max(100),
    deliverables: z.array(z.string().max(500)).max(100),
    nonFunctionalRequirements: z.array(z.string().max(500)).max(100),
    clientResponsibilities: z.array(z.string().max(500)).max(100),
    unresolvedDecisions: z.array(z.string().max(500)).max(100),
  }),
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

export type ApiError = z.infer<typeof ApiErrorSchema>;
export type HealthResponse = z.infer<typeof HealthResponseSchema>;
export type ReadinessResponse = z.infer<typeof ReadinessResponseSchema>;
export type Credentials = z.infer<typeof CredentialsSchema>;
export type CreateProject = z.infer<typeof CreateProjectSchema>;
export type CreateSourceMessage = z.infer<typeof CreateSourceMessageSchema>;
export type AddProjectMember = z.infer<typeof AddProjectMemberSchema>;
export type EvidenceCandidate = z.infer<typeof EvidenceCandidateSchema>;
export type AnalysisOutput = z.infer<typeof AnalysisOutputSchema>;
export type RequirementView = z.infer<typeof RequirementViewSchema>;
