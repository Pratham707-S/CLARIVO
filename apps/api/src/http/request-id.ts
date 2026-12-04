import { randomUUID } from "node:crypto";
import type { RequestHandler } from "express";

declare global {
  namespace Express {
    interface Request {
      id: string;
    }
  }
}

export const requestId: RequestHandler = (request, response, next) => {
  const incoming = request.header("x-request-id");
  request.id = incoming && incoming.length <= 128 ? incoming : randomUUID();
  response.setHeader("x-request-id", request.id);
  next();
};
