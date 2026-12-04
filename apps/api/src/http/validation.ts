import { z } from "zod";
import { AppError } from "./errors.js";

export function parseBody<T extends z.ZodTypeAny>(schema: T, body: unknown): z.infer<T> {
  const result = schema.safeParse(body);
  if (!result.success) throw new AppError("VALIDATION_ERROR", "The request contains invalid fields.", 400);
  return result.data;
}

export const emailSchema = z.string().email().max(320);
export const passwordSchema = z.string().min(12).max(128);
