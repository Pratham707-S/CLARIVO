import { createHash } from "node:crypto";
import type { Prisma, PrismaClient } from "@prisma/client";
import { buildProjectBriefPdf } from "@clarivo/contracts";
import { AppError } from "../http/errors.js";
import { evaluateReadiness } from "./readiness.js";
import { objectiveGroundedInEvidence } from "./project-facts.js";

type ApprovalInput = {
  projectId: string;
  snapshotId: string;
  snapshotVersion: number;
  party: "CLIENT" | "DEVELOPER";
  actorId: string;
  decision: "APPROVED" | "REJECTED";
  reason?: string;
};

export async function generateBriefSnapshot(prisma: PrismaClient, input: { projectId: string; actorId: string }) {
  try {
    return await prisma.$transaction(
      async (transaction) => {
        const project = await transaction.project.findUnique({
          where: { id: input.projectId },
          include: {
            requirements: { include: { evidence: true, versions: { orderBy: { version: "desc" }, take: 1 } } },
            dependencies: true,
            messages: { orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { content: true } },
            briefDraft: true,
            members: { where: { role: "CLIENT" }, orderBy: { userId: "asc" }, take: 1 },
          },
        });
        if (!project) throw new AppError("PROJECT_NOT_FOUND", "The requested project could not be found.", 404);
        const readiness = await evaluateReadiness(transaction, { projectId: input.projectId, actorId: input.actorId });
        const draft = asRecord(project.briefDraft?.content);
        const content = {
          projectName: project.name,
          summary: objectiveGroundedInEvidence(draft.projectSummary ?? draft.objective, project.messages),
          objective: objectiveGroundedInEvidence(draft.objective, project.messages),
          targetUsers: arrayValue(draft.targetUsers ?? draft.targetAudience),
          budget: typeof draft.budget === "string" ? draft.budget : null,
          timeline: typeof draft.timeline === "string" ? draft.timeline : null,
          exclusions: arrayValue(draft.exclusions),
          futureScope: arrayValue(draft.futureScope),
          constraints: arrayValue(draft.constraints ?? draft.nonFunctionalRequirements),
          deliverables: arrayValue(draft.deliverables),
          scopeBoundaries: arrayValue(draft.scopeBoundaries ?? draft.scope),
          acceptanceCriteria: arrayValue(draft.acceptanceCriteria),
          clientResponsibilities: arrayValue(draft.clientResponsibilities),
          developerResponsibilities: arrayValue(draft.developerResponsibilities),
          deliveryExpectations: arrayValue(draft.deliveryExpectations),
          agreementClientUserId: project.members[0]?.userId ?? null,
          requirements: project.requirements
            .filter((requirement) => requirement.approvalStatus !== "REJECTED")
            .map((requirement) => ({
              requirementId: requirement.id,
              version: requirement.version,
              description: requirement.description,
              classification: requirement.classification,
              approvalStatus: requirement.approvalStatus,
              validationStatus: requirement.validationStatus,
              evidenceIds: requirement.evidence
                .filter((evidence) => evidence.version === requirement.version)
                .map((evidence) => evidence.id),
              versionReference: requirement.versions[0]?.version ?? null,
            })),
          dependencies: project.dependencies.map((dependency) => ({
            id: dependency.id,
            fromRequirementId: dependency.fromRequirementId,
            toRequirementId: dependency.toRequirementId,
            description: dependency.description,
            status: dependency.status,
          })),
          unresolvedNonBlockingItems: readiness.checks
            .filter((check) => !check.passed && !check.blocking)
            .map((check) => check.details),
          readinessStatus: readiness.status,
        };
        const contentHash = createHash("sha256").update(stableStringify(content)).digest("hex");
        const existing = await transaction.briefSnapshot.findUnique({
          where: { projectId_contentHash: { projectId: input.projectId, contentHash } },
          include: { agreement: { include: { decisions: true } } },
        });
        const existingAgreement = existing?.agreement;
        if (
          existing &&
          existingAgreement &&
          existingAgreement.status !== "INVALIDATED" &&
          existingAgreement.status !== "REJECTED" &&
          existingAgreement.clientUserId === (project.members[0]?.userId ?? null)
        ) {
          return existing;
        }
        const last = await transaction.briefSnapshot.findFirst({
          where: { projectId: input.projectId },
          orderBy: { version: "desc" },
        });
        const nextVersion = (last?.version ?? 0) + 1;
        const finalContent = existing ? { ...content, republishSequence: nextVersion } : content;
        const finalHash = existing
          ? createHash("sha256").update(stableStringify(finalContent)).digest("hex")
          : contentHash;
        const snapshot = await transaction.briefSnapshot.create({
          data: {
            projectId: input.projectId,
            version: nextVersion,
            content: finalContent as Prisma.InputJsonValue,
            contentHash: finalHash,
            createdByUserId: input.actorId,
          },
        });
        await transaction.projectAgreement.updateMany({
          where: { projectId: input.projectId, status: { in: ["PENDING", "PARTIALLY_APPROVED", "APPROVED"] } },
          data: { status: "INVALIDATED" },
        });
        const agreement = await transaction.projectAgreement.create({
          data: {
            projectId: input.projectId,
            snapshotId: snapshot.id,
            clientUserId: project.members[0]?.userId ?? null,
            developerUserId: input.actorId,
          },
          include: { decisions: true },
        });
        await transaction.auditEvent.create({
          data: {
            projectId: input.projectId,
            actorId: input.actorId,
            action: "BRIEF_SNAPSHOT_CREATED",
            metadata: { snapshotId: snapshot.id, version: snapshot.version, readinessStatus: readiness.status },
          },
        });
        return { ...snapshot, agreement };
      },
      { isolationLevel: "Serializable" },
    );
  } catch (error) {
    if (isSerializationConflict(error))
      throw new AppError(
        "PROJECT_UPDATE_CONFLICT",
        "The project changed while the brief was being prepared. Retry with the latest scope.",
        409,
      );
    if (isUniqueConstraint(error))
      throw new AppError("SNAPSHOT_VERSION_CONFLICT", "The brief changed while a snapshot was being generated.", 409);
    throw error;
  }
}

export async function listSnapshots(prisma: PrismaClient, projectId: string) {
  return prisma.briefSnapshot.findMany({
    where: { projectId },
    orderBy: { version: "desc" },
    include: { agreement: { include: { decisions: { orderBy: { createdAt: "asc" } } } } },
  });
}

export async function getSnapshot(prisma: PrismaClient, projectId: string, snapshotId: string) {
  const snapshot = await prisma.briefSnapshot.findFirst({
    where: { id: snapshotId, projectId },
    include: { agreement: { include: { decisions: { orderBy: { createdAt: "asc" } } } } },
  });
  if (!snapshot) throw new AppError("SNAPSHOT_NOT_FOUND", "The requested brief snapshot could not be found.", 404);
  return snapshot;
}

export async function recordAgreementDecision(prisma: PrismaClient, input: ApprovalInput) {
  if (input.decision === "REJECTED" && !input.reason?.trim())
    throw new AppError("REJECTION_REASON_REQUIRED", "A rejection must include a reason or requested change.", 422);
  const readiness = await evaluateReadiness(prisma, { projectId: input.projectId, actorId: input.actorId });
  if (input.decision === "APPROVED" && readiness.status === "BLOCKED")
    throw new AppError("PROJECT_NOT_READY", "Critical blockers must be resolved before agreement approval.", 422);
  try {
    return await prisma.$transaction(
      async (transaction) => {
        const snapshot = await transaction.briefSnapshot.findFirst({
          where: { id: input.snapshotId, projectId: input.projectId },
        });
        if (!snapshot)
          throw new AppError("SNAPSHOT_NOT_FOUND", "The requested brief snapshot could not be found.", 404);
        if (snapshot.version !== input.snapshotVersion)
          throw new AppError("SNAPSHOT_VERSION_CONFLICT", "The approval refers to a stale brief snapshot.", 409);
        const agreement = await transaction.projectAgreement.findUnique({
          where: { snapshotId: input.snapshotId },
          include: { decisions: { orderBy: { createdAt: "desc" } } },
        });
        if (!agreement) throw new AppError("AGREEMENT_NOT_FOUND", "No agreement exists for this snapshot.", 404);
        if (agreement.status === "INVALIDATED")
          throw new AppError("AGREEMENT_INVALIDATED", "This agreement was invalidated by a newer brief snapshot.", 409);
        if (
          (input.party === "CLIENT" && agreement.clientUserId !== input.actorId) ||
          (input.party === "DEVELOPER" && agreement.developerUserId !== input.actorId)
        )
          throw new AppError("FORBIDDEN", "You are not the authorized party for this approval.", 403);
        const latest = agreement.decisions.find((decision) => decision.party === input.party);
        if (latest?.decision === "APPROVED" && input.decision === "APPROVED") return agreement;
        const decision = await transaction.agreementDecisionRecord.create({
          data: {
            agreementId: agreement.id,
            party: input.party,
            decision: input.decision,
            snapshotVersion: input.snapshotVersion,
            reason: input.reason ?? null,
            actorId: input.actorId,
          },
        });
        const latestClient = input.party === "CLIENT" ? input.decision : latestDecision(agreement.decisions, "CLIENT");
        const latestDeveloper =
          input.party === "DEVELOPER" ? input.decision : latestDecision(agreement.decisions, "DEVELOPER");
        const status =
          input.decision === "REJECTED"
            ? "REJECTED"
            : latestClient === "APPROVED" && latestDeveloper === "APPROVED"
              ? "APPROVED"
              : "PARTIALLY_APPROVED";
        const updated = await transaction.projectAgreement.update({
          where: { id: agreement.id },
          data: { status },
          include: { decisions: { orderBy: { createdAt: "asc" } } },
        });
        await transaction.auditEvent.create({
          data: {
            projectId: input.projectId,
            actorId: input.actorId,
            action: `AGREEMENT_${input.party}_${input.decision}`,
            metadata: {
              agreementId: agreement.id,
              snapshotId: input.snapshotId,
              snapshotVersion: input.snapshotVersion,
              decisionId: decision.id,
            },
          },
        });
        return updated;
      },
      { isolationLevel: "Serializable" },
    );
  } catch (error) {
    if (isSerializationConflict(error))
      throw new AppError(
        "PROJECT_UPDATE_CONFLICT",
        "The project changed at the same time. Refresh and retry your decision.",
        409,
      );
    throw error;
  }
}

export async function currentAgreement(prisma: PrismaClient, projectId: string) {
  return prisma.projectAgreement.findFirst({
    where: { projectId },
    orderBy: { createdAt: "desc" },
    include: { snapshot: true, decisions: { orderBy: { createdAt: "asc" } } },
  });
}

export function pdfExport(
  snapshot: {
    version: number;
    content: unknown;
    contentHash: string;
    agreement?: {
      status: string;
      decisions?: Array<{ party: string; decision: string; createdAt: Date | string; reason?: string | null }>;
    } | null;
  },
  fallbackProjectName = "CLARIVO Project",
): Uint8Array {
  const content = asRecord(snapshot.content);
  const decisions = snapshot.agreement?.decisions ?? [];
  const devDecision = [...decisions].reverse().find((d) => d.party === "DEVELOPER");
  const clientDecision = [...decisions].reverse().find((d) => d.party === "CLIENT");
  const isApproved = snapshot.agreement?.status === "APPROVED";
  const rawReqs = Array.isArray(content.requirements) ? content.requirements : [];

  return buildProjectBriefPdf({
    documentStage: isApproved ? "FINAL_APPROVED" : "SHARED_REVIEW",
    projectName: typeof content.projectName === "string" ? content.projectName : fallbackProjectName,
    summary: typeof content.summary === "string" ? content.summary : null,
    objective: typeof content.objective === "string" ? content.objective : null,
    targetUsers: arrayValue(content.targetUsers),
    requirements: rawReqs
      .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === "object"))
      .map((r) => ({
        description: typeof r.description === "string" ? r.description : "",
        ...(typeof r.classification === "string" ? { classification: r.classification } : {}),
        ...(typeof r.approvalStatus === "string" ? { approvalStatus: r.approvalStatus } : {}),
        ...(typeof r.version === "number" ? { version: r.version } : {}),
      }))
      .filter((r) => r.description.length > 0),
    includedScope: arrayValue(content.scopeBoundaries),
    excludedScope: arrayValue(content.exclusions),
    futureScope: arrayValue(content.futureScope),
    deliverables: arrayValue(content.deliverables),
    budget: typeof content.budget === "string" ? content.budget : null,
    timeline: typeof content.timeline === "string" ? content.timeline : null,
    constraints: arrayValue(content.constraints),
    clientResponsibilities: arrayValue(content.clientResponsibilities),
    developerResponsibilities: arrayValue(content.developerResponsibilities),
    acceptanceCriteria: arrayValue(content.acceptanceCriteria),
    snapshotVersion: snapshot.version,
    verificationHash: snapshot.contentHash,
    agreementStatus: snapshot.agreement?.status ?? "PENDING",
    developerApprovalStatus: devDecision?.decision ?? "PENDING",
    clientApprovalStatus: clientDecision?.decision ?? "PENDING",
    decisions,
  });
}

export function markdownExport(snapshot: { version: number; content: unknown; contentHash: string }): string {
  const content = asRecord(snapshot.content);
  const lines = [
    `# CLARIVO Project Brief`,
    ``,
    `Snapshot version: ${snapshot.version}`,
    `Content hash: ${snapshot.contentHash}`,
    ``,
  ];
  addSection(lines, "Objective", content.objective);
  addListSection(lines, "Deliverables", content.deliverables);
  addListSection(lines, "Scope boundaries", content.scopeBoundaries);
  addListSection(lines, "Acceptance criteria", content.acceptanceCriteria);
  addListSection(lines, "Client responsibilities", content.clientResponsibilities);
  addListSection(lines, "Developer responsibilities", content.developerResponsibilities);
  addListSection(lines, "Unresolved non-blocking items", content.unresolvedNonBlockingItems);
  return `${lines.join("\n")}\n`;
}

function addSection(lines: string[], title: string, value: unknown) {
  if (typeof value === "string" && value.trim()) lines.push(`## ${title}`, "", value, "");
}

function addListSection(lines: string[], title: string, value: unknown) {
  if (!Array.isArray(value) || value.length === 0) return;
  lines.push(
    `## ${title}`,
    "",
    ...value.filter((item): item is string => typeof item === "string").map((item) => `- ${item}`),
    "",
  );
}

function arrayValue(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  if (value && typeof value === "object")
    return `{${Object.keys(value as Record<string, unknown>)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stableStringify((value as Record<string, unknown>)[key])}`)
      .join(",")}}`;
  return JSON.stringify(value);
}

function latestDecision(
  decisions: Array<{ party: "CLIENT" | "DEVELOPER"; decision: "APPROVED" | "REJECTED" }>,
  party: "CLIENT" | "DEVELOPER",
) {
  return decisions.find((decision) => decision.party === party)?.decision;
}

function isUniqueConstraint(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}

function isSerializationConflict(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2034";
}
