"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, ExternalLink, Loader2, Send, X } from "lucide-react";
import { clarivoApi } from "@/lib/api/endpoints";
import { createIdempotencyKey } from "@/lib/client/intake-session-store";

export function DeveloperConnectionRequestsPanel({
  onChanged,
  compactPendingOnly = false,
}: {
  onChanged?: (acceptedProjectId?: string) => Promise<void> | void;
  compactPendingOnly?: boolean;
} = {}) {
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
  const [lookupEmail, setLookupEmail] = useState("");
  const [lookupClient, setLookupClient] = useState<{ id: string; displayName: string } | null>(null);
  const [lookingUpClient, setLookingUpClient] = useState(false);
  const [working, setWorking] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [sending, setSending] = useState(false);
  const [showAccessTools, setShowAccessTools] = useState(false);
  const [demoReturnPath, setDemoReturnPath] = useState<string | null>(null);
  const [justAcceptedName, setJustAcceptedName] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [requestResult, outgoingResult, connectionResult, projectResult, demoActive] = await Promise.all([
        clarivoApi.connections.developerRequests(),
        clarivoApi.connections.developerOutgoingProjectRequests(),
        clarivoApi.connections.developerClientConnections(),
        clarivoApi.projects.list(undefined, "developer"),
        clarivoApi.demo.active().catch(() => ({ active: false as const })),
      ]);
      setRequests(requestResult.requests);
      setOutgoingRequests(outgoingResult.requests);
      setClients(connectionResult.connections);
      setProjects(projectResult.projects);
      setSelectedClientId((current) => current || connectionResult.connections[0]?.client.id || "");
      setSelectedProjectId((current) => current || projectResult.projects[0]?.id || "");
      if (demoActive.active && "pairedPath" in demoActive && demoActive.pairedPath) {
        setDemoReturnPath(demoActive.pairedPath.replace("/client/intake?", "/client/home?"));
      } else {
        setDemoReturnPath(null);
      }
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
    const targetProject = requests.find((r) => r.id === id)?.project;
    const targetName = targetProject?.name ?? "Client project";
    setWorking(id);
    setError(null);
    try {
      await clarivoApi.connections.decideProjectRequest(id, decision, createIdempotencyKey("connection-decision"));
      if (decision === "ACCEPTED") {
        setJustAcceptedName(targetName);
      }
      await load();
      await onChanged?.(decision === "ACCEPTED" ? targetProject?.id : undefined);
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

  async function doLookupClient() {
    const email = lookupEmail.trim();
    if (!email || lookingUpClient) return;
    setLookingUpClient(true);
    setLookupClient(null);
    setError(null);
    try {
      const result = await clarivoApi.connections.lookupRegisteredClient(email);
      if (!result.client) {
        setError("We couldn’t match a registered Client. Check the email and try again.");
        return;
      }
      setLookupClient(result.client);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Client lookup is unavailable. Try again.");
    } finally {
      setLookingUpClient(false);
    }
  }

  async function requestAccessForLookupClient() {
    if (!lookupClient || !selectedProjectId || sending) return;
    setSending(true);
    setError(null);
    try {
      await clarivoApi.connections.createDeveloperProjectRequest(
        selectedProjectId,
        lookupClient.id,
        createIdempotencyKey("developer-project-access"),
      );
      setLookupClient(null);
      setLookupEmail("");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to send this project access request.");
    } finally {
      setSending(false);
    }
  }

  const pending = requests.filter((request) => request.status === "PENDING");
  const outgoingPending = outgoingRequests.filter((item) => item.status === "PENDING");

  if (compactPendingOnly && (!loaded || (pending.length === 0 && outgoingPending.length === 0 && !justAcceptedName && !error))) {
    return null;
  }

  const showExpandedAccess = !compactPendingOnly && (showAccessTools || pending.length > 0 || outgoingPending.length > 0);
  return (
    <section className="mb-4 rounded-2xl border border-indigo-200/80 bg-indigo-50/70 px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <h2 className="text-sm font-semibold text-[#10152E]">Incoming project requests</h2>
          <span className="rounded-full bg-white px-2 py-0.5 text-xs font-bold text-indigo-700">{pending.length}</span>
          {loaded && pending.length === 0 && outgoingPending.length === 0 ? (
            <span className="hidden text-xs text-[#526080] sm:inline">
              · No pending requests. Clients choose which project to share.
            </span>
          ) : null}
        </div>
        {!compactPendingOnly && projects.length > 0 && pending.length === 0 && outgoingPending.length === 0 ? (
          <button
            type="button"
            onClick={() => setShowAccessTools((prev) => !prev)}
            className="cursor-pointer rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-50"
          >
            {showAccessTools ? "Hide client access" : "Request client access"}
          </button>
        ) : null}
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
      {justAcceptedName && demoReturnPath ? (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/90 p-3 text-xs text-emerald-900">
          <span>
            <strong>{justAcceptedName}</strong> is now in your Developer workspace and synced with the Client.
          </span>
          <a
            href={demoReturnPath}
            target="_blank"
            rel="noopener"
            data-tour-target="dev-return-client-portal"
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#4F46E5] to-[#7047EB] px-3.5 py-2 font-semibold text-white shadow-xs transition hover:brightness-105"
          >
            <span>Return to Client Portal</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      ) : null}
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
      {showExpandedAccess && clients.length > 0 && projects.length > 0 ? (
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
      ) : showExpandedAccess && clients.length === 0 ? (
        <p className="mt-3 text-xs text-slate-600">
          Clients appear here after they accept a project connection request. You can then request access for another
          project.
        </p>
      ) : null}
      {showExpandedAccess && projects.length > 0 ? (
        <div className="mt-4 border-t border-indigo-200/70 pt-4">
          <h3 className="text-sm font-semibold text-[#10152E]">Request access for a registered Client</h3>
          <p className="mt-1 text-xs text-[#526080]">
            Enter the Client’s email to privately find their account. They must accept before the project is shared.
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <input
              type="email"
              aria-label="Registered Client email"
              autoComplete="email"
              value={lookupEmail}
              onChange={(event) => {
                setLookupEmail(event.target.value);
                setLookupClient(null);
                setError(null);
              }}
              placeholder="client@example.com"
              className="min-w-56 flex-1 rounded-lg border border-indigo-100 bg-white px-3 py-2 text-sm"
            />
            <button
              type="button"
              onClick={() => void doLookupClient()}
              disabled={!lookupEmail.trim() || lookingUpClient}
              className="rounded-lg border border-indigo-200 bg-white px-3 py-2 text-xs font-semibold text-indigo-700 disabled:opacity-50"
            >
              {lookingUpClient ? "Looking up…" : "Find Client"}
            </button>
          </div>
          {lookupClient ? (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white bg-white/85 p-3">
              <div>
                <p className="text-sm font-semibold text-[#10152E]">{lookupClient.displayName}</p>
                <p className="text-xs text-[#526080]">Registered Client · email stays private</p>
              </div>
              <button
                type="button"
                onClick={() => void requestAccessForLookupClient()}
                disabled={!selectedProjectId || sending}
                className="rounded-lg bg-[#7047EB] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
              >
                {sending ? "Sending…" : "Request access"}
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
