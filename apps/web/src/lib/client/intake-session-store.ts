import type {
  ClientRequirement,
  InterviewSessionView,
  InterviewTurn,
  ReportStatusView,
} from "@/lib/api/client-portal";
import type { InterviewInterpretation } from "@clarivo/contracts";

const STORAGE_KEY = "clarivo_client_intake_session_v1";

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
