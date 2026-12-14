import { serialize } from "cookie";
import type { Request, Response } from "express";
import { z } from "zod";
import { AppError } from "./errors.js";

const exchangeIdSchema = z.string().uuid();
export const TOKEN_EXCHANGE_TTL_SECONDS = 15 * 60;

export function requireTokenExchangeId(value: string | undefined): string {
  const parsed = exchangeIdSchema.safeParse(value);
  if (!parsed.success) throw new AppError("TOKEN_EXCHANGE_REQUIRED", "Reopen the secure link to continue.", 401);
  return parsed.data;
}

export function setTokenExchangeCookie(
  response: Response,
  input: { prefix: string; exchangeId: string; token: string; expiresAt?: Date; path: string; secure: boolean },
): void {
  const remaining = input.expiresAt
    ? Math.floor((input.expiresAt.getTime() - Date.now()) / 1000)
    : TOKEN_EXCHANGE_TTL_SECONDS;
  const maxAge = Math.min(TOKEN_EXCHANGE_TTL_SECONDS, remaining);
  if (maxAge <= 0) throw new AppError("TOKEN_EXCHANGE_EXPIRED", "This secure link has expired.", 410);
  response.appendHeader(
    "Set-Cookie",
    serialize(`${input.prefix}${input.exchangeId}`, input.token, {
      httpOnly: true,
      secure: input.secure,
      sameSite: "lax",
      path: input.path,
      maxAge,
    }),
  );
}

export function readTokenExchangeCookie(request: Request, input: { prefix: string; exchangeId: string }): string {
  const name = `${input.prefix}${input.exchangeId}`;
  const header = request.header("cookie") ?? "";
  const raw = header
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`));
  const token = raw?.slice(name.length + 1);
  if (!token) throw new AppError("TOKEN_EXCHANGE_REQUIRED", "Reopen the secure link to continue.", 401);
  try {
    return decodeURIComponent(token);
  } catch {
    throw new AppError("TOKEN_EXCHANGE_INVALID", "This secure link is invalid. Reopen it and try again.", 400);
  }
}

export function clearTokenExchangeCookie(
  response: Response,
  input: { prefix: string; exchangeId: string; path: string; secure: boolean },
): void {
  response.appendHeader(
    "Set-Cookie",
    serialize(`${input.prefix}${input.exchangeId}`, "", {
      httpOnly: true,
      secure: input.secure,
      sameSite: "lax",
      path: input.path,
      maxAge: 0,
    }),
  );
}
