import { afterEach, describe, expect, it, vi } from "vitest";
import { clarivoApi } from "../endpoints";

describe("Groq speech transcription API contract", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("posts raw audio to the authenticated speech route and reads the transcript schema", async () => {
    const audio = new Blob([new Uint8Array([1, 2, 3])], { type: "audio/webm;codecs=opus" });
    const controller = new AbortController();
    vi.stubGlobal("window", {
      location: { origin: "http://localhost:3000", pathname: "/client/interview", search: "" },
    });
    vi.stubGlobal("document", { cookie: "clarivo_client_csrf=client-csrf-token" });
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      expect(init?.method).toBe("POST");
      expect(init?.credentials).toBe("include");
      expect(init?.body).toBeInstanceOf(Blob);
      expect((init?.body as Blob).type).toBe("audio/webm");
      expect([...new Uint8Array(await (init?.body as Blob).arrayBuffer())]).toEqual([1, 2, 3]);
      const headers = new Headers(init?.headers);
      expect(headers.get("Content-Type")).toBe("audio/webm");
      expect(headers.get("X-Audio-Duration-Ms")).toBe("4200");
      expect(headers.get("X-Transcription-Language")).toBe("hinglish");
      expect(headers.get("X-Clarivo-Portal")).toBe("client");
      expect(headers.get("X-CSRF-Token")).toBe("client-csrf-token");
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

  it.each([
    ["real Client Interview", "/client/interview", "clarivo_client_csrf=old-client-token", "client"],
    ["real Client Intake", "/client/intake", "clarivo_client_csrf=old-client-token", "client"],
    ["real Developer AI Analyst", "/dashboard/ai-analyst", "clarivo_developer_csrf=old-developer-token", "developer"],
    ["Demo Client", "/client/interview", "clarivo_demo_client_csrf=old-demo-token", "client"],
    ["Demo Developer", "/dashboard/ai-analyst", "clarivo_demo_dev_csrf=old-demo-token", "developer"],
  ] as const)(
    "refreshes a stale CSRF token once for %s and retries the rejected request",
    async (_context, pathname, cookie, portal) => {
      const audio = new Blob([new Uint8Array([4, 5, 6])], { type: "audio/webm" });
      vi.stubGlobal("window", {
        location: { origin: "http://localhost:3000", pathname, search: "" },
      });
      vi.stubGlobal("document", { cookie });
      const requests: Array<{ url: string; method: string; portal: string | null; csrf: string | null }> = [];
      const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const headers = new Headers(init?.headers);
        requests.push({
          url,
          method: init?.method ?? "GET",
          portal: headers.get("X-Clarivo-Portal"),
          csrf: headers.get("X-CSRF-Token"),
        });
        if (url.includes("/auth/csrf")) {
          return new Response(JSON.stringify({ csrfToken: "session-matched-token" }), {
            status: 200,
            headers: { "content-type": "application/json" },
          });
        }
        if (requests.filter((request) => request.url.includes("/speech/transcriptions")).length === 1) {
          return new Response(
            JSON.stringify({ error: { code: "CSRF_TOKEN_INVALID", message: "Invalid CSRF.", requestId: "test" } }),
            {
              status: 403,
              headers: { "content-type": "application/json" },
            },
          );
        }
        return new Response(
          JSON.stringify({
            transcript: "test transcription",
            language: "English",
            editable: true,
            autoSubmitted: false,
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      });
      vi.stubGlobal("fetch", fetchMock);

      const result = await clarivoApi.speech.transcribe(audio, undefined, 6000, "hindi");

      expect(result.transcript).toBe("test transcription");
      expect(requests.map((request) => request.method)).toEqual(["POST", "GET", "POST"]);
      expect(requests.every((request) => request.portal === portal)).toBe(true);
      expect(requests[0]?.url).toContain("/api/v1/speech/transcriptions");
      expect(requests[1]?.url).toContain("/api/v1/auth/csrf");
      expect(requests[2]?.url).toContain("/api/v1/speech/transcriptions");
      expect(requests[0]?.csrf).toMatch(/^old-/);
      expect(new Headers(fetchMock.mock.calls[0]?.[1]?.headers).get("X-Transcription-Language")).toBe("hindi");
      expect(requests[2]?.csrf).toBe("session-matched-token");
      expect(fetchMock).toHaveBeenCalledTimes(3);
    },
  );
});
