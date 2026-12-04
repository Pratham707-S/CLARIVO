import type { AnalysisOutput } from "@clarivo/contracts";
import type { AIAnalysisInput, AIProvider } from "./provider.js";

export class MockAIProvider implements AIProvider {
  constructor(private readonly output: AnalysisOutput) {}
  async analyze(_input: AIAnalysisInput): Promise<AnalysisOutput> {
    return this.output;
  }
}
