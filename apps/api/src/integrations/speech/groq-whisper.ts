import type { Env } from "../../config/env.js";
import { SpeechProviderError, type SpeechToTextProvider } from "./provider.js";

export class GroqWhisperProvider implements SpeechToTextProvider {
  constructor(private readonly env: Pick<Env, "GROQ_API_KEY" | "GROQ_STT_MODEL">) {}

  async transcribe(input: {
    audio: Buffer;
    mimeType: string;
    signal: AbortSignal;
    language: "auto" | "english" | "hindi" | "hinglish" | "marathi";
  }) {
    if (!this.env.GROQ_API_KEY) throw new SpeechProviderError("NOT_CONFIGURED");
    const form = new FormData();
    form.append("model", this.env.GROQ_STT_MODEL);
    form.append("response_format", "verbose_json");
    const whisperLanguage = {
      auto: undefined,
      english: "en",
      hindi: "hi",
      hinglish: "hi",
      marathi: "mr",
    }[input.language];
    if (whisperLanguage) form.append("language", whisperLanguage);
    const prompt = {
      auto: undefined,
      english: "Transcribe the spoken English accurately in English. Preserve names, technical terms, and numbers.",
      hindi:
        "Transcribe the spoken Hindi in Devanagari script. Preserve names, technical terms, and numbers as spoken.",
      hinglish:
        "Transcribe Hindi mixed with English as Hinglish using Latin/Roman letters for Hindi words. Never use Urdu/Arabic or Devanagari script. Keep English technical terms, names, and numbers unchanged. Do not translate or summarize.",
      marathi:
        "Transcribe the spoken Marathi in Devanagari script. Preserve names, technical terms, and numbers as spoken.",
    }[input.language];
    if (prompt) form.append("prompt", prompt);
    const extension =
      {
        "audio/webm": "webm",
        "audio/mp4": "mp4",
        "audio/mpeg": "mp3",
        "audio/wav": "wav",
        "audio/x-wav": "wav",
        "audio/ogg": "ogg",
        "audio/m4a": "m4a",
        "audio/x-m4a": "m4a",
        "audio/aac": "aac",
        "audio/flac": "flac",
      }[input.mimeType] ?? "audio";
    form.append("file", new Blob([new Uint8Array(input.audio)], { type: input.mimeType }), `recording.${extension}`);
    let response: Response;
    try {
      response = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
        method: "POST",
        headers: { Authorization: `Bearer ${this.env.GROQ_API_KEY}` },
        body: form,
        signal: input.signal,
      });
    } catch (error) {
      if (input.signal.aborted) throw error;
      throw new SpeechProviderError("UNAVAILABLE");
    }
    if (response.status === 429) throw new SpeechProviderError("RATE_LIMITED");
    if (!response.ok) throw new SpeechProviderError(response.status >= 500 ? "UNAVAILABLE" : "REJECTED");
    const payload: unknown = await response.json().catch(() => null);
    if (!payload || typeof payload !== "object") throw new SpeechProviderError("REJECTED");
    const record = payload as Record<string, unknown>;
    if (typeof record.text !== "string" || !record.text.trim())
      return { text: "", ...(typeof record.language === "string" ? { language: record.language } : {}) };
    return {
      text: record.text.trim(),
      ...(typeof record.language === "string" ? { language: record.language } : {}),
      ...(typeof record.duration === "number" ? { durationSeconds: record.duration } : {}),
    };
  }
}
