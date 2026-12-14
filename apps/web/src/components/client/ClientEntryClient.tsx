"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, ExternalLink, Globe, LayoutDashboard, Loader2, MessageCircle, Sparkles } from "lucide-react";
import { DashboardBackground } from "@/components/dashboard/DashboardBackground";
import { PageGuidance, PageGuidanceTrigger } from "@/components/shared/PageGuidance";
import { clarivoApi, type ProjectSummary } from "@/lib/api/endpoints";
import { ClarivoApiError } from "@/lib/api/errors";

function idempotencyKey() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `client-entry-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

type ChannelPreference = "website" | "telegram";

function getPreferenceKey(projectId: string) {
  return `clarivo.channel.preference.${projectId}`;
}

export function ClientEntryClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedProjectId = searchParams.get("projectId")?.trim() ?? "";

  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeProject, setActiveProject] = useState<string | null>(null);
  const [telegramLinks, setTelegramLinks] = useState<Record<string, string>>({});
  const [preferences, setPreferences] = useState<Record<string, ChannelPreference>>({});
  const [guidanceOpen, setGuidanceOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const result = await clarivoApi.projects.list(undefined, "client");
        if (!cancelled) {
          const list = result.projects ?? [];
          setProjects(list);
          if (typeof window !== "undefined") {
            const loadedPrefs: Record<string, ChannelPreference> = {};
            for (const p of list) {
              const saved = window.localStorage.getItem(getPreferenceKey(p.id));
              if (saved === "website" || saved === "telegram") {
                loadedPrefs[p.id] = saved;
              }
            }
            setPreferences(loadedPrefs);
          }
        }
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

  const orderedProjects = useMemo(() => {
    if (!requestedProjectId) return projects;
    const match = projects.find((p) => p.id === requestedProjectId);
    if (!match) return projects;
    return [match, ...projects.filter((p) => p.id !== requestedProjectId)];
  }, [projects, requestedProjectId]);

  function savePreference(projectId: string, channel: ChannelPreference) {
    setPreferences((prev) => ({ ...prev, [projectId]: channel }));
    if (typeof window !== "undefined") {
      window.localStorage.setItem(getPreferenceKey(projectId), channel);
    }
  }

  function continueOnWebsite(project: ProjectSummary) {
    savePreference(project.id, "website");
    router.push(`/client/interview?projectId=${encodeURIComponent(project.id)}`);
  }

  async function continueOnTelegram(project: ProjectSummary) {
    setActiveProject(project.id);
    setError(null);
    savePreference(project.id, "telegram");
    try {
      const [link, status] = await Promise.all([
        clarivoApi.projects.createClientTelegramLink(project.id, idempotencyKey()),
        clarivoApi.projects.status(),
      ]);
      const username = status.bot?.username ?? "GetClarivoBot";
      const url = `https://t.me/${encodeURIComponent(username)}?start=${encodeURIComponent(link.telegram.token)}`;
      setTelegramLinks((prev) => ({ ...prev, [project.id]: url }));
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (cause) {
      setError(
        cause instanceof ClarivoApiError
          ? cause.message
          : "Telegram is temporarily unavailable. You can continue on the website interview instead.",
      );
    } finally {
      setActiveProject(null);
    }
  }

  return (
    <main className="relative min-h-dvh overflow-hidden bg-[#f6f8ff] px-5 py-10 text-[#10152E] sm:px-8">
      <DashboardBackground />
      <div className="relative z-10 mx-auto max-w-4xl">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-bold tracking-[0.18em] text-[#2563EB] uppercase">Client Entry</p>
            <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
              Choose how to continue your project conversation.
            </h1>
          </div>
          <PageGuidanceTrigger open={guidanceOpen} onToggle={() => setGuidanceOpen((prev) => !prev)} />
        </div>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-[#526080]">
          Your assigned project and existing interview history stay synchronized across the Website Browser and
          Telegram. You can switch channels anytime.
        </p>

        <PageGuidance
          controlledOpen={guidanceOpen}
          onControlledToggle={() => setGuidanceOpen((prev) => !prev)}
          hideTrigger
          className="mt-4"
          pageTitle="Channel Selection"
          purpose="Choose whether to run your AI Discovery interview in the Website Browser or via Telegram."
          connectionHeading="What reaches your developer"
          connectionDetail="Both channels write to the exact same project transcript, extracted requirements, and clarification list."
          nextStep="Open Website Interview or Telegram Bot to share your business idea and answer AI questions."
          primaryAction={
            orderedProjects[0]
              ? { href: `/client/interview?projectId=${encodeURIComponent(orderedProjects[0].id)}`, label: "Continue on Website" }
              : { href: "/client/intake", label: "Open AI Discovery" }
          }
        />

        {error ? (
          <p role="alert" className="mt-6 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
            {error}
          </p>
        ) : null}

        {loading ? <p className="mt-10 text-sm text-[#526080]">Loading your assigned projects…</p> : null}
        {!loading && orderedProjects.length === 0 ? (
          <div className="mt-10 rounded-3xl border border-white/90 bg-white/75 p-8 shadow-xl shadow-indigo-100/40 backdrop-blur-xl">
            <Sparkles className="h-7 w-7 text-[#7047EB]" />
            <h2 className="mt-4 text-xl font-semibold">No client project is assigned yet.</h2>
            <p className="mt-2 text-sm text-[#526080]">
              Ask the project owner to connect or invite your account, or open your Client Workspace with an intake link.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link
                href="/client"
                className="inline-flex items-center gap-2 rounded-full bg-[linear-gradient(135deg,#2563EB,#7047EB)] px-5 py-2.5 text-sm font-semibold text-white shadow"
              >
                <Globe className="h-4 w-4" />
                <span>Open Client Workspace</span>
              </Link>
              <Link
                href="/client/dashboard"
                className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-[#334155]"
              >
                <LayoutDashboard className="h-4 w-4" />
                <span>View Dashboard</span>
              </Link>
            </div>
          </div>
        ) : null}

        <div
          className={`mt-8 grid gap-5 ${
            orderedProjects.length === 1 ? "mx-auto max-w-xl grid-cols-1" : "sm:grid-cols-2"
          }`}
        >
          {orderedProjects.map((project) => {
            const pref = preferences[project.id];
            const generatedUrl = telegramLinks[project.id];
            return (
              <section
                key={project.id}
                className="rounded-3xl border border-white/90 bg-white/78 p-6 shadow-xl shadow-indigo-100/35 backdrop-blur-xl"
              >
                <div className="flex items-start justify-between gap-2">
                  <h2 className="text-lg font-semibold">{project.name}</h2>
                  {requestedProjectId === project.id ? (
                    <span className="rounded-full bg-[#eff6ff] px-2.5 py-0.5 text-[11px] font-semibold text-[#2563EB]">
                      Current
                    </span>
                  ) : null}
                </div>
                <p className="mt-2 text-sm text-[#526080]">
                  Choose your preferred channel for AI Discovery, or open your project dashboard.
                </p>

                <div className="mt-6 grid gap-3">
                  <button
                    type="button"
                    onClick={() => continueOnWebsite(project)}
                    className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-full border border-[#cdd8ff] bg-white px-4 py-3 text-sm font-semibold text-[#2563EB] transition hover:border-[#2563EB]"
                  >
                    <Globe className="h-4 w-4" />
                    <span>Website Browser (AI Discovery)</span>
                    {pref === "website" ? (
                      <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-[#2563EB]">
                        Last used
                      </span>
                    ) : null}
                    <ArrowRight className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    disabled={activeProject === project.id}
                    onClick={() => void continueOnTelegram(project)}
                    className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-full bg-[linear-gradient(135deg,#2563EB,#7047EB)] px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-200 transition hover:brightness-105 disabled:cursor-wait disabled:opacity-70"
                  >
                    {activeProject === project.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <MessageCircle className="h-4 w-4" />
                    )}
                    <span>{activeProject === project.id ? "Generating Telegram Link…" : "Continue on Telegram"}</span>
                    {pref === "telegram" ? (
                      <span className="rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-bold text-white">
                        Last used
                      </span>
                    ) : null}
                  </button>

                  {generatedUrl ? (
                    <div className="rounded-2xl border border-[#bfdbfe] bg-[#eff6ff] p-3 text-xs text-[#1e3a8a]">
                      <p className="font-semibold">Secure Telegram link ready (valid 15 min):</p>
                      <a
                        href={generatedUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-1 inline-flex items-center gap-1 font-semibold underline hover:text-[#1d4ed8]"
                      >
                        <span>Open @GetClarivoBot in Telegram</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  ) : null}

                  <Link
                    href={`/client/dashboard?projectId=${encodeURIComponent(project.id)}`}
                    className="inline-flex items-center justify-center gap-1.5 pt-1 text-xs font-semibold text-[#526080] hover:text-[#2563EB]"
                  >
                    <LayoutDashboard className="h-3.5 w-3.5" />
                    <span>Open Project Dashboard</span>
                  </Link>
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </main>
  );
}
