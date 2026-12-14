import { afterEach, describe, expect, it, vi } from "vitest";
import { GroqWhisperProvider } from "../src/integrations/speech/groq-whisper.js";

afterEach(() => vi.unstubAllGlobals());

describe("Groq Whisper provider", () => {
  it.each([
    ["english", "en", "whisper-large-v3-turbo", /English/, "The English words stay unchanged."],
    ["hindi", "hi", "whisper-large-v3", /Devanagari/, "मुझे एक वेबसाइट चाहिए"],
    [
      "hinglish",
      "hi",
      "whisper-large-v3",
      /Latin\/Roman.*never use Urdu\/Arabic or Devanagari/is,
      "mujhe ek website chahiye",
    ],
    ["marathi", "mr", "whisper-large-v3", /Marathi.*Devanagari/, "मला एक वेबसाइट हवी आहे"],
    ["auto", null, "whisper-large-v3-turbo", null, "A website please"],
  ] as const)(
    "uses the %s language hint and script prompt",
    async (language, whisperLanguage, model, promptPattern, transcript) => {
      const fetchMock = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
        const form = init?.body as FormData;
        expect(form.get("model")).toBe(model);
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

  it("normalizes only whitespace and obvious repeated punctuation in provider output", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ text: "  Need   a website  !!  Budget is ₹50,000.  " }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          }),
      ),
    );
    const provider = new GroqWhisperProvider({
      GROQ_API_KEY: "test-only-key",
      GROQ_STT_MODEL: "whisper-large-v3-turbo",
    });
    const result = await provider.transcribe({
      audio: Buffer.from("audio"),
      mimeType: "audio/webm",
      signal: new AbortController().signal,
      language: "english",
    });
    expect(result.text).toBe("Need a website! Budget is ₹50,000.");
  });

  it("uses the Gemini audio fallback only when detected language conflicts with the selected language", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ text: "Hello, how are you?", language: "English", duration: 3 }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          }),
      ),
    );
    const fallback = vi.fn(async () => "Hello, kaise ho?");
    const provider = new GroqWhisperProvider(
      { GROQ_API_KEY: "test-only-key", GROQ_STT_MODEL: "whisper-large-v3-turbo" },
      fallback,
    );
    const result = await provider.transcribe({
      audio: Buffer.from("audio"),
      mimeType: "audio/webm",
      signal: new AbortController().signal,
      language: "hinglish",
    });
    expect(fallback).toHaveBeenCalledOnce();
    expect(result.text).toBe("Hello, kaise ho?");
  });

  it("keeps the original Whisper text when the fallback fails or returns the wrong script", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ text: "Hello, how are you?", language: "English", duration: 3 }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          }),
      ),
    );
    const failedFallback = new GroqWhisperProvider(
      { GROQ_API_KEY: "test-only-key", GROQ_STT_MODEL: "whisper-large-v3-turbo" },
      async () => {
        throw new Error("Gemini unavailable");
      },
    );
    const input = {
      audio: Buffer.from("audio"),
      mimeType: "audio/webm",
      signal: new AbortController().signal,
      language: "hinglish" as const,
    };
    expect((await failedFallback.transcribe(input)).text).toBe("Hello, how are you?");

    const wrongScriptFallback = new GroqWhisperProvider(
      { GROQ_API_KEY: "test-only-key", GROQ_STT_MODEL: "whisper-large-v3-turbo" },
      async () => "ہیلو، آپ کیسے ہیں؟",
    );
    expect((await wrongScriptFallback.transcribe(input)).text).toBe("Hello, how are you?");
  });

  it("transliterates Devanagari output for Hinglish without translating it", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ text: "Hello, आजकल तुम लोग कैसे हो?", language: "Hindi", duration: 3 }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          }),
      ),
    );
    const audioFallback = vi.fn(async () => "unused");
    const transliterator = vi.fn(async () => "Hello, aajkal tum log kaise ho?");
    const provider = new GroqWhisperProvider(
      { GROQ_API_KEY: "test-only-key", GROQ_STT_MODEL: "whisper-large-v3-turbo" },
      audioFallback,
      transliterator,
    );
    const result = await provider.transcribe({
      audio: Buffer.from("audio"),
      mimeType: "audio/webm",
      signal: new AbortController().signal,
      language: "hinglish",
    });
    expect(audioFallback).not.toHaveBeenCalled();
    expect(transliterator).toHaveBeenCalledWith({ text: "Hello, आजकल तुम लोग कैसे हो?" });
    expect(result.text).toBe("Hello, aajkal tum log kaise ho?");
  });

  it("still returns Roman script if Gemini transliteration fails or returns Devanagari", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ text: "आजकल तुम लोग कैसे हो?", language: "Hindi", duration: 3 }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          }),
      ),
    );
    const provider = new GroqWhisperProvider(
      { GROQ_API_KEY: "test-only-key", GROQ_STT_MODEL: "whisper-large-v3-turbo" },
      undefined,
      async () => "आजकल तुम लोग कैसे हो?",
    );
    const result = await provider.transcribe({
      audio: Buffer.from("audio"),
      mimeType: "audio/webm",
      signal: new AbortController().signal,
      language: "hinglish",
    });
    expect(result.text).toBe("aajakal tum log kaise ho?");
    expect(result.text).not.toMatch(/[\u0900-\u097f]/u);
  });
});
