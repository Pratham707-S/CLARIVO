import { afterEach, describe, expect, it, vi } from "vitest";
import { GroqWhisperProvider } from "../src/integrations/speech/groq-whisper.js";

afterEach(() => vi.unstubAllGlobals());

describe("Groq Whisper provider", () => {
  it.each([
    ["english", "en", /English/, "The English words stay unchanged."],
    ["hindi", "hi", /Devanagari/, "मुझे एक वेबसाइट चाहिए"],
    ["hinglish", "hi", /Latin\/Roman.*Never use Urdu\/Arabic or Devanagari/s, "mujhe ek website chahiye"],
    ["marathi", "mr", /Marathi.*Devanagari/, "मला एक वेबसाइट हवी आहे"],
    ["auto", null, null, "A website please"],
  ] as const)(
    "uses the %s language hint and script prompt",
    async (language, whisperLanguage, promptPattern, transcript) => {
      const fetchMock = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
        const form = init?.body as FormData;
        expect(form.get("model")).toBe("whisper-large-v3-turbo");
        expect(form.get("language")).toBe(whisperLanguage);
        if (promptPattern) expect(form.get("prompt")).toMatch(promptPattern);
        else expect(form.has("prompt")).toBe(false);
        expect(form.has("translate")).toBe(false);
        return new Response(
          JSON.stringify({ text: transcript, language: whisperLanguage ?? "English", duration: 8.4 }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" },
          },
        );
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
        language,
      });
      expect(result).toEqual({ text: transcript, language: whisperLanguage ?? "English", durationSeconds: 8.4 });
      expect(fetchMock).toHaveBeenCalledOnce();
    },
  );
});
