"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertCircle, ArrowRight, Loader2, Lock, Mail } from "lucide-react";
import { CenterLightBeam } from "@/components/backgrounds/CenterLightBeam";
import { ExperimentABackground } from "@/components/backgrounds/ExperimentABackground";
import { ClarivoLogo } from "@/components/shared/ClarivoLogo";
import { ClarivoApiError, clarivoApi, type ProjectInvitation } from "@/lib/api";
import {
  beginInvitationExchange,
  clearInvitationExchange,
  invitationSignInHref,
  invitationUrlWithoutToken,
  readInvitationExchange,
  updateInvitationExchangeExpiry,
} from "@/lib/client/invitation-security";

export function AcceptInviteClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialToken = useRef(searchParams.get("token")?.trim() ?? "");
  const initializationStarted = useRef(false);
  const [invitation, setInvitation] = useState<ProjectInvitation | null>(null);
  const [signedInClient, setSignedInClient] = useState(false);
  const [signedInMismatch, setSignedInMismatch] = useState(false);
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsSignIn, setNeedsSignIn] = useState(false);
  const [exchangeId, setExchangeId] = useState<string | null>(null);

  useEffect(() => {
    if (initializationStarted.current) return;
    initializationStarted.current = true;
    const token = initialToken.current || new URLSearchParams(window.location.hash.slice(1)).get("token")?.trim() || "";
    if (token) {
      // The emailed invitation link is a bearer credential. Remove it from the
      // address bar/history before making any follow-up request or rendering links.
      window.history.replaceState(window.history.state, "", invitationUrlWithoutToken(window.location.href));
    }
    initialToken.current = "";
    const storage = window.sessionStorage;
    let request: Promise<{ invitation: ProjectInvitation }>;
    if (token) {
      const context = beginInvitationExchange(storage, window.crypto.randomUUID());
      setExchangeId(context.exchangeId);
      request = clarivoApi.invitations.exchange(token, context.exchangeId).then((result) => {
        updateInvitationExchangeExpiry(storage, context.exchangeId, result.invitation.expiresAt);
        return result;
      });
    } else {
      const context = readInvitationExchange(storage);
      if (!context) {
        setError("This invitation link is missing or expired. Reopen the original invitation email to continue.");
        setLoading(false);
        return;
      }
      setExchangeId(context.exchangeId);
      request = clarivoApi.invitations.current(context.exchangeId);
    }
    void request
      .then(async (result) => {
        setInvitation(result.invitation);
        try {
          const me = await clarivoApi.auth.me();
          const matches =
            me.user.role === "CLIENT" && me.user.email.toLowerCase() === result.invitation.email.toLowerCase();
          setSignedInClient(matches);
          setSignedInMismatch(!matches);
        } catch {
          setSignedInClient(false);
        }
      })
      .catch((cause) => {
        if (
          cause instanceof ClarivoApiError &&
          ["INVITATION_INVALID", "INVITATION_EXCHANGE_REQUIRED"].includes(cause.code)
        ) {
          clearInvitationExchange(storage);
          setExchangeId(null);
        }
        setError(cause instanceof ClarivoApiError ? cause.message : "This invitation is invalid or expired.");
      })
      .finally(() => setLoading(false));
  }, []);

  async function accept(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!signedInClient && password.length < 12) {
      setError("Choose a password with at least 12 characters.");
      return;
    }
    setSubmitting(true);
    setError(null);
    setNeedsSignIn(false);
    if (!exchangeId) {
      setSubmitting(false);
      setError("This invitation session expired. Reopen the original invitation email to continue.");
      return;
    }
    try {
      const result = await clarivoApi.invitations.accept(
        exchangeId,
        signedInClient ? undefined : password,
        signedInClient,
      );
      clearInvitationExchange(window.sessionStorage);
      setExchangeId(null);
      router.replace(`/client/entry?projectId=${encodeURIComponent(result.project.id)}`);
      router.refresh();
    } catch (cause) {
      if (cause instanceof ClarivoApiError && cause.code === "AUTHENTICATION_REQUIRED") setNeedsSignIn(true);
      setError(
        cause instanceof ClarivoApiError
          ? cause.code === "AUTHENTICATION_REQUIRED"
            ? "This email already has an account. Sign in with that Client account to accept the invitation."
            : cause.status === 409
              ? cause.message
              : cause.message
          : "Unable to accept this invitation. Please retry.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="relative min-h-dvh overflow-x-hidden bg-[#f6f8ff]">
      <ExperimentABackground paused />
      <CenterLightBeam refined className="top-[180px] z-0" />
      <header className="relative z-10 mx-auto flex max-w-[1120px] items-center justify-between px-5 pt-6 sm:px-8">
        <ClarivoLogo href="/" />
        <Link href="/login?next=/client/entry" className="text-sm font-semibold text-[#2563EB] hover:underline">
          Sign in
        </Link>
      </header>
      <main className="relative z-10 mx-auto flex min-h-[calc(100dvh-84px)] max-w-[460px] items-center px-5 py-10">
        <section className="w-full rounded-[24px] border border-white/90 bg-white/80 p-6 shadow-xl shadow-indigo-100/40 backdrop-blur-xl sm:p-8">
          <p className="text-[11px] font-bold tracking-[0.14em] text-[#2563EB] uppercase">Client invitation</p>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-[#10152E]">
            Join {invitation?.projectName ?? "your project"}
          </h1>
          {loading ? (
            <div className="mt-8 flex items-center gap-2 text-sm text-[#526080]">
              <Loader2 className="h-4 w-4 animate-spin" /> Checking invitation…
            </div>
          ) : invitation ? (
            <>
              <p className="mt-2 text-sm leading-6 text-[#526080]">
                {signedInClient
                  ? "Confirm that you want to join this project using your Client account."
                  : "Create your Client account to continue the authorized project interview."}
              </p>
              <div className="mt-5 flex items-center gap-2 rounded-xl bg-blue-50/80 px-3 py-2 text-xs text-[#334155]">
                <Mail className="h-4 w-4 text-[#2563EB]" /> {invitation.email}
              </div>
              {signedInMismatch ? (
                <p role="alert" className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
                  Sign out and continue with the Client account invited to this project.
                </p>
              ) : (
                <form onSubmit={accept} className="mt-5 space-y-4">
                  {!signedInClient ? (
                    <>
                      <label className="block text-xs font-semibold text-[#10152E]" htmlFor="invite-password">
                        Create a password
                      </label>
                      <div className="relative">
                        <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input
                          id="invite-password"
                          type="password"
                          minLength={12}
                          required
                          value={password}
                          onChange={(event) => setPassword(event.target.value)}
                          placeholder="At least 12 characters"
                          className="w-full rounded-xl border border-slate-200 bg-white px-10 py-3 text-sm outline-none focus:border-[#2563EB]"
                        />
                      </div>
                    </>
                  ) : null}
                  <button
                    type="submit"
                    disabled={submitting || loading}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[linear-gradient(135deg,#2563EB,#7047EB)] px-5 py-3 text-sm font-semibold text-white disabled:opacity-60"
                  >
                    {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}{" "}
                    {submitting ? "Joining…" : signedInClient ? "Accept project invitation" : "Create account and join"}
                  </button>
                </form>
              )}
            </>
          ) : null}
          {error ? (
            <div
              role="alert"
              className="mt-5 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              {error}
            </div>
          ) : null}
          {needsSignIn ? (
            <Link
              href={invitationSignInHref()}
              className="mt-3 inline-block text-sm font-semibold text-[#2563EB] underline"
            >
              Sign in to accept this invitation
            </Link>
          ) : null}
        </section>
      </main>
    </div>
  );
}
