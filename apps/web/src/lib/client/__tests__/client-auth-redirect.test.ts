import { describe, expect, it } from "vitest";
import { getSafeRedirectTarget, resolveAuthRedirectContext } from "@/components/onboarding/AuthFormCard";
import type { StoredIntakeSession } from "../intake-session-store";
import { roleAwareRedirect } from "../auth-redirect";

const MOCK_PUBLIC_INTAKE: StoredIntakeSession = {
  mode: "public",
  sessionId: "sess-1",
  sessionToken: "tok-secret-1",
  projectId: "proj-agreement-1",
  projectName: "FitZone Gym Management",
  session: {
    id: "sess-1",
    projectId: "proj-agreement-1",
    clientUserId: null,
    status: "ACTIVE",
    pausedReason: null,
    stateVersion: 3,
    currentQuestion: null,
    remainingCriticalBlockers: 0,
  },
  requirements: [],
  report: null,
  lastInterpretation: null,
  messages: [],
  updatedAt: "2026-12-08T00:00:00.000Z",
};

describe("Client Agreement auth redirect and claim resolution", () => {
  it("preserves Client Agreement redirect and triggers claim when query next is present", () => {
    const res = resolveAuthRedirectContext({
      queryNext: "/client/agreement?projectId=proj-agreement-1",
      claimIntakeFlag: true,
      storedIntake: MOCK_PUBLIC_INTAKE,
      pendingContext: null,
    });

    expect(res.redirectTarget).toBe("/client/agreement?projectId=proj-agreement-1");
    expect(res.shouldClaimIntake).toBe(true);
    expect(res.claimSessionId).toBe("sess-1");
    expect(res.claimSessionToken).toBe("tok-secret-1");
  });

  it("never sends a public intake client to Developer /dashboard even if query next is missing", () => {
    const res = resolveAuthRedirectContext({
      queryNext: null,
      claimIntakeFlag: false,
      storedIntake: MOCK_PUBLIC_INTAKE,
      pendingContext: {
        next: "/client/agreement?projectId=proj-agreement-1",
        sessionId: "sess-1",
        sessionToken: "tok-secret-1",
        projectId: "proj-agreement-1",
        savedAt: Date.now(),
      },
    });

    expect(res.redirectTarget).toBe("/client/agreement?projectId=proj-agreement-1");
    expect(res.shouldClaimIntake).toBe(true);
  });

  it("keeps normal Developer signup and login redirecting to /dashboard without claiming", () => {
    const res = resolveAuthRedirectContext({
      queryNext: null,
      claimIntakeFlag: false,
      storedIntake: null,
      pendingContext: null,
    });

    expect(res.redirectTarget).toBe("/dashboard");
    expect(res.shouldClaimIntake).toBe(false);
  });

  it("rejects open redirect targets", () => {
    expect(getSafeRedirectTarget("//evil.example/steal")).toBe("/dashboard");
    expect(getSafeRedirectTarget("https://evil.example")).toBe("/dashboard");
    expect(getSafeRedirectTarget("/\\evil")).toBe("/dashboard");
  });

  it("keeps nested destinations within the authenticated account portal", () => {
    expect(roleAwareRedirect("/dashboard/requirements?projectId=p1", "CLIENT")).toEqual({
      path: "/client/home",
      mismatched: true,
    });
    expect(roleAwareRedirect("/client/brief?projectId=p1", "DEVELOPER")).toEqual({
      path: "/dashboard",
      mismatched: true,
    });
    expect(roleAwareRedirect("/client/brief?projectId=p1", "CLIENT")).toEqual({
      path: "/client/brief?projectId=p1",
      mismatched: false,
    });
    expect(roleAwareRedirect("/dashboard/requirements", "DEVELOPER")).toEqual({
      path: "/dashboard/requirements",
      mismatched: false,
    });
    expect(roleAwareRedirect("/pricing?checkout=freelancer&cycle=YEARLY", "DEVELOPER")).toEqual({
      path: "/pricing?checkout=freelancer&cycle=YEARLY",
      mismatched: false,
    });
    expect(roleAwareRedirect("/pricing?checkout=freelancer&cycle=YEARLY", "CLIENT")).toEqual({
      path: "/pricing?billingError=developer-required",
      mismatched: true,
    });
    expect(roleAwareRedirect("https://evil.example/path", "CLIENT")).toEqual({
      path: "/client/home",
      mismatched: true,
    });
  });
});
