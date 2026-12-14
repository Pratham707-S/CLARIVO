import { Router, type NextFunction, type Request, type Response } from "express";
import type { PrismaClient } from "@prisma/client";
import { SnapshotApprovalSchema, SnapshotGenerateSchema } from "@clarivo/contracts";
import {
  currentAgreement,
  generateBriefSnapshot,
  getSnapshot,
  listSnapshots,
  markdownExport,
  pdfExport,
  recordAgreementDecision,
} from "../../application/agreement.js";
import { evaluateReadiness, latestReadiness } from "../../application/readiness.js";
import { executeIdempotent } from "../../application/idempotency.js";
import { projectMembership, requireRole } from "../../application/projects.js";
import { requireAuth, requireCsrf } from "../auth.js";
import { AppError } from "../errors.js";
import { parseBody } from "../validation.js";

export function agreementRouter(dependencies: { prisma: PrismaClient }): Router {
  const router = Router();
  router.use("/api/v1/projects", requireAuth());

  router.get("/api/v1/projects/:projectId/readiness", async (request, response, next) => {
    try {
      const projectId = param(request.params.projectId);
      await projectMembership(dependencies.prisma, projectId, request.user!.id);
      response.json({
        readiness: await evaluateReadiness(dependencies.prisma, { projectId, actorId: request.user!.id }),
      });
    } catch (error) {
      next(error);
    }
  });

  router.get("/api/v1/projects/:projectId/readiness/blockers", async (request, response, next) => {
    try {
      const projectId = param(request.params.projectId);
      await projectMembership(dependencies.prisma, projectId, request.user!.id);
      const readiness = await latestReadiness(dependencies.prisma, projectId);
      if (!readiness) return response.json({ readiness: null, blockers: [], recommendedActions: [] });
      const checks = Array.isArray(readiness.checks) ? readiness.checks : [];
      response.json({
        readinessId: readiness.id,
        status: readiness.status,
        blockers: checks.filter(
          (check) =>
            typeof check === "object" &&
            check !== null &&
            "blocking" in check &&
            check.blocking &&
            "passed" in check &&
            !check.passed,
        ),
        recommendedActions: readiness.recommendedActions,
      });
    } catch (error) {
      next(error);
    }
  });

  router.post("/api/v1/projects/:projectId/brief-snapshots", requireCsrf, async (request, response, next) => {
    try {
      const projectId = param(request.params.projectId);
      const membership = await projectMembership(dependencies.prisma, projectId, request.user!.id);
      requireRole(membership.role, ["OWNER", "COLLABORATOR"]);
      const key = requiredKey(request.header("idempotency-key"));
      parseBody(SnapshotGenerateSchema, request.body);
      const snapshot = await executeIdempotent(
        dependencies.prisma,
        `brief-snapshot:create:${projectId}`,
        key,
        async () => generateBriefSnapshot(dependencies.prisma, { projectId, actorId: request.user!.id }),
      );
      response.status(201).json({ snapshot });
    } catch (error) {
      next(error);
    }
  });

  router.get("/api/v1/projects/:projectId/brief-snapshots", async (request, response, next) => {
    try {
      const projectId = param(request.params.projectId);
      await projectMembership(dependencies.prisma, projectId, request.user!.id);
      response.json({ snapshots: await listSnapshots(dependencies.prisma, projectId) });
    } catch (error) {
      next(error);
    }
  });

  router.get("/api/v1/projects/:projectId/brief-snapshots/:snapshotId", async (request, response, next) => {
    try {
      const projectId = param(request.params.projectId);
      await projectMembership(dependencies.prisma, projectId, request.user!.id);
      response.json({ snapshot: await getSnapshot(dependencies.prisma, projectId, param(request.params.snapshotId)) });
    } catch (error) {
      next(error);
    }
  });

  router.post(
    "/api/v1/projects/:projectId/brief-snapshots/:snapshotId/approval/client",
    requireCsrf,
    (request, response, next) => submitApproval(dependencies.prisma, request, response, next, "CLIENT"),
  );
  router.post(
    "/api/v1/projects/:projectId/brief-snapshots/:snapshotId/approval/developer",
    requireCsrf,
    (request, response, next) => submitApproval(dependencies.prisma, request, response, next, "DEVELOPER"),
  );

  router.get("/api/v1/projects/:projectId/agreement", async (request, response, next) => {
    try {
      const projectId = param(request.params.projectId);
      await projectMembership(dependencies.prisma, projectId, request.user!.id);
      response.json({ agreement: await currentAgreement(dependencies.prisma, projectId) });
    } catch (error) {
      next(error);
    }
  });

  router.get("/api/v1/projects/:projectId/brief-snapshots/:snapshotId/export", async (request, response, next) => {
    try {
      const projectId = param(request.params.projectId);
      await projectMembership(dependencies.prisma, projectId, request.user!.id);
      const snapshot = await getSnapshot(dependencies.prisma, projectId, param(request.params.snapshotId));
      const format =
        request.query.format === "pdf"
          ? "pdf"
          : request.query.format === "json"
            ? "json"
            : request.query.format === "markdown" || !request.query.format
              ? "markdown"
              : undefined;
      if (!format) throw new AppError("INVALID_EXPORT_FORMAT", "Use pdf, markdown, or json for snapshot export.", 400);
      if (format === "json") return response.json({ snapshot });
      if (format === "pdf") {
        const project = await dependencies.prisma.project.findUnique({
          where: { id: projectId },
          select: { name: true },
        });
        const pdfBytes = pdfExport(snapshot, project?.name ?? "CLARIVO Project");
        const slug = (project?.name ?? "clarivo-project").toLowerCase().replace(/[^a-z0-9]+/g, "-");
        response.setHeader("Content-Type", "application/pdf");
        response.setHeader(
          "Content-Disposition",
          `attachment; filename="${slug}-brief-v${snapshot.version}.pdf"`,
        );
        return response.send(Buffer.from(pdfBytes));
      }
      response.type("text/markdown").send(markdownExport(snapshot));
    } catch (error) {
      next(error);
    }
  });

  return router;
}

async function submitApproval(
  prisma: PrismaClient,
  request: Request,
  response: Response,
  next: NextFunction,
  party: "CLIENT" | "DEVELOPER",
) {
  try {
    const projectId = param(request.params.projectId);
    const snapshotId = param(request.params.snapshotId);
    const membership = await projectMembership(prisma, projectId, request.user!.id);
    if (party === "CLIENT") {
      if (membership.role !== "CLIENT")
        throw new AppError("FORBIDDEN", "Only the authorized client can approve this snapshot.", 403);
    } else requireRole(membership.role, ["OWNER", "COLLABORATOR"]);
    const key = requiredKey(request.header("idempotency-key"));
    const body = parseBody(SnapshotApprovalSchema, request.body);
    const result = await executeIdempotent(prisma, `agreement:${party.toLowerCase()}:${snapshotId}`, key, async () =>
      recordAgreementDecision(prisma, {
        projectId,
        snapshotId,
        snapshotVersion: body.snapshotVersion,
        party,
        actorId: request.user!.id,
        decision: body.decision,
        ...(body.reason ? { reason: body.reason } : {}),
      }),
    );
    response.json({ agreement: result });
  } catch (error) {
    next(error);
  }
}

function param(value: string | string[] | undefined): string {
  if (!value || Array.isArray(value))
    throw new AppError("INVALID_PARAMETER", "The requested identifier is invalid.", 400);
  return value;
}

function requiredKey(value: string | undefined): string {
  if (!value) throw new AppError("IDEMPOTENCY_KEY_REQUIRED", "An Idempotency-Key header is required.", 400);
  return value;
}
