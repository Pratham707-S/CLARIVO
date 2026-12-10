import type { PrismaClient } from "@prisma/client";
import { AppError } from "../http/errors.js";
import { projectMembership } from "./projects.js";

function publicName(user: { name: string | null; email: string }) {
  return user.name?.trim() || user.email.split("@")[0] || "Developer";
}

export async function createClientProject(prisma: PrismaClient, clientId: string, name: string) {
  const client = await prisma.user.findUnique({ where: { id: clientId }, select: { id: true, role: true } });
  if (!client || client.role !== "CLIENT")
    throw new AppError("CLIENT_ROLE_REQUIRED", "Only a Client account can create a private project.", 403);
  const project = await prisma.project.create({
    data: {
      name,
      origin: "CLIENT",
      clientOwnerId: clientId,
      members: { create: [{ userId: clientId, role: "CLIENT" }] },
    },
  });
  await prisma.auditEvent.create({
    data: {
      projectId: project.id,
      actorId: clientId,
      action: "CLIENT_PROJECT_CREATED",
      metadata: { origin: "CLIENT" },
    },
  });
  return { project: { id: project.id, name: project.name, role: "CLIENT" as const } };
}

export async function searchDevelopers(prisma: PrismaClient, query: string) {
  const normalized = query.trim();
  if (normalized.length < 2)
    throw new AppError("SEARCH_QUERY_TOO_SHORT", "Enter at least two characters to search.", 400);
  const users = await prisma.user.findMany({
    where: {
      role: "DEVELOPER",
      workspaceDiscoverable: true,
      OR: [
        { name: { contains: normalized, mode: "insensitive" } },
        { workspaceName: { contains: normalized, mode: "insensitive" } },
        { workspaceHandle: { contains: normalized.toLowerCase(), mode: "insensitive" } },
      ],
      memberships: { some: { role: { in: ["OWNER", "COLLABORATOR"] } } },
    },
    select: { id: true, name: true, email: true, workspaceName: true, workspaceHandle: true },
    take: 20,
  });
  return users.map((user) => ({
    id: user.id,
    displayName: publicName(user),
    workspaceName: user.workspaceName ?? publicName(user),
    handle: user.workspaceHandle,
  }));
}

export async function createProjectConnectionRequest(
  prisma: PrismaClient,
  input: { projectId: string; clientId: string; developerId: string; consent: boolean },
) {
  if (!input.consent)
    throw new AppError(
      "PROJECT_SHARING_CONSENT_REQUIRED",
      "Confirm what will be shared before sending the request.",
      400,
    );
  const project = await prisma.project.findUnique({
    where: { id: input.projectId },
    select: { id: true, name: true, origin: true, clientOwnerId: true },
  });
  if (!project || project.origin !== "CLIENT" || project.clientOwnerId !== input.clientId)
    throw new AppError("PROJECT_SHARE_FORBIDDEN", "You can only share a private project that you own.", 403);
  const developer = await prisma.user.findUnique({
    where: { id: input.developerId },
    select: { id: true, role: true, workspaceDiscoverable: true },
  });
  if (!developer || developer.role !== "DEVELOPER" || !developer.workspaceDiscoverable)
    throw new AppError("DEVELOPER_NOT_AVAILABLE", "That developer workspace is not available.", 404);
  const existing = await prisma.projectConnectionRequest.findUnique({
    where: { projectId_developerId: { projectId: input.projectId, developerId: input.developerId } },
  });
  if (existing?.status === "PENDING" || existing?.status === "ACCEPTED")
    throw new AppError(
      "CONNECTION_REQUEST_EXISTS",
      "This project already has an active request for that developer.",
      409,
    );
  return prisma.projectConnectionRequest.upsert({
    where: { projectId_developerId: { projectId: input.projectId, developerId: input.developerId } },
    update: { clientId: input.clientId, status: "PENDING", consentedAt: new Date(), resolvedAt: null },
    create: {
      projectId: input.projectId,
      clientId: input.clientId,
      developerId: input.developerId,
      consentedAt: new Date(),
    },
    select: { id: true, projectId: true, developerId: true, clientId: true, status: true, createdAt: true },
  });
}

export async function listClientConnectionRequests(prisma: PrismaClient, clientId: string) {
  return prisma.projectConnectionRequest.findMany({
    where: { clientId },
    orderBy: { createdAt: "desc" },
    include: {
      project: { select: { id: true, name: true } },
      developer: { select: { id: true, name: true, workspaceName: true, workspaceHandle: true } },
    },
  });
}

export async function listDeveloperConnectionRequests(prisma: PrismaClient, developerId: string) {
  return prisma.projectConnectionRequest.findMany({
    where: { developerId },
    orderBy: { createdAt: "desc" },
    include: {
      project: { select: { id: true, name: true, origin: true } },
      client: { select: { id: true, name: true } },
    },
  });
}

export async function decideProjectConnectionRequest(
  prisma: PrismaClient,
  requestId: string,
  developerId: string,
  decision: "ACCEPTED" | "DECLINED",
) {
  return prisma.$transaction(async (tx) => {
    const request = await tx.projectConnectionRequest.findUnique({
      where: { id: requestId },
      include: { project: true },
    });
    if (!request || request.developerId !== developerId)
      throw new AppError("CONNECTION_REQUEST_NOT_FOUND", "The project request was not found.", 404);
    if (request.status !== "PENDING")
      throw new AppError("CONNECTION_REQUEST_RESOLVED", "This project request has already been resolved.", 409);
    if (decision === "DECLINED") {
      return tx.projectConnectionRequest.update({
        where: { id: requestId },
        data: { status: "DECLINED", resolvedAt: new Date() },
      });
    }
    const membership = await tx.projectMember.findUnique({
      where: { projectId_userId: { projectId: request.projectId, userId: developerId } },
    });
    if (membership && !["OWNER", "COLLABORATOR"].includes(membership.role))
      throw new AppError("FORBIDDEN", "You are not authorized to accept this request.", 403);
    if (!membership)
      await tx.projectMember.create({
        data: { projectId: request.projectId, userId: developerId, role: "COLLABORATOR" },
      });
    const resolved = await tx.projectConnectionRequest.update({
      where: { id: requestId },
      data: { status: "ACCEPTED", resolvedAt: new Date() },
    });
    await tx.auditEvent.create({
      data: {
        projectId: request.projectId,
        actorId: developerId,
        action: "PROJECT_CONNECTION_ACCEPTED",
        metadata: { requestId },
      },
    });
    return resolved;
  });
}

export async function listDirectMessages(prisma: PrismaClient, projectId: string, userId: string) {
  const membership = await projectMembership(prisma, projectId, userId);
  if (!["OWNER", "COLLABORATOR", "CLIENT"].includes(membership.role))
    throw new AppError("FORBIDDEN", "You are not authorized to view this project discussion.", 403);
  return prisma.directProjectMessage.findMany({
    where: { projectId },
    orderBy: { createdAt: "asc" },
    take: 100,
    include: { sender: { select: { id: true, name: true, role: true } } },
  });
}

export async function sendDirectMessage(
  prisma: PrismaClient,
  input: { projectId: string; senderId: string; content: string; idempotencyKey: string },
) {
  const membership = await projectMembership(prisma, input.projectId, input.senderId);
  if (!["OWNER", "COLLABORATOR", "CLIENT"].includes(membership.role))
    throw new AppError("FORBIDDEN", "You are not authorized to send messages in this project.", 403);
  return prisma.directProjectMessage.upsert({
    where: {
      projectId_senderId_idempotencyKey: {
        projectId: input.projectId,
        senderId: input.senderId,
        idempotencyKey: input.idempotencyKey,
      },
    },
    update: {},
    create: {
      projectId: input.projectId,
      senderId: input.senderId,
      content: input.content,
      idempotencyKey: input.idempotencyKey,
    },
    include: { sender: { select: { id: true, name: true, role: true } } },
  });
}
