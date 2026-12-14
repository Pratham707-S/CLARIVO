import { Router } from "express";
import type { PrismaClient, Prisma } from "@prisma/client";
import { z } from "zod";
import { analyzeGuestRequest, runProjectAnalysis } from "../../application/analysis.js";
import { ensureCanonicalBriefDraft } from "../../application/brief.js";
import { reconcileProjectClarifications } from "../../application/clarification-reconciliation.js";
import {
  GuestAnalysisRequestSchema,
  GuestAnalysisResponseSchema,
  ProjectIntelligenceViewSchema,
  RequirementIntelligenceSchema,
} from "@clarivo/contracts";
import { projectMembership, requireRole } from "../../application/projects.js";
import { type AIProvider } from "../../integrations/ai/provider.js";
import { requireAuth, requireCsrf } from "../auth.js";
import { AppError } from "../errors.js";
import { parseBody } from "../validation.js";
import { enterGuestAnalysis } from "../guest-rate-limit.js";

const briefUpdateSchema = z.object({
  content: z.record(z.string(), z.unknown()),
  version: z.number().int().positive(),
});

export function analysisRouter(dependencies: { prisma: PrismaClient; provider: AIProvider; model: string }): Router {
  const router = Router();
  router.post("/api/v1/guest/analysis", async (request, response, next) => {
    let leave: (() => void) | undefined;
    try {
      const body = parseBody(GuestAnalysisRequestSchema, request.body);
      leave = enterGuestAnalysis(request.ip ?? "unknown");
      const result = GuestAnalysisResponseSchema.parse(await analyzeGuestRequest(dependencies, body.request));
      response.json(result);
    } catch (error) {
      next(error);
    } finally {
      leave?.();
    }
  });
  router.use("/api/v1/projects", requireAuth());

  router.post("/api/v1/projects/:projectId/analysis", requireCsrf, async (request, response, next) => {
    try {
      const projectId = readParam(request.params.projectId);
      const membership = await projectMembership(dependencies.prisma, projectId, request.user!.id);
      requireRole(membership.role, ["OWNER", "COLLABORATOR"]);
      const key = request.header("idempotency-key");
      if (!key) throw new AppError("IDEMPOTENCY_KEY_REQUIRED", "An Idempotency-Key header is required.", 400);
      const result = await runProjectAnalysis(dependencies, { projectId, idempotencyKey: key });
      response.status(201).json(result);
    } catch (error) {
      next(error);
    }
  });

  router.get("/api/v1/projects/:projectId/intelligence", async (request, response, next) => {
    try {
      const projectId = readParam(request.params.projectId);
      const membership = await projectMembership(dependencies.prisma, projectId, request.user!.id);
      requireRole(membership.role, ["OWNER", "COLLABORATOR", "CLIENT"]);
      const latest = await dependencies.prisma.analysisRun.findFirst({
        where: { projectId, status: "SUCCEEDED" },
        orderBy: { completedAt: "desc" },
        select: { id: true, requestHash: true, completedAt: true, createdAt: true, intelligence: true },
      });
      if (!latest)
        throw new AppError("INTELLIGENCE_NOT_AVAILABLE", "Run project analysis before requesting intelligence.", 404);
      const [sourceMessageCount, openConflicts, proposedDependencies] = await Promise.all([
        dependencies.prisma.sourceMessage.count({ where: { projectId } }),
        dependencies.prisma.requirementConflict.count({ where: { projectId, status: "OPEN" } }),
        dependencies.prisma.requirementDependency.count({ where: { projectId, status: "PROPOSED" } }),
      ]);
      response.json(
        ProjectIntelligenceViewSchema.parse({
          analysisRunId: latest.id,
          requestHash: latest.requestHash,
          sourceMessageCount,
          generatedAt: latest.completedAt ?? latest.createdAt,
          result: RequirementIntelligenceSchema.parse(latest.intelligence ?? {}),
          openConflicts,
          proposedDependencies,
        }),
      );
    } catch (error) {
      next(error);
    }
  });

  router.get("/api/v1/projects/:projectId/analysis/:analysisId", async (request, response, next) => {
    try {
      const projectId = readParam(request.params.projectId);
      const membership = await projectMembership(dependencies.prisma, projectId, request.user!.id);
      requireRole(membership.role, ["OWNER", "COLLABORATOR"]);
      const analysis = await dependencies.prisma.analysisRun.findFirst({
        where: { id: readParam(request.params.analysisId), projectId },
        include: { requirements: { include: { evidence: true } }, clarifications: true, briefDrafts: true },
      });
      if (!analysis) throw new AppError("ANALYSIS_NOT_FOUND", "The requested analysis could not be found.", 404);
      response.json({ analysis });
    } catch (error) {
      next(error);
    }
  });

  router.get("/api/v1/projects/:projectId/requirements", async (request, response, next) => {
    try {
      const projectId = readParam(request.params.projectId);
      const membership = await projectMembership(dependencies.prisma, projectId, request.user!.id);
      requireRole(membership.role, ["OWNER", "COLLABORATOR"]);
      const requirements = await dependencies.prisma.requirement.findMany({
        where: { projectId },
        orderBy: { createdAt: "asc" },
        include: { evidence: true },
      });
      response.json({ requirements: requirements.map(toRequirementView) });
    } catch (error) {
      next(error);
    }
  });

  router.get("/api/v1/projects/:projectId/requirements/:requirementId/evidence", async (request, response, next) => {
    try {
      const projectId = readParam(request.params.projectId);
      const membership = await projectMembership(dependencies.prisma, projectId, request.user!.id);
      requireRole(membership.role, ["OWNER", "COLLABORATOR"]);
      const requirement = await dependencies.prisma.requirement.findFirst({
        where: { id: readParam(request.params.requirementId), projectId },
        include: { evidence: true },
      });
      if (!requirement)
        throw new AppError("REQUIREMENT_NOT_FOUND", "The requested requirement could not be found.", 404);
      response.json({
        requirementId: requirement.id,
        evidence: requirement.evidence.filter((item) => item.version === requirement.version),
      });
    } catch (error) {
      next(error);
    }
  });

  router.get("/api/v1/projects/:projectId/clarifications", async (request, response, next) => {
    try {
      const projectId = readParam(request.params.projectId);
      const membership = await projectMembership(dependencies.prisma, projectId, request.user!.id);
      requireRole(membership.role, ["OWNER", "COLLABORATOR"]);
      await reconcileProjectClarifications(dependencies.prisma, { projectId, actorId: request.user!.id });
      const clarifications = await dependencies.prisma.clarification.findMany({
        where: { projectId },
        orderBy: [{ priority: "asc" }, { createdAt: "asc" }],
      });
      const [unresolvedRequirementCount, pendingApprovalCount, openConflictCount] = await Promise.all([
        dependencies.prisma.requirement.count({
          where: {
            projectId,
            OR: [{ classification: { in: ["UNCLEAR", "MISSING"] } }, { clarificationStatus: "OPEN" }],
          },
        }),
        dependencies.prisma.requirement.count({
          where: {
            projectId,
            classification: { not: "SUGGESTED" },
            approvalStatus: { notIn: ["APPROVED", "REJECTED"] },
          },
        }),
        dependencies.prisma.requirementConflict.count({ where: { projectId, status: "OPEN" } }),
      ]);
      response.json({
        clarifications,
        counts: {
          openBusinessQuestions: clarifications.filter((item) => item.status === "OPEN").length,
          unresolvedRequirements: unresolvedRequirementCount,
          pendingApprovals: pendingApprovalCount,
          openConflicts: openConflictCount,
        },
      });
    } catch (error) {
      next(error);
    }
  });

  router.get("/api/v1/projects/:projectId/brief", async (request, response, next) => {
    try {
      const projectId = readParam(request.params.projectId);
      const membership = await projectMembership(dependencies.prisma, projectId, request.user!.id);
      requireRole(membership.role, ["OWNER", "COLLABORATOR"]);
      const brief = await ensureCanonicalBriefDraft(dependencies.prisma, projectId);
      if (!brief) throw new AppError("BRIEF_NOT_FOUND", "A project brief has not been generated yet.", 404);
      response.json({ brief });
    } catch (error) {
      next(error);
    }
  });

  router.put("/api/v1/projects/:projectId/brief", requireCsrf, async (request, response, next) => {
    try {
      const projectId = readParam(request.params.projectId);
      const membership = await projectMembership(dependencies.prisma, projectId, request.user!.id);
      requireRole(membership.role, ["OWNER", "COLLABORATOR"]);
      const body = parseBody(briefUpdateSchema, request.body);
      const updated = await dependencies.prisma.briefDraft.updateMany({
        where: { projectId, version: body.version },
        data: { content: body.content as Prisma.InputJsonValue, manuallyEdited: true, version: { increment: 1 } },
      });
      if (updated.count !== 1)
        throw new AppError("BRIEF_VERSION_CONFLICT", "The brief changed before your edit was saved.", 409);
      const brief = await dependencies.prisma.briefDraft.findUniqueOrThrow({ where: { projectId } });
      response.json({ brief });
    } catch (error) {
      next(error);
    }
  });

  return router;
}

type RequirementWithEvidence = Prisma.RequirementGetPayload<{ include: { evidence: true } }>;

function toRequirementView(requirement: RequirementWithEvidence) {
  return {
    id: requirement.id,
    projectId: requirement.projectId,
    description: requirement.description,
    category: requirement.category,
    classification: requirement.classification,
    approvalStatus: requirement.approvalStatus,
    validationStatus: requirement.validationStatus,
    clarificationStatus: requirement.clarificationStatus,
    version: requirement.version,
    createdAt: requirement.createdAt,
    evidence: requirement.evidence.filter((item) => item.version === requirement.version),
    dependencyCandidates: requirement.dependencyCandidates ?? [],
    contradictionCandidates: requirement.contradictionCandidates ?? [],
  };
}

function readParam(value: string | string[] | undefined): string {
  if (!value || Array.isArray(value))
    throw new AppError("INVALID_PARAMETER", "The requested identifier is invalid.", 400);
  return value;
}
