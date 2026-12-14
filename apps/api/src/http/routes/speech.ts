import { Router, type Request } from "express";
import type { PrismaClient } from "@prisma/client";
import { requireAuth, requireCsrf } from "../auth.js";
import { AppError } from "../errors.js";
import { SpeechProviderError, type SpeechToTextProvider } from "../../integrations/speech/provider.js";

const MAX_AUDIO_BYTES = 20 * 1024 * 1024;
const MAX_DURATION_SECONDS = 180;
const WINDOW_MS = 15 * 60 * 1000;
const MAX_REQUESTS_PER_WINDOW = 6;
const supportedMimeTypes = new Set([
  "audio/webm",
  "audio/mp4",
  "audio/mpeg",
  "audio/wav",
  "audio/x-wav",
  "audio/ogg",
  "audio/m4a",
  "audio/x-m4a",
  "audio/aac",
  "audio/flac",
]);
const attempts = new Map<string, { count: number; resetAt: number }>();

export function speechRouter(dependencies: {
  prisma: PrismaClient;
  provider: SpeechToTextProvider;
  timeoutMs: number;
}): Router {
  const router = Router();
  router.post("/api/v1/speech/transcriptions", requireAuth(), requireCsrf, async (request, response, next) => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), dependencies.timeoutMs);
    try {
      const mimeType = (request.header("content-type") ?? "").split(";")[0]!.trim().toLowerCase();
      if (!supportedMimeTypes.has(mimeType))
        throw new AppError("STT_INVALID_AUDIO", "Use a supported audio recording format.", 415);
      const length = Number(request.header("content-length") ?? 0);
      if (Number.isFinite(length) && length > MAX_AUDIO_BYTES)
        throw new AppError("STT_AUDIO_TOO_LARGE", "The recording exceeds the 20 MB limit.", 413);
      const durationHint = request.header("x-audio-duration-ms");
      if (durationHint !== undefined) {
        const durationMs = Number(durationHint);
        if (!Number.isSafeInteger(durationMs) || durationMs < 1)
          throw new AppError("STT_INVALID_DURATION", "The recording duration could not be validated.", 400);
        if (durationMs > MAX_DURATION_SECONDS * 1000)
          throw new AppError("STT_DURATION_EXCEEDED", "Recordings must be three minutes or shorter.", 413);
      }
      const requestedLanguage = request.header("x-transcription-language") ?? "hinglish";
      const supportedLanguages = ["auto", "english", "hindi", "hinglish", "marathi"] as const;
      if (!supportedLanguages.includes(requestedLanguage as (typeof supportedLanguages)[number])) {
        throw new AppError("STT_INVALID_LANGUAGE", "Choose a supported transcription language.", 400);
      }
      const now = Date.now();
      for (const [id, state] of attempts) if (state.resetAt <= now) attempts.delete(id);
      const userId = request.user!.id;
      const current = attempts.get(userId);
      if (current && current.count >= MAX_REQUESTS_PER_WINDOW)
        throw new AppError("STT_RATE_LIMITED", "Too many transcription requests. Try again in a few minutes.", 429);
      attempts.set(userId, current ? { ...current, count: current.count + 1 } : { count: 1, resetAt: now + WINDOW_MS });
      const audio = await readBoundedAudio(request);
      if (audio.length === 0)
        throw new AppError("STT_EMPTY_AUDIO", "The recording is empty. Record a short message and try again.", 422);
      const result = await dependencies.provider.transcribe({
        audio,
        mimeType,
        signal: controller.signal,
        language: requestedLanguage as (typeof supportedLanguages)[number],
      });
      if (controller.signal.aborted)
        throw new AppError("STT_TIMEOUT", "Transcription took too long. Try a shorter recording.", 504);
      if (result.durationSeconds !== undefined && result.durationSeconds > MAX_DURATION_SECONDS)
        throw new AppError("STT_DURATION_EXCEEDED", "Recordings must be three minutes or shorter.", 413);
      if (!result.text.trim())
        throw new AppError("STT_EMPTY_AUDIO", "No speech was detected. Try recording again.", 422);
      response.json({
        transcript: result.text,
        language: result.language ?? null,
        editable: true,
        autoSubmitted: false,
      });
    } catch (error) {
      if (controller.signal.aborted)
        return next(new AppError("STT_TIMEOUT", "Transcription took too long. Try a shorter recording.", 504));
      if (error instanceof SpeechProviderError) {
        const mapping = {
          NOT_CONFIGURED: ["STT_NOT_CONFIGURED", "Speech transcription is not configured.", 503],
          RATE_LIMITED: [
            "STT_RATE_LIMITED",
            "Speech transcription is temporarily rate limited. Try again shortly.",
            429,
          ],
          UNAVAILABLE: ["STT_PROVIDER_UNAVAILABLE", "Speech transcription is temporarily unavailable.", 503],
          REJECTED: [
            "STT_PROVIDER_REJECTED",
            "The audio could not be transcribed. Check the recording and try again.",
            422,
          ],
        } as const;
        const [code, message, status] = mapping[error.code];
        return next(new AppError(code, message, status));
      }
      next(error);
    } finally {
      clearTimeout(timeout);
    }
  });
  return router;
}

async function readBoundedAudio(request: Request): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const part of request) {
    const chunk = Buffer.isBuffer(part) ? part : Buffer.from(part);
    size += chunk.length;
    if (size > MAX_AUDIO_BYTES)
      throw new AppError("STT_AUDIO_TOO_LARGE", "The recording exceeds the 20 MB limit.", 413);
    chunks.push(chunk);
  }
  return Buffer.concat(chunks, size);
}
