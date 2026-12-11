import type { PrismaClient } from "@prisma/client";
import { AppError } from "../http/errors.js";
import { projectMembership } from "./projects.js";
import { createHash } from "node:crypto";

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

export async function listClientDeveloperConnections(prisma: PrismaClient, clientId: string) {
  const [relationships, acceptedProjects] = await Promise.all([
    prisma.developerClientConnection.findMany({
      where: { clientId },
      orderBy: { updatedAt: "desc" },
      select: {
        id: true,
        createdAt: true,
        status: true,
        developer: { select: { id: true, name: true, workspaceName: true, workspaceHandle: true } },
      },
    }),
    prisma.projectConnectionRequest.findMany({
      where: { clientId, status: "ACCEPTED" },
      orderBy: { updatedAt: "desc" },
      select: {
        id: true,
        createdAt: true,
        developer: { select: { id: true, name: true, workspaceName: true, workspaceHandle: true } },
      },
    }),
  ]);
  const relationshipByDeveloper = new Map(relationships.map((connection) => [connection.developer.id, connection]));
  const connected = relationships.filter((connection) => connection.status === "ACTIVE");
  for (const connection of acceptedProjects) {
    if (!relationshipByDeveloper.has(connection.developer.id))
      connected.push(connection as (typeof relationships)[number]);
  }
  return connected;
}

export async function listDeveloperClientConnections(prisma: PrismaClient, developerId: string) {
  const [relationships, acceptedProjects] = await Promise.all([
    prisma.developerClientConnection.findMany({
      where: { developerId },
      orderBy: { updatedAt: "desc" },
      select: { id: true, createdAt: true, status: true, client: { select: { id: true, name: true } } },
    }),
    prisma.projectConnectionRequest.findMany({
      where: { developerId, status: "ACCEPTED" },
      orderBy: { updatedAt: "desc" },
      select: { id: true, createdAt: true, client: { select: { id: true, name: true } } },
    }),
  ]);
  const relationshipByClient = new Map(relationships.map((connection) => [connection.client.id, connection]));
  const connected = relationships.filter((connection) => connection.status === "ACTIVE");
  for (const connection of acceptedProjects) {
    if (!relationshipByClient.has(connection.client.id)) connected.push(connection as (typeof relationships)[number]);
  }
  return connected;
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
  const existingRelationship = await prisma.developerClientConnection.findUnique({
    where: { developerId_clientId: { developerId: input.developerId, clientId: input.clientId } },
    select: { status: true },
  });
  if (
    !developer ||
    developer.role !== "DEVELOPER" ||
    (!developer.workspaceDiscoverable && existingRelationship?.status !== "ACTIVE")
  )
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

export async function cancelProjectConnectionRequest(prisma: PrismaClient, requestId: string, clientId: string) {
  const changed = await prisma.projectConnectionRequest.updateMany({
    where: { id: requestId, clientId, status: "PENDING" },
    data: { status: "CANCELED", resolvedAt: new Date() },
  });
  if (changed.count !== 1)
    throw new AppError("CONNECTION_REQUEST_NOT_CANCELABLE", "This request is no longer pending or is not yours.", 409);
  return prisma.projectConnectionRequest.findUniqueOrThrow({
    where: { id: requestId },
    select: { id: true, projectId: true, developerId: true, clientId: true, status: true, resolvedAt: true },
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
    if (
      request.project.origin !== "CLIENT" ||
      request.project.clientOwnerId !== request.clientId ||
      !(await tx.user.findFirst({ where: { id: request.clientId, role: "CLIENT" }, select: { id: true } })) ||
      !(await tx.user.findFirst({ where: { id: developerId, role: "DEVELOPER" }, select: { id: true } }))
    )
      throw new AppError("CONNECTION_INVALID", "The project connection is no longer valid.", 409);
    const claimed = await tx.projectConnectionRequest.updateMany({
      where: { id: requestId, developerId, status: "PENDING" },
      data: { status: decision, resolvedAt: new Date() },
    });
    if (claimed.count !== 1)
      throw new AppError("CONNECTION_REQUEST_RESOLVED", "This project request has already been resolved.", 409);
    if (decision === "DECLINED") {
      return tx.projectConnectionRequest.findUniqueOrThrow({ where: { id: requestId } });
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
    const relationshipTokenHash = createHash("sha256")
      .update(`relationship:${developerId}:${request.clientId}`)
      .digest("hex");
    await tx.developerClientConnection.upsert({
      where: { developerId_clientId: { developerId, clientId: request.clientId } },
      update: { status: "ACTIVE", lastUsedAt: new Date() },
      create: {
        developerId,
        clientId: request.clientId,
        tokenHash: relationshipTokenHash,
        status: "ACTIVE",
        lastUsedAt: new Date(),
      },
    });
    const resolved = await tx.projectConnectionRequest.findUniqueOrThrow({ where: { id: requestId } });
    await tx.auditEvent.create({
      data: {
        projectId: request.projectId,
        actorId: developerId,
        action: "PROJECT_CONNECTION_ACCEPTED",
        metadata: { requestId, clientId: request.clientId, developerId },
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
