import { Prisma, type PrismaClient } from "@prisma/client";
import { AppError } from "../http/errors.js";

type Result = Record<string, unknown>;

export async function executeIdempotent<T extends Result>(
  prisma: PrismaClient,
  scope: string,
  key: string,
  operation: (transaction: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  const existing = await prisma.idempotencyRecord.findUnique({ where: { scope_key: { scope, key } } });
  if (existing?.status === "completed" && existing.response) return existing.response as T;
  if (existing) throw new AppError("IDEMPOTENCY_IN_PROGRESS", "This request is already being processed.", 409);

  try {
    return await prisma.$transaction(async (transaction) => {
      await transaction.idempotencyRecord.create({ data: { key, scope, status: "pending" } });
      const result = await operation(transaction);
      await transaction.idempotencyRecord.update({
        where: { scope_key: { scope, key } },
        data: { status: "completed", response: result as Prisma.InputJsonValue },
      });
      return result;
    });
  } catch (error) {
    if (isUniqueConstraint(error)) {
      const completed = await prisma.idempotencyRecord.findUnique({ where: { scope_key: { scope, key } } });
      if (completed?.status === "completed" && completed.response) return completed.response as T;
      throw new AppError("IDEMPOTENCY_IN_PROGRESS", "This request is already being processed.", 409);
    }
    throw error;
  }
}

function isUniqueConstraint(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}
