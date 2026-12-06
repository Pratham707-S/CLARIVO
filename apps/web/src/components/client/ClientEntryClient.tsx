"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Loader2, MessageCircle, Sparkles } from "lucide-react";
import { ClarivoApiError, clarivoApi, type ProjectSummary } from "@/lib/api";
import { DashboardBackground } from "@/components/dashboard/DashboardBackground";

function idempotencyKey(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `telegram-client-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function ClientEntryClient() {
  const router = useRouter();
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeProject, setActiveProject] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        await clarivoApi.auth.me();
        const result = await clarivoApi.projects.list(undefined, "client");
        if (!cancelled) setProjects(result.projects.filter((project) => project.role === "CLIENT"));
      } catch (cause) {
        if (!cancelled) {
          setError(
            cause instanceof ClarivoApiError && cause.status === 401
              ? "Please sign in as the invited client to continue."
              : cause instanceof ClarivoApiError && cause.status === 403
                ? "This account is not authorized for the Client Portal."
                : "Unable to load your assigned project.",
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function continueOnTelegram(project: ProjectSummary) {
    setActiveProject(project.id);
    setError(null);
    try {
      const [link, status] = await Promise.all([
        clarivoApi.projects.createClientTelegramLink(project.id, idempotencyKey()),
        clarivoApi.projects.status(),
      ]);
      const username = status.bot?.username;
      if (!username) throw new Error("Telegram bot status is unavailable.");
      window.location.assign(
        `https://t.me/${encodeURIComponent(username)}?start=${encodeURIComponent(link.telegram.token)}`,
      );
    } catch (cause) {
      setError(
        cause instanceof ClarivoApiError
          ? cause.message
          : "Telegram is temporarily unavailable. Please try the website interview instead.",
      );
      setActiveProject(null);
    }
  }

  return (
    <main className="relative min-h-dvh overflow-hidden bg-[#f6f8ff] px-5 py-10 text-[#10152E] sm:px-8">
      <DashboardBackground />
      <div className="relative z-10 mx-auto max-w-4xl">
        <p className="text-xs font-bold tracking-[0.18em] text-[#2563EB] uppercase">Client Entry</p>
        <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
          Choose how to continue your project conversation.
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-[#526080]">
          Your assigned project and existing interview history stay the same across the website and Telegram.
        </p>

        {error ? (
          <p role="alert" className="mt-6 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
            {error}
          </p>
        ) : null}

        {loading ? <p className="mt-10 text-sm text-[#526080]">Loading your assigned projects…</p> : null}
        {!loading && projects.length === 0 ? (
          <div className="mt-10 rounded-3xl border border-white/90 bg-white/75 p-8 shadow-xl shadow-indigo-100/40 backdrop-blur-xl">
            <Sparkles className="h-7 w-7 text-[#7047EB]" />
            <h2 className="mt-4 text-xl font-semibold">No client project is assigned yet.</h2>
            <p className="mt-2 text-sm text-[#526080]">
              Ask the project owner to invite this account as a client, then sign in again.
            </p>
          </div>
        ) : null}

        <div className="mt-8 grid gap-5 sm:grid-cols-2">
          {projects.map((project) => (
            <section
              key={project.id}
              className="rounded-3xl border border-white/90 bg-white/78 p-6 shadow-xl shadow-indigo-100/35 backdrop-blur-xl"
            >
              <h2 className="text-lg font-semibold">{project.name}</h2>
              <p className="mt-2 text-sm text-[#526080]">Continue the authorized discovery interview.</p>
              <div className="mt-6 grid gap-3">
                <button
                  type="button"
                  onClick={() => router.push(`/client/interview?projectId=${encodeURIComponent(project.id)}`)}
                  className="inline-flex items-center justify-center gap-2 rounded-full border border-[#cdd8ff] bg-white px-4 py-3 text-sm font-semibold text-[#2563EB] transition hover:border-[#2563EB]"
                >
                  <ArrowRight className="h-4 w-4" /> Continue on website
                </button>
                <button
                  type="button"
                  disabled={activeProject === project.id}
                  onClick={() => void continueOnTelegram(project)}
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-[linear-gradient(135deg,#2563EB,#7047EB)] px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-200 transition hover:brightness-105 disabled:cursor-wait disabled:opacity-70"
                >
                  {activeProject === project.id ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <MessageCircle className="h-4 w-4" />
                  )}
                  {activeProject === project.id ? "Opening Telegram…" : "Continue on Telegram"}
                </button>
              </div>
            </section>
          ))}
        </div>
      </div>
    </main>
  );
}
