import { z } from "zod";

export const ApiErrorSchema = z.object({
  error: z.object({ code: z.string(), message: z.string(), requestId: z.string() }),
});

export const HealthResponseSchema = z.object({ status: z.literal("ok"), service: z.string() });
export const ReadinessResponseSchema = z.object({ status: z.enum(["ok", "not_ready"]), service: z.string() });

export type ApiError = z.infer<typeof ApiErrorSchema>;
export type HealthResponse = z.infer<typeof HealthResponseSchema>;
export type ReadinessResponse = z.infer<typeof ReadinessResponseSchema>;
