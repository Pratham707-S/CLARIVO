import type { AnalysisOutput, InterviewInterpretation } from "@clarivo/contracts";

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

export interface AIProvider {
  analyze(input: AIAnalysisInput): Promise<AnalysisOutput>;
  interpretInterview?(input: AIInterviewInput): Promise<InterviewInterpretation>;
}

export class AIProviderError extends Error {
  constructor(
    public readonly code:
      "AI_NOT_CONFIGURED" | "AI_TIMEOUT" | "AI_QUOTA_EXCEEDED" | "AI_UNAVAILABLE" | "INVALID_AI_OUTPUT",
    message: string,
    public readonly retryable = false,
  ) {
    super(message);
    this.name = "AIProviderError";
  }
}
