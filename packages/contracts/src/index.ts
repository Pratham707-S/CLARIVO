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

export type ApiError = z.infer<typeof ApiErrorSchema>;
export type HealthResponse = z.infer<typeof HealthResponseSchema>;
export type ReadinessResponse = z.infer<typeof ReadinessResponseSchema>;
export type Credentials = z.infer<typeof CredentialsSchema>;
export type CreateProject = z.infer<typeof CreateProjectSchema>;
export type CreateSourceMessage = z.infer<typeof CreateSourceMessageSchema>;
export type AddProjectMember = z.infer<typeof AddProjectMemberSchema>;
