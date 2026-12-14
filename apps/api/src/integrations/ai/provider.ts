import type {
  AnalysisOutput,
  AnalystResponse,
  ExecutionPlanGenerated,
  InterviewInterpretation,
  TechnicalPlanOutput,
} from "@clarivo/contracts";

export type AnalysisSourceMessage = { id: string; content: string; channel: string; createdAt: Date };

export type AIAnalysisInput = {
  projectId: string;
  messages: AnalysisSourceMessage[];
  existingRequirements?: Array<{ id: string; version: number; description: string; classification: string }>;
  technicalPlans?: Array<{ id: string; modules: string[]; requirementIds: string[] }>;
  openClarifications?: Array<{ question: string; priority: string }>;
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
  exclusions: string[];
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
export type AIAnalystInput = { projectId: string; userMessage: string; projectContext: string };
export type AIExecutionPlanningInput = {
  projectId: string;
  projectName: string;
  objective: string | null;
  constraints: string[];
  exclusions: string[];
  requirements: Array<{ reference: string; description: string; version: number; category: string }>;
  dependencies: Array<{ fromReference: string; toReference: string; rationale: string }>;
  technicalPlan: { id: string; version: string; recommendations: unknown } | null;
  technicalReferences: Array<{ reference: string; label: string }>;
  priorPlan: ExecutionPlanGenerated | null;
  changedRequirementReferences: string[];
};

export type AIProviderInvocationTelemetry = {
  operation: "analyze" | "interview" | "technical_plan" | "execution_plan" | "analyst";
  attempts: number;
  latencyMs: number;
  outcome: "success" | "invalid_output" | "quota" | "timeout" | "unavailable" | "not_configured";
  usage: { promptTokenCount?: number; candidatesTokenCount?: number; totalTokenCount?: number } | null;
};

export interface AIProvider {
  analyze(input: AIAnalysisInput): Promise<AnalysisOutput>;
  interpretInterview?(input: AIInterviewInput): Promise<InterviewInterpretation>;
  technicalPlan?(input: AITechnicalPlanningInput): Promise<TechnicalPlanOutput>;
  executionPlan?(input: AIExecutionPlanningInput): Promise<ExecutionPlanGenerated>;
  analyst?(input: AIAnalystInput): Promise<AnalystResponse>;
  projectTitle?(idea: string): Promise<string>;
  getLastInvocationTelemetry?(): AIProviderInvocationTelemetry | undefined;
  transcribeSpeechAudio?(input: {
    audio: Buffer;
    mimeType: string;
    language: "english" | "hindi" | "hinglish" | "marathi";
  }): Promise<string>;
  transliterateSpeechText?(input: { text: string }): Promise<string>;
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
