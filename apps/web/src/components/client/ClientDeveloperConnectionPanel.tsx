"use client";

import { useEffect, useState } from "react";
import { Check, Loader2, Search, Share2 } from "lucide-react";
import { clarivoApi, type ProjectSummary } from "@/lib/api/endpoints";
import { ClarivoApiError } from "@/lib/api/errors";
import { createIdempotencyKey } from "@/lib/client/intake-session-store";

export function ClientDeveloperConnectionPanel({ project }: { project: ProjectSummary }) {
  const [query, setQuery] = useState("");
  const [developers, setDevelopers] = useState<
    Array<{ id: string; displayName: string; workspaceName: string; handle: string | null }>
  >([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    if (query.trim().length < 2) {
      setDevelopers([]);
      return;
    }
    const timer = window.setTimeout(() => {
      setSearching(true);
      void clarivoApi.connections
        .searchDevelopers(query)
        .then((result) => setDevelopers(result.developers))
        .catch(() => setDevelopers([]))
        .finally(() => setSearching(false));
    }, 250);
    return () => window.clearTimeout(timer);
  }, [query]);

  async function connect() {
    if (!selected || loading) return;
    setLoading(true);
    setStatus(null);
    try {
      await clarivoApi.connections.createProjectRequest(
        project.id,
        selected,
        createIdempotencyKey("connection-request"),
      );
      setStatus("Request sent. Your project remains private until the developer accepts.");
      setSelected(null);
    } catch (error) {
      setStatus(error instanceof ClarivoApiError ? error.message : "Unable to send the request. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="mt-8 w-full max-w-[920px] rounded-3xl border border-white/90 bg-white/75 p-5 shadow-lg backdrop-blur-xl sm:p-6">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-indigo-100 text-[#5b3fd6]">
          <Share2 className="h-5 w-5" />
        </span>
        <div>
          <h2 className="font-display text-lg font-bold text-[#10152E]">Add My Developer</h2>
          <p className="mt-1 text-sm text-[#526080]">
            Choose who should receive access to “{project.name}”. You decide before anything is shared.
          </p>
        </div>
      </div>
      <div className="mt-4 flex gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search workspace or developer handle"
            className="w-full rounded-xl border border-slate-200 bg-white/90 py-2.5 pr-3 pl-9 text-sm outline-none focus:border-[#7047EB]"
          />
        </div>
        <button
          type="button"
          onClick={() => void connect()}
          disabled={!selected || loading}
          className="inline-flex items-center gap-2 rounded-xl bg-[#7047EB] px-4 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Share2 className="h-4 w-4" />} Share My Project
        </button>
      </div>
      {searching ? <p className="mt-3 text-xs text-slate-500">Searching discoverable workspaces…</p> : null}
      {developers.length > 0 ? (
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {developers.map((developer) => (
            <button
              key={developer.id}
              type="button"
              onClick={() => setSelected(developer.id)}
              className={`rounded-2xl border p-3 text-left ${selected === developer.id ? "border-[#7047EB] bg-indigo-50" : "border-slate-200 bg-white/70"}`}
            >
              <p className="font-semibold text-[#10152E]">{developer.workspaceName}</p>
              <p className="text-xs text-[#526080]">
                {developer.displayName} {developer.handle ? `· @${developer.handle}` : ""}
              </p>
              {selected === developer.id ? <Check className="mt-2 h-4 w-4 text-[#7047EB]" /> : null}
            </button>
          ))}
        </div>
      ) : null}
      {status ? (
        <p role="status" className="mt-3 rounded-xl bg-indigo-50 px-3 py-2 text-sm text-indigo-800">
          {status}
        </p>
      ) : null}
    </section>
  );
}
