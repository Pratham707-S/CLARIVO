import { Prisma, type PrismaClient } from "@prisma/client";
import { AnalysisOutputSchema, ScopeChangeImpactSchema } from "@clarivo/contracts";
import { AppError } from "../http/errors.js";
import { AIProviderError, type AIProvider } from "../integrations/ai/provider.js";
import { evidenceAdjustedClassification, resolveEvidenceOffsets, validateEvidence } from "./evidence.js";

export async function analyzeScopeChangeImpact(
  prisma: PrismaClient,
  input: { projectId: string; requestId: string; provider: AIProvider },
) {
  const change = await prisma.scopeChangeRequest.findFirst({
    where: { id: input.requestId, projectId: input.projectId },
    include: { sourceMessage: true },
  });
  if (!change) throw new AppError("SCOPE_CHANGE_NOT_FOUND", "The scope change request was not found.", 404);
  if (change.impact) return change.impact;
  if (change.status !== "PENDING" || !change.sourceMessage)
    throw new AppError(
      "SCOPE_IMPACT_UNAVAILABLE",
      "A pending change with its original client evidence is required.",
      409,
    );
  const sourceMessage = change.sourceMessage;

  const [messages, requirements, plans, clarifications] = await Promise.all([
    prisma.sourceMessage.findMany({ where: { projectId: input.projectId }, orderBy: { createdAt: "asc" } }),
    prisma.requirement.findMany({
      where: { projectId: input.projectId },
      select: { id: true, version: true, description: true, classification: true },
    }),
    prisma.technicalPlan.findMany({
      where: { projectId: input.projectId },
      select: {
        id: true,
        inputHash: true,
        updatedAt: true,
        recommendations: true,
        requirementReferences: { select: { requirementId: true } },
      },
    }),
    prisma.clarification.findMany({
      where: { projectId: input.projectId, status: "OPEN" },
      select: { question: true, priority: true },
    }),
  ]);
  let providerOutput;
  try {
    providerOutput = await input.provider.analyze({
      projectId: input.projectId,
      messages,
      existingRequirements: requirements,
      technicalPlans: plans.map((plan) => ({
        id: plan.id,
        modules: readModules(plan.recommendations),
        requirementIds: plan.requirementReferences.map((reference) => reference.requirementId),
      })),
      openClarifications: clarifications,
    });
  } catch (error) {
    if (error instanceof AIProviderError) {
      const status = ["AI_TIMEOUT", "AI_UNAVAILABLE", "AI_QUOTA_EXCEEDED"].includes(error.code) ? 503 : 502;
      throw new AppError(error.code, error.message, status);
    }
    throw error;
  }
  const output = AnalysisOutputSchema.safeParse(providerOutput);
  if (!output.success)
    throw new AppError("INVALID_AI_OUTPUT", "The AI impact analysis did not match the required structure.", 502);

  const candidate = output.data.intelligence.scopeImpacts.find(
    (impact) => impact.sourceMessageId === change.sourceMessageId,
  );
  if (!candidate || !change.sourceMessage.content.includes(candidate.evidenceQuotation.trim()))
    throw new AppError(
      "SCOPE_IMPACT_UNAVAILABLE",
      "The AI could not ground an impact assessment in the change evidence.",
      503,
    );

  const requirementIds = new Set(requirements.map((requirement) => requirement.id));
  const planById = new Map(plans.map((plan) => [plan.id, plan]));
  const validPlanIds = candidate.affectedTechnicalPlanIds.filter((id) => planById.has(id));
  const validModules = new Set(
    validPlanIds
      .flatMap((id) => readModules(planById.get(id)?.recommendations))
      .map((name) => name.toLocaleLowerCase()),
  );
  const directRequirementIds = [...new Set(candidate.affectedRequirementIds.filter((id) => requirementIds.has(id)))];
  const groundedRequirementIds =
    directRequirementIds.length > 0
      ? directRequirementIds
      : matchAffectedRequirements(
          `${change.requestedChange} ${candidate.summary} ${candidate.affectedModules.join(" ")}`,
          requirements,
        );
  const groundingCorpus = `${change.requestedChange} ${candidate.summary} ${candidate.evidenceQuotation} ${requirements
    .map((r) => `${r.classification} ${r.description}`)
    .join(" ")}`;
  const groundingTokens = tokenizeImpactText(groundingCorpus);
  const persistedModules = plans.flatMap((plan) => readModules(plan.recommendations));
  const moduleDescriptions = requirements.map((requirement) => requirement.description);
  const groundedModuleCandidates = [...new Set([...candidate.affectedModules, ...candidate.proposedModules])]
    .map((name) => name.trim())
    .filter((name) => {
      const tokens = tokenizeImpactText(name);
      return tokens.size > 0 && [...tokens].some((token) => groundingTokens.has(token));
    });
  const groundedModules =
    validPlanIds.length > 0
      ? [...new Set(candidate.affectedModules.filter((name) => validModules.has(name.toLocaleLowerCase())))]
      : groundedModuleCandidates
          .filter(
            (name) =>
              persistedModules.some((existing) => existing.toLocaleLowerCase() === name.toLocaleLowerCase()) ||
              isSupportedByExistingRequirements(name, moduleDescriptions),
          )
          .slice(0, 20);
  const proposedModules = [
    ...new Set([
      ...candidate.proposedModules,
      ...groundedModuleCandidates.filter(
        (name) => !groundedModules.some((existing) => existing.toLocaleLowerCase() === name.toLocaleLowerCase()),
      ),
    ]),
  ].slice(0, 50);

  const revisionTargets = new Map(
    output.data.intelligence.contradictions
      .filter((relation) => relation.kind === "REVISION" && relation.sourceMessageId === change.sourceMessageId)
      .map((relation) => [relation.proposedDescription?.trim().toLocaleLowerCase(), relation.requirementId]),
  );
  const requirementVersionById = new Map(requirements.map((requirement) => [requirement.id, requirement.version]));
  const proposedRequirements = output.data.requirements.flatMap((requirement) => {
    const evidence = requirement.evidence
      .filter((item) => item.sourceMessageId === change.sourceMessageId)
      .map((item) => resolveEvidenceOffsets(item, sourceMessage))
      .filter((item) => {
        const validation = validateEvidence(item, sourceMessage, requirement.description);
        return validation.status === "VALID" && validation.semanticSupport;
      });
    if (evidence.length === 0) return [];
    const targetRequirementId = revisionTargets.get(requirement.description.trim().toLocaleLowerCase()) ?? null;
    return [
      {
        kind: targetRequirementId ? ("REVISION" as const) : ("NEW" as const),
        targetRequirementId,
        targetRequirementVersion: targetRequirementId
          ? (requirementVersionById.get(targetRequirementId) ?? null)
          : null,
        description: requirement.description,
        category: requirement.category,
        classification: evidenceAdjustedClassification(
          requirement.classification,
          evidence.map((item) => validateEvidence(item, sourceMessage, requirement.description)),
        ),
        evidence,
        unresolvedDecisions: requirement.unresolvedDecisions,
      },
    ];
  });

  const impact = ScopeChangeImpactSchema.parse({
    ...candidate,
    affectedRequirementIds: groundedRequirementIds,
    affectedModules: groundedModules,
    proposedModules,
    proposedRequirements,
    affectedTechnicalPlanIds: [...new Set(validPlanIds)],
    deliveryConstraints: [
      ...new Set(
        candidate.deliveryConstraints.filter((item) =>
          candidate.evidenceQuotation.toLocaleLowerCase().includes(item.toLocaleLowerCase()),
        ),
      ),
    ],
  });
  const [latestMessages, latestRequirements, latestPlans] = await Promise.all([
    prisma.sourceMessage.findMany({
      where: { projectId: input.projectId },
      orderBy: { createdAt: "asc" },
      select: { id: true, content: true },
    }),
    prisma.requirement.findMany({
      where: { projectId: input.projectId },
      orderBy: { id: "asc" },
      select: { id: true, version: true },
    }),
    prisma.technicalPlan.findMany({
      where: { projectId: input.projectId },
      orderBy: { id: "asc" },
      select: { id: true, inputHash: true, updatedAt: true },
    }),
  ]);
  const initialContext = JSON.stringify({
    messages: messages.map(({ id, content }) => ({ id, content })),
    requirements: requirements.map(({ id, version }) => ({ id, version })).sort((a, b) => a.id.localeCompare(b.id)),
    plans: plans
      .map(({ id, inputHash, updatedAt }) => ({ id, inputHash, updatedAt }))
      .sort((a, b) => a.id.localeCompare(b.id)),
  });
  const latestContext = JSON.stringify({
    messages: latestMessages,
    requirements: latestRequirements,
    plans: latestPlans,
  });
  if (initialContext !== latestContext)
    throw new AppError(
      "SCOPE_ANALYSIS_STALE",
      "Project requirements changed during impact analysis. Retry using the latest state.",
      409,
    );
  const saved = await prisma.scopeChangeRequest.updateMany({
    where: {
      id: change.id,
      projectId: input.projectId,
      status: "PENDING",
      impact: { equals: Prisma.DbNull },
    },
    data: { impact: impact as Prisma.InputJsonValue },
  });
  if (saved.count === 1) return impact;
  const current = await prisma.scopeChangeRequest.findFirst({
    where: { id: change.id, projectId: input.projectId },
    select: { impact: true },
  });
  if (current?.impact) return current.impact;
  throw new AppError("SCOPE_CHANGE_RESOLVED", "The scope change was updated while impact analysis was running.", 409);
}

function isSupportedByExistingRequirements(moduleName: string, descriptions: string[]): boolean {
  const moduleTokens = tokenizeImpactText(moduleName);
  if (moduleTokens.size === 0) return false;
  const existingTokens = new Set(descriptions.flatMap((description) => [...tokenizeImpactText(description)]));
  return [...moduleTokens].filter((token) => existingTokens.has(token)).length / moduleTokens.size >= 0.7;
}

function readModules(value: unknown): string[] {
  if (!value || typeof value !== "object" || !("modules" in value) || !Array.isArray(value.modules)) return [];
  return value.modules.flatMap((module) =>
    module && typeof module === "object" && "name" in module && typeof module.name === "string" ? [module.name] : [],
  );
}

const DOMAIN_STOP_WORDS = new Set([
  "with",
  "from",
  "into",
  "that",
  "this",
  "must",
  "should",
  "will",
  "only",
  "change",
  "support",
  "using",
  "existing",
  "system",
  "store",
  "project",
  "users",
  "user",
]);

function tokenizeImpactText(value: string): Set<string> {
  const stems: Record<string, string> = {
    payments: "pay",
    payment: "pay",
    prepaid: "pay",
    payout: "pay",
    payouts: "pay",
    orders: "order",
    ordering: "order",
    vendors: "vendor",
    marketplace: "vendor",
    products: "catalog",
    product: "catalog",
    items: "catalog",
    browsing: "catalog",
    browse: "catalog",
    cart: "checkout",
    checkout: "checkout",
  };
  return new Set(
    (value.toLowerCase().match(/[a-z0-9]{4,}/g) ?? [])
      .filter((token) => !DOMAIN_STOP_WORDS.has(token))
      .map((token) => stems[token] ?? token),
  );
}

function matchAffectedRequirements(
  impactText: string,
  requirements: Array<{ id: string; description: string }>,
): string[] {
  const impactTokens = tokenizeImpactText(impactText);
  if (impactTokens.size === 0) return [];
  return requirements
    .filter((requirement) => {
      const reqTokens = tokenizeImpactText(requirement.description);
      for (const token of reqTokens) {
        if (impactTokens.has(token)) return true;
      }
      return false;
    })
    .map((requirement) => requirement.id);
}
