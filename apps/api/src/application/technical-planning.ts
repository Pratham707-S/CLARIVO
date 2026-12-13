import { createHash } from "node:crypto";
import type { Prisma, PrismaClient } from "@prisma/client";
import type { TechnicalPlanOutput } from "@clarivo/contracts";
import { AIProviderError, type AIProvider } from "../integrations/ai/provider.js";
import { AppError } from "../http/errors.js";
import { exclusionSubjectForValidation } from "./project-facts.js";

type TechnicalPlanningDependencies = { prisma: PrismaClient; provider: AIProvider; model: string };

export async function generateTechnicalPlan(
  dependencies: TechnicalPlanningDependencies,
  input: { projectId: string; actorId: string },
) {
  const project = await dependencies.prisma.project.findUnique({
    where: { id: input.projectId },
    include: {
      briefDraft: true,
      requirements: { orderBy: { createdAt: "asc" } },
      dependencies: { orderBy: { createdAt: "asc" } },
    },
  });
  if (!project) throw new AppError("PROJECT_NOT_FOUND", "The requested project could not be found.", 404);
  if (!dependencies.provider.technicalPlan) {
    throw new AppError(
      "AI_PLANNING_UNAVAILABLE",
      "Technical planning is not available from the configured AI provider.",
      503,
    );
  }

  const exclusions = readStringArray(readBriefArray(project.briefDraft?.content, "exclusions"));

  const objective = readObjective(project.briefDraft?.content);
  const requirements = project.requirements.map((requirement, index) => ({
    reference: `req-${index + 1}`,
    id: requirement.id,
    version: requirement.version,
    description: requirement.description,
    category: requirement.category,
    classification: requirement.classification,
    approvalStatus: requirement.approvalStatus,
    dependencyCandidates: readStringArray(requirement.dependencyCandidates),
  }));
  const dependenciesForPrompt = project.dependencies.map((dependency) => ({
    description: dependency.description,
    status: dependency.status,
    fromReference: `req-${requirements.findIndex((item) => item.id === dependency.fromRequirementId) + 1}`,
    toReference: dependency.toRequirementId
      ? `req-${requirements.findIndex((item) => item.id === dependency.toRequirementId) + 1}`
      : null,
  }));
  const inputHash = createHash("sha256")
    .update(JSON.stringify({ objective, exclusions, requirements, dependencies: dependenciesForPrompt }))
    .digest("hex");

  const existing = await dependencies.prisma.technicalPlan.findUnique({
    where: { projectId_inputHash: { projectId: input.projectId, inputHash } },
    include: { requirementReferences: true },
  });
  if (existing?.status === "PROPOSED" || existing?.status === "APPROVED") return toTechnicalPlanView(existing);
  if (existing?.status === "PENDING")
    throw new AppError("TECHNICAL_PLAN_IN_PROGRESS", "Technical planning is already in progress.", 409);

  const plan = existing
    ? await dependencies.prisma.technicalPlan.update({ where: { id: existing.id }, data: { status: "PENDING" } })
    : await dependencies.prisma.technicalPlan.create({
        data: {
          projectId: input.projectId,
          inputHash,
          model: dependencies.model,
          status: "PENDING",
          recommendations: {},
        },
      });

  try {
    const output = await dependencies.provider.technicalPlan({
      projectId: input.projectId,
      objective,
      exclusions,
      requirements,
      dependencies: dependenciesForPrompt,
    });
    assertNoExcludedScope(output, exclusions);
    const adapted = adaptTechnicalPlan(
      scrubInternalRequirementIds(
        output,
        requirements.map((requirement) => requirement.id),
      ),
      requirements,
    );
    const saved = await dependencies.prisma.$transaction(async (transaction) => {
      const updated = await transaction.technicalPlan.update({
        where: { id: plan.id },
        data: { status: "PROPOSED", recommendations: adapted as unknown as Prisma.InputJsonValue },
      });
      await transaction.technicalPlanRequirement.createMany({
        data: adapted.requirementReferences.map((reference) => ({
          technicalPlanId: plan.id,
          requirementId: reference.requirementId,
          version: reference.version,
        })),
        skipDuplicates: true,
      });
      await transaction.auditEvent.create({
        data: {
          projectId: input.projectId,
          actorId: input.actorId,
          action: "TECHNICAL_PLAN_GENERATED",
          metadata: { planId: plan.id, inputHash },
        },
      });
      return transaction.technicalPlan.findUniqueOrThrow({
        where: { id: updated.id },
        include: { requirementReferences: true },
      });
    });
    return toTechnicalPlanView(saved);
  } catch (error) {
    await dependencies.prisma.technicalPlan
      .update({ where: { id: plan.id }, data: { status: "FAILED" } })
      .catch(() => undefined);
    if (error instanceof AIProviderError)
      throw new AppError(
        error.code,
        error.message,
        error.code === "AI_TIMEOUT" || error.code === "AI_UNAVAILABLE" || error.code === "AI_QUOTA_EXCEEDED"
          ? 503
          : 502,
      );
    throw error;
  }
}

function readBriefArray(value: unknown, key: string): unknown[] {
  if (!value || typeof value !== "object" || !(key in value)) return [];
  const items = (value as Record<string, unknown>)[key];
  return Array.isArray(items) ? items : [];
}

function assertNoExcludedScope(output: TechnicalPlanOutput, exclusions: string[]): void {
  const recommendations = [
    output.frontend.recommendation,
    output.backend.recommendation,
    output.database.recommendation,
    output.architecture.recommendation,
    ...output.integrations.flatMap((item) => [item.name, item.recommendation]),
    ...output.modules.flatMap((item) => [item.name, item.description, item.recommendation]),
    ...output.technicalDependencies.flatMap((item) => [item.fromModule, item.toModule, item.description]),
  ]
    .join(" ")
    .toLocaleLowerCase();
  const action = String.raw`(?:build|implement|develop|create|add|launch|deliver|support|enable|integrate|provide)`;
  for (const exclusion of exclusions) {
    const subject = exclusionSubjectForValidation(exclusion);
    if (subject.length < 4) continue;
    const escaped = subject.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const proposesImplementation = new RegExp(`\\b${action}\\b[^.!?]{0,100}\\b${escaped}\\b`, "i").test(
      recommendations,
    );
    if (proposesImplementation)
      throw new AppError(
        "TECHNICAL_PLAN_EXCLUSION_CONFLICT",
        "The proposed technical plan conflicts with an explicit project scope exclusion.",
        422,
      );
  }
}

function scrubInternalRequirementIds<T>(value: T, requirementIds: string[]): T {
  if (typeof value === "string") {
    let safe: string = value;
    for (const id of requirementIds) if (id) safe = safe.split(id).join("the related requirement");
    return safe as unknown as T;
  }
  if (Array.isArray(value)) return value.map((item) => scrubInternalRequirementIds(item, requirementIds)) as T;
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, scrubInternalRequirementIds(item, requirementIds)]),
    ) as T;
  }
  return value;
}

export async function latestTechnicalPlan(prisma: PrismaClient, projectId: string) {
  const plan = await prisma.technicalPlan.findFirst({
    where: { projectId, status: { in: ["PROPOSED", "APPROVED"] } },
    orderBy: { createdAt: "desc" },
    include: { requirementReferences: true },
  });
  return plan ? toTechnicalPlanView(plan) : null;
}

export async function reviewTechnicalPlan(
  prisma: PrismaClient,
  input: { projectId: string; planId: string; actorId: string; decision: "APPROVE" | "REJECT"; reason?: string },
) {
  const plan = await prisma.technicalPlan.findFirst({ where: { id: input.planId, projectId: input.projectId } });
  if (!plan) throw new AppError("TECHNICAL_PLAN_NOT_FOUND", "The requested technical plan could not be found.", 404);
  if (plan.status !== "PROPOSED")
    throw new AppError("TECHNICAL_PLAN_NOT_REVIEWABLE", "Only a proposed technical plan can be reviewed.", 409);
  const status = input.decision === "APPROVE" ? "APPROVED" : "REJECTED";
  const updated = await prisma.$transaction(async (transaction) => {
    const result = await transaction.technicalPlan.updateMany({
      where: { id: plan.id, status: "PROPOSED" },
      data: { status },
    });
    if (result.count !== 1)
      throw new AppError("TECHNICAL_PLAN_CONFLICT", "The technical plan changed before review was saved.", 409);
    await transaction.auditEvent.create({
      data: {
        projectId: input.projectId,
        actorId: input.actorId,
        action: `TECHNICAL_PLAN_${status}`,
        metadata: { planId: plan.id, reason: input.reason ?? null },
      },
    });
    return transaction.technicalPlan.findUniqueOrThrow({
      where: { id: plan.id },
      include: { requirementReferences: true },
    });
  });
  return toTechnicalPlanView(updated);
}

function adaptTechnicalPlan(
  output: TechnicalPlanOutput,
  requirements: Array<{
    reference: string;
    id: string;
    version: number;
    classification: string;
    approvalStatus: string;
    description: string;
  }>,
) {
  const references = new Map(
    requirements.map((requirement) => [
      requirement.reference,
      { requirementId: requirement.id, version: requirement.version },
    ]),
  );
  const resolve = (items: string[]) =>
    items.map((reference) => {
      const resolved = references.get(reference);
      if (!resolved)
        throw new AppError(
          "TECHNICAL_PLAN_INVALID_REFERENCE",
          "The AI returned an unknown requirement reference.",
          502,
        );
      return resolved;
    });
  const recommendation = (item: TechnicalPlanOutput["frontend"], conditional = false) => {
    const referenced = item.requirementReferences.flatMap((reference) => {
      const matched = requirements.find((requirement) => requirement.reference === reference);
      return matched ? [matched] : [];
    });
    const unresolved = conditional
      ? referenced
          .filter(
            (requirement) => requirement.classification !== "CONFIRMED" || requirement.approvalStatus !== "APPROVED",
          )
          .map((requirement) => `Conditional on reviewing: ${requirement.description}`)
      : [];
    return {
      ...item,
      unresolvedDecisions: [...new Set([...item.unresolvedDecisions, ...unresolved])],
      requirementReferences: resolve(item.requirementReferences),
    };
  };
  return {
    frontend: recommendation(output.frontend),
    backend: recommendation(output.backend),
    database: recommendation(output.database),
    integrations: output.integrations.map((item) => ({ name: item.name, ...recommendation(item, true) })),
    architecture: recommendation(output.architecture),
    modules: output.modules.map((item) => ({ ...item, ...recommendation(item, true) })),
    technicalDependencies: output.technicalDependencies.map((item) => ({
      ...item,
      status: "PROPOSED",
      requirementReferences: resolve(item.requirementReferences),
    })),
    unresolvedTechnicalDecisions: output.unresolvedTechnicalDecisions,
    requirementReferences: [
      ...new Map(
        [
          ...output.frontend.requirementReferences,
          ...output.backend.requirementReferences,
          ...output.database.requirementReferences,
          ...output.architecture.requirementReferences,
          ...output.integrations.flatMap((item) => item.requirementReferences),
          ...output.modules.flatMap((item) => item.requirementReferences),
          ...output.technicalDependencies.flatMap((item) => item.requirementReferences),
        ].map((reference) => [reference, references.get(reference)!]),
      ).values(),
    ],
  };
}

function toTechnicalPlanView(plan: {
  id: string;
  projectId: string;
  inputHash: string;
  model: string;
  status: string;
  recommendations: unknown;
  createdAt: Date;
  updatedAt: Date;
  requirementReferences: Array<{ requirementId: string; version: number }>;
}) {
  return { ...plan, recommendations: plan.recommendations, requirementReferences: plan.requirementReferences };
}

function readObjective(content: unknown): string | null {
  if (!content || typeof content !== "object" || Array.isArray(content)) return null;
  const objective = (content as { objective?: unknown }).objective;
  return typeof objective === "string" && objective.trim() ? objective.trim() : null;
}

function readStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}
