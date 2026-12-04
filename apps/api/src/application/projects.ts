import type { PrismaClient, ProjectRole } from "@prisma/client";
import { AppError } from "../http/errors.js";

export async function projectMembership(prisma: PrismaClient, projectId: string, userId: string) {
  const membership = await prisma.projectMember.findUnique({ where: { projectId_userId: { projectId, userId } } });
  if (!membership) throw new AppError("PROJECT_NOT_FOUND", "The requested project could not be found.", 404);
  return membership;
}

export function requireRole(role: ProjectRole, allowed: ProjectRole[]): void {
  if (!allowed.includes(role))
    throw new AppError("FORBIDDEN", "You do not have permission to perform this action.", 403);
}
