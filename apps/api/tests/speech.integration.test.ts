import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { SpeechProviderError, type SpeechToTextProvider } from "../src/integrations/speech/provider.js";
import { createApp } from "../src/app.js";
import { createPrismaClient } from "../src/infrastructure/prisma.js";
import { assertSafeDestructiveTestDatabase } from "./test-database-safety.js";

const prisma = createPrismaClient();
let duration = 12;
let transcript = "Customers can book an appointment.";
let seenMime = "";
let seenLanguage = "";
let providerFailure: SpeechProviderError | null = null;
const provider: SpeechToTextProvider = {
  async transcribe(input) {
    if (providerFailure) throw providerFailure;
    seenMime = input.mimeType;
    seenLanguage = input.language;
    return { text: transcript, language: "en", durationSeconds: duration };
  },
};
const app = createApp({ prisma, speechProvider: provider });

describe("speech transcription endpoint", () => {
  beforeAll(async () => {
    assertSafeDestructiveTestDatabase();
    await prisma.$connect();
  });
  afterAll(async () => prisma.$disconnect());

  it("transcribes authorized Client and Developer uploads as editable text without submitting a chat message", async () => {
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    for (const role of ["CLIENT", "DEVELOPER"] as const) {
      const registered = await request(app)
        .post("/api/v1/auth/register")
        .send({
          email: `speech-${role.toLowerCase()}-${suffix}@test.invalid`,
          password: "speech-test-secure-password",
          role,
        });
      expect(registered.status).toBe(201);
      const cookie = (registered.headers["set-cookie"] as string[]).map((v) => v.split(";")[0]).join("; ");
      const csrfName = role === "CLIENT" ? "clarivo_client_csrf" : "clarivo_developer_csrf";
      const csrf = (registered.headers["set-cookie"] as string[])
        .find((v) => v.startsWith(`${csrfName}=`))!
        .split(";")[0]!
        .split("=")[1]!;
      const response = await request(app)
        .post("/api/v1/speech/transcriptions")
        .set("Cookie", cookie)
        .set("X-Clarivo-Portal", role.toLowerCase())
        .set("X-CSRF-Token", csrf)
        .set("X-Transcription-Language", role === "CLIENT" ? "hinglish" : "english")
        .set("Content-Type", "audio/webm")
        .send(Buffer.from("valid-audio-fixture"));
      expect(response.status).toBe(200);
      expect(response.body).toEqual({ transcript, language: "en", editable: true, autoSubmitted: false });
      expect(seenMime).toBe("audio/webm");
      expect(seenLanguage).toBe(role === "CLIENT" ? "hinglish" : "english");
    }
    const demo = await request(app).post("/api/v1/demo/sandbox/enter").send({ role: "CLIENT" });
    expect(demo.status).toBe(200);
    const demoCookies = (demo.headers["set-cookie"] as string[]).filter(
      (v) => v.startsWith("clarivo_demo_client_session=") || v.startsWith("clarivo_demo_client_csrf="),
    );
    const demoCookie = demoCookies.map((v) => v.split(";")[0]).join("; ");
    const demoCsrf = demoCookies
      .find((v) => v.startsWith("clarivo_demo_client_csrf="))!
      .split(";")[0]!
      .split("=")[1]!;
    const demoResult = await request(app)
      .post("/api/v1/speech/transcriptions")
      .set("Cookie", demoCookie)
      .set("X-Clarivo-Portal", "client")
      .set("X-CSRF-Token", demoCsrf)
      .set("Content-Type", "audio/webm")
      .send(Buffer.from("demo-audio"));
    expect(demoResult.status).toBe(200);
  });

  it("refreshes the authenticated session CSRF token for real and Demo Client/Developer contexts", async () => {
    const suffix = `${Date.now()}-csrf-refresh`;
    const contexts = [] as Array<{ portal: "client" | "developer"; cookie: string; csrfCookie: string }>;
    for (const role of ["CLIENT", "DEVELOPER"] as const) {
      const registered = await request(app)
        .post("/api/v1/auth/register")
        .send({
          email: `speech-refresh-${role.toLowerCase()}-${suffix}@test.invalid`,
          password: "speech-test-secure-password",
          role,
        });
      expect(registered.status).toBe(201);
      contexts.push({
        portal: role === "CLIENT" ? "client" : "developer",
        cookie: (registered.headers["set-cookie"] as string[]).map((value) => value.split(";")[0]).join("; "),
        csrfCookie: role === "CLIENT" ? "clarivo_client_csrf" : "clarivo_developer_csrf",
      });
    }
    for (const role of ["CLIENT", "DEVELOPER"] as const) {
      const entered = await request(app).post("/api/v1/demo/sandbox/enter").send({ role });
      expect(entered.status).toBe(200);
      contexts.push({
        portal: role === "CLIENT" ? "client" : "developer",
        cookie: (entered.headers["set-cookie"] as string[]).map((value) => value.split(";")[0]).join("; "),
        csrfCookie: role === "CLIENT" ? "clarivo_demo_client_csrf" : "clarivo_demo_dev_csrf",
      });
    }

    for (const context of contexts) {
      const rejected = await request(app)
        .post("/api/v1/speech/transcriptions")
        .set("Cookie", context.cookie)
        .set("X-Clarivo-Portal", context.portal)
        .set("X-CSRF-Token", "stale-or-wrong-context-token")
        .set("Content-Type", "audio/webm")
        .send(Buffer.from("valid-audio-fixture"));
      expect(rejected.status).toBe(403);
      expect(rejected.body.error.code).toBe("CSRF_TOKEN_INVALID");

      const refreshed = await request(app)
        .get("/api/v1/auth/csrf")
        .set("Cookie", context.cookie)
        .set("X-Clarivo-Portal", context.portal);
      expect(refreshed.status).toBe(200);
      expect(typeof refreshed.body.csrfToken).toBe("string");
      const updatedCookie = (refreshed.headers["set-cookie"] as string[]).find((value) =>
        value.startsWith(`${context.csrfCookie}=`),
      );
      expect(updatedCookie).toBeDefined();
      const cookie = [
        ...context.cookie.split("; ").filter((value) => !value.startsWith(`${context.csrfCookie}=`)),
        updatedCookie!.split(";")[0]!,
      ].join("; ");
      const transcription = await request(app)
        .post("/api/v1/speech/transcriptions")
        .set("Cookie", cookie)
        .set("X-Clarivo-Portal", context.portal)
        .set("X-CSRF-Token", refreshed.body.csrfToken)
        .set("Content-Type", "audio/webm")
        .send(Buffer.from("valid-audio-fixture"));
      expect(transcription.status).toBe(200);
      expect(transcription.body.transcript).toBe(transcript);
    }
  });

  it("rejects unsupported and empty audio, excessive duration, missing authorization and provider-empty output", async () => {
    const suffix = `${Date.now()}-errors`;
    const registered = await request(app)
      .post("/api/v1/auth/register")
      .send({
        email: `speech-errors-${suffix}@test.invalid`,
        password: "speech-test-secure-password",
        role: "CLIENT",
      });
    const cookie = (registered.headers["set-cookie"] as string[]).map((v) => v.split(";")[0]).join("; ");
    const csrf = (registered.headers["set-cookie"] as string[])
      .find((v) => v.startsWith("clarivo_client_csrf="))!
      .split(";")[0]!
      .split("=")[1]!;
    const authed = () =>
      request(app)
        .post("/api/v1/speech/transcriptions")
        .set("Cookie", cookie)
        .set("X-Clarivo-Portal", "client")
        .set("X-CSRF-Token", csrf);
    expect(
      (await request(app).post("/api/v1/speech/transcriptions").set("Content-Type", "audio/webm").send("x")).status,
    ).toBe(401);
    expect((await authed().set("Content-Type", "application/pdf").send("x")).status).toBe(415);
    expect((await authed().set("Content-Type", "audio/webm").send(Buffer.alloc(0))).status).toBe(422);
    expect(
      (await authed().set("Content-Type", "audio/webm").set("X-Audio-Duration-Ms", "181000").send(Buffer.from("audio")))
        .body.error.code,
    ).toBe("STT_DURATION_EXCEEDED");
    duration = 181;
    expect((await authed().set("Content-Type", "audio/webm").send(Buffer.from("audio"))).body.error.code).toBe(
      "STT_DURATION_EXCEEDED",
    );
    duration = 12;
    transcript = " ";
    expect((await authed().set("Content-Type", "audio/webm").send(Buffer.from("audio"))).body.error.code).toBe(
      "STT_EMPTY_AUDIO",
    );
    transcript = "Customers can book an appointment.";
    for (let i = 0; i < 3; i += 1) await authed().set("Content-Type", "audio/webm").send(Buffer.from("audio"));
    expect((await authed().set("Content-Type", "audio/webm").send(Buffer.from("audio"))).body.error.code).toBe(
      "STT_RATE_LIMITED",
    );
  });

  it("maps provider failures to safe client errors", async () => {
    const suffix = `${Date.now()}-provider`;
    const registered = await request(app)
      .post("/api/v1/auth/register")
      .send({
        email: `speech-provider-${suffix}@test.invalid`,
        password: "speech-test-secure-password",
        role: "CLIENT",
      });
    const cookie = (registered.headers["set-cookie"] as string[]).map((v) => v.split(";")[0]).join("; ");
    const csrf = (registered.headers["set-cookie"] as string[])
      .find((v) => v.startsWith("clarivo_client_csrf="))!
      .split(";")[0]!
      .split("=")[1]!;
    providerFailure = new SpeechProviderError("UNAVAILABLE");
    const unavailable = await request(app)
      .post("/api/v1/speech/transcriptions")
      .set("Cookie", cookie)
      .set("X-Clarivo-Portal", "client")
      .set("X-CSRF-Token", csrf)
      .set("Content-Type", "audio/webm")
      .send(Buffer.from("audio"));
    expect(unavailable.status).toBe(503);
    expect(unavailable.body.error.code).toBe("STT_PROVIDER_UNAVAILABLE");
    providerFailure = null;
  });
});
