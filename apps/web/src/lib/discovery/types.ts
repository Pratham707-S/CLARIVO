import type { InterviewInterpretation } from "@clarivo/contracts";
import type {
  ClientClarification,
  ClientRequirement,
  InterviewSessionView,
  PublicIntakeResponsePayload,
  ReportStatusView,
  RequirementClassification,
} from "@/lib/api/client-portal";
import type { StoredIntakeMessage } from "@/lib/client/intake-session-store";

export interface DiscoveryProjectUnderstanding {
  projectName: string;
  summary: string;
  intent?: InterviewInterpretation["intent"] | undefined;
}

export interface DiscoveryRequirementItem {
  id: string;
  description: string;
  category: ClientRequirement["category"];
  classification: RequirementClassification;
  version: number;
  approvalStatus: ClientRequirement["approvalStatus"];
  evidenceQuotation?: string | undefined;
}

export interface DiscoveryClarificationItem {
  id: string;
  question: string;
  priority: "HIGH" | "MEDIUM" | "LOW";
  source: "question" | "requirement" | "clarification";
}

export interface DiscoveryInsightItem {
  id: string;
  kind: "dependency" | "contradiction" | "summary";
  title: string;
  detail?: string | undefined;
}

export interface DiscoveryDecisionItem {
  id: string;
  description: string;
  status: "OPEN" | "BLOCKING";
}

export interface StructuredDiscoveryResponse {
  chatMessages: StoredIntakeMessage[];
  projectUnderstanding: DiscoveryProjectUnderstanding;
  confirmedRequirements: DiscoveryRequirementItem[];
  suggestions: DiscoveryRequirementItem[];
  needsClarification: DiscoveryClarificationItem[];
  missingInformation: string[];
  insights: DiscoveryInsightItem[];
  decisions: DiscoveryDecisionItem[];
  reportStatus: ReportStatusView | null;
}

export function mapToStructuredDiscoveryResponse(input: {
  projectName: string;
  messages: StoredIntakeMessage[];
  session: InterviewSessionView | null;
  requirements: ClientRequirement[];
  clarifications?: ClientClarification[];
  report: ReportStatusView | null;
  lastInterpretation: InterviewInterpretation | null;
}): StructuredDiscoveryResponse {
  const { projectName, messages, session, requirements, clarifications = [], report, lastInterpretation } = input;

  const toItem = (r: ClientRequirement): DiscoveryRequirementItem => ({
    id: r.id,
    description: r.description,
    category: r.category,
    classification: r.classification,
    version: r.version,
    approvalStatus: r.approvalStatus,
    evidenceQuotation: r.evidence?.[0]?.quotation,
  });

  const confirmedRequirements = requirements.filter((r) => r.classification === "CONFIRMED").map(toItem);
  const suggestions = requirements.filter((r) => r.classification === "SUGGESTED").map(toItem);

  const needsClarification: DiscoveryClarificationItem[] = [];
  if (session?.currentQuestion) {
    needsClarification.push({
      id: session.currentQuestion.id,
      question: session.currentQuestion.question,
      priority: session.currentQuestion.priority,
      source: "question",
    });
  }
  for (const c of clarifications) {
    if (c.status === "OPEN") {
      needsClarification.push({
        id: c.id,
        question: c.question,
        priority: c.priority,
        source: "clarification",
      });
    }
  }
  for (const r of requirements) {
    if (r.classification === "UNCLEAR") {
      needsClarification.push({
        id: r.id,
        question: r.description,
        priority: "MEDIUM",
        source: "requirement",
      });
    }
  }

  const missingInformation = Array.from(
    new Set([
      ...requirements.filter((r) => r.classification === "MISSING").map((r) => r.description),
      ...requirements.flatMap((r) => r.unresolvedDecisions ?? []).filter((d) => d.trim().length > 0),
    ]),
  );

  const insights: DiscoveryInsightItem[] = [];
  if (lastInterpretation?.summary) {
    insights.push({
      id: "insight-summary",
      kind: "summary",
      title: "Latest AI Understanding",
      detail: lastInterpretation.summary,
    });
  }
  requirements.forEach((r) => {
    (r.dependencyCandidates ?? []).forEach((dep, idx) => {
      insights.push({
        id: `dep-${r.id}-${idx}`,
        kind: "dependency",
        title: dep.description,
        detail: `Related to: ${dep.relatedRequirementDescription ?? r.description}`,
      });
    });
    (r.contradictionCandidates ?? []).forEach((c, idx) => {
      insights.push({
        id: `conflict-${r.id}-${idx}`,
        kind: "contradiction",
        title: c,
        detail: `Scope: ${r.description}`,
      });
    });
  });

  const decisions: DiscoveryDecisionItem[] = missingInformation.map((desc, idx) => ({
    id: `decision-${idx}`,
    description: desc,
    status: (session?.remainingCriticalBlockers ?? 0) > 0 && idx === 0 ? "BLOCKING" : "OPEN",
  }));

  return {
    chatMessages: messages,
    projectUnderstanding: {
      projectName,
      summary:
        lastInterpretation?.summary ||
        `${projectName} — analyzing business model, goals, and user workflows from the conversation.`,
      intent: lastInterpretation?.intent,
    },
    confirmedRequirements,
    suggestions,
    needsClarification,
    missingInformation,
    insights,
    decisions,
    reportStatus: report,
  };
}

export type DiscoveryTurnApiResponse = PublicIntakeResponsePayload;
