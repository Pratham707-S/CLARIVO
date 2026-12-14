import { config } from "dotenv";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";

const optionalPositiveInteger = z.preprocess(
  (value) => (value === "" || value === undefined ? undefined : value),
  z.coerce.number().int().positive().optional(),
);

// The API can be started from the repository root or apps/api. Always load the
// repository .env explicitly; dotenv's cwd-only default made local credentials
// disappear when the package script was invoked directly.
config({ path: resolve(dirname(fileURLToPath(import.meta.url)), "../../../../.env") });

const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  TRUST_PROXY: z.enum(["false", "true"]).default("false"),
  DATABASE_URL: z.string().min(1),
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).default("info"),
  GEMINI_API_KEY: z.string().optional(),
  GEMINI_MODEL: z.string().min(1).default("gemini-3.5-flash-lite"),
  GEMINI_TIMEOUT_MS: z.coerce.number().int().min(1000).max(120000).default(30000),
  GEMINI_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(4).default(3),
  GEMINI_MAX_OUTPUT_TOKENS: z.coerce.number().int().min(256).max(8192).default(4096),
  GROQ_API_KEY: z.string().optional(),
  GROQ_STT_MODEL: z.string().min(1).default("whisper-large-v3-turbo"),
  GROQ_STT_TIMEOUT_MS: z.coerce.number().int().min(1000).max(120000).default(45000),
  FIREBASE_WEB_API_KEY: z.string().optional(),
  FIREBASE_AUTH_DOMAIN: z.string().optional(),
  FIREBASE_PROJECT_ID: z.string().optional(),
  FIREBASE_SERVICE_ACCOUNT_JSON: z.string().optional(),
  DIRECTORY_EXCLUDED_USER_IDS: z.string().default(""),
  AI_MAX_INPUT_CHARS: z.coerce.number().int().min(1000).max(1_000_000).default(100_000),
  TELEGRAM_BOT_TOKEN: z.string().optional(),
  TELEGRAM_WEBHOOK_SECRET: z.string().min(16).optional(),
  TELEGRAM_WEBHOOK_URL: z.string().url().optional().or(z.literal("")),
  TELEGRAM_MODE: z.enum(["webhook", "polling"]).default("webhook"),
  TELEGRAM_API_TIMEOUT_MS: z.coerce.number().int().min(1000).max(30000).default(10000),
  TELEGRAM_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(3).default(2),
  TELEGRAM_POLL_TIMEOUT_SEC: z.coerce.number().int().min(1).max(30).default(10),
  TELEGRAM_POLL_INTERVAL_MS: z.coerce.number().int().min(100).max(30000).default(1000),
  CORS_ORIGINS: z.string().default(""),
  RAZORPAY_MODE: z.enum(["disabled", "test"]).default("disabled"),
  RAZORPAY_KEY_ID: z.string().optional(),
  RAZORPAY_KEY_SECRET: z.string().optional(),
  RAZORPAY_WEBHOOK_SECRET: z.string().optional(),
  RAZORPAY_TEST_CURRENCY: z.string().regex(/^[A-Z]{3}$/).default("INR"),
  RAZORPAY_TEST_FREELANCER_MONTHLY_AMOUNT_SUBUNITS: optionalPositiveInteger,
  RAZORPAY_TEST_FREELANCER_YEARLY_AMOUNT_SUBUNITS: optionalPositiveInteger,
  RAZORPAY_TEST_AGENCY_MONTHLY_AMOUNT_SUBUNITS: optionalPositiveInteger,
  RAZORPAY_TEST_AGENCY_YEARLY_AMOUNT_SUBUNITS: optionalPositiveInteger,
});

export type Env = z.infer<typeof EnvSchema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  return EnvSchema.parse(source);
}
