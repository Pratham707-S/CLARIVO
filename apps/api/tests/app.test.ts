import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";

function fakePrisma() {
  return { $queryRaw: vi.fn().mockResolvedValue([{ result: 1 }]) } as never;
}

describe("foundation endpoints", () => {
  it("returns liveness and a request id", async () => {
    const response = await request(createApp({ prisma: fakePrisma() })).get("/health/live");
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: "ok", service: "clarivo-api" });
    expect(response.headers["x-request-id"]).toBeTruthy();
  });

  it("returns readiness when postgres responds", async () => {
    const response = await request(createApp({ prisma: fakePrisma() })).get("/health/ready");
    expect(response.status).toBe(200);
    expect(response.body.status).toBe("ok");
  });

  it("returns a safe readiness failure", async () => {
    const prisma = { $queryRaw: vi.fn().mockRejectedValue(new Error("secret database details")) } as never;
    const response = await request(createApp({ prisma })).get("/health/ready");
    expect(response.status).toBe(503);
    expect(response.text).not.toContain("secret database details");
  });

  it("rejects oversized JSON payloads safely", async () => {
    const response = await request(createApp({ prisma: fakePrisma() }))
      .post("/health/live")
      .send({ data: "x".repeat(300_000) });
    expect(response.status).toBe(413);
    expect(response.body.error.code).toBe("PAYLOAD_TOO_LARGE");
  });
});
