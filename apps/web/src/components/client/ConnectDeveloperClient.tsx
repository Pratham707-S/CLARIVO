"use client";

import { type FormEvent, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { DashboardBackground } from "@/components/dashboard/DashboardBackground";
import { GradientButton } from "@/components/dashboard/glass-primitives";
import { clarivoApi } from "@/lib/api/endpoints";
import type { AuthUser } from "@/lib/api/endpoints";
import { ClarivoApiError } from "@/lib/api/errors";
import {
  clearSecureLinkExchange,
  readSecureLinkExchange,
  saveSecureLinkExchange,
} from "@/lib/client/invitation-security";

export function ConnectDeveloperClient() {
  const router = useRouter();
  const params = useSearchParams();
  const initialToken = useRef(params.get("token")?.trim() ?? "");
  const exchangeStarted = useRef(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [connectedDeveloper, setConnectedDeveloper] = useState<AuthUser | null>(null);
  const [accepted, setAccepted] = useState(false);
  const [exchangeId, setExchangeId] = useState<string | null>(null);

  useEffect(() => {
    if (exchangeStarted.current) return;
    exchangeStarted.current = true;
    const token = initialToken.current || new URLSearchParams(window.location.hash.slice(1)).get("token")?.trim() || "";
    initialToken.current = "";
    if (token) {
      window.history.replaceState(window.history.state, "", "/connect-developer");
    }
    const context = token
      ? { exchangeId: window.crypto.randomUUID(), expiresAt: Date.now() + 15 * 60 * 1000 }
      : readSecureLinkExchange(window.sessionStorage, "connection");
    if (!context) {
      setError("This connection link is missing or expired. Reopen the original link to continue.");
      setLoading(false);
      return;
    }
    setExchangeId(context.exchangeId);
    if (token) saveSecureLinkExchange(window.sessionStorage, "connection", context.exchangeId, context.expiresAt);
    void (
      token
        ? clarivoApi.connections.exchangeDeveloperLink(token, context.exchangeId)
        : clarivoApi.connections.inspectDeveloperLink(context.exchangeId)
    )
      .then(() => setStatus("This secure link is ready. Connect your account to this developer."))
      .catch((cause) => {
        clearSecureLinkExchange(window.sessionStorage, "connection");
        setError(cause instanceof ClarivoApiError ? cause.message : "This connection link is invalid or revoked.");
      })
      .finally(() => setLoading(false));
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      if (!exchangeId) throw new Error("The secure connection session expired. Reopen the original link.");
      const result = await clarivoApi.connections.acceptDeveloperLink(exchangeId, email, password);
      clearSecureLinkExchange(window.sessionStorage, "connection");
      setAccepted(true);
      setConnectedDeveloper(result.developer);
      setStatus("Connected successfully. Checking your client workspace…");

      // Remove the one-time credential from browser history as soon as acceptance succeeds.
      window.history.replaceState(window.history.state, "", "/connect-developer");

      // Confirm that the response cookies established the client session before navigating.
      const [{ user }, { projects }] = await Promise.all([
        clarivoApi.auth.me(),
        clarivoApi.projects.list(undefined, "client"),
      ]);
      if (user.id !== result.user.id) {
        throw new Error("The connected client session could not be verified.");
      }

      setStatus(
        projects.length > 0
          ? `Connected to ${result.developer.email}. Opening your project workspace…`
          : `Connected to ${result.developer.email}. Opening your workspace…`,
      );
      router.replace(projects[0] ? `/client/entry?projectId=${encodeURIComponent(projects[0].id)}` : "/client/entry");
    } catch (cause) {
      setError(cause instanceof ClarivoApiError ? cause.message : "The developer connection could not be completed.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="relative flex min-h-dvh items-center justify-center bg-[#F6F8FF] p-5">
      <DashboardBackground />
      <section className="relative z-10 w-full max-w-md rounded-3xl border border-white/90 bg-white/80 p-7 shadow-xl backdrop-blur-xl">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#2563EB]">CLARIVO</p>
        <h1 className="mt-3 text-2xl font-extrabold text-[#10152E]">Connect with your developer</h1>
        <p className="mt-2 text-sm text-[#526080]">
          Your future projects can be shared with this developer after you connect.
        </p>
        {loading ? (
          <p className="mt-6 text-sm text-[#526080]">Checking secure link…</p>
        ) : (
          <>
            {status ? <p className="mt-5 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{status}</p> : null}
            {error ? (
              <p role="alert" className="mt-5 rounded-xl bg-rose-50 p-3 text-sm text-rose-800">
                {error}
              </p>
            ) : null}
            {accepted ? (
              <div className="mt-5 space-y-3">
                <p className="text-sm text-[#526080]">
                  Connected developer:{" "}
                  <span className="font-semibold text-[#10152E]">
                    {connectedDeveloper?.email ?? "Verified developer"}
                  </span>
                </p>
                <GradientButton type="button" disabled className="w-full">
                  Opening client workspace…
                </GradientButton>
              </div>
            ) : !error ? (
              <form onSubmit={submit} className="mt-5 space-y-3">
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="Your email"
                  className="h-11 w-full rounded-xl border border-indigo-100 bg-white px-3 text-sm"
                />
                <input
                  required
                  minLength={12}
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Password (12+ characters)"
                  className="h-11 w-full rounded-xl border border-indigo-100 bg-white px-3 text-sm"
                />
                <GradientButton type="submit" disabled={submitting} className="w-full">
                  {submitting ? "Connecting…" : "Connect securely"}
                </GradientButton>
              </form>
            ) : null}
          </>
        )}
      </section>
    </main>
  );
}
