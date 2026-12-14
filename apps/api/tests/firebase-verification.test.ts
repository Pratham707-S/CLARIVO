import { beforeEach, describe, expect, it, vi } from "vitest";

const adminMocks = vi.hoisted(() => ({
  getApps: vi.fn(() => [] as unknown[]),
  initializeApp: vi.fn((_options: unknown, name: string) => ({ name })),
  cert: vi.fn((account: unknown) => ({ account })),
  verifyIdToken: vi.fn(),
}));

vi.mock("firebase-admin/app", () => ({
  getApps: adminMocks.getApps,
  initializeApp: adminMocks.initializeApp,
  cert: adminMocks.cert,
}));
vi.mock("firebase-admin/auth", () => ({ getAuth: vi.fn(() => ({ verifyIdToken: adminMocks.verifyIdToken })) }));

import type { Env } from "../src/config/env.js";
import { getFirebaseClientConfig, verifyFirebaseIdToken } from "../src/integrations/firebase.js";

const serviceAccount = {
  project_id: "clarivo-test-project",
  client_email: "firebase-admin@example.test",
  private_key: "test-only-private-key\\nsecond-line",
};
const env = {
  FIREBASE_API_KEY: "public-test-api-key",
  FIREBASE_SERVICE_ACCOUNT: JSON.stringify(serviceAccount),
} as Env;

describe("Firebase Admin integration", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    adminMocks.getApps.mockReturnValue([]);
  });

  it("initializes Admin from server configuration and exposes only public client configuration", async () => {
    const clientConfig = getFirebaseClientConfig(env);
    expect(clientConfig).toEqual({
      apiKey: "public-test-api-key",
      authDomain: "clarivo-test-project.firebaseapp.com",
      projectId: "clarivo-test-project",
    });
    expect(JSON.stringify(clientConfig)).not.toContain("private_key");
    adminMocks.verifyIdToken.mockResolvedValue({
      uid: "trusted-uid",
      email: "person@example.test",
      email_verified: true,
    });
    await verifyFirebaseIdToken(env, "test-id-token");
    expect(adminMocks.cert).toHaveBeenCalledWith(
      expect.objectContaining({
        projectId: "clarivo-test-project",
        clientEmail: "firebase-admin@example.test",
        privateKey: "test-only-private-key\nsecond-line",
      }),
    );
  });

  it("asks Firebase Admin to verify signature, issuer, audience, expiry and revocation", async () => {
    adminMocks.verifyIdToken.mockResolvedValue({
      uid: "trusted-uid",
      email: "person@example.test",
      email_verified: true,
    });
    await expect(verifyFirebaseIdToken(env, "test-id-token")).resolves.toEqual({
      uid: "trusted-uid",
      email: "person@example.test",
    });
    expect(adminMocks.verifyIdToken).toHaveBeenCalledWith("test-id-token", true);
  });

  it("rejects unverified emails and maps invalid, expired or revoked tokens to unauthorized", async () => {
    adminMocks.verifyIdToken.mockResolvedValue({
      uid: "trusted-uid",
      email: "person@example.test",
      email_verified: false,
    });
    await expect(verifyFirebaseIdToken(env, "unverified-token")).rejects.toMatchObject({
      code: "FIREBASE_EMAIL_UNVERIFIED",
      statusCode: 403,
    });
    for (const message of ["expired", "revoked", "bad signature", "wrong audience"]) {
      adminMocks.verifyIdToken.mockRejectedValueOnce(new Error(message));
      await expect(verifyFirebaseIdToken(env, "invalid-token")).rejects.toMatchObject({
        code: "INVALID_FIREBASE_TOKEN",
        statusCode: 401,
      });
    }
  });

  it("fails closed on missing or malformed server configuration", async () => {
    await expect(verifyFirebaseIdToken({} as Env, "some-id-token")).rejects.toMatchObject({
      code: "FIREBASE_NOT_CONFIGURED",
      statusCode: 503,
    });
    expect(() =>
      getFirebaseClientConfig({ FIREBASE_API_KEY: "public-key", FIREBASE_SERVICE_ACCOUNT: "{}" } as Env),
    ).toThrow(expect.objectContaining({ code: "FIREBASE_NOT_CONFIGURED", statusCode: 503 }));
  });
});
