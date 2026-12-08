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
import {
  clearGuideState,
  createInitialGuideState,
  detectPortalFromPath,
  readGuideState,
  subscribeGuideState,
  writeGuideState,
} from "@/lib/judge-guide/storage";
import { getStepsForMode, JUDGE_GUIDE_STEPS } from "@/lib/judge-guide/steps";
import type { GuideMode, GuideStepDefinition, JudgeGuideState } from "@/lib/judge-guide/types";

interface JudgeGuideContextValue {
  state: JudgeGuideState | null;
  currentStep: GuideStepDefinition | null;
  modeSteps: GuideStepDefinition[];
  currentIndex: number;
  isQuickComplete: boolean;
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
  const [corroboratedIds, setCorroboratedIds] = useState<Record<string, boolean>>({});
  const suppressAutoAdvanceRef = useRef(false);

  useEffect(() => {
    suppressAutoAdvanceRef.current = false;
    setUrlProjectId(new URLSearchParams(window.location.search).get("projectId"));
  }, [pathname]);

  useEffect(() => {
    setState(readGuideState());
    return subscribeGuideState((next) => {
      setState(next);
    });
  }, []);

  const updateState = useCallback((updater: (prev: JudgeGuideState | null) => JudgeGuideState | null) => {
    setState((prev) => {
      const next = updater(prev);
      if (next) writeGuideState(next);
      else clearGuideState();
      return next;
    });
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

  const projectMismatch = Boolean(
    state?.active &&
      state.projectId &&
      urlProjectId &&
      state.projectId !== urlProjectId &&
      pathname.startsWith("/dashboard"),
  );

  const isQuickComplete = Boolean(
    state?.active &&
      state.mode === "quick" &&
      state.currentStepId === "step-16" &&
      state.completedStepIds.includes("step-16"),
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
    if (!state?.active || !currentStep || suppressAutoAdvanceRef.current) return;
    if (state.completedStepIds.includes(currentStep.id)) return;
    const portal = detectPortalFromPath(pathname);
    if (portal === "auth" || portal === "public") return;

    if (currentStep.id === "step-02" && pathname.startsWith("/dashboard")) {
      markActionCorroborated("step-02", "Demo developer workspace opened");
      updateState((prev) =>
        prev
          ? {
              ...prev,
              currentStepId: "step-03",
              expectedPortal: "developer",
              updatedAt: Date.now(),
            }
          : prev,
      );
      return;
    }

    if (currentStep.id === "step-04" && pathname.startsWith("/dashboard/interviews")) {
      markActionCorroborated("step-04", "Opened Client Interviews");
      updateState((prev) =>
        prev
          ? {
              ...prev,
              currentStepId: "step-05",
              expectedPortal: "developer",
              updatedAt: Date.now(),
            }
          : prev,
      );
      return;
    }

    if (currentStep.id === "step-06" && pathname.startsWith("/client/intake")) {
      markActionCorroborated("step-06", "Opened Client Intake");
      updateState((prev) =>
        prev
          ? {
              ...prev,
              currentStepId: "step-08",
              expectedPortal: "client",
              updatedAt: Date.now(),
            }
          : prev,
      );
      return;
    }

    if (currentStep.id === "step-08" && pathname.startsWith("/client/interview")) {
      markActionCorroborated("step-08", "Started Website AI Discovery");
      updateState((prev) =>
        prev
          ? {
              ...prev,
              currentStepId: "step-09",
              expectedPortal: "client",
              updatedAt: Date.now(),
            }
          : prev,
      );
    }
  }, [currentStep, markActionCorroborated, pathname, state?.active, updateState]);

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
          if (initialStepId !== "step-01") {
            initial.completedStepIds = ["step-01"];
          }
        }
      }
      setCorroboratedIds({});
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
    if (!state?.active || currentIndex <= 0) return;
    suppressAutoAdvanceRef.current = true;
    const prevDef = modeSteps[currentIndex - 1]!;
    updateState((prev) =>
      prev
        ? {
            ...prev,
            currentStepId: prevDef.id,
            expectedPortal: prevDef.portal,
            updatedAt: Date.now(),
          }
        : prev,
    );
  }, [currentIndex, modeSteps, state?.active, updateState]);

  const skipStep = useCallback(() => {
    if (!state?.active || !currentStep?.optional) return;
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
      setCorroboratedIds({});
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
    setCorroboratedIds({});
    clearGuideState();
    setState(null);
  }, []);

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
