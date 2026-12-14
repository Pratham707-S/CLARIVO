import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import type { Env } from "../config/env.js";
import { AppError } from "../http/errors.js";

type FirebaseServiceAccount = { project_id: string; client_email: string; private_key: string };

function getFirebaseServiceAccount(env: Env): FirebaseServiceAccount {
  if (!env.FIREBASE_SERVICE_ACCOUNT) {
    throw new AppError("FIREBASE_NOT_CONFIGURED", "Firebase authentication is not configured.", 503);
  }
  let serviceAccount: FirebaseServiceAccount;
  try {
    serviceAccount = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT) as FirebaseServiceAccount;
  } catch {
    throw new AppError("FIREBASE_NOT_CONFIGURED", "Firebase service account configuration is invalid.", 503);
  }
  if (
    typeof serviceAccount.project_id !== "string" ||
    typeof serviceAccount.client_email !== "string" ||
    typeof serviceAccount.private_key !== "string" ||
    !serviceAccount.project_id.trim() ||
    !serviceAccount.client_email.trim() ||
    !serviceAccount.private_key.trim()
  ) {
    throw new AppError("FIREBASE_NOT_CONFIGURED", "Firebase service account configuration is incomplete.", 503);
  }
  return serviceAccount;
}

export function getFirebaseClientConfig(env: Env) {
  if (!env.FIREBASE_API_KEY) {
    throw new AppError("FIREBASE_NOT_CONFIGURED", "Firebase authentication is not configured.", 503);
  }
  const { project_id: projectId } = getFirebaseServiceAccount(env);
  return { apiKey: env.FIREBASE_API_KEY, authDomain: `${projectId}.firebaseapp.com`, projectId };
}

function getFirebaseAuth(env: Env) {
  const existing = getApps().find((app) => app.name === "clarivo-auth");
  if (existing) return getAuth(existing);
  const serviceAccount = getFirebaseServiceAccount(env);
  const app = initializeApp(
    {
      projectId: serviceAccount.project_id,
      credential: cert({
        projectId: serviceAccount.project_id,
        clientEmail: serviceAccount.client_email,
        privateKey: serviceAccount.private_key.replace(/\\n/g, "\n"),
      }),
    },
    "clarivo-auth",
  );
  return getAuth(app);
}

export async function verifyFirebaseIdToken(env: Env, idToken: string): Promise<{ uid: string; email: string }> {
  try {
    const decoded = await getFirebaseAuth(env).verifyIdToken(idToken, true);
    if (!decoded.uid || !decoded.email || decoded.email_verified !== true) {
      throw new AppError(
        "FIREBASE_EMAIL_UNVERIFIED",
        "Verify your email address with Firebase before signing in.",
        403,
      );
    }
    return { uid: decoded.uid, email: decoded.email };
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError("INVALID_FIREBASE_TOKEN", "The Firebase ID token is invalid or expired.", 401);
  }
}
