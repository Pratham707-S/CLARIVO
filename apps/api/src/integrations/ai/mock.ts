import type { AnalysisOutput, AnalystResponse, InterviewInterpretation, TechnicalPlanOutput } from "@clarivo/contracts";
import type {
  AIAnalysisInput,
  AIAnalystInput,
  AIInterviewInput,
  AITechnicalPlanningInput,
  AIProvider,
} from "./provider.js";

export class MockAIProvider implements AIProvider {
  constructor(
    private readonly output: AnalysisOutput,
    private readonly interviewOutput: InterviewInterpretation = {
      intent: "UNCLEAR",
      summary: "The client response needs a more specific answer.",
      requirementProposals: [],
      nextQuestion: null,
      conversationAction: "ASK_QUESTION",
      answersCurrentQuestion: true,
      requiresHumanReview: false,
    },
    private readonly technicalPlanOutput?: TechnicalPlanOutput,
  ) {}
  async analyze(_input: AIAnalysisInput): Promise<AnalysisOutput> {
    return this.output;
  }
  async interpretInterview(_input: AIInterviewInput): Promise<InterviewInterpretation> {
    return this.interviewOutput;
  }
  async technicalPlan(_input: AITechnicalPlanningInput): Promise<TechnicalPlanOutput> {
    if (!this.technicalPlanOutput) {
      throw new Error("Mock technical plan output is not configured.");
    }
    return this.technicalPlanOutput;
  }
  async analyst(_input: AIAnalystInput): Promise<AnalystResponse> {
    return {
      answer: "The project context is available for review. Ask about requirements, evidence, decisions, or readiness.",
      citations: [],
      actions: [],
      needsHumanReview: false,
    };
  }
}
