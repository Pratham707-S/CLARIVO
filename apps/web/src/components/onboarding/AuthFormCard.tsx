"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { motion, useReducedMotion } from "framer-motion";
import { AlertCircle, ArrowLeft, ArrowRight, Eye, EyeOff, Loader2, Lock, Mail } from "lucide-react";
import { CenterLightBeam } from "@/components/backgrounds/CenterLightBeam";
import { ExperimentABackground } from "@/components/backgrounds/ExperimentABackground";
import { ClarivoLogo } from "@/components/shared/ClarivoLogo";
import { ClarivoApiError, clarivoApi } from "@/lib/api";
import { publicIntakeApi } from "@/lib/api/intake-endpoints";
import {
  clearPendingClientAuthContext,
  loadPendingClientAuthContext,
  loadStoredIntakeSession,
  savePendingClientAuthContext,
  saveStoredIntakeSession,
  type PendingClientAuthContext,
  type StoredIntakeSession,
} from "@/lib/client/intake-session-store";
import { roleAwareRedirect } from "@/lib/client/auth-redirect";

interface AuthFormCardProps {
  mode: "login" | "signup";
}

export function getSafeRedirectTarget(rawNext: string | null): string {
  if (!rawNext || !rawNext.startsWith("/") || rawNext.startsWith("//") || rawNext.includes("\\")) {
    return "/dashboard";
  }
  return rawNext;
}

export function resolveAuthRedirectContext(params: {
  queryNext: string | null;
  claimIntakeFlag: boolean;
  storedIntake: StoredIntakeSession | null;
  pendingContext: PendingClientAuthContext | null;
}): {
  redirectTarget: string;
  shouldClaimIntake: boolean;
  claimSessionId: string | null;
  claimSessionToken: string | null;
} {
  const { queryNext, claimIntakeFlag, storedIntake, pendingContext } = params;
  const hasPublicIntake = Boolean(storedIntake?.mode === "public" && storedIntake.sessionToken);
  const hasPendingClaim = Boolean(pendingContext?.sessionId && pendingContext?.sessionToken);

  const fallbackClientTarget =
    pendingContext?.next ??
    (hasPublicIntake && storedIntake?.projectId
      ? `/client/agreement?projectId=${encodeURIComponent(storedIntake.projectId)}`
      : null);

  let redirectTarget = getSafeRedirectTarget(queryNext ?? fallbackClientTarget);
  if (redirectTarget === "/dashboard" && fallbackClientTarget) {
    redirectTarget = getSafeRedirectTarget(fallbackClientTarget);
  }
  const claimSessionId = storedIntake?.sessionId ?? pendingContext?.sessionId ?? null;
  const claimSessionToken = storedIntake?.sessionToken ?? pendingContext?.sessionToken ?? null;
  const shouldClaimIntake = Boolean(
    claimSessionId &&
    claimSessionToken &&
    (hasPublicIntake || hasPendingClaim || claimIntakeFlag || redirectTarget.startsWith("/client")),
  );

  return { redirectTarget, shouldClaimIntake, claimSessionId, claimSessionToken };
}

export function AuthFormCard({ mode }: AuthFormCardProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const prefersReducedMotion = useReducedMotion();

  const isLogin = mode === "login";
  const urlNext =
    searchParams.get("next") ??
    (typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("next") : null);
  const pendingClientContext = typeof window !== "undefined" ? loadPendingClientAuthContext() : null;
  const safeNext = getSafeRedirectTarget(urlNext ?? pendingClientContext?.next ?? null);
  const claimIntake =
    searchParams.get("claimIntake") === "1" ||
    (typeof window !== "undefined" && new URLSearchParams(window.location.search).get("claimIntake") === "1") ||
    Boolean(pendingClientContext?.sessionToken);
  const urlRole = searchParams.get("role")?.toLowerCase();
  const initialRole: "DEVELOPER" | "CLIENT" =
    urlRole === "client" || safeNext.startsWith("/client") || claimIntake ? "CLIENT" : "DEVELOPER";

  const nextParams = new URLSearchParams();
  if (urlNext || pendingClientContext?.next) nextParams.set("next", safeNext);
  if (claimIntake) nextParams.set("claimIntake", "1");
  nextParams.set("role", initialRole === "CLIENT" ? "client" : "developer");
  const nextQuery = `?${nextParams.toString()}`;

  if (typeof window !== "undefined" && urlNext && urlNext.startsWith("/client") && claimIntake) {
    const currentStored = loadStoredIntakeSession();
    if (!pendingClientContext) {
      savePendingClientAuthContext({
        next: safeNext,
        ...(currentStored?.sessionId ? { sessionId: currentStored.sessionId } : {}),
        ...(currentStored?.sessionToken ? { sessionToken: currentStored.sessionToken } : {}),
        ...(currentStored?.projectId ? { projectId: currentStored.projectId } : {}),
      });
    }
  }

  const [accountRole] = useState<"DEVELOPER" | "CLIENT">(initialRole);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [linkGoogleMode, setLinkGoogleMode] = useState(false);
  const [coldStartNotice, setColdStartNotice] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function finishAuthenticatedLogin() {
    let verifiedRole: "DEVELOPER" | "CLIENT" = "DEVELOPER";
    try {
      const me = await clarivoApi.auth.me();
      verifiedRole = me.user.role === "CLIENT" ? "CLIENT" : "DEVELOPER";
    } catch {
      setSubmitting(false);
      setGoogleBusy(false);
      setError("Authentication succeeded, but the browser session was not saved. Please allow cookies and retry.");
      return;
    }

    const storedIntake = loadStoredIntakeSession();
    const pendingContext = loadPendingClientAuthContext();
    const resolved = resolveAuthRedirectContext({
      queryNext: urlNext,
      claimIntakeFlag: claimIntake,
      storedIntake,
      pendingContext,
    });
    const roleRedirect = roleAwareRedirect(
      urlNext ?? (resolved.shouldClaimIntake ? resolved.redirectTarget : null),
      verifiedRole,
    );
    let redirectTarget = roleRedirect.path;
    if (roleRedirect.mismatched) {
      setError(
        verifiedRole === "CLIENT"
          ? "This account is a Client account, so we opened your Client Portal. Use a Developer account to access the Developer Portal."
          : "This account is a Developer account, so we opened your Developer Portal. Use a Client account to access the Client Portal.",
      );
    }

    if (resolved.shouldClaimIntake && resolved.claimSessionId && resolved.claimSessionToken) {
      try {
        const claimed = await publicIntakeApi.claim(
          resolved.claimSessionId,
          resolved.claimSessionToken,
          redirectTarget.startsWith("/client") ? redirectTarget : undefined,
        );
        if (storedIntake) {
          const rest = { ...storedIntake };
          delete rest.sessionToken;
          saveStoredIntakeSession({
            ...rest,
            mode: "authenticated",
            projectId: claimed.projectId,
            updatedAt: new Date().toISOString(),
          });
        }
        clearPendingClientAuthContext();
        if (claimed.redirectTo) redirectTarget = getSafeRedirectTarget(claimed.redirectTo);
        else if (!redirectTarget.includes("projectId=")) {
          const sep = redirectTarget.includes("?") ? "&" : "?";
          redirectTarget = `${redirectTarget}${sep}projectId=${encodeURIComponent(claimed.projectId)}`;
        }
      } catch (claimErr) {
        if (claimErr instanceof ClarivoApiError) {
          setSubmitting(false);
          setGoogleBusy(false);
          setError(claimErr.message);
          return;
        }
      }
    } else if (redirectTarget.startsWith("/client")) {
      clearPendingClientAuthContext();
    }

    setSubmitting(false);
    setGoogleBusy(false);
    router.push(redirectTarget);
    router.refresh();
  }

  async function googleCredential() {
    const config = await clarivoApi.auth.firebaseConfig();
    const [
      { getApps, initializeApp },
      { browserSessionPersistence, getAuth, GoogleAuthProvider, setPersistence, signInWithPopup },
    ] = await Promise.all([import("firebase/app"), import("firebase/auth")]);
    const app = getApps().find((item) => item.name === "clarivo-google") ?? initializeApp(config, "clarivo-google");
    const auth = getAuth(app);
    await setPersistence(auth, browserSessionPersistence);
    const result = await signInWithPopup(auth, new GoogleAuthProvider());
    return { auth, idToken: await result.user.getIdToken(), displayName: result.user.displayName };
  }

  async function handleGoogleSignIn() {
    setLinkGoogleMode(false);
    setSubmitting(true);
    setGoogleBusy(true);
    setError(null);
    try {
      const credential = await googleCredential();
      try {
        await clarivoApi.auth.firebaseSignIn({
          idToken: credential.idToken,
          role: accountRole,
          ...(credential.displayName ? { name: credential.displayName } : {}),
        });
        await finishAuthenticatedLogin();
      } finally {
        const { signOut } = await import("firebase/auth");
        await signOut(credential.auth).catch(() => undefined);
      }
    } catch (err) {
      setSubmitting(false);
      setGoogleBusy(false);
      if (err instanceof ClarivoApiError && err.code === "FIREBASE_ACCOUNT_LINK_REQUIRED") {
        setError(
          "This email already has a CLARIVO password account. Sign in with your password, then choose Link Google account.",
        );
      } else if (typeof err === "object" && err !== null && "code" in err && err.code === "auth/popup-closed-by-user") {
        setError("Google sign-in was cancelled. You can try again or use your password.");
      } else if (err instanceof ClarivoApiError) {
        setError(err.message);
      } else {
        setError("Google sign-in could not be completed. Please retry or use your password.");
      }
    }
  }

  async function handleGoogleLink() {
    const normalizedEmail = email.trim();
    if (!normalizedEmail || !password) {
      setError("Enter your existing CLARIVO email and password before linking Google.");
      return;
    }
    setSubmitting(true);
    setGoogleBusy(true);
    setError(null);
    try {
      await clarivoApi.auth.login({ email: normalizedEmail, password });
      const current = await clarivoApi.auth.me();
      if (current.user.role !== accountRole) {
        throw new Error("ROLE_MISMATCH");
      }
      const credential = await googleCredential();
      try {
        await clarivoApi.auth.firebaseLink(credential.idToken);
        await finishAuthenticatedLogin();
      } finally {
        const { signOut } = await import("firebase/auth");
        await signOut(credential.auth).catch(() => undefined);
      }
    } catch (err) {
      setSubmitting(false);
      setGoogleBusy(false);
      if (err instanceof ClarivoApiError) setError(err.message);
      else if (err instanceof Error && err.message === "ROLE_MISMATCH") {
        setError(
          "This password belongs to a different account role. Open the matching Client or Developer sign-in page to link Google.",
        );
      } else if (typeof err === "object" && err !== null && "code" in err && err.code === "auth/popup-closed-by-user") {
        setError("Google account linking was cancelled. Your password account is unchanged.");
      } else setError("Could not link Google. Check your password and use the same verified email address.");
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalizedEmail = email.trim();

    if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setError("Please enter a valid email address.");
      return;
    }
    if (password.length < 12) {
      setError("Password must be at least 12 characters long.");
      return;
    }

    setSubmitting(true);
    setColdStartNotice(false);
    setError(null);

    const coldStartTimer = setTimeout(() => setColdStartNotice(true), 4000);

    try {
      if (isLogin) {
        await clarivoApi.auth.login({ email: normalizedEmail, password });
      } else {
        await clarivoApi.auth.register({
          email: normalizedEmail,
          password,
          role: accountRole,
          ...(name.trim() ? { name: name.trim() } : {}),
        });
      }
    } catch (err) {
      clearTimeout(coldStartTimer);
      setColdStartNotice(false);
      setSubmitting(false);

      if (err instanceof ClarivoApiError) {
        if (err.status === 401) {
          setError("Invalid email or password. Please check your credentials and try again.");
        } else if (err.status === 404) {
          setError("No account found for that email. Please create an account first.");
        } else if (err.status === 409) {
          setError("An account with this email already exists. Try signing in instead.");
        } else if (err.status >= 500) {
          setError("Backend is waking up from cold start or temporarily unavailable. Please retry in a moment.");
        } else {
          setError(err.message);
        }
      } else {
        setError("Unable to reach the authentication service. Please check your connection and retry.");
      }
      return;
    }

    clearTimeout(coldStartTimer);
    setColdStartNotice(false);
    await finishAuthenticatedLogin();
  }

  return (
    <div className="relative min-h-dvh w-full overflow-x-hidden">
      <ExperimentABackground paused />
      <CenterLightBeam refined className="top-[180px] sm:top-[220px] z-0" />

      <header className="relative z-20 mx-auto flex w-full max-w-[1120px] items-center justify-between px-5 pt-6 sm:px-8">
        <ClarivoLogo href="/" />
        <Link
          href="/get-started"
          className="inline-flex items-center gap-1.5 rounded-full border border-white/90 bg-white/75 px-3.5 py-2 text-[13px] font-medium text-[#10152E] shadow-xs backdrop-blur-md transition-colors hover:bg-white hover:text-[#2563EB]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Role Selection</span>
        </Link>
      </header>

      <main className="relative z-10 mx-auto flex min-h-[calc(100dvh-84px)] w-full max-w-[460px] flex-col items-center justify-center px-5 py-10">
        <motion.section
          initial={prefersReducedMotion ? false : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          className="w-full rounded-[24px] border border-white/90 bg-[linear-gradient(145deg,rgba(255,255,255,0.82)_0%,rgba(238,242,255,0.68)_55%,rgba(221,214,254,0.48)_100%)] p-6 shadow-[0_22px_54px_-18px_rgba(37,99,235,0.2),inset_0_1px_0_rgba(255,255,255,0.95)] backdrop-blur-xl sm:p-8"
        >
          <p className="text-[11px] font-bold tracking-[0.14em] text-[#2563EB] uppercase">
            {isLogin ? "Welcome Back" : "Create Workspace"}
          </p>
          <h1 className="mt-2 font-display text-2xl font-bold tracking-[-0.02em] text-[#10152E] sm:text-[28px]">
            {isLogin
              ? "Sign in to CLARIVO"
              : accountRole === "CLIENT"
                ? "Create your Client account"
                : "Create your Developer workspace"}
          </h1>
          <p className="mt-1.5 text-[13.5px] leading-relaxed text-[#526080]">
            {isLogin
              ? "Access your AI Business Analyst workspace, client interviews, and requirement briefs."
              : accountRole === "CLIENT"
                ? "Describe your idea and build a clear project plan with CLARIVO."
                : "Turn client conversations into evidence-backed project blueprints."}
          </p>
          {claimIntake || safeNext.startsWith("/client") ? (
            <p className="mt-2.5 rounded-xl border border-indigo-200/80 bg-indigo-50/80 px-3 py-2 text-[12px] font-medium text-[#3730a3]">
              Sign in or create a client account to connect your discovery project and review agreements.
            </p>
          ) : null}

          <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
            <button
              type="button"
              onClick={() => void handleGoogleSignIn()}
              disabled={submitting}
              className="inline-flex w-full cursor-pointer items-center justify-center gap-3 rounded-full border border-white/95 bg-white/90 px-5 py-3 text-[14px] font-semibold text-[#10152E] shadow-xs transition hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {googleBusy && !linkGoogleMode ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <span aria-hidden className="font-bold text-[#4285F4]">
                  G
                </span>
              )}
              {googleBusy && !linkGoogleMode ? "Connecting to Google..." : "Continue with Google"}
            </button>
            <div className="flex items-center gap-3 py-0.5 text-[11px] font-medium text-[#718096]">
              <span className="h-px flex-1 bg-slate-200" />
              <span>OR USE EMAIL</span>
              <span className="h-px flex-1 bg-slate-200" />
            </div>
            {!isLogin ? (
              <div className="space-y-3">
                <div>
                  <label htmlFor="auth-name" className="block text-[12.5px] font-semibold text-[#10152E]">
                    Display Name <span className="font-normal text-[#64748b]">(optional)</span>
                  </label>
                  <input
                    id="auth-name"
                    name="name"
                    type="text"
                    autoComplete="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={accountRole === "CLIENT" ? "e.g. Ramesh" : "e.g. Pratham (MATRIX)"}
                    className="mt-1.5 w-full rounded-xl border border-white/95 bg-white/85 px-3.5 py-2.5 text-[14px] text-[#10152E] shadow-2xs placeholder:text-slate-400 focus:border-[#2563EB] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>
            ) : null}

            <div>
              <label htmlFor="auth-email" className="block text-[12.5px] font-semibold text-[#10152E]">
                {accountRole === "CLIENT" ? "Email address" : "Work Email"}
              </label>
              <div className="relative mt-1.5">
                <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="auth-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@studio.com"
                  className="w-full rounded-xl border border-white/95 bg-white/85 py-2.5 pr-3.5 pl-10 text-[14px] text-[#10152E] shadow-2xs placeholder:text-slate-400 focus:border-[#2563EB] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="auth-password" className="block text-[12.5px] font-semibold text-[#10152E]">
                  Password
                </label>
                {!isLogin ? <span className="text-[11.5px] text-[#526080]">Min. 12 characters</span> : null}
              </div>
              <div className="relative mt-1.5">
                <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="auth-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete={isLogin ? "current-password" : "new-password"}
                  required
                  minLength={12}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter at least 12 characters"
                  className="w-full rounded-xl border border-white/95 bg-white/85 py-2.5 pr-10 pl-10 text-[14px] text-[#10152E] shadow-2xs placeholder:text-slate-400 focus:border-[#2563EB] focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer rounded-md p-1 text-slate-500 hover:bg-slate-100 hover:text-[#10152E]"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {isLogin ? (
              <button
                type="button"
                onClick={() => {
                  setLinkGoogleMode(true);
                  void handleGoogleLink();
                }}
                disabled={submitting}
                className="w-full cursor-pointer text-left text-[12px] font-semibold text-[#315be8] hover:underline disabled:opacity-60"
              >
                {googleBusy && linkGoogleMode
                  ? "Linking Google account..."
                  : "Link Google to my existing password account"}
              </button>
            ) : null}

            {coldStartNotice ? (
              <div className="rounded-xl border border-blue-200/80 bg-blue-50/85 p-3 text-[12.5px] text-[#1e3a8a]">
                Backend instance is waking up from cold start — holding your sign-in request...
              </div>
            ) : null}

            {error ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50/90 p-3 text-[12.5px] text-rose-800"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <span>{error}</span>
              </div>
            ) : null}

            <button
              type="submit"
              disabled={submitting}
              className="mt-2 inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[linear-gradient(135deg,#2563EB_0%,#7047EB_100%)] px-5 py-3 text-[14px] font-semibold text-white shadow-[0_10px_24px_-6px_rgba(37,99,235,0.45),inset_0_1px_0_rgba(255,255,255,0.3)] transition-all duration-200 hover:-translate-y-0.5 hover:brightness-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB] disabled:cursor-not-allowed disabled:opacity-65 disabled:hover:translate-y-0"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>{isLogin ? "Signing in..." : "Creating account..."}</span>
                </>
              ) : (
                <>
                  <span>{isLogin ? "Sign In" : "Create Account"}</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>

          <div className="mt-6 border-t border-white/75 pt-4 text-center text-[13px] text-[#526080]">
            {isLogin ? (
              <>
                New to CLARIVO?{" "}
                <Link href={`/signup${nextQuery}`} className="font-semibold text-[#2563EB] hover:underline">
                  Create an account
                </Link>
              </>
            ) : (
              <>
                Already have an account?{" "}
                <Link href={`/login${nextQuery}`} className="font-semibold text-[#2563EB] hover:underline">
                  Sign in
                </Link>
              </>
            )}
          </div>
        </motion.section>
      </main>
    </div>
  );
}
