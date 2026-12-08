import { describe, expect, it, beforeEach, vi } from "vitest";
import {
  clearGuideState,
  createInitialGuideState,
  detectPortalFromPath,
  JUDGE_GUIDE_STORAGE_KEY,
  readGuideState,
  subscribeGuideState,
  writeGuideState,
} from "../storage";
import { getStepsForMode, JUDGE_GUIDE_STEPS } from "../steps";

describe("Judge Guided Walkthrough engine", () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => store.set(k, v),
        removeItem: (k: string) => store.delete(k),
      },
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });
  });

  it("activates only on interactive demo / portal routes and suppresses normal login/signup", () => {
    expect(detectPortalFromPath("/login")).toBe("auth");
    expect(detectPortalFromPath("/signup")).toBe("auth");
    expect(detectPortalFromPath("/accept-invite")).toBe("auth");
    expect(detectPortalFromPath("/")).toBe("public");
    expect(detectPortalFromPath("/get-started")).toBe("entry");
    expect(detectPortalFromPath("/dashboard/interviews")).toBe("developer");
    expect(detectPortalFromPath("/client/interview")).toBe("client");
  });

  it("provides Quick (P0) and Complete (33-step) walkthrough modes", () => {
    const quick = getStepsForMode("quick");
    const complete = getStepsForMode("complete");
    expect(complete).toHaveLength(33);
    expect(quick.length).toBeGreaterThanOrEqual(13);
    expect(quick.length).toBeLessThan(complete.length);
    expect(quick.some((s) => s.id === "step-15")).toBe(true);
    expect(quick.some((s) => s.id === "step-16")).toBe(true);
    expect(complete.some((s) => s.id === "step-30" && s.actionDriven)).toBe(true);
  });

  it("persists state for refresh and close/resume without storing secrets or tokens", () => {
    const state = createInitialGuideState("quick");
    state.projectId = "proj-123";
    state.projectName = "JUDGE-UX-01 — Online Clothing Store";
    state.currentStepId = "step-05";
    state.closed = true;
    writeGuideState(state);

    const restored = readGuideState();
    expect(restored?.projectId).toBe("proj-123");
    expect(restored?.currentStepId).toBe("step-05");
    expect(restored?.closed).toBe(true);

    const serialized = JSON.stringify(restored);
    expect(serialized).not.toContain("token");
    expect(serialized).not.toContain("csrf");
    expect(serialized).not.toContain("password");

    clearGuideState();
    expect(readGuideState()).toBeNull();
  });

  it("subscribes to cross-tab storage synchronization events", () => {
    const listeners: Array<(e: StorageEvent) => void> = [];
    vi.stubGlobal("window", {
      localStorage: {
        getItem: () => JSON.stringify(createInitialGuideState("complete")),
        setItem: vi.fn(),
        removeItem: vi.fn(),
      },
      addEventListener: (_: string, fn: (e: StorageEvent) => void) => listeners.push(fn),
      removeEventListener: vi.fn(),
    });

    const spy = vi.fn();
    const unsub = subscribeGuideState(spy);
    listeners[0]?.({ key: JUDGE_GUIDE_STORAGE_KEY } as StorageEvent);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0]?.[0]?.mode).toBe("complete");
    unsub();
  });

  it("marks only optional steps as skippable and preserves action-driven gates", () => {
    const step03 = JUDGE_GUIDE_STEPS.find((s) => s.id === "step-03");
    const step21 = JUDGE_GUIDE_STEPS.find((s) => s.id === "step-21");
    const step30 = JUDGE_GUIDE_STEPS.find((s) => s.id === "step-30");
    expect(step03?.actionDriven).toBe(true);
    expect(step03?.optional).toBeFalsy();
    expect(step21?.optional).toBe(true);
    expect(step30?.actionDriven).toBe(true);
  });
});
