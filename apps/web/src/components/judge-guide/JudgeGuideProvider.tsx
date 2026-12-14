"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import { clarivoApi } from "@/lib/api/endpoints";
import {
  clearGuideState,
  createInitialGuideState,
  readGuideState,
  subscribeGuideState,
  writeGuideState,
} from "@/lib/judge-guide/storage";
import {
  isProjectMismatchForGuide,
  resolvePreviousStepNavigation,
  shouldAutoAdvanceRoute,
} from "@/lib/judge-guide/navigation";
import { getStepsForMode, JUDGE_GUIDE_STEPS } from "@/lib/judge-guide/steps";
import type { GuideMode, GuideStepDefinition, JudgeGuideState } from "@/lib/judge-guide/types";

interface JudgeGuideContextValue {
  state: JudgeGuideState | null;
  currentStep: GuideStepDefinition | null;
  modeSteps: GuideStepDefinition[];
  currentIndex: number;
  isQuickComplete: boolean;
  isCompleteDone: boolean;
  projectMismatch: boolean;
  canAdvance: boolean;
  startGuide: (mode: GuideMode, initialStepId?: string) => void;
  nextStep: () => void;
  prevStep: () => void;
  skipStep: () => void;
  closeGuide: () => void;
  resumeGuide: () => void;
  restartGuide: (mode?: GuideMode) => void;
  continueFullDemo: () => void;
  clearGuide: () => void;
  reportProjectContext: (projectId: string | null, projectName?: string | null) => void;
  markActionCorroborated: (stepId: string, label?: string) => void;
}

const JudgeGuideContext = createContext<JudgeGuideContextValue | null>(null);

export function JudgeGuideProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? "/";
  const router = useRouter();
  const [urlProjectId, setUrlProjectId] = useState<string | null>(null);
  const [state, setState] = useState<JudgeGuideState | null>(null);
  const stateRef = useRef<JudgeGuideState | null>(null);
  const [corroboratedIds, setCorroboratedIds] = useState<Record<string, boolean>>({});
  const suppressAutoAdvanceRef = useRef(false);
  const navigatingViaPrevRef = useRef(false);

  useEffect(() => {
    if (navigatingViaPrevRef.current) {
      navigatingViaPrevRef.current = false;
    } else {
      suppressAutoAdvanceRef.current = false;
    }
    setUrlProjectId(new URLSearchParams(window.location.search).get("projectId"));
  }, [pathname]);

  useEffect(() => {
    const initial = readGuideState();
    stateRef.current = initial;
    setState(initial);
    return subscribeGuideState((next) => {
      stateRef.current = next;
      setState(next);
    });
  }, []);

  const updateState = useCallback((updater: (prev: JudgeGuideState | null) => JudgeGuideState | null) => {
    const next = updater(stateRef.current);
    stateRef.current = next;
    setState(next);
    if (next) writeGuideState(next);
    else clearGuideState();
  }, []);

  const modeSteps = useMemo(() => {
    return getStepsForMode(state?.mode ?? "quick");
  }, [state?.mode]);

  const currentIndex = useMemo(() => {
    if (!state) return 0;
    const idx = modeSteps.findIndex((s) => s.id === state.currentStepId);
    return idx >= 0 ? idx : 0;
  }, [modeSteps, state]);

  const currentStep = useMemo(() => {
    if (!state?.active) return null;
    return modeSteps[currentIndex] ?? JUDGE_GUIDE_STEPS.find((s) => s.id === state.currentStepId) ?? null;
  }, [currentIndex, modeSteps, state]);

  const projectMismatch = isProjectMismatchForGuide({ state, urlProjectId, pathname });

  const isQuickComplete = Boolean(
    state?.active &&
      state.mode === "quick" &&
      state.currentStepId === "step-16" &&
      state.completedStepIds.includes("step-16"),
  );

  const isCompleteDone = Boolean(
    state?.active &&
      state.mode === "complete" &&
      state.currentStepId === "step-33" &&
      state.completedStepIds.includes("step-33"),
  );

  const markActionCorroborated = useCallback(
    (stepId: string, label?: string) => {
      setCorroboratedIds((prev) => (prev[stepId] ? prev : { ...prev, [stepId]: true }));
      updateState((prev) => {
        if (!prev?.active) return prev;
        const completed = prev.completedStepIds.includes(stepId)
          ? prev.completedStepIds
          : [...prev.completedStepIds, stepId];
        return {
          ...prev,
          lastCompletedAction: label ?? prev.lastCompletedAction,
          completedStepIds: completed,
          updatedAt: Date.now(),
        };
      });
    },
    [updateState],
  );

  const reportProjectContext = useCallback(
    (projectId: string | null, projectName?: string | null) => {
      if (!projectId) return;
      updateState((prev) => {
        if (!prev?.active) return prev;
        if (prev.projectId === projectId && (!projectName || prev.projectName === projectName)) return prev;
        return {
          ...prev,
          projectId: prev.projectId ?? projectId,
          projectName: projectName ?? prev.projectName,
          updatedAt: Date.now(),
        };
      });
    },
    [updateState],
  );

  // Automatic route/state corroboration for action-driven transitions (only once per step; never override manual Previous)
  useEffect(() => {
    const match = shouldAutoAdvanceRoute({
      state,
      currentStep,
      pathname,
      suppressAutoAdvance: suppressAutoAdvanceRef.current,
    });
    if (!match) return;

    markActionCorroborated(match.completedStepId, match.label);
    updateState((prev) =>
      prev
        ? {
            ...prev,
            currentStepId: match.nextStepId,
            expectedPortal: match.nextPortal,
            updatedAt: Date.now(),
          }
        : prev,
    );
  }, [currentStep, markActionCorroborated, pathname, state, updateState]);

  // Observe DOM-corroborated elements ([data-tour-corroborated="step-XX"])
  useEffect(() => {
    if (!state?.active || !currentStep) return;
    const check = () => {
      const marker = document.querySelector(`[data-tour-corroborated="${currentStep.id}"]`);
      if (marker) {
        markActionCorroborated(currentStep.id, currentStep.advanceWhen);
      }
    };
    check();
    const observer = new MutationObserver(check);
    observer.observe(document.body, { childList: true, subtree: true, attributes: true });
    return () => observer.disconnect();
  }, [currentStep, markActionCorroborated, state?.active]);

  const canAdvance = useMemo(() => {
    if (!currentStep) return false;
    if (!currentStep.actionDriven) return true;
    return Boolean(corroboratedIds[currentStep.id] || state?.completedStepIds.includes(currentStep.id));
  }, [corroboratedIds, currentStep, state?.completedStepIds]);

  const startGuide = useCallback(
    (mode: GuideMode, initialStepId?: string) => {
      const initial = createInitialGuideState(mode);
      if (initialStepId) {
        const target = JUDGE_GUIDE_STEPS.find((s) => s.id === initialStepId);
        if (target) {
          initial.currentStepId = target.id;
          initial.expectedPortal = target.portal;
          const priorIds = getStepsForMode(mode)
            .slice(
              0,
              Math.max(
                0,
                getStepsForMode(mode).findIndex((s) => s.id === initialStepId),
              ),
            )
            .map((s) => s.id);
          initial.completedStepIds = priorIds;
        }
      }
      suppressAutoAdvanceRef.current = false;
      navigatingViaPrevRef.current = false;
      setCorroboratedIds({});
      stateRef.current = initial;
      writeGuideState(initial);
      setState(initial);
    },
    [],
  );

  const nextStep = useCallback(() => {
    if (!state?.active || !currentStep || !canAdvance) return;
    suppressAutoAdvanceRef.current = false;
    const nextIdx = currentIndex + 1;
    if (nextIdx >= modeSteps.length) {
      markActionCorroborated(currentStep.id, currentStep.advanceWhen);
      return;
    }
    const nextDef = modeSteps[nextIdx]!;
    updateState((prev) =>
      prev
        ? {
            ...prev,
            currentStepId: nextDef.id,
            expectedPortal: nextDef.portal,
            completedStepIds: prev.completedStepIds.includes(currentStep.id)
              ? prev.completedStepIds
              : [...prev.completedStepIds, currentStep.id],
            updatedAt: Date.now(),
          }
        : prev,
    );
  }, [canAdvance, currentIndex, currentStep, markActionCorroborated, modeSteps, state?.active, updateState]);

  const prevStep = useCallback(() => {
    if (!stateRef.current?.active || currentIndex <= 0) return;
    suppressAutoAdvanceRef.current = true;
    const resolution = resolvePreviousStepNavigation({
      modeSteps,
      currentIndex,
      pathname,
      projectId: stateRef.current.projectId ?? urlProjectId,
    });
    if (!resolution) return;

    updateState((prev) =>
      prev
        ? {
            ...prev,
            currentStepId: resolution.prevStep.id,
            expectedPortal: resolution.prevStep.portal,
            updatedAt: Date.now(),
          }
        : prev,
    );

    if (resolution.navigateTo) {
      navigatingViaPrevRef.current = true;
      router.push(resolution.navigateTo);
    }
  }, [currentIndex, modeSteps, pathname, router, updateState, urlProjectId]);

  const skipStep = useCallback(() => {
    if (!state?.active || !currentStep?.optional) return;
    suppressAutoAdvanceRef.current = false;
    const nextIdx = currentIndex + 1;
    if (nextIdx >= modeSteps.length) return;
    const nextDef = modeSteps[nextIdx]!;
    updateState((prev) =>
      prev
        ? {
            ...prev,
            currentStepId: nextDef.id,
            expectedPortal: nextDef.portal,
            skippedStepIds: prev.skippedStepIds.includes(currentStep.id)
              ? prev.skippedStepIds
              : [...prev.skippedStepIds, currentStep.id],
            updatedAt: Date.now(),
          }
        : prev,
    );
  }, [currentIndex, currentStep, modeSteps, state?.active, updateState]);

  const closeGuide = useCallback(() => {
    updateState((prev) => (prev ? { ...prev, closed: true, updatedAt: Date.now() } : prev));
  }, [updateState]);

  const resumeGuide = useCallback(() => {
    updateState((prev) => (prev ? { ...prev, active: true, closed: false, updatedAt: Date.now() } : prev));
  }, [updateState]);

  const restartGuide = useCallback(
    (mode?: GuideMode) => {
      const targetMode = mode ?? state?.mode ?? "quick";
      const fresh = createInitialGuideState(targetMode);
      suppressAutoAdvanceRef.current = false;
      navigatingViaPrevRef.current = false;
      setCorroboratedIds({});
      stateRef.current = fresh;
      writeGuideState(fresh);
      setState(fresh);
      if (pathname !== "/get-started") {
        router.push("/get-started");
      }
    },
    [pathname, router, state?.mode],
  );

  const clearGuide = useCallback(() => {
    suppressAutoAdvanceRef.current = false;
    navigatingViaPrevRef.current = false;
    setCorroboratedIds({});
    stateRef.current = null;
    clearGuideState();
    setState(null);
  }, []);

  // Remove stale Resume Guide / overlay on authenticated non-demo workspaces
  useEffect(() => {
    if (!state?.active) return;
    if (!pathname.startsWith("/dashboard") && !pathname.startsWith("/client")) return;
    let cancelled = false;
    void Promise.all([
      clarivoApi.auth.me().catch(() => null),
      clarivoApi.demo.active().catch(() => ({ active: false })),
    ]).then(([me, demo]) => {
      if (cancelled || demo.active) return;
      if (me?.user && !me.user.email.endsWith("@demo.clarivo.invalid")) {
        clearGuide();
      }
    });
    return () => {
      cancelled = true;
    };
  }, [clearGuide, pathname, state?.active]);

  const continueFullDemo = useCallback(() => {
    updateState((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        mode: "complete",
        currentStepId: "step-13",
        expectedPortal: "developer",
        updatedAt: Date.now(),
      };
    });
  }, [updateState]);

  const value = useMemo<JudgeGuideContextValue>(
    () => ({
      state,
      currentStep,
      modeSteps,
      currentIndex,
      isQuickComplete,
      isCompleteDone,
      projectMismatch,
      canAdvance,
      startGuide,
      nextStep,
      prevStep,
      skipStep,
      closeGuide,
      resumeGuide,
      restartGuide,
      continueFullDemo,
      clearGuide,
      reportProjectContext,
      markActionCorroborated,
    }),
    [
      state,
      currentStep,
      modeSteps,
      currentIndex,
      isQuickComplete,
      isCompleteDone,
      projectMismatch,
      canAdvance,
      startGuide,
      nextStep,
      prevStep,
      skipStep,
      closeGuide,
      resumeGuide,
      restartGuide,
      continueFullDemo,
      clearGuide,
      reportProjectContext,
      markActionCorroborated,
    ],
  );

  return <JudgeGuideContext.Provider value={value}>{children}</JudgeGuideContext.Provider>;
}

export function useJudgeGuide(): JudgeGuideContextValue {
  const ctx = useContext(JudgeGuideContext);
  if (!ctx) {
    throw new Error("useJudgeGuide must be used inside JudgeGuideProvider");
  }
  return ctx;
}
