import { afterEach, describe, expect, it, vi } from "vitest";
import { clarivoApi } from "../endpoints";

describe("Groq speech transcription API contract", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("posts raw audio to the authenticated speech route and reads the transcript schema", async () => {
    const audio = new Blob([new Uint8Array([1, 2, 3])], { type: "audio/webm;codecs=opus" });
    const controller = new AbortController();
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      expect(init?.method).toBe("POST");
      expect(init?.credentials).toBe("include");
      expect(init?.body).toBe(audio);
      const headers = new Headers(init?.headers);
      expect(headers.get("Content-Type")).toBe("audio/webm;codecs=opus");
      expect(headers.get("X-Audio-Duration-Ms")).toBe("4200");
      return new Response(
        JSON.stringify({
          transcript: "Customers can book online.",
          language: "en",
          editable: true,
          autoSubmitted: false,
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await clarivoApi.speech.transcribe(audio, controller.signal, 4200);

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain("/api/v1/speech/transcriptions");
    expect(result).toEqual({
      transcript: "Customers can book online.",
      language: "en",
      editable: true,
      autoSubmitted: false,
    });
  });
});
