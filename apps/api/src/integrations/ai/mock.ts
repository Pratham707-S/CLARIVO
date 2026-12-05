import type { AnalysisOutput, InterviewInterpretation } from "@clarivo/contracts";
import type { AIAnalysisInput, AIInterviewInput, AIProvider } from "./provider.js";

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
  ) {}
  async analyze(_input: AIAnalysisInput): Promise<AnalysisOutput> {
    return this.output;
  }
  async interpretInterview(_input: AIInterviewInput): Promise<InterviewInterpretation> {
    return this.interviewOutput;
  }
}
