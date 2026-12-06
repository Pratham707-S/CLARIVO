export interface BackendErrorPayload {
  error: {
    code: string;
    message: string;
    requestId: string;
  };
}

export class ClarivoApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly requestId: string | null;

  constructor(options: { status: number; code: string; message: string; requestId?: string | null }) {
    super(options.message);
    this.name = "ClarivoApiError";
    this.status = options.status;
    this.code = options.code;
    this.requestId = options.requestId ?? null;
  }
}

export function isBackendErrorPayload(value: unknown): value is BackendErrorPayload {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Record<string, unknown>;
  if (typeof candidate.error !== "object" || candidate.error === null) return false;
  const err = candidate.error as Record<string, unknown>;
  return typeof err.code === "string" && typeof err.message === "string" && typeof err.requestId === "string";
}
