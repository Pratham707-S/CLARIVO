import type { GuidePortal, GuideStepDefinition, JudgeGuideState } from "./types";
import { detectPortalFromPath } from "./storage";

export interface AutoAdvanceMatch {
  completedStepId: string;
  label: string;
  nextStepId: string;
  nextPortal: GuidePortal;
}

export function shouldAutoAdvanceRoute(params: {
  state: JudgeGuideState | null;
  currentStep: GuideStepDefinition | null;
  pathname: string;
  suppressAutoAdvance: boolean;
}): AutoAdvanceMatch | null {
  const { state, currentStep, pathname, suppressAutoAdvance } = params;
  if (!state?.active || !currentStep || suppressAutoAdvance) return null;
  if (state.completedStepIds.includes(currentStep.id)) return null;

  const portal = detectPortalFromPath(pathname);
  if (portal === "auth" || portal === "public") return null;

  if (currentStep.id === "step-02" && pathname.startsWith("/dashboard")) {
    return {
      completedStepId: "step-02",
      label: "Demo developer workspace opened",
      nextStepId: "step-03",
      nextPortal: "developer",
    };
  }
  if (currentStep.id === "step-04" && pathname.startsWith("/dashboard/interviews")) {
    return {
      completedStepId: "step-04",
      label: "Opened Client Interviews",
      nextStepId: "step-05",
      nextPortal: "developer",
    };
  }
  if (currentStep.id === "step-06" && pathname.startsWith("/client/intake")) {
    return {
      completedStepId: "step-06",
      label: "Opened Client Intake",
      nextStepId: "step-08",
      nextPortal: "client",
    };
  }
  if (currentStep.id === "step-08" && pathname.startsWith("/client/interview")) {
    return {
      completedStepId: "step-08",
      label: "Started Website AI Discovery",
      nextStepId: "step-09",
      nextPortal: "client",
    };
  }
  return null;
}

export function resolvePreviousStepNavigation(params: {
  modeSteps: GuideStepDefinition[];
  currentIndex: number;
  pathname: string;
  projectId: string | null;
}): { prevStep: GuideStepDefinition; navigateTo: string | null } | null {
  const { modeSteps, currentIndex, pathname, projectId } = params;
  if (currentIndex <= 0) return null;
  const prevStep = modeSteps[currentIndex - 1];
  if (!prevStep) return null;

  const currentPortal = detectPortalFromPath(pathname);
  const needsRouteBack =
    (prevStep.portal === currentPortal || prevStep.portal === "entry") &&
    (prevStep.routeMatch === "/dashboard"
      ? pathname !== "/dashboard"
      : !pathname.startsWith(prevStep.routeMatch));

  if (!needsRouteBack) {
    return { prevStep, navigateTo: null };
  }

  const navigateTo =
    prevStep.portal === "developer" && projectId
      ? `${prevStep.routeMatch}?projectId=${encodeURIComponent(projectId)}`
      : prevStep.routeMatch;

  return { prevStep, navigateTo };
}

export function isProjectMismatchForGuide(params: {
  state: JudgeGuideState | null;
  urlProjectId: string | null;
  pathname: string;
}): boolean {
  const { state, urlProjectId, pathname } = params;
  return Boolean(
    state?.active &&
      state.projectId &&
      urlProjectId &&
      state.projectId !== urlProjectId &&
      pathname.startsWith("/dashboard"),
  );
}

export function findVisibleElementBySelectors(
  queryAll: (selector: string) => Iterable<Element>,
  targetSelector: string,
  fallbackSelector?: string,
): { element: HTMLElement; rect: DOMRect } | null {
  const pickVisible = (selector?: string): { element: HTMLElement; rect: DOMRect } | null => {
    if (!selector) return null;
    for (const node of queryAll(selector)) {
      if (typeof (node as HTMLElement).getBoundingClientRect !== "function") continue;
      const el = node as HTMLElement;
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        return { element: el, rect };
      }
    }
    return null;
  };

  return pickVisible(targetSelector) ?? pickVisible(fallbackSelector);
}
