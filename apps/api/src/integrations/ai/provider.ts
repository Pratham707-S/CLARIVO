import type { AnalysisOutput, InterviewInterpretation, TechnicalPlanOutput } from "@clarivo/contracts";

export type AnalysisSourceMessage = { id: string; content: string; channel: string; createdAt: Date };

export type AIAnalysisInput = {
  projectId: string;
  messages: AnalysisSourceMessage[];
};

export type AIInterviewInput = {
  projectId: string;
  sessionId: string;
  question: string;
  response: string;
  responseSourceMessageId: string;
  requirements: Array<{
    id: string;
    description: string;
    classification: string;
    unresolvedDecisions: unknown;
  }>;
  previousTurns: Array<{ role: string; content: string }>;
  recentSourceMessages: Array<{ id: string; channel: string; content: string }>;
};

export type AITechnicalPlanningInput = {
  projectId: string;
  objective: string | null;
  requirements: Array<{
    reference: string;
    id: string;
    version: number;
    description: string;
    category: string;
    classification: string;
    approvalStatus: string;
    dependencyCandidates: string[];
  }>;
  dependencies: Array<{ description: string; status: string; fromReference: string; toReference: string | null }>;
};

export type AIProviderInvocationTelemetry = {
  operation: "analyze" | "interview" | "technical_plan";
  attempts: number;
  latencyMs: number;
  outcome: "success" | "invalid_output" | "quota" | "timeout" | "unavailable" | "not_configured";
  usage: { promptTokenCount?: number; candidatesTokenCount?: number; totalTokenCount?: number } | null;
};

export interface AIProvider {
  analyze(input: AIAnalysisInput): Promise<AnalysisOutput>;
  interpretInterview?(input: AIInterviewInput): Promise<InterviewInterpretation>;
  technicalPlan?(input: AITechnicalPlanningInput): Promise<TechnicalPlanOutput>;
  getLastInvocationTelemetry?(): AIProviderInvocationTelemetry | undefined;
}

export class AIProviderError extends Error {
  constructor(
    public readonly code:
      | "AI_NOT_CONFIGURED"
      | "AI_TIMEOUT"
      | "AI_QUOTA_EXCEEDED"
      | "AI_UNAVAILABLE"
      | "AI_PROVIDER_REJECTED"
      | "INVALID_AI_OUTPUT",
    message: string,
    public readonly retryable = false,
  ) {
    super(message);
    this.name = "AIProviderError";
  }
}
