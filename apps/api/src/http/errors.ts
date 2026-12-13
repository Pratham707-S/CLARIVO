import type { ErrorRequestHandler } from "express";

export class AppError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly statusCode = 500,
    public readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export const errorHandler: ErrorRequestHandler = (error, request, response, _next) => {
  const requestId = request.id;
  if (error instanceof AppError) {
    response.status(error.statusCode).json({
      error: {
        code: error.code,
        message: error.message,
        requestId,
        ...(error.details ? { details: error.details } : {}),
      },
    });
    return;
  }
  const status = typeof error === "object" && error !== null && "status" in error ? error.status : undefined;
  if (status === 400) {
    response
      .status(400)
      .json({ error: { code: "INVALID_JSON", message: "The request body is invalid JSON.", requestId } });
    return;
  }
  if (status === 413) {
    response
      .status(413)
      .json({ error: { code: "PAYLOAD_TOO_LARGE", message: "The request body is too large.", requestId } });
    return;
  }
  response.status(500).json({
    error: { code: "INTERNAL_ERROR", message: "An unexpected error occurred.", requestId },
  });
};
