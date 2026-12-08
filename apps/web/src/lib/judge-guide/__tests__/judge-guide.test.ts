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
import {
  findVisibleElementBySelectors,
  isProjectMismatchForGuide,
  resolvePreviousStepNavigation,
  shouldAutoAdvanceRoute,
} from "../navigation";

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

  it("navigates Previous across same-portal routes and suppresses auto-advance override", () => {
    const quick = getStepsForMode("quick");
    const step05Idx = quick.findIndex((s) => s.id === "step-05");
    expect(step05Idx).toBe(4);

    const res = resolvePreviousStepNavigation({
      modeSteps: quick,
      currentIndex: step05Idx,
      pathname: "/dashboard/interviews",
      projectId: "proj-abc",
    });
    expect(res?.prevStep.id).toBe("step-04");
    expect(res?.navigateTo).toBe("/dashboard?projectId=proj-abc");

    const state = createInitialGuideState("quick");
    state.currentStepId = "step-04";
    // When suppressAutoAdvance is true (after Previous), visiting /dashboard/interviews must NOT snap back to step-05
    expect(
      shouldAutoAdvanceRoute({
        state,
        currentStep: quick[3]!,
        pathname: "/dashboard/interviews",
        suppressAutoAdvance: true,
      }),
    ).toBeNull();
  });

  it("auto-advances only on forward uncompleted route transitions", () => {
    const quick = getStepsForMode("quick");
    const state = createInitialGuideState("quick");

    const s2 = shouldAutoAdvanceRoute({
      state,
      currentStep: quick[1]!, // step-02
      pathname: "/dashboard",
      suppressAutoAdvance: false,
    });
    expect(s2?.nextStepId).toBe("step-03");

    state.completedStepIds.push("step-02");
    expect(
      shouldAutoAdvanceRoute({
        state,
        currentStep: quick[1]!,
        pathname: "/dashboard",
        suppressAutoAdvance: false,
      }),
    ).toBeNull();
  });

  it("skips hidden zero-sized mobile elements and falls back cleanly for closed modals/drawers", () => {
    const hiddenMobile = { getBoundingClientRect: () => ({ width: 0, height: 0 }) } as unknown as Element;
    const visibleDesktop = { getBoundingClientRect: () => ({ width: 180, height: 36 }) } as unknown as Element;
    const fallbackCta = { getBoundingClientRect: () => ({ width: 160, height: 36 }) } as unknown as Element;

    const pickedVisible = findVisibleElementBySelectors(
      (sel) => (sel === '[data-tour-target="dev-nav-interviews"]' ? [hiddenMobile, visibleDesktop] : []),
      '[data-tour-target="dev-nav-interviews"]',
    );
    expect(pickedVisible?.rect.width).toBe(180);

    const pickedFallback = findVisibleElementBySelectors(
      (sel) => (sel === '[data-tour-target="dev-new-project-cta"]' ? [fallbackCta] : []),
      '[data-tour-target="dev-new-project-card"]',
      '[data-tour-target="dev-new-project-cta"]',
    );
    expect(pickedFallback?.rect.width).toBe(160);

    expect(
      findVisibleElementBySelectors(() => [], '[data-tour-target="missing"]'),
    ).toBeNull();
  });

  it("enforces project isolation on developer dashboard and conditional agreement gating", () => {
    const state = createInitialGuideState("complete");
    state.projectId = "proj-demo-1";
    expect(
      isProjectMismatchForGuide({
        state,
        urlProjectId: "proj-other-2",
        pathname: "/dashboard/requirements",
      }),
    ).toBe(true);
    expect(
      isProjectMismatchForGuide({
        state,
        urlProjectId: "proj-demo-1",
        pathname: "/dashboard/requirements",
      }),
    ).toBe(false);

    // Every step in both modes has valid targetSelector and unique id
    const ids = new Set(JUDGE_GUIDE_STEPS.map((s) => s.id));
    expect(ids.size).toBe(33);
    for (const step of JUDGE_GUIDE_STEPS) {
      expect(step.targetSelector).toMatch(/^\[data-tour-target=/);
    }
  });
});
