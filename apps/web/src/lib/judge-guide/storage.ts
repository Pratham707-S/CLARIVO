import type { GuideMode, GuidePortal, JudgeGuideState } from "./types";
import { getStepsForMode, JUDGE_GUIDE_STEPS } from "./steps";

export const JUDGE_GUIDE_STORAGE_KEY = "clarivo_judge_guide_state_v1";
const CHANNEL_NAME = "clarivo_judge_guide_sync_v1";

function createRunId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `guide-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function createInitialGuideState(mode: GuideMode = "quick"): JudgeGuideState {
  const steps = getStepsForMode(mode);
  return {
    runId: createRunId(),
    active: true,
    closed: false,
    mode,
    currentStepId: steps[0]?.id ?? "step-01",
    projectId: null,
    projectName: null,
    lastCompletedAction: null,
    expectedPortal: "entry",
    completedStepIds: [],
    skippedStepIds: [],
    updatedAt: Date.now(),
  };
}

export function readGuideState(): JudgeGuideState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(JUDGE_GUIDE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<JudgeGuideState>;
    if (!parsed || typeof parsed !== "object" || typeof parsed.currentStepId !== "string") return null;
    const stepExists = JUDGE_GUIDE_STEPS.some((s) => s.id === parsed.currentStepId);
    if (!stepExists) return null;
    return {
      runId: typeof parsed.runId === "string" ? parsed.runId : createRunId(),
      active: Boolean(parsed.active),
      closed: Boolean(parsed.closed),
      mode: parsed.mode === "complete" ? "complete" : "quick",
      currentStepId: parsed.currentStepId,
      projectId: typeof parsed.projectId === "string" ? parsed.projectId : null,
      projectName: typeof parsed.projectName === "string" ? parsed.projectName : null,
      lastCompletedAction: typeof parsed.lastCompletedAction === "string" ? parsed.lastCompletedAction : null,
      expectedPortal:
        parsed.expectedPortal === "developer" || parsed.expectedPortal === "client" ? parsed.expectedPortal : "entry",
      completedStepIds: Array.isArray(parsed.completedStepIds)
        ? parsed.completedStepIds.filter((x): x is string => typeof x === "string")
        : [],
      skippedStepIds: Array.isArray(parsed.skippedStepIds)
        ? parsed.skippedStepIds.filter((x): x is string => typeof x === "string")
        : [],
      updatedAt: typeof parsed.updatedAt === "number" ? parsed.updatedAt : Date.now(),
    };
  } catch {
    return null;
  }
}

export function writeGuideState(state: JudgeGuideState): void {
  if (typeof window === "undefined") return;
  try {
    const payload = JSON.stringify(state);
    window.localStorage.setItem(JUDGE_GUIDE_STORAGE_KEY, payload);
    if (typeof BroadcastChannel !== "undefined") {
      const ch = new BroadcastChannel(CHANNEL_NAME);
      ch.postMessage(state);
      ch.close();
    }
  } catch {
    // Ignore storage quota or private mode failures
  }
}

export function clearGuideState(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(JUDGE_GUIDE_STORAGE_KEY);
    if (typeof BroadcastChannel !== "undefined") {
      const ch = new BroadcastChannel(CHANNEL_NAME);
      ch.postMessage({ active: false, cleared: true });
      ch.close();
    }
  } catch {
    // Ignore
  }
}

export function subscribeGuideState(onChange: (state: JudgeGuideState | null) => void): () => void {
  if (typeof window === "undefined") return () => undefined;
  const handleStorage = (event: StorageEvent) => {
    if (event.key === JUDGE_GUIDE_STORAGE_KEY) {
      onChange(readGuideState());
    }
  };
  window.addEventListener("storage", handleStorage);

  let channel: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== "undefined") {
    try {
      channel = new BroadcastChannel(CHANNEL_NAME);
      channel.onmessage = () => {
        onChange(readGuideState());
      };
    } catch {
      channel = null;
    }
  }

  return () => {
    window.removeEventListener("storage", handleStorage);
    channel?.close();
  };
}

export function detectPortalFromPath(pathname: string): GuidePortal | "auth" | "public" {
  if (pathname === "/login" || pathname === "/signup" || pathname === "/accept-invite") return "auth";
  if (pathname === "/get-started") return "entry";
  if (pathname.startsWith("/dashboard")) return "developer";
  if (pathname.startsWith("/client")) return "client";
  return "public";
}
