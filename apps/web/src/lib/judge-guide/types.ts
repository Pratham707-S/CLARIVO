export type GuideMode = "quick" | "complete";
export type GuidePortal = "entry" | "developer" | "client";
export type GuideArrowDirection = "up" | "down" | "left" | "right";

export interface GuideSamplePrompt {
  label: string;
  text: string;
}

export interface GuideStepDefinition {
  id: string;
  stepNumber: number;
  portal: GuidePortal;
  routeMatch: string;
  targetSelector: string;
  fallbackSelector?: string;
  arrow: GuideArrowDirection;
  heading: string;
  copy: string;
  advanceWhen: string;
  nextActionLabel: string;
  nextPortal: GuidePortal;
  samplePrompt?: GuideSamplePrompt;
  optional?: boolean;
  quickIncluded: boolean;
  actionDriven?: boolean;
  crossTabInstruction?: string;
}

export interface JudgeGuideState {
  runId: string;
  active: boolean;
  closed: boolean;
  mode: GuideMode;
  currentStepId: string;
  projectId: string | null;
  projectName: string | null;
  lastCompletedAction: string | null;
  expectedPortal: GuidePortal;
  completedStepIds: string[];
  skippedStepIds: string[];
  updatedAt: number;
}
