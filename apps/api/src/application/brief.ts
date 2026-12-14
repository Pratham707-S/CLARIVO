import type { BriefDraft, Prisma, PrismaClient } from "@prisma/client";
import { objectiveGroundedInEvidence } from "./project-facts.js";

/**
 * Returns the canonical BriefDraft for a project, or deterministically
 * synthesizes one from existing persisted requirements and clarifications
 * when requirements exist without a BriefDraft row.
 */
export async function ensureCanonicalBriefDraft(prisma: PrismaClient, projectId: string): Promise<BriefDraft | null> {
  const existing = await prisma.briefDraft.findUnique({ where: { projectId } });
  if (existing) return existing;

  const [project, requirements, clarifications] = await Promise.all([
    prisma.project.findUnique({ where: { id: projectId }, select: { name: true } }),
    prisma.requirement.findMany({ where: { projectId }, orderBy: { createdAt: "asc" } }),
    prisma.clarification.findMany({ where: { projectId, status: "OPEN" }, orderBy: { createdAt: "asc" } }),
  ]);

  if (!project || requirements.length === 0) return null;

  const confirmed = requirements.filter((r) => r.classification === "CONFIRMED").map((r) => r.description);
  const unclear = requirements.filter((r) => r.classification === "UNCLEAR").map((r) => r.description);
  const missing = requirements.filter((r) => r.classification === "MISSING").map((r) => r.description);

  const messages = await prisma.sourceMessage.findMany({
    where: { projectId },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { content: true },
  });
  const content = {
    objective: objectiveGroundedInEvidence(null, messages),
    scope: confirmed.length > 0 ? confirmed : requirements.map((r) => r.description),
    scopeAmbiguities: [...unclear, ...missing],
    deliverables: confirmed.length > 0 ? confirmed : requirements.map((r) => r.description),
    constraints: [],
    nonFunctionalRequirements: [],
    unresolvedDecisions: clarifications.map((c) => c.question),
    clientResponsibilities: clarifications.map((c) => `Confirm: ${c.question}`),
    developerResponsibilities: ["Review and verify all discovered requirements before build start."],
    deliveryExpectations: ["Shared scope baseline verified by both parties."],
  };

  return prisma.briefDraft.upsert({
    where: { projectId },
    create: { projectId, content: content as Prisma.InputJsonValue },
    update: {},
  });
}
