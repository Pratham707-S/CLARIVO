import { loadEnv } from "../src/config/env.js";
import { GeminiProvider } from "../src/integrations/ai/gemini.js";
import { AnalysisOutputSchema } from "@clarivo/contracts";
import type { AIAnalysisInput } from "../src/integrations/ai/provider.js";
import { isSemanticallySimilarQuestion } from "../src/application/clarification-reconciliation.js";
import { deriveExplicitRequirementDependencies } from "../src/application/analysis.js";
import {
  evidenceAdjustedClassification,
  resolveEvidenceOffsets,
  validateEvidence,
} from "../src/application/evidence.js";

const requirements = [
  {
    id: "req-auth",
    version: 1,
    description: "Customers must sign in before placing orders.",
    classification: "CONFIRMED",
  },
  { id: "req-order", version: 1, description: "Customers can place and track orders.", classification: "CONFIRMED" },
  { id: "req-payment", version: 1, description: "Customers can pay for an order online.", classification: "CONFIRMED" },
  { id: "req-refund", version: 1, description: "The business needs a refund policy.", classification: "UNCLEAR" },
];
const plans = [
  {
    id: "plan-current",
    modules: ["Customer Accounts", "Order Management", "Payments"],
    requirementIds: requirements.map((item) => item.id),
  },
];

const scenarios: Array<{
  label: string;
  messages: string[];
  openClarifications?: string[];
  requirements?: typeof requirements;
  evaluate: (output: ReturnType<typeof AnalysisOutputSchema.parse>, input: AIAnalysisInput) => boolean;
}> = [
  {
    label: "explicit revision vs contradiction",
    messages: [
      "Customers must sign in before placing orders.",
      "I changed that requirement: customers should be able to order as guests in the first release.",
    ],
    evaluate: (output) =>
      output.intelligence.contradictions.some(
        (item) =>
          item.kind === "REVISION" &&
          item.requirementId === "req-auth" &&
          outputSourceHas(
            item.sourceMessageId,
            item.evidenceQuotation,
            output,
            "I changed that requirement: customers should be able to order as guests in the first release.",
          ),
      ),
  },
  {
    label: "evidence-backed dependency IDs",
    messages: ["Orders cannot be confirmed until online payment is captured."],
    requirements: requirements.filter((item) => item.id === "req-order" || item.id === "req-payment"),
    evaluate: (output, input) =>
      [
        ...output.intelligence.dependencies,
        ...deriveExplicitRequirementDependencies(input.messages, requirements),
      ].some(
        (item) =>
          item.fromRequirementId === "req-order" &&
          item.toRequirementId === "req-payment" &&
          requirements.some((req) => req.id === item.fromRequirementId) &&
          requirements.some((req) => req.id === item.toRequirementId),
      ),
  },
  {
    label: "scope impact references",
    messages: ["Replace the account checkout with guest checkout and keep payments in the first release."],
    evaluate: (output) =>
      output.intelligence.scopeImpacts.some(
        (item) =>
          item.affectedRequirementIds.includes("req-auth") &&
          item.affectedRequirementIds.every((id) => requirements.some((req) => req.id === id)) &&
          item.affectedTechnicalPlanIds.includes("plan-current") &&
          item.affectedTechnicalPlanIds.every((id) => id === "plan-current"),
      ),
  },
  {
    label: "ambiguous request clarification",
    messages: ["We have no agreed performance target, but the customer portal must be fast."],
    evaluate: (output) => output.clarificationQuestions.length > 0,
  },
  {
    label: "unsupported assumptions remain unconfirmed",
    messages: ["Customers can browse a menu and submit an order."],
    evaluate: (output, input) =>
      output.requirements.every((item) => {
        const validations = item.evidence.map((evidence) => {
          const message = input.messages.find((source) => source.id === evidence.sourceMessageId);
          return validateEvidence(resolveEvidenceOffsets(evidence, message), message, item.description);
        });
        const persistedClassification = evidenceAdjustedClassification(item.classification, validations);
        return persistedClassification !== "CONFIRMED" || validations.length > 0;
      }),
  },
  {
    label: "semantically repeated clarification suppression",
    messages: ["We accept card payments."],
    openClarifications: ["Which card payment provider would you like to use?"],
    evaluate: (output, input) =>
      output.clarificationQuestions.every((question) =>
        (input.openClarifications ?? []).every(
          (existing) => !isSemanticallySimilarQuestion(question.question, existing.question),
        ),
      ),
  },
];

function outputSourceHas(messageId: string, quotation: string, _output: unknown, content: string) {
  return messageId === "eval-message-2" && content.includes(quotation);
}

async function main() {
  const env = loadEnv();
  const provider = new GeminiProvider(env);
  const results = [];
  for (let index = 0; index < scenarios.length; index += 1) {
    const scenario = scenarios[index]!;
    const input: AIAnalysisInput = {
      projectId: `evaluation-${index + 1}`,
      existingRequirements: scenario.requirements ?? requirements,
      technicalPlans: plans.map((plan) => ({
        ...plan,
        requirementIds: (scenario.requirements ?? requirements).map((item) => item.id),
      })),
      openClarifications: (scenario.openClarifications ?? []).map((question) => ({ question, priority: "HIGH" })),
      messages: scenario.messages.map((content, messageIndex) => ({
        id: `eval-message-${messageIndex + 1}`,
        content,
        channel: "website",
        createdAt: new Date(Date.UTC(2026, 0, messageIndex + 1)),
      })),
    };
    try {
      const parsed = AnalysisOutputSchema.parse(await provider.analyze(input));
      results.push({
        label: scenario.label,
        passed: scenario.evaluate(parsed, input),
        requirements: parsed.requirements.length,
        rawConfirmedRequirements: parsed.requirements.filter((item) => item.classification === "CONFIRMED").length,
        confirmedAfterEvidenceValidation: parsed.requirements.filter((item) => {
          const validations = item.evidence.map((evidence) => {
            const message = input.messages.find((source) => source.id === evidence.sourceMessageId);
            return validateEvidence(resolveEvidenceOffsets(evidence, message), message, item.description);
          });
          return evidenceAdjustedClassification(item.classification, validations) === "CONFIRMED";
        }).length,
        clarifications: parsed.clarificationQuestions.length,
        contradictions: parsed.intelligence.contradictions.length,
        dependencies: parsed.intelligence.dependencies.length,
        explicitlyDerivedDependencies: deriveExplicitRequirementDependencies(
          input.messages,
          input.existingRequirements ?? requirements,
        ).length,
        scopeImpacts: parsed.intelligence.scopeImpacts.length,
        evidenceBackedFacts: parsed.intelligence.facts.filter((fact) =>
          input.messages.some(
            (message) => message.id === fact.sourceMessageId && message.content.includes(fact.evidenceQuotation),
          ),
        ).length,
      });
    } catch (error) {
      results.push({
        label: scenario.label,
        passed: false,
        error: error instanceof Error ? error.message : "Evaluation failed",
      });
    }
  }
  const passed = results.filter((item) => item.passed).length;
  console.log(JSON.stringify({ model: env.GEMINI_MODEL, evaluated: results.length, passed, results }, null, 2));
  if (passed !== results.length) process.exitCode = 1;
}

await main();
