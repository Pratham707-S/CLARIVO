import type { ClientActionItem, ClientViewResponse } from "@/lib/api/client-portal";

const INTERNAL_VALIDATION_PATTERNS = [
  /AI-proposed confirmation lacked valid supporting evidence;\s*review required\.?/gi,
  /lacked valid supporting evidence;\s*review required\.?/gi,
];

export function sanitizeClientFacingText(text: string | null | undefined): string {
  if (!text) return "";
  let cleaned = text.trim();
  for (const pattern of INTERNAL_VALIDATION_PATTERNS) {
    cleaned = cleaned.replace(
      pattern,
      "Please confirm the specific details for this feature so your developer can finalize it.",
    );
  }
  cleaned = cleaned
    .replace(/\s*\((?:req-\d+(?:\s*,\s*req-\d+)*)\)/gi, "")
    .replace(/\b(?:req-\d+)\b/gi, "related requirement")
    .replace(/\s{2,}/g, " ")
    .trim();
  return cleaned;
}

export function stripInternalIdsFromRationale(text: string | null | undefined): string {
  if (!text) return "";
  return text
    .replace(/\s*\(\s*(?:req-\d+(?:\s*,\s*req-\d+)*)\s*\)/gi, "")
    .replace(/\b(?:req-\d+)\b/gi, "linked requirement")
    .replace(/\s{2,}/g, " ")
    .trim();
}

export interface ClientOpenCounts {
  openBusinessQuestions: Array<{
    id: string;
    projectId: string;
    requirementId: string | null;
    question: string;
    priority: "HIGH" | "MEDIUM" | "LOW";
    status: "OPEN";
    answer: null;
    createdAt: string;
  }>;
  deferredQuestions: ClientActionItem[];
  reviewActions: ClientActionItem[];
  openQuestionsCount: number;
  totalNextStepsCount: number;
}

export function computeClientOpenCounts(
  clientView: ClientViewResponse | null | undefined,
  actions: ClientActionItem[],
  selectedProjectId?: string | null,
): ClientOpenCounts {
  const clarifications = clientView?.clarifications ?? [];
  const clarificationIds = new Set(clarifications.map((item) => item.id));

  const openBusinessQuestions = [
    ...clarifications
      .filter((c) => c.status === "OPEN")
      .map((c) => ({
        id: c.id,
        projectId: c.projectId,
        requirementId: c.requirementId,
        question: sanitizeClientFacingText(c.question),
        priority: c.priority,
        status: "OPEN" as const,
        answer: null,
        createdAt: c.createdAt,
      })),
    ...actions
      .filter((action) => action.type === "ANSWER_CLARIFICATION" && !clarificationIds.has(action.sourceId))
      .map((action) => ({
        id: action.sourceId,
        projectId: selectedProjectId ?? "",
        requirementId: null,
        question: sanitizeClientFacingText(action.description),
        priority: "MEDIUM" as const,
        status: "OPEN" as const,
        answer: null,
        createdAt: new Date(0).toISOString(),
      })),
  ];

  const deferredQuestions = actions.filter((action) => action.type === "REVISIT_SKIPPED_QUESTION");
  const reviewActions = actions.filter(
    (action) =>
      action.type !== "ANSWER_CLARIFICATION" &&
      action.type !== "REVISIT_SKIPPED_QUESTION" &&
      action.type !== "CONTINUE_INTERVIEW",
  );

  const openQuestionsCount = openBusinessQuestions.length;
  const totalNextStepsCount = openQuestionsCount + deferredQuestions.length + reviewActions.length;

  return {
    openBusinessQuestions,
    deferredQuestions,
    reviewActions,
    openQuestionsCount,
    totalNextStepsCount,
  };
}
