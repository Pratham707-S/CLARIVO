import type { AnalysisOutput } from "@clarivo/contracts";

export type AnalysisSourceMessage = { id: string; content: string; channel: string; createdAt: Date };

export type AIAnalysisInput = {
  projectId: string;
  messages: AnalysisSourceMessage[];
};

export interface AIProvider {
  analyze(input: AIAnalysisInput): Promise<AnalysisOutput>;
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
