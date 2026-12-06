import { randomUUID } from "node:crypto";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";

function demoPrisma() {
  const users = new Map<string, { id: string; email: string; passwordHash: string }>();
  const sessions = new Map<string, { id: string; userId: string; expiresAt: Date }>();
  const projects: Array<{ id: string; name: string }> = [];
  const transaction = {
    user: {
      create: vi.fn(async ({ data }: { data: { email: string; passwordHash: string } }) => {
        const user = { id: randomUUID(), ...data };
        users.set(user.id, user);
        return user;
      }),
    },
    project: {
      create: vi.fn(async ({ data }: { data: { name: string } }) => {
        const project = { id: randomUUID(), name: data.name };
        projects.push(project);
        return project;
      }),
    },
    session: {
      create: vi.fn(async ({ data }: { data: { id: string; userId: string; expiresAt: Date } }) => {
        sessions.set(data.id, data);
        return data;
      }),
    },
    intakeLink: {
      create: vi.fn(async ({ data }: { data: { id?: string; expiresAt: Date } }) => ({
        id: data.id ?? randomUUID(),
        expiresAt: data.expiresAt,
      })),
    },
    auditEvent: { create: vi.fn() },
  };
  return {
    $transaction: vi.fn(async (callback: (tx: typeof transaction) => unknown) => callback(transaction)),
    session: {
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
        const session = sessions.get(where.id);
        if (!session) return null;
        const user = users.get(session.userId);
        return user ? { ...session, user } : null;
      }),
    },
    users,
    sessions,
    projects,
  };
}

describe("one-click developer demo access", () => {
  it("creates an isolated workspace and establishes the normal session cookies", async () => {
    const prisma = demoPrisma();
    const app = createApp({ prisma: prisma as never, aiProvider: {} as never });

    const response = await request(app).post("/api/v1/demo/developer-session");

    expect(response.status).toBe(201);
    expect(response.body.demo).toBe(true);
    expect(response.body.project.role).toBe("OWNER");
    expect(response.body.intakeLink.token).toHaveLength(43);
    expect(response.headers["set-cookie"]).toHaveLength(2);
    expect(response.headers["set-cookie"].join(";")).toContain("clarivo_session=");
    expect(response.headers["set-cookie"].join(";")).toContain("clarivo_csrf=");
    expect(prisma.projects).toHaveLength(1);
    expect(prisma.users).toHaveLength(1);
    expect(prisma.sessions).toHaveLength(1);
  });

  it("creates separate workspaces for independent demo sessions", async () => {
    const prisma = demoPrisma();
    const app = createApp({ prisma: prisma as never, aiProvider: {} as never });

    const first = await request(app).post("/api/v1/demo/developer-session");
    const second = await request(app).post("/api/v1/demo/developer-session");

    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    expect(first.body.project.id).not.toBe(second.body.project.id);
    expect(first.body.user.id).not.toBe(second.body.user.id);
    expect(prisma.projects).toHaveLength(2);
    expect(prisma.users).toHaveLength(2);
  });
});
