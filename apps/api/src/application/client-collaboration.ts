import type { PrismaClient } from "@prisma/client";
import { AppError } from "../http/errors.js";
import { projectMembership } from "./projects.js";
import { createHash } from "node:crypto";

type ClientLookupAttempt = { count: number; resetAt: number };
const clientLookupAttempts = new Map<string, ClientLookupAttempt>();
const CLIENT_LOOKUP_WINDOW_MS = 15 * 60 * 1000;
const CLIENT_LOOKUP_MAX = 20;

function publicName(user: { name: string | null }) {
  return user.name?.trim() || "Developer";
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

export async function searchDevelopers(
  prisma: PrismaClient,
  query = "",
  page = 1,
  pageSize = 20,
  viewerEmail?: string,
  excludedUserIds: string[] = [],
) {
  const normalized = query.trim();
  const filters = normalized
    ? [
        { name: { contains: normalized, mode: "insensitive" as const } },
        { workspaceName: { contains: normalized, mode: "insensitive" as const } },
        { workspaceHandle: { contains: normalized, mode: "insensitive" as const } },
      ]
    : undefined;
  const demoMatch = viewerEmail?.match(/^judge-client-([a-f0-9]+)@demo\.clarivo\.invalid$/i);
  const scopeFilter = demoMatch
    ? { email: `judge-dev-${demoMatch[1]}@demo.clarivo.invalid` }
    : viewerEmail?.endsWith("@demo.clarivo.invalid")
      ? { email: { endsWith: "@demo.clarivo.invalid" } }
      : { NOT: { email: { endsWith: "@demo.clarivo.invalid" } } };
  const where = {
    role: "DEVELOPER" as const,
    workspaceDiscoverable: true,
    ...(excludedUserIds.length ? { id: { notIn: excludedUserIds } } : {}),
    ...scopeFilter,
    ...(filters ? { OR: filters } : {}),
  };
  const [users, total] = await Promise.all([
    prisma.user.findMany({
      where,
      orderBy: [{ workspaceName: "asc" }, { name: "asc" }, { id: "asc" }],
      select: { id: true, name: true, workspaceName: true, workspaceHandle: true },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.user.count({ where }),
  ]);
  return {
    developers: users.map((user) => ({
      id: user.id,
      displayName: publicName(user),
      workspaceName: user.workspaceName ?? publicName(user),
      handle: user.workspaceHandle,
    })),
    page,
    pageSize,
    total,
    hasMore: page * pageSize < total,
  };
}

export async function createDeveloperProjectRequest(
  prisma: PrismaClient,
  input: { projectId: string; developerId: string; clientId: string },
) {
  return prisma.$transaction(async (tx) => {
    const project = await tx.project.findUnique({ where: { id: input.projectId }, select: { id: true, origin: true } });
    if (!project || project.origin !== "DEVELOPER")
      throw new AppError("PROJECT_SHARE_FORBIDDEN", "Choose a project in your Developer workspace.", 404);
    const owner = await tx.projectMember.findUnique({
      where: { projectId_userId: { projectId: project.id, userId: input.developerId } },
    });
    if (!owner || owner.role !== "OWNER")
      throw new AppError("PROJECT_SHARE_FORBIDDEN", "Only the project owner can request Client access.", 403);
    const client = await tx.user.findFirst({
      where: { id: input.clientId, role: "CLIENT" },
      select: { id: true },
    });
    if (!client) throw new AppError("CLIENT_NOT_AVAILABLE", "No registered Client matched that lookup.", 404);
    const existing = await tx.projectConnectionRequest.findUnique({
      where: { projectId_developerId: { projectId: project.id, developerId: input.developerId } },
    });
    if (existing?.status === "PENDING" || existing?.status === "ACCEPTED")
      throw new AppError("CONNECTION_REQUEST_EXISTS", "This project already has an active Client request.", 409);
    return tx.projectConnectionRequest.upsert({
      where: { projectId_developerId: { projectId: project.id, developerId: input.developerId } },
      update: { clientId: client.id, status: "PENDING", consentedAt: null, resolvedAt: null },
      create: { projectId: project.id, clientId: client.id, developerId: input.developerId, consentedAt: null },
      select: { id: true, projectId: true, developerId: true, clientId: true, status: true, createdAt: true },
    });
  });
}

export async function lookupRegisteredClientForDeveloper(prisma: PrismaClient, developerId: string, email: string) {
  const now = Date.now();
  for (const [id, attempt] of clientLookupAttempts) {
    if (attempt.resetAt <= now) clientLookupAttempts.delete(id);
  }
  const attempt = clientLookupAttempts.get(developerId);
  if (attempt && attempt.resetAt > now && attempt.count >= CLIENT_LOOKUP_MAX)
    throw new AppError("CLIENT_LOOKUP_RATE_LIMITED", "Client lookup is temporarily limited. Try again later.", 429);
  if (!attempt || attempt.resetAt <= now) {
    clientLookupAttempts.set(developerId, { count: 1, resetAt: now + CLIENT_LOOKUP_WINDOW_MS });
  } else {
    attempt.count += 1;
  }

  const client = await prisma.user.findFirst({
    where: { email: email.trim().toLowerCase(), role: "CLIENT" },
    select: { id: true, name: true },
  });
  return { client: client ? { id: client.id, displayName: client.name?.trim() || "Client" } : null };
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
      project: { select: { id: true, name: true, origin: true } },
      developer: { select: { id: true, name: true, workspaceName: true, workspaceHandle: true } },
    },
  });
}

export async function listDeveloperConnectionRequests(prisma: PrismaClient, developerId: string) {
  return prisma.projectConnectionRequest.findMany({
    where: { developerId, project: { origin: "CLIENT" } },
    orderBy: { createdAt: "desc" },
    include: {
      project: { select: { id: true, name: true, origin: true } },
      client: { select: { id: true, name: true } },
    },
  });
}

export async function listDeveloperOutgoingProjectRequests(prisma: PrismaClient, developerId: string) {
  return prisma.projectConnectionRequest.findMany({
    where: { developerId, project: { origin: "DEVELOPER" } },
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

export async function cancelDeveloperProjectRequest(prisma: PrismaClient, requestId: string, developerId: string) {
  const changed = await prisma.projectConnectionRequest.updateMany({
    where: { id: requestId, developerId, status: "PENDING", project: { origin: "DEVELOPER" } },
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
  actorId: string,
  actorRole: "DEVELOPER" | "CLIENT",
  decision: "ACCEPTED" | "DECLINED",
) {
  return prisma.$transaction(async (tx) => {
    const request = await tx.projectConnectionRequest.findUnique({
      where: { id: requestId },
      include: { project: true },
    });
    const developerInitiated = request?.project.origin === "DEVELOPER";
    const authorized =
      request &&
      (developerInitiated
        ? actorRole === "CLIENT" && request.clientId === actorId
        : actorRole === "DEVELOPER" && request.developerId === actorId);
    if (!authorized) throw new AppError("CONNECTION_REQUEST_NOT_FOUND", "The project request was not found.", 404);
    const developerId = request.developerId;
    const clientId = request.clientId;
    const validProjectSide = developerInitiated
      ? request.project.origin === "DEVELOPER" &&
        Boolean(
          await tx.projectMember.findFirst({
            where: { projectId: request.projectId, userId: developerId, role: "OWNER" },
            select: { userId: true },
          }),
        )
      : request.project.origin === "CLIENT" && request.project.clientOwnerId === clientId;
    if (
      !validProjectSide ||
      !(await tx.user.findFirst({ where: { id: clientId, role: "CLIENT" }, select: { id: true } })) ||
      !(await tx.user.findFirst({ where: { id: developerId, role: "DEVELOPER" }, select: { id: true } }))
    )
      throw new AppError("CONNECTION_INVALID", "The project connection is no longer valid.", 409);
    const claimed = await tx.projectConnectionRequest.updateMany({
      where: {
        id: requestId,
        ...(developerInitiated ? { clientId: actorId } : { developerId: actorId }),
        status: "PENDING",
      },
      data: {
        status: decision,
        resolvedAt: new Date(),
        ...(developerInitiated && decision === "ACCEPTED" ? { consentedAt: new Date() } : {}),
      },
    });
    if (claimed.count !== 1)
      throw new AppError("CONNECTION_REQUEST_RESOLVED", "This project request has already been resolved.", 409);
    if (decision === "DECLINED") {
      return tx.projectConnectionRequest.findUniqueOrThrow({ where: { id: requestId } });
    }
    const newMemberId = developerInitiated ? clientId : developerId;
    const newMemberRole = developerInitiated ? ("CLIENT" as const) : ("COLLABORATOR" as const);
    const membership = await tx.projectMember.findUnique({
      where: { projectId_userId: { projectId: request.projectId, userId: newMemberId } },
    });
    if (membership && membership.role !== newMemberRole && !(developerInitiated && membership.role === "OWNER"))
      throw new AppError("FORBIDDEN", "Existing project access cannot be replaced by this request.", 403);
    if (!membership)
      await tx.projectMember.create({
        data: { projectId: request.projectId, userId: newMemberId, role: newMemberRole },
      });
    const relationshipTokenHash = createHash("sha256")
      .update(`relationship:${developerId}:${request.clientId}`)
      .digest("hex");
    await tx.developerClientConnection.upsert({
      where: { developerId_clientId: { developerId, clientId } },
      update: { status: "ACTIVE", lastUsedAt: new Date() },
      create: {
        developerId,
        clientId,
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
        metadata: { requestId, clientId, developerId },
      },
    });
    return resolved;
  });
}

export async function listDirectMessages(prisma: PrismaClient, projectId: string, userId: string) {
  const membership = await projectMembership(prisma, projectId, userId);
  if (!["OWNER", "COLLABORATOR", "CLIENT"].includes(membership.role))
    throw new AppError("FORBIDDEN", "You are not authorized to view this project discussion.", 403);
  const messages = await prisma.directProjectMessage.findMany({
    where: { projectId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 100,
    include: { sender: { select: { id: true, name: true, role: true } } },
  });
  return messages.reverse();
}

export async function sendDirectMessage(
  prisma: PrismaClient,
  input: { projectId: string; senderId: string; content: string; idempotencyKey: string },
) {
  const membership = await projectMembership(prisma, input.projectId, input.senderId);
  if (!["OWNER", "COLLABORATOR", "CLIENT"].includes(membership.role))
    throw new AppError("FORBIDDEN", "You are not authorized to send messages in this project.", 403);
  const where = {
    projectId_senderId_idempotencyKey: {
      projectId: input.projectId,
      senderId: input.senderId,
      idempotencyKey: input.idempotencyKey,
    },
  } as const;
  const existing = await prisma.directProjectMessage.findUnique({
    where,
    include: { sender: { select: { id: true, name: true, role: true } } },
  });
  if (existing) {
    if (existing.content !== input.content)
      throw new AppError("IDEMPOTENCY_KEY_REUSED", "This message retry key was already used for different text.", 409);
    return existing;
  }
  const message = await prisma.directProjectMessage.upsert({
    where,
    update: {},
    create: {
      projectId: input.projectId,
      senderId: input.senderId,
      content: input.content,
      idempotencyKey: input.idempotencyKey,
    },
    include: { sender: { select: { id: true, name: true, role: true } } },
  });
  if (message.content !== input.content)
    throw new AppError("IDEMPOTENCY_KEY_REUSED", "This message retry key was already used for different text.", 409);
  return message;
}
