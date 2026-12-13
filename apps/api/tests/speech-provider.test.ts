import { afterEach, describe, expect, it, vi } from "vitest";
import { GroqWhisperProvider } from "../src/integrations/speech/groq-whisper.js";

afterEach(() => vi.unstubAllGlobals());

describe("Groq Whisper provider", () => {
  it("does not force a language or translation and parses verbose transcription metadata", async () => {
    const fetchMock = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      const form = init?.body as FormData;
      expect(form.get("model")).toBe("whisper-large-v3-turbo");
      expect(form.has("language")).toBe(false);
      expect(form.has("translate")).toBe(false);
      return new Response(JSON.stringify({ text: "नमस्ते, मुझे वेबसाइट चाहिए", language: "hi", duration: 8.4 }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });
    vi.stubGlobal("fetch", fetchMock);
    const provider = new GroqWhisperProvider({
      GROQ_API_KEY: "test-only-key",
      GROQ_STT_MODEL: "whisper-large-v3-turbo",
    });
    const result = await provider.transcribe({
      audio: Buffer.from("audio"),
      mimeType: "audio/webm",
      signal: new AbortController().signal,
    });
    expect(result).toEqual({ text: "नमस्ते, मुझे वेबसाइट चाहिए", language: "hi", durationSeconds: 8.4 });
    expect(fetchMock).toHaveBeenCalledOnce();
  });
});
