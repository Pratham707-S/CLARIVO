"use client";

import { useEffect, useState } from "react";
import { Check, Loader2, X } from "lucide-react";
import { clarivoApi } from "@/lib/api/endpoints";
import { createIdempotencyKey } from "@/lib/client/intake-session-store";

export function DeveloperConnectionRequestsPanel() {
  const [requests, setRequests] = useState<
    Array<{
      id: string;
      status: string;
      project: { id: string; name: string };
      client: { id: string; name: string | null };
    }>
  >([]);
  const [working, setWorking] = useState<string | null>(null);

  async function load() {
    try {
      setRequests((await clarivoApi.connections.developerRequests()).requests);
    } catch {
      /* the dashboard handles access errors */
    }
  }
  useEffect(() => {
    void load();
    const interval = window.setInterval(() => void load(), 15_000);
    return () => window.clearInterval(interval);
  }, []);

  async function decide(id: string, decision: "ACCEPTED" | "DECLINED") {
    setWorking(id);
    try {
      await clarivoApi.connections.decideProjectRequest(id, decision, createIdempotencyKey("connection-decision"));
      await load();
    } finally {
      setWorking(null);
    }
  }

  const pending = requests.filter((request) => request.status === "PENDING");
  if (pending.length === 0) return null;
  return (
    <section className="mb-4 rounded-2xl border border-indigo-200/80 bg-indigo-50/70 p-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-semibold text-[#10152E]">Incoming project requests</h2>
          <p className="mt-1 text-xs text-[#526080]">Clients choose exactly which project to share.</p>
        </div>
        <span className="rounded-full bg-white px-2 py-1 text-xs font-bold text-indigo-700">{pending.length}</span>
      </div>
      <div className="mt-3 space-y-2">
        {pending.map((request) => (
          <div
            key={request.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white bg-white/80 p-3"
          >
            <div>
              <p className="text-sm font-semibold text-[#10152E]">{request.project.name}</p>
              <p className="text-xs text-[#526080]">From {request.client.name ?? "Client"}</p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={working === request.id}
                onClick={() => void decide(request.id, "DECLINED")}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 disabled:opacity-50"
              >
                <X className="h-3.5 w-3.5" />
                Decline
              </button>
              <button
                type="button"
                disabled={working === request.id}
                onClick={() => void decide(request.id, "ACCEPTED")}
                className="inline-flex items-center gap-1 rounded-lg bg-[#7047EB] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
              >
                {working === request.id ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Check className="h-3.5 w-3.5" />
                )}
                Accept Project
              </button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
