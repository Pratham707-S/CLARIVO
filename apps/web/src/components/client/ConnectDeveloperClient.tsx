"use client";

import { type FormEvent, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { DashboardBackground } from "@/components/dashboard/DashboardBackground";
import { GradientButton } from "@/components/dashboard/glass-primitives";
import { clarivoApi } from "@/lib/api/endpoints";
import { ClarivoApiError } from "@/lib/api/errors";

export function ConnectDeveloperClient() {
  const params = useSearchParams();
  const token = params.get("token") ?? "";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!token) {
      setError("This connection link is missing its token.");
      setLoading(false);
      return;
    }
    void clarivoApi.connections.inspectDeveloperLink(token)
      .then(() => setStatus("This secure link is ready. Connect your account to this developer."))
      .catch((cause) => setError(cause instanceof ClarivoApiError ? cause.message : "This connection link is invalid or revoked."))
      .finally(() => setLoading(false));
  }, [token]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await clarivoApi.connections.acceptDeveloperLink(token, email, password);
      setStatus("Connected successfully. Future projects can now appear in the developer workspace.");
    } catch (cause) {
      setError(cause instanceof ClarivoApiError ? cause.message : "The developer connection could not be completed.");
    } finally {
      setSubmitting(false);
    }
  }

  return <main className="relative flex min-h-dvh items-center justify-center bg-[#F6F8FF] p-5"><DashboardBackground /><form onSubmit={submit} className="relative z-10 w-full max-w-md rounded-3xl border border-white/90 bg-white/80 p-7 shadow-xl backdrop-blur-xl"><p className="text-xs font-bold uppercase tracking-[0.18em] text-[#2563EB]">CLARIVO</p><h1 className="mt-3 text-2xl font-extrabold text-[#10152E]">Connect with your developer</h1><p className="mt-2 text-sm text-[#526080]">Your future projects can be shared with this developer after you connect.</p>{loading ? <p className="mt-6 text-sm text-[#526080]">Checking secure link…</p> : <>{status ? <p className="mt-5 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{status}</p> : null}{error ? <p role="alert" className="mt-5 rounded-xl bg-rose-50 p-3 text-sm text-rose-800">{error}</p> : null}{!error ? <div className="mt-5 space-y-3"><input required type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="Your email" className="h-11 w-full rounded-xl border border-indigo-100 bg-white px-3 text-sm" /><input required minLength={12} type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Password (12+ characters)" className="h-11 w-full rounded-xl border border-indigo-100 bg-white px-3 text-sm" /><GradientButton type="submit" disabled={submitting} className="w-full">{submitting ? "Connecting…" : "Connect securely"}</GradientButton></div> : null}</>}</form></main>;
}
