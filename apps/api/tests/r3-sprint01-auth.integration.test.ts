import { createHash, randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import express from "express";
import request from "supertest";
import { createApp } from "../src/app.js";
import { invitationsRouter } from "../src/http/routes/invitations.js";
import { createPrismaClient } from "../src/infrastructure/prisma.js";
import { assertSafeDestructiveTestDatabase } from "./test-database-safety.js";

const prisma = createPrismaClient();
const app = createApp({ prisma });

function extractCookies(response: request.Response): string {
  return (response.headers["set-cookie"] ?? []).join("; ");
}

function extractCsrf(cookieHeader: string, role: "CLIENT" | "DEVELOPER" = "CLIENT"): string {
  const name = role === "CLIENT" ? "clarivo_client_csrf" : "clarivo_developer_csrf";
  return cookieHeader.match(new RegExp(`${name}=([^;]+)`))?.[1] ?? "";
}

function extractSessionToken(cookieHeader: string, role: "CLIENT" | "DEVELOPER" = "DEVELOPER"): string {
  const name = role === "CLIENT" ? "clarivo_client_session" : "clarivo_developer_session";
  return cookieHeader.match(new RegExp(`${name}=([^;]+)`))?.[1] ?? "";
}

describe("Round 3 Sprint 01 — independent Developer & Client authentication", () => {
  beforeAll(async () => {
    assertSafeDestructiveTestDatabase();
    await prisma.$connect();
  });

  afterAll(async () => prisma.$disconnect());

  it("classifies legacy accounts conservatively without changing memberships", async () => {
    const suffix = `${Date.now()}-legacy`;
    const clientOnly = await prisma.user.create({
      data: { email: `legacy-client-${suffix}@test.invalid`, passwordHash: "legacy", role: "DEVELOPER" },
    });
    const developerOnly = await prisma.user.create({
      data: { email: `legacy-developer-${suffix}@test.invalid`, passwordHash: "legacy", role: "DEVELOPER" },
    });
    const mixed = await prisma.user.create({
      data: { email: `legacy-mixed-${suffix}@test.invalid`, passwordHash: "legacy", role: "DEVELOPER" },
    });
    const clientProject = await prisma.project.create({
      data: { name: `Legacy client ${suffix}`, members: { create: { userId: clientOnly.id, role: "CLIENT" } } },
    });
    const mixedClientProject = await prisma.project.create({
      data: { name: `Legacy mixed client ${suffix}`, members: { create: { userId: mixed.id, role: "CLIENT" } } },
    });
    const mixedOwnerProject = await prisma.project.create({
      data: { name: `Legacy mixed owner ${suffix}`, members: { create: { userId: mixed.id, role: "OWNER" } } },
    });
    await prisma.$executeRaw`
      UPDATE "User" AS u
      SET "role" = 'CLIENT'::"AccountRole"
      WHERE u."role" = 'DEVELOPER'::"AccountRole"
        AND EXISTS (SELECT 1 FROM "ProjectMember" pm WHERE pm."userId" = u."id" AND pm."role" = 'CLIENT'::"ProjectRole")
        AND NOT EXISTS (SELECT 1 FROM "ProjectMember" pm WHERE pm."userId" = u."id" AND pm."role" IN ('OWNER'::"ProjectRole", 'COLLABORATOR'::"ProjectRole"));
    `;
    const roles = await prisma.user.findMany({
      where: { id: { in: [clientOnly.id, developerOnly.id, mixed.id] } },
      select: { id: true, role: true },
    });
    expect(roles).toEqual(
      expect.arrayContaining([
        { id: clientOnly.id, role: "CLIENT" },
        { id: developerOnly.id, role: "DEVELOPER" },
        { id: mixed.id, role: "DEVELOPER" },
      ]),
    );
    expect(await prisma.projectMember.count({ where: { projectId: clientProject.id, userId: clientOnly.id } })).toBe(1);
    expect(await prisma.projectMember.count({ where: { projectId: mixedClientProject.id, userId: mixed.id } })).toBe(1);
    expect(await prisma.projectMember.count({ where: { projectId: mixedOwnerProject.id, userId: mixed.id } })).toBe(1);
  });

  it("registers independent Developer & Client accounts, enforces role boundaries, and preserves invitation compatibility", async () => {
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const password = "sprint01-secure-password";
    const devEmail = `r3-dev-${suffix}@test.invalid`;
    const clientEmail = `r3-client-${suffix}@test.invalid`;

    // 1. Unauthenticated access rejected
    const unauthMe = await request(app).get("/api/v1/auth/me");
    expect(unauthMe.status).toBe(401);
    const unauthProjects = await request(app).get("/api/v1/projects");
    expect(unauthProjects.status).toBe(401);

    // 2. Independent Developer registration
    const devReg = await request(app).post("/api/v1/auth/register").send({
      email: devEmail,
      password,
      role: "DEVELOPER",
      name: "Pratham MATRIX",
    });
    expect(devReg.status).toBe(201);
    expect(devReg.body.user).toMatchObject({ email: devEmail, role: "DEVELOPER", name: "Pratham MATRIX" });
    const devCookie = extractCookies(devReg);
    const devCsrf = extractCsrf(devCookie, "DEVELOPER");

    // 3. Independent Client registration (no invitation required)
    const clientReg = await request(app).post("/api/v1/auth/register").send({
      email: clientEmail,
      password,
      role: "CLIENT",
      name: "Ramesh",
    });
    expect(clientReg.status).toBe(201);
    expect(clientReg.body.user).toMatchObject({ email: clientEmail, role: "CLIENT", name: "Ramesh" });
    const clientCookie = extractCookies(clientReg);
    const clientCsrf = extractCsrf(clientCookie, "CLIENT");

    // 4. Duplicate account registration blocked
    const dupReg = await request(app).post("/api/v1/auth/register").send({
      email: clientEmail,
      password,
      role: "DEVELOPER",
    });
    expect(dupReg.status).toBe(409);

    // 5. Invalid login rejected
    const badLogin = await request(app).post("/api/v1/auth/login").send({
      email: devEmail,
      password: "wrong-password-123",
    });
    expect(badLogin.status).toBe(401);

    // A role-specific sign-in must reject a valid password for the opposite
    // account role before creating a session or setting cookies. Otherwise
    // the follow-up /auth/me fails and the browser misleadingly reports a
    // cookie problem; the stray opposite-role cookie can also shadow a demo
    // session in that browser context.
    const wrongPortalLogin = await request(app)
      .post("/api/v1/auth/login")
      .set("x-clarivo-portal", "client")
      .send({ email: devEmail, password });
    expect(wrongPortalLogin.status).toBe(403);
    expect(wrongPortalLogin.body.error).toMatchObject({
      code: "LOGIN_ROLE_MISMATCH",
      details: { expectedRole: "CLIENT", actualRole: "DEVELOPER" },
    });
    expect(wrongPortalLogin.headers["set-cookie"]).toBeUndefined();

    const correctlyRoutedLogin = await request(app)
      .post("/api/v1/auth/login")
      .set("x-clarivo-portal", "developer")
      .send({ email: devEmail, password });
    expect(correctlyRoutedLogin.status).toBe(200);
    expect(extractCookies(correctlyRoutedLogin)).toContain("clarivo_developer_session=");
    const verifiedDevSession = await request(app)
      .get("/api/v1/auth/me")
      .set("x-clarivo-portal", "developer")
      .set("Cookie", extractCookies(correctlyRoutedLogin));
    expect(verifiedDevSession.status).toBe(200);
    expect(verifiedDevSession.body.user).toMatchObject({ email: devEmail, role: "DEVELOPER" });

    // 6. Session persistence across requests
    const clientMe = await request(app).get("/api/v1/auth/me").set("Cookie", clientCookie);
    expect(clientMe.status).toBe(200);
    expect(clientMe.body.user).toMatchObject({ email: clientEmail, role: "CLIENT", name: "Ramesh" });

    // A stale demo cookie and portal hint must never override a live account.
    const demoSession = await request(app).post("/api/v1/demo/developer-session");
    expect(demoSession.status).toBe(201);
    const demoCookies = (demoSession.headers["set-cookie"] as string[]).filter((cookie) =>
      cookie.startsWith("clarivo_demo_dev_session="),
    );
    const realSession = clientCookie.match(/clarivo_client_session=[^;]+/)?.[0];
    const mixedIdentity = await request(app)
      .get("/api/v1/auth/me")
      .set("Cookie", [realSession, ...demoCookies].filter(Boolean).join("; "))
      .set("x-clarivo-portal", "developer");
    expect(mixedIdentity.status).toBe(401);

    // 7. Role escalation & cross-portal authorization checks
    const clientCreateDevProj = await request(app)
      .post("/api/v1/projects")
      .set("Cookie", clientCookie)
      .set("x-csrf-token", clientCsrf)
      .set("idempotency-key", `esc-${suffix}`)
      .send({ name: "Unauthorized Client Project" });
    expect(clientCreateDevProj.status).toBe(403);

    const clientDevPortal = await request(app).get("/api/v1/projects?portal=developer").set("Cookie", clientCookie);
    expect(clientDevPortal.status).toBe(403);

    const devClientPortal = await request(app).get("/api/v1/projects?portal=client").set("Cookie", devCookie);
    expect(devClientPortal.status).toBe(403);

    // Independent client with 0 projects gets 200 [] on ?portal=client (no misleading error)
    const clientPortalList = await request(app).get("/api/v1/projects?portal=client").set("Cookie", clientCookie);
    expect(clientPortalList.status).toBe(200);
    expect(clientPortalList.body.projects).toEqual([]);

    // 8. Developer creates a project; Client cannot access it without membership
    const devProj = await request(app)
      .post("/api/v1/projects")
      .set("Cookie", devCookie)
      .set("x-csrf-token", devCsrf)
      .set("idempotency-key", `proj-${suffix}`)
      .send({ name: "MATRIX Workspace Project" });
    expect(devProj.status).toBe(201);
    const projectId = devProj.body.project.id as string;

    // A connection does not elevate a CLIENT into the Developer Portal or allow
    // creation of a developer-owned project.
    await prisma.developerClientConnection.create({
      data: {
        developerId: devReg.body.user.id,
        clientId: clientReg.body.user.id,
        tokenHash: `legacy-auth-test-${suffix}`,
      },
    });
    const connectedClientCreate = await request(app)
      .post("/api/v1/projects")
      .set("Cookie", clientCookie)
      .set("x-csrf-token", clientCsrf)
      .set("idempotency-key", `connected-client-project-${suffix}`)
      .send({ name: "Still unauthorized" });
    expect(connectedClientCreate.status).toBe(403);

    const unauthorizedClientRead = await request(app)
      .get(`/api/v1/projects/${projectId}/overview`)
      .set("Cookie", clientCookie);
    expect([403, 404]).toContain(unauthorizedClientRead.status);

    const otherDevReg = await request(app)
      .post("/api/v1/auth/register")
      .send({
        email: `r3-other-dev-${suffix}@test.invalid`,
        password,
        role: "DEVELOPER",
      });
    expect(otherDevReg.status).toBe(201);
    const otherDevCookie = extractCookies(otherDevReg);
    const unauthorizedOtherDevRead = await request(app)
      .get(`/api/v1/projects/${projectId}/client-view`)
      .set("Cookie", otherDevCookie);
    expect([403, 404]).toContain(unauthorizedOtherDevRead.status);

    // 9. Existing invitation flow compatibility
    const invitedEmail = `invited-client-${suffix}@test.invalid`;
    const inviteRes = await request(app)
      .post(`/api/v1/projects/${projectId}/invitations`)
      .set("Cookie", devCookie)
      .set("x-csrf-token", devCsrf)
      .set("idempotency-key", `inv-${suffix}`)
      .send({ email: invitedEmail });
    expect(inviteRes.status).toBe(201);

    const token = inviteRes.body.invitation.token as string;
    const exchangeId = randomUUID();
    const secureApp = express();
    secureApp.use(express.json());
    secureApp.locals.prisma = prisma;
    secureApp.use(invitationsRouter({ prisma, secureCookies: true }));
    const secureExchange = await request(secureApp)
      .post("/api/v1/invitations/exchange")
      .send({ token, exchangeId: randomUUID() });
    const secureInvitationCookie = (secureExchange.headers["set-cookie"] as string[]).find((value) =>
      value.startsWith("clarivo_invitation_exchange_"),
    )!;
    expect(secureInvitationCookie).toContain("HttpOnly");
    expect(secureInvitationCookie).toContain("Secure");
    expect(secureInvitationCookie).toContain("SameSite=Lax");
    const exchangeRes = await request(app).post("/api/v1/invitations/exchange").send({ token, exchangeId });
    expect(exchangeRes.status).toBe(200);
    expect(exchangeRes.headers["referrer-policy"]).toBe("no-referrer");
    expect(exchangeRes.headers["cache-control"]).toContain("no-store");
    expect(JSON.stringify(exchangeRes.body)).not.toContain(token);
    const missingExchangeRes = await request(app).get("/api/v1/invitations/current");
    expect(missingExchangeRes.status).toBe(401);
    expect(missingExchangeRes.body.error.code).toBe("INVITATION_EXCHANGE_REQUIRED");
    const malformedExchangeRes = await request(app)
      .get("/api/v1/invitations/current")
      .set("x-clarivo-invitation-exchange", "not-a-uuid");
    expect(malformedExchangeRes.status).toBe(400);
    expect(malformedExchangeRes.body.error.code).toBe("VALIDATION_ERROR");
    const invitationSetCookie = (exchangeRes.headers["set-cookie"] as string[]).find((value) =>
      value.startsWith(`clarivo_invitation_exchange_${exchangeId}=`),
    )!;
    expect(invitationSetCookie).toContain("HttpOnly");
    expect(invitationSetCookie).toContain("SameSite=Lax");
    expect(invitationSetCookie).toContain("Path=/api/v1/invitations");
    expect(invitationSetCookie).toContain("Max-Age=");
    const invitationCookie = invitationSetCookie.split(";")[0]!;
    const refreshRes = await request(app)
      .get("/api/v1/invitations/current")
      .set("Cookie", invitationCookie)
      .set("x-clarivo-invitation-exchange", exchangeId);
    expect(refreshRes.status).toBe(200);
    expect(refreshRes.body.invitation.email).toBe(invitedEmail);
    expect(refreshRes.headers["cache-control"]).toContain("no-store");
    const acceptRes = await request(app)
      .post("/api/v1/invitations/accept")
      .set("Cookie", invitationCookie)
      .set("x-clarivo-invitation-exchange", exchangeId)
      .send({ password });
    expect(acceptRes.status).toBe(201);
    expect(JSON.stringify(acceptRes.body)).not.toContain(token);
    expect(
      (acceptRes.headers["set-cookie"] as string[]).some((value) =>
        value.startsWith(`clarivo_invitation_exchange_${exchangeId}=;`),
      ),
    ).toBe(true);
    const invitedCookie = extractCookies(acceptRes);
    const invitedMe = await request(app).get("/api/v1/auth/me").set("Cookie", invitedCookie);
    expect(invitedMe.status).toBe(200);
    expect(invitedMe.body.user.role).toBe("CLIENT");
    const reusedInvite = await request(app)
      .post("/api/v1/invitations/accept")
      .set("Cookie", invitationCookie)
      .set("x-clarivo-invitation-exchange", exchangeId)
      .send({ password });
    expect(reusedInvite.status).toBe(410);

    const tamperedInvite = await request(app)
      .post("/api/v1/invitations/exchange")
      .send({ token: `${token}tampered`, exchangeId: randomUUID() });
    expect(tamperedInvite.status).toBe(410);
    expect(JSON.stringify(tamperedInvite.body)).not.toContain(`${token}tampered`);

    for (const state of ["expired", "revoked"] as const) {
      const created = await request(app)
        .post(`/api/v1/projects/${projectId}/invitations`)
        .set("Cookie", devCookie)
        .set("x-csrf-token", devCsrf)
        .send({ email: `${state}-${suffix}@test.invalid` });
      const stateToken = created.body.invitation.token as string;
      const tokenHash = createHash("sha256").update(stateToken).digest("hex");
      await prisma.projectInvitation.update({
        where: { tokenHash },
        data: state === "expired" ? { expiresAt: new Date(Date.now() - 1000) } : { revokedAt: new Date() },
      });
      const unavailable = await request(app)
        .post("/api/v1/invitations/exchange")
        .send({ token: stateToken, exchangeId: randomUUID() });
      expect(unavailable.status).toBe(410);
      expect(JSON.stringify(unavailable.body)).not.toContain(stateToken);
    }

    const concurrentCreated = await request(app)
      .post(`/api/v1/projects/${projectId}/invitations`)
      .set("Cookie", devCookie)
      .set("x-csrf-token", devCsrf)
      .send({ email: `concurrent-${suffix}@test.invalid` });
    const concurrentExchangeId = randomUUID();
    const concurrentExchange = await request(app)
      .post("/api/v1/invitations/exchange")
      .send({ token: concurrentCreated.body.invitation.token, exchangeId: concurrentExchangeId });
    const concurrentCookie = (concurrentExchange.headers["set-cookie"] as string[])
      .find((value) => value.startsWith(`clarivo_invitation_exchange_${concurrentExchangeId}=`))!
      .split(";")[0]!;
    const concurrentAcceptance = await Promise.all([
      request(app)
        .post("/api/v1/invitations/accept")
        .set("Cookie", concurrentCookie)
        .set("x-clarivo-invitation-exchange", concurrentExchangeId)
        .send({ password }),
      request(app)
        .post("/api/v1/invitations/accept")
        .set("Cookie", concurrentCookie)
        .set("x-clarivo-invitation-exchange", concurrentExchangeId)
        .send({ password }),
    ]);
    expect(concurrentAcceptance.map((response) => response.status).sort()).toEqual([201, 410]);

    const existingClientInvite = await request(app)
      .post(`/api/v1/projects/${projectId}/invitations`)
      .set("Cookie", devCookie)
      .set("x-csrf-token", devCsrf)
      .send({ email: clientEmail });
    expect(existingClientInvite.status).toBe(201);
    expect(existingClientInvite.body.member).toBeNull();
    expect(existingClientInvite.body.invitation).toBeTruthy();
    const existingClientToken = existingClientInvite.body.invitation.token as string;
    const existingClientExchangeId = randomUUID();
    const existingClientExchange = await request(app)
      .post("/api/v1/invitations/exchange")
      .send({ token: existingClientToken, exchangeId: existingClientExchangeId });
    expect(existingClientExchange.status).toBe(200);
    const existingClientInviteCookie = (existingClientExchange.headers["set-cookie"] as string[])
      .find((value) => value.startsWith(`clarivo_invitation_exchange_${existingClientExchangeId}=`))!
      .split(";")[0]!;
    const existingClientAccept = await request(app)
      .post("/api/v1/invitations/accept")
      .set("Cookie", [clientCookie, existingClientInviteCookie].join("; "))
      .set("x-clarivo-invitation-exchange", existingClientExchangeId)
      .set("x-csrf-token", clientCsrf)
      .send({});
    expect(existingClientAccept.status).toBe(201);
    expect(existingClientAccept.body.user).toMatchObject({ id: clientReg.body.user.id, role: "CLIENT" });
    expect(
      await prisma.projectMember.findUnique({
        where: { projectId_userId: { projectId, userId: clientReg.body.user.id } },
      }),
    ).toMatchObject({ role: "CLIENT" });
    expect(
      await prisma.developerClientConnection.count({
        where: { developerId: devReg.body.user.id, clientId: clientReg.body.user.id, status: "ACTIVE" },
      }),
    ).toBe(1);

    const unauthenticatedExistingInvite = await request(app)
      .post(`/api/v1/projects/${projectId}/invitations`)
      .set("Cookie", devCookie)
      .set("x-csrf-token", devCsrf)
      .send({ email: `cancelled-${suffix}@test.invalid` });
    const cancelledToken = unauthenticatedExistingInvite.body.invitation.token as string;
    const cancelledExchangeId = randomUUID();
    const cancelledExchange = await request(app)
      .post("/api/v1/invitations/exchange")
      .send({ token: cancelledToken, exchangeId: cancelledExchangeId });
    const cancelledCookie = (cancelledExchange.headers["set-cookie"] as string[])
      .find((value) => value.startsWith(`clarivo_invitation_exchange_${cancelledExchangeId}=`))!
      .split(";")[0]!;
    // A canceled login leaves the short-lived HttpOnly exchange available for refresh/retry.
    expect(
      (
        await request(app)
          .get("/api/v1/invitations/current")
          .set("Cookie", cancelledCookie)
          .set("x-clarivo-invitation-exchange", cancelledExchangeId)
      ).status,
    ).toBe(200);
    expect((await request(app).post("/api/v1/auth/logout").set("Cookie", cancelledCookie)).status).toBe(401);

    const multiTabExchanges: Array<{ exchangeId: string; cookie: string; email: string }> = [];
    for (const suffixName of ["one", "two"]) {
      const created = await request(app)
        .post(`/api/v1/projects/${projectId}/invitations`)
        .set("Cookie", devCookie)
        .set("x-csrf-token", devCsrf)
        .send({ email: `multi-${suffixName}-${suffix}@test.invalid` });
      const exchangeId = randomUUID();
      const exchanged = await request(app)
        .post("/api/v1/invitations/exchange")
        .send({ token: created.body.invitation.token, exchangeId });
      const cookie = (exchanged.headers["set-cookie"] as string[])
        .find((value) => value.startsWith(`clarivo_invitation_exchange_${exchangeId}=`))!
        .split(";")[0]!;
      multiTabExchanges.push({ exchangeId, cookie, email: `multi-${suffixName}-${suffix}@test.invalid` });
    }
    const openTabInvitations = await Promise.all(
      multiTabExchanges.map((tab) => {
        return request(app)
          .get("/api/v1/invitations/current")
          .set("Cookie", multiTabExchanges.map((entry) => entry.cookie).join("; "))
          .set("x-clarivo-invitation-exchange", tab.exchangeId);
      }),
    );
    expect(openTabInvitations.map((response) => response.body.invitation.email)).toEqual([
      multiTabExchanges[0]!.email,
      multiTabExchanges[1]!.email,
    ]);

    // 10. Logout revokes session
    const logoutRes = await request(app)
      .post("/api/v1/auth/logout")
      .set("Cookie", clientCookie)
      .set("x-csrf-token", clientCsrf);
    expect(logoutRes.status).toBe(204);
    expect(
      (logoutRes.headers["set-cookie"] as string[]).some((cookie) => cookie.startsWith("clarivo_demo_dev_session=;")),
    ).toBe(false);
    const afterLogout = await request(app).get("/api/v1/auth/me").set("Cookie", clientCookie);
    expect(afterLogout.status).toBe(401);

    // 11. Session expiry is enforced & expired session is cleaned up
    const devLogin = await request(app).post("/api/v1/auth/login").send({ email: devEmail, password });
    expect(devLogin.status).toBe(200);
    const devLoginCookie = extractCookies(devLogin);
    const rawToken = extractSessionToken(devLoginCookie, "DEVELOPER");
    const hashed = createHash("sha256").update(rawToken).digest("hex");
    await prisma.session.update({ where: { id: hashed }, data: { expiresAt: new Date(Date.now() - 60_000) } });
    const expiredMe = await request(app).get("/api/v1/auth/me").set("Cookie", devLoginCookie);
    expect(expiredMe.status).toBe(401);
  });

  it("keeps real Client and Developer sessions independent in one browser and logout is role-scoped", async () => {
    const suffix = `${Date.now()}-same-browser`;
    const developer = await request(app)
      .post("/api/v1/auth/register")
      .send({
        email: `dev-${suffix}@test.invalid`,
        password: "same-browser-secure-password",
        role: "DEVELOPER",
      });
    const client = await request(app)
      .post("/api/v1/auth/register")
      .send({
        email: `client-${suffix}@test.invalid`,
        password: "same-browser-secure-password",
        role: "CLIENT",
      });
    expect(developer.status).toBe(201);
    expect(client.status).toBe(201);
    const devSet = developer.headers["set-cookie"] as string[];
    const clientSet = client.headers["set-cookie"] as string[];
    const cookie = [...devSet, ...clientSet].map((value) => value.split(";")[0]).join("; ");
    const devMe = await request(app).get("/api/v1/auth/me").set("Cookie", cookie).set("X-Clarivo-Portal", "developer");
    const clientMe = await request(app).get("/api/v1/auth/me").set("Cookie", cookie).set("X-Clarivo-Portal", "client");
    expect(devMe.body.user.id).toBe(developer.body.user.id);
    expect(clientMe.body.user.id).toBe(client.body.user.id);
    const clientCsrf = clientSet
      .find((value) => value.startsWith("clarivo_client_csrf="))!
      .split(";")[0]!
      .split("=")[1]!;
    const logout = await request(app)
      .post("/api/v1/auth/logout")
      .set("Cookie", cookie)
      .set("X-Clarivo-Portal", "client")
      .set("X-CSRF-Token", clientCsrf);
    expect(logout.status).toBe(204);
    const afterClientLogout = await request(app)
      .get("/api/v1/auth/me")
      .set("Cookie", cookie)
      .set("X-Clarivo-Portal", "developer");
    expect(afterClientLogout.status).toBe(200);
    expect(afterClientLogout.body.user.id).toBe(developer.body.user.id);
    const clientAfterLogout = await request(app)
      .get("/api/v1/auth/me")
      .set("Cookie", cookie)
      .set("X-Clarivo-Portal", "client");
    expect(clientAfterLogout.status).toBe(401);
  });
});
