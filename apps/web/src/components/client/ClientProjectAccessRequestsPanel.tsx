"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Loader2, X } from "lucide-react";
import { clarivoApi } from "@/lib/api/endpoints";
import { createIdempotencyKey } from "@/lib/client/intake-session-store";

type RequestItem = Awaited<ReturnType<typeof clarivoApi.connections.clientRequests>>["requests"][number];

export function ClientProjectAccessRequestsPanel({ onChanged }: { onChanged?: () => void }) {
  const [requests, setRequests] = useState<RequestItem[]>([]);
  const [working, setWorking] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setRequests((await clarivoApi.connections.clientRequests()).requests);
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load project access requests.");
    }
  }, []);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), 15_000);
    return () => window.clearInterval(timer);
  }, [load]);

  async function decide(item: RequestItem, decision: "ACCEPTED" | "DECLINED") {
    setWorking(item.id);
    setError(null);
    try {
      await clarivoApi.connections.decideClientProjectRequest(
        item.id,
        decision,
        createIdempotencyKey("client-project-request-decision"),
      );
      await load();
      onChanged?.();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to update this request.");
    } finally {
      setWorking(null);
    }
  }

  const incoming = requests.filter((item) => item.project.origin === "DEVELOPER" && item.status === "PENDING");
  if (incoming.length === 0 && !error) return null;

  return (
    <section
      className="rounded-2xl border border-indigo-200/80 bg-indigo-50/70 p-4"
      aria-labelledby="project-access-heading"
    >
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 id="project-access-heading" className="font-semibold text-[#10152E]">
            Project access requests
          </h2>
          <p className="mt-1 text-xs text-[#526080]">Review before sharing this project with a connected developer.</p>
        </div>
        <span className="rounded-full bg-white px-2 py-1 text-xs font-bold text-indigo-700">{incoming.length}</span>
      </div>
      {error ? (
        <p role="alert" className="mt-3 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">
          {error}
        </p>
      ) : null}
      <div className="mt-3 space-y-2">
        {incoming.map((item) => (
          <div
            key={item.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white bg-white/85 p-3"
          >
            <div>
              <p className="text-sm font-semibold text-[#10152E]">{item.project.name}</p>
              <p className="text-xs text-[#526080]">
                From {item.developer.workspaceName ?? item.developer.name ?? "Your developer"}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                Requested {new Date(item.createdAt).toLocaleString()} · Review project access
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={working === item.id}
                onClick={() => void decide(item, "DECLINED")}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 disabled:opacity-50"
              >
                <X className="h-3.5 w-3.5" /> Decline
              </button>
              <button
                type="button"
                disabled={working === item.id}
                onClick={() => void decide(item, "ACCEPTED")}
                className="inline-flex items-center gap-1 rounded-lg bg-[#7047EB] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
              >
                {working === item.id ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Check className="h-3.5 w-3.5" />
                )}{" "}
                Accept access
              </button>
            </div>
          </div>
        ))}
      </div>
      {error ? (
        <button
          type="button"
          onClick={() => void load()}
          className="mt-2 text-xs font-semibold text-indigo-700 underline"
        >
          Retry
        </button>
      ) : null}
    </section>
  );
}
