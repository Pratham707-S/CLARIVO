import type { ClientRequirement, InterviewSessionView, InterviewTurn, ReportStatusView } from "@/lib/api/client-portal";
import type { InterviewInterpretation } from "@clarivo/contracts";

const STORAGE_KEY = "clarivo_client_intake_session_v1";
const PENDING_CLIENT_AUTH_KEY = "clarivo_pending_client_auth_v1";
const PENDING_AUTH_TTL_MS = 15 * 60 * 1000;

export interface PendingClientAuthContext {
  next: string;
  sessionId?: string;
  sessionToken?: string;
  projectId?: string;
  savedAt: number;
}

export function savePendingClientAuthContext(context: Omit<PendingClientAuthContext, "savedAt">): void {
  if (typeof window === "undefined") return;
  const payload = JSON.stringify({ ...context, savedAt: Date.now() });
  try {
    window.sessionStorage.setItem(PENDING_CLIENT_AUTH_KEY, payload);
  } catch {
    // Ignore storage quota errors
  }
  try {
    window.localStorage.setItem(PENDING_CLIENT_AUTH_KEY, payload);
  } catch {
    // Ignore storage quota errors
  }
}

export function loadPendingClientAuthContext(): PendingClientAuthContext | null {
  if (typeof window === "undefined") return null;
  for (const store of [window.sessionStorage, window.localStorage]) {
    try {
      const raw = store.getItem(PENDING_CLIENT_AUTH_KEY);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as Partial<PendingClientAuthContext>;
      if (!parsed || typeof parsed.next !== "string" || typeof parsed.savedAt !== "number") continue;
      if (Date.now() - parsed.savedAt > PENDING_AUTH_TTL_MS) continue;
      return parsed as PendingClientAuthContext;
    } catch {
      // Ignore malformed storage
    }
  }
  return null;
}

export function clearPendingClientAuthContext(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(PENDING_CLIENT_AUTH_KEY);
  } catch {
    // Ignore
  }
  try {
    window.localStorage.removeItem(PENDING_CLIENT_AUTH_KEY);
  } catch {
    // Ignore
  }
}

export interface StoredIntakeMessage {
  id: string;
  role: "CLIENT" | "ASSISTANT" | "SYSTEM";
  content: string;
  createdAt: string;
  intent?: InterviewInterpretation["intent"];
  questionPrompt?: string | null;
  questionPriority?: "HIGH" | "MEDIUM" | "LOW" | null;
}

export interface StoredIntakeSession {
  mode: "public" | "authenticated";
  linkToken?: string;
  sessionToken?: string;
  sessionId: string;
  projectId: string;
  projectName: string;
  session: InterviewSessionView;
  requirements: ClientRequirement[];
  report: ReportStatusView | null;
  lastInterpretation: InterviewInterpretation | null;
  messages: StoredIntakeMessage[];
  updatedAt: string;
}

export function createIdempotencyKey(prefix = "clarivo"): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function loadStoredIntakeSession(): StoredIntakeSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredIntakeSession;
    if (!parsed || !parsed.sessionId || !parsed.projectId) return null;
    if (parsed.linkToken) {
      delete parsed.linkToken;
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveStoredIntakeSession(data: StoredIntakeSession): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function clearStoredIntakeSession(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export function turnsToStoredMessages(turns: InterviewTurn[]): StoredIntakeMessage[] {
  return turns.map((t) => ({
    id: t.id,
    role: t.role,
    content: t.content,
    createdAt: t.createdAt ?? new Date().toISOString(),
  }));
}
