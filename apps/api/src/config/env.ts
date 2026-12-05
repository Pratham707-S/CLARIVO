import "dotenv/config";
import { z } from "zod";

const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  TRUST_PROXY: z.enum(["false", "true"]).default("false"),
  DATABASE_URL: z.string().min(1),
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).default("info"),
  GEMINI_API_KEY: z.string().optional(),
  GEMINI_MODEL: z.string().min(1).default("gemini-3.5-flash-lite"),
  GEMINI_TIMEOUT_MS: z.coerce.number().int().min(1000).max(120000).default(30000),
  GEMINI_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(3).default(2),
  GEMINI_MAX_OUTPUT_TOKENS: z.coerce.number().int().min(256).max(8192).default(4096),
  AI_MAX_INPUT_CHARS: z.coerce.number().int().min(1000).max(1_000_000).default(100_000),
  TELEGRAM_BOT_TOKEN: z.string().optional(),
  TELEGRAM_WEBHOOK_SECRET: z.string().min(16).optional(),
  TELEGRAM_API_TIMEOUT_MS: z.coerce.number().int().min(1000).max(30000).default(10000),
  TELEGRAM_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(3).default(2),
  CORS_ORIGINS: z.string().default(""),
});

export type Env = z.infer<typeof EnvSchema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  return EnvSchema.parse(source);
}
