"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Loader2, Send, X } from "lucide-react";
import { clarivoApi } from "@/lib/api/endpoints";
import { createIdempotencyKey } from "@/lib/client/intake-session-store";

export function DeveloperConnectionRequestsPanel() {
  const [requests, setRequests] = useState<
    Array<{
      id: string;
      status: string;
      createdAt: string;
      project: { id: string; name: string; origin: "CLIENT" | "DEVELOPER" };
      client: { id: string; name: string | null };
    }>
  >([]);
  const [outgoingRequests, setOutgoingRequests] = useState<
    Awaited<ReturnType<typeof clarivoApi.connections.developerOutgoingProjectRequests>>["requests"]
  >([]);
  const [clients, setClients] = useState<Array<{ id: string; client: { id: string; name: string | null } }>>([]);
  const [projects, setProjects] = useState<Array<{ id: string; name: string }>>([]);
  const [selectedClientId, setSelectedClientId] = useState("");
  const [selectedProjectId, setSelectedProjectId] = useState("");
  const [working, setWorking] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [sending, setSending] = useState(false);

  const load = useCallback(async () => {
    try {
      const [requestResult, outgoingResult, connectionResult, projectResult] = await Promise.all([
        clarivoApi.connections.developerRequests(),
        clarivoApi.connections.developerOutgoingProjectRequests(),
        clarivoApi.connections.developerClientConnections(),
        clarivoApi.projects.list(undefined, "developer"),
      ]);
      setRequests(requestResult.requests);
      setOutgoingRequests(outgoingResult.requests);
      setClients(connectionResult.connections);
      setProjects(projectResult.projects);
      setSelectedClientId((current) => current || connectionResult.connections[0]?.client.id || "");
      setSelectedProjectId((current) => current || projectResult.projects[0]?.id || "");
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load client requests.");
    } finally {
      setLoaded(true);
    }
  }, []);
  useEffect(() => {
    void load();
    const interval = window.setInterval(() => void load(), 15_000);
    return () => window.clearInterval(interval);
  }, [load]);

  async function decide(id: string, decision: "ACCEPTED" | "DECLINED") {
    setWorking(id);
    setError(null);
    try {
      await clarivoApi.connections.decideProjectRequest(id, decision, createIdempotencyKey("connection-decision"));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update this request.");
    } finally {
      setWorking(null);
    }
  }

  async function requestClientAccess() {
    if (!selectedClientId || !selectedProjectId || sending) return;
    setSending(true);
    setError(null);
    try {
      await clarivoApi.connections.createDeveloperProjectRequest(
        selectedProjectId,
        selectedClientId,
        createIdempotencyKey("developer-project-access"),
      );
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to send this project access request.");
    } finally {
      setSending(false);
    }
  }

  async function cancelOutgoingRequest(id: string) {
    setWorking(id);
    setError(null);
    try {
      await clarivoApi.connections.cancelDeveloperProjectRequest(id);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to cancel this request.");
    } finally {
      setWorking(null);
    }
  }

  const pending = requests.filter((request) => request.status === "PENDING");
  const outgoingPending = outgoingRequests.filter((item) => item.status === "PENDING");
  if (pending.length === 0 && outgoingPending.length === 0 && clients.length === 0 && !error) return null;
  return (
    <section className="mb-4 rounded-2xl border border-indigo-200/80 bg-indigo-50/70 p-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-semibold text-[#10152E]">Incoming project requests</h2>
          <p className="mt-1 text-xs text-[#526080]">Clients choose exactly which project to share.</p>
        </div>
        <span className="rounded-full bg-white px-2 py-1 text-xs font-bold text-indigo-700">{pending.length}</span>
      </div>
      {error ? (
        <div
          role="alert"
          className="mt-3 flex items-center justify-between rounded-xl bg-rose-50 p-3 text-sm text-rose-700"
        >
          <span>{error}</span>
          <button type="button" onClick={() => void load()} className="font-semibold underline">
            Retry
          </button>
        </div>
      ) : null}
      {!loaded && pending.length === 0 ? <p className="mt-3 text-sm text-slate-500">Loading client requests…</p> : null}
      <div className="mt-3 space-y-2">
        {pending.map((request) => (
          <div
            key={request.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white bg-white/80 p-3"
          >
            <div>
              <p className="text-sm font-semibold text-[#10152E]">{request.project.name}</p>
              <p className="text-xs text-[#526080]">From {request.client.name ?? "Client"}</p>
              <p className="mt-1 text-[11px] text-slate-500">
                Requested {new Date(request.createdAt).toLocaleString()} · Pending
              </p>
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
      {outgoingPending.length > 0 ? (
        <div className="mt-4 space-y-2 border-t border-indigo-200/70 pt-4">
          <h3 className="text-sm font-semibold text-[#10152E]">Awaiting client approval</h3>
          {outgoingPending.map((item) => (
            <div
              key={item.id}
              className="flex items-center justify-between gap-3 rounded-xl border border-white bg-white/80 p-3"
            >
              <p className="text-xs text-slate-700">
                {item.client.name ?? "Connected client"} · {item.project.name}
              </p>
              <button
                type="button"
                disabled={working === item.id}
                onClick={() => void cancelOutgoingRequest(item.id)}
                className="text-xs font-semibold text-slate-600 underline disabled:opacity-50"
              >
                Cancel
              </button>
            </div>
          ))}
        </div>
      ) : null}
      {clients.length > 0 && projects.length > 0 ? (
        <div className="mt-4 border-t border-indigo-200/70 pt-4">
          <h3 className="text-sm font-semibold text-[#10152E]">Request access for a connected client</h3>
          <p className="mt-1 text-xs text-[#526080]">
            The client must accept before they can access the selected project.
          </p>
          <div className="mt-2 grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
            <select
              aria-label="Select connected client"
              value={selectedClientId}
              onChange={(event) => setSelectedClientId(event.target.value)}
              className="min-w-0 rounded-lg border border-indigo-100 bg-white px-3 py-2 text-sm"
            >
              {clients.map((item) => (
                <option key={item.client.id} value={item.client.id}>
                  {item.client.name ?? "Connected client"}
                </option>
              ))}
            </select>
            <select
              aria-label="Select project to share"
              value={selectedProjectId}
              onChange={(event) => setSelectedProjectId(event.target.value)}
              className="min-w-0 rounded-lg border border-indigo-100 bg-white px-3 py-2 text-sm"
            >
              {projects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => void requestClientAccess()}
              disabled={!selectedClientId || !selectedProjectId || sending}
              className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#7047EB] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              {sending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />} Request
              access
            </button>
          </div>
        </div>
      ) : clients.length === 0 ? (
        <p className="mt-3 text-xs text-slate-600">
          Clients appear here after they accept a project connection request. You can then request access for another
          project.
        </p>
      ) : null}
    </section>
  );
}
