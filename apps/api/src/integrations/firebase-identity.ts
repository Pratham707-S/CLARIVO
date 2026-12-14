import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { AppError } from "../http/errors.js";
import type { VerifiedGoogleIdentity } from "../application/auth.js";

export type FirebaseClientConfig = { apiKey: string; authDomain: string; projectId: string };
export interface FirebaseIdentityProvider {
  getClientConfig(): FirebaseClientConfig;
  verifyGoogleIdToken(idToken: string): Promise<VerifiedGoogleIdentity>;
}

export function googleIdentityFromClaims(decoded: {
  uid: string;
  email?: string;
  email_verified?: boolean;
  name?: unknown;
  firebase?: { sign_in_provider?: string };
}): VerifiedGoogleIdentity {
  if (decoded.firebase?.sign_in_provider !== "google.com") {
    throw new AppError("FIREBASE_PROVIDER_NOT_ALLOWED", "Use Google to sign in to CLARIVO.", 403);
  }
  if (!decoded.email || decoded.email_verified !== true) {
    throw new AppError("FIREBASE_EMAIL_NOT_VERIFIED", "Verify your Google email before continuing.", 403);
  }
  return {
    uid: decoded.uid,
    email: decoded.email,
    ...(typeof decoded.name === "string" ? { name: decoded.name } : {}),
    provider: "google.com",
  };
}

type FirebaseIdentityEnv = {
  FIREBASE_WEB_API_KEY?: string | undefined;
  FIREBASE_AUTH_DOMAIN?: string | undefined;
  FIREBASE_PROJECT_ID?: string | undefined;
  FIREBASE_SERVICE_ACCOUNT_JSON?: string | undefined;
};

export function createFirebaseIdentityProvider(env: FirebaseIdentityEnv): FirebaseIdentityProvider {
  function clientConfig(): FirebaseClientConfig {
    const { FIREBASE_WEB_API_KEY: apiKey, FIREBASE_AUTH_DOMAIN: authDomain, FIREBASE_PROJECT_ID: projectId } = env;
    if (!apiKey || !authDomain || !projectId) {
      throw new AppError("FIREBASE_NOT_CONFIGURED", "Google sign-in is not configured yet.", 503);
    }
    return { apiKey, authDomain, projectId };
  }

  function adminAuth() {
    if (!env.FIREBASE_SERVICE_ACCOUNT_JSON) {
      throw new AppError("FIREBASE_NOT_CONFIGURED", "Google sign-in is not configured yet.", 503);
    }
    let credentials: { project_id?: string; client_email?: string; private_key?: string };
    try {
      credentials = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT_JSON) as typeof credentials;
    } catch {
      throw new AppError("FIREBASE_NOT_CONFIGURED", "Google sign-in is not configured yet.", 503);
    }
    if (!credentials.project_id || !credentials.client_email || !credentials.private_key) {
      throw new AppError("FIREBASE_NOT_CONFIGURED", "Google sign-in is not configured yet.", 503);
    }
    if (env.FIREBASE_PROJECT_ID && env.FIREBASE_PROJECT_ID !== credentials.project_id) {
      throw new AppError("FIREBASE_NOT_CONFIGURED", "Google sign-in project settings do not match.", 503);
    }
    const app =
      getApps().find((candidate) => candidate.name === "clarivo-google-identity") ??
      initializeApp(
        {
          credential: cert({
            projectId: credentials.project_id,
            clientEmail: credentials.client_email,
            privateKey: credentials.private_key.replace(/\\n/g, "\n"),
          }),
        },
        "clarivo-google-identity",
      );
    return getAuth(app);
  }

  return {
    getClientConfig: clientConfig,
    async verifyGoogleIdToken(idToken) {
      if (!idToken || idToken.length > 12_000) {
        throw new AppError("INVALID_FIREBASE_TOKEN", "Google sign-in could not be verified. Try again.", 401);
      }
      let decoded;
      try {
        decoded = await adminAuth().verifyIdToken(idToken, true);
      } catch {
        throw new AppError("INVALID_FIREBASE_TOKEN", "Google sign-in could not be verified. Try again.", 401);
      }
      return googleIdentityFromClaims(decoded);
    },
  };
}
