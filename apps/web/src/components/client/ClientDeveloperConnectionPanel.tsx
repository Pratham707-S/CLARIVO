"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Check, ExternalLink, Loader2, Search, Send, Share2, X } from "lucide-react";
import { clarivoApi } from "@/lib/api/endpoints";
import { ClarivoApiError } from "@/lib/api/errors";
import { createIdempotencyKey } from "@/lib/client/intake-session-store";

type ProjectRef = { id: string; name: string };
type ConnectionRequest = Awaited<ReturnType<typeof clarivoApi.connections.clientRequests>>["requests"][number];

export function ClientDeveloperConnectionPanel({
  project,
  compact = false,
  collapsed = false,
  initialOpen = false,
  inline = false,
}: {
  project: ProjectRef | null;
  compact?: boolean;
  collapsed?: boolean;
  initialOpen?: boolean;
  inline?: boolean;
}) {
  const [requests, setRequests] = useState<ConnectionRequest[]>([]);
  const [query, setQuery] = useState("");
  const [developers, setDevelopers] = useState<
    Awaited<ReturnType<typeof clarivoApi.connections.searchDevelopers>>["developers"]
  >([]);
  const [connectedDevelopers, setConnectedDevelopers] = useState<
    Awaited<ReturnType<typeof clarivoApi.connections.clientDeveloperConnections>>["connections"]
  >([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [searching, setSearching] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [page, setPage] = useState(1);
  const [totalDevelopers, setTotalDevelopers] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(initialOpen);
  const [contactOpen, setContactOpen] = useState(false);
  const [messages, setMessages] = useState<Awaited<ReturnType<typeof clarivoApi.discussion.list>>["messages"]>([]);
  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  const projectId = project?.id ?? null;
  const activeProjectId = useRef(projectId);
  activeProjectId.current = projectId;
  const [draft, setDraft] = useState("");
  const [messageKey, setMessageKey] = useState<string | null>(null);
  const messageContentRef = useRef<string | null>(null);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [demoPairedPath, setDemoPairedPath] = useState<string | null>(null);

  const loadRequests = useCallback(async () => {
    const [result, connections] = await Promise.all([
      clarivoApi.connections.clientRequests(),
      clarivoApi.connections.clientDeveloperConnections(),
    ]);
    if (activeProjectId.current !== projectId) return;
    setRequests(projectId ? result.requests.filter((request) => request.project.id === projectId) : []);
    setConnectedDevelopers(connections.connections);
    setError(null);
  }, [projectId]);

  useEffect(() => {
    let alive = true;
    void loadRequests()
      .then(() => undefined)
      .catch(() => {
        if (alive) setError("We couldn’t load your developer connection status. Try again.");
      });
    const timer = window.setInterval(() => {
      void loadRequests()
        .then(() => undefined)
        .catch(() => undefined);
    }, 15000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [loadRequests, projectId]);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    const term = query.trim();
    setSearching(true);
    setLoadingMore(false);
    const timer = window.setTimeout(
      () => {
        setSearching(true);
        setError(null);
        void clarivoApi.connections
          .searchDevelopers(term, 1)
          .then((result) => {
            if (alive) {
              setDevelopers(result.developers);
              setPage(result.page);
              setHasMore(result.hasMore);
              setTotalDevelopers(result.total);
              setSelected(null);
            }
          })
          .catch((err: unknown) => {
            if (alive) {
              setDevelopers([]);
              setHasMore(false);
              setError(err instanceof Error ? err.message : "Search failed. Try again.");
            }
          })
          .finally(() => {
            if (alive) setSearching(false);
          });
      },
      term ? 250 : 0,
    );
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [open, query]);

  async function loadMoreDevelopers() {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    setError(null);
    try {
      const result = await clarivoApi.connections.searchDevelopers(query, page + 1);
      setDevelopers((current) => [
        ...current,
        ...result.developers.filter((item) => !current.some((old) => old.id === item.id)),
      ]);
      setPage(result.page);
      setHasMore(result.hasMore);
      setTotalDevelopers(result.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load more developers.");
    } finally {
      setLoadingMore(false);
    }
  }

  const current = useMemo(
    () =>
      requests.find((request) => request.project.origin === "CLIENT" && request.status === "PENDING") ??
      requests.find((request) => request.status === "ACCEPTED") ??
      requests.find((request) => request.project.origin === "CLIENT") ??
      requests[0],
    [requests],
  );
  const accepted = current?.status === "ACCEPTED";
  const pending = current?.status === "PENDING" && current.project.origin === "CLIENT";
  const incomingPending = current?.status === "PENDING" && current.project.origin === "DEVELOPER";

  useEffect(() => {
    if (!pending) return;
    let alive = true;
    void clarivoApi.demo
      .active(projectId)
      .then((res) => {
        if (alive && res.active && res.pairedPath) {
          setDemoPairedPath(res.pairedPath);
        }
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [pending, projectId]);

  useEffect(() => {
    if (!contactOpen || !accepted || !projectId) return;
    let alive = true;
    let inFlight = false;
    const refreshMessages = async (initial = false) => {
      if (inFlight) return;
      inFlight = true;
      if (initial && messagesRef.current.length === 0) setLoadingMessages(true);
      try {
        const result = await clarivoApi.discussion.list(projectId);
        if (alive && activeProjectId.current === projectId) {
          setMessages((previous) =>
            previous.length === result.messages.length &&
            previous.every((message, index) => message.id === result.messages[index]?.id)
              ? previous
              : result.messages,
          );
          setError(null);
        }
      } catch (err) {
        if (alive) setError(err instanceof Error ? err.message : "Unable to load this discussion.");
      } finally {
        inFlight = false;
        if (alive && initial) setLoadingMessages(false);
      }
    };
    void refreshMessages(true);
    const interval = window.setInterval(() => void refreshMessages(), 15_000);
    return () => {
      alive = false;
      window.clearInterval(interval);
    };
  }, [accepted, contactOpen, projectId]);

  async function sendMessage() {
    const content = draft.trim();
    if (!content || loading || !projectId) return;
    setLoading(true);
    setError(null);
    try {
      const key =
        messageContentRef.current === content && messageKey
          ? messageKey
          : createIdempotencyKey("client-developer-message");
      setMessageKey(key);
      messageContentRef.current = content;
      const result = await clarivoApi.discussion.send(projectId, content, key);
      setMessages((existing) =>
        existing.some((message) => message.id === result.message.id) ? existing : [...existing, result.message],
      );
      setDraft("");
      setMessageKey(null);
      messageContentRef.current = null;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to send your message. Try again.");
    } finally {
      setLoading(false);
    }
  }

  async function sendRequest() {
    if (!selected || !consent || loading || !projectId) return;
    setLoading(true);
    setError(null);
    try {
      await clarivoApi.connections.createProjectRequest(
        projectId,
        selected,
        createIdempotencyKey("connection-request"),
      );
      await loadRequests();
      if (!inline) setOpen(false);
      setSelected(null);
      setConsent(false);
      setQuery("");
    } catch (err) {
      setError(
        err instanceof ClarivoApiError && err.code === "CONNECTION_REQUEST_EXISTS"
          ? "A request to this developer is already active."
          : err instanceof Error
            ? err.message
            : "We couldn’t send the request. Try again.",
      );
      await loadRequests().catch(() => undefined);
    } finally {
      setLoading(false);
    }
  }

  async function cancelRequest() {
    if (!current || !pending || loading) return;
    setLoading(true);
    setError(null);
    try {
      await clarivoApi.connections.cancelClientRequest(current.id);
      await loadRequests();
    } catch (err) {
      setError(err instanceof Error ? err.message : "We couldn’t cancel this request. Refresh and try again.");
    } finally {
      setLoading(false);
    }
  }

  const action = accepted ? (
    <div className="flex flex-wrap items-center gap-2">
      <span className="rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700">
        Connected · {current.developer.workspaceName ?? current.developer.name ?? "Developer"}
      </span>
      <button
        type="button"
        onClick={() => {
          setContactOpen(true);
          setError(null);
        }}
        className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#2563EB] to-[#7047EB] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:brightness-105"
      >
        Message Developer
      </button>
    </div>
  ) : incomingPending ? (
    <div className="text-sm font-semibold text-indigo-800">
      A developer requested access. Review it in My Workspace.
    </div>
  ) : pending ? (
    <div className="flex flex-wrap items-center gap-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold text-indigo-800">Request sent · Awaiting acceptance</span>
        <span className="text-slate-600">
          {current.developer.workspaceName ?? current.developer.name ?? "Selected developer"}
        </span>
      </div>
      {demoPairedPath ? (
        <a
          href={demoPairedPath}
          target="_blank"
          rel="noopener"
          data-tour-target="client-open-dev-portal"
          className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#2563EB] to-[#7047EB] px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:brightness-105"
        >
          <span>Open Developer Portal</span>
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
      ) : null}
      <button
        type="button"
        onClick={() => void cancelRequest()}
        disabled={loading}
        className="font-semibold text-slate-600 underline disabled:opacity-50"
      >
        Cancel request
      </button>
    </div>
  ) : (
    <button
      type="button"
      onClick={() => {
        setOpen(true);
        setError(null);
      }}
      className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#2563EB] to-[#7047EB] px-4 py-2.5 text-sm font-semibold text-white shadow-sm"
    >
      <Share2 className="h-4 w-4" /> Add My Developer
    </button>
  );

  const directoryContent = (
    <section
      aria-labelledby="developer-search-title"
      className={
        inline
          ? "rounded-2xl border border-white/90 bg-white/80 p-5 shadow-sm backdrop-blur-xl sm:p-6"
          : "w-full max-w-2xl rounded-3xl border border-white bg-white/95 p-5 shadow-2xl sm:p-6"
      }
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 id="developer-search-title" className="font-display text-lg font-bold text-[#10152E]">
            {inline ? "Available Developers" : "Add My Developer"}
          </h2>
          <p className="mt-1 text-sm text-[#526080]">
            Browse discoverable developers below, or filter by name, workspace, or @handle.
          </p>
        </div>
        {!inline ? (
          <button
            type="button"
            aria-label="Close"
            disabled={loading}
            onClick={() => setOpen(false)}
            className="rounded-lg p-2 hover:bg-slate-100 disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        ) : null}
      </div>
      <label className="relative mt-4 block">
        <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          autoFocus={!inline}
          value={query}
          onChange={(event) => {
            setSelected(null);
            setQuery(event.target.value);
          }}
          placeholder="Optional: filter by developer name, workspace or @handle"
          className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-3 text-sm outline-none focus:border-indigo-400"
        />
      </label>
      {searching ? (
        <p className="py-4 text-sm text-slate-500">Loading available developers…</p>
      ) : developers.length === 0 && !error ? (
        <p className="py-4 text-sm text-slate-500">
          {query.trim()
            ? "No available developers matched this filter."
            : "No developers are available to connect yet."}
        </p>
      ) : null}
      {query.trim().length < 2 && connectedDevelopers.length > 0 ? (
        <div className="mt-4 space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Already connected</p>
          <div className={inline ? "grid gap-2.5 md:grid-cols-2" : "space-y-2"}>
            {connectedDevelopers.map(({ developer }) => (
              <button
                key={developer.id}
                type="button"
                onClick={() => setSelected(developer.id)}
                className={`w-full rounded-xl border p-3 text-left transition ${selected === developer.id ? "border-indigo-400 bg-indigo-50" : "border-slate-200 bg-white hover:border-indigo-200"}`}
              >
                <span className="block truncate font-semibold text-slate-900">
                  {developer.workspaceName ?? developer.name ?? "Developer workspace"}
                </span>
                <span className="block truncate text-xs text-slate-600">
                  {developer.name ?? "Developer"}
                  {developer.workspaceHandle ? ` · @${developer.workspaceHandle}` : ""}
                </span>
              </button>
            ))}
          </div>
        </div>
      ) : null}
      <div className={inline ? "mt-4 grid min-w-0 gap-3 md:grid-cols-2" : "mt-3 max-h-64 space-y-2 overflow-y-auto"}>
        {developers.map((developer) => (
          <div
            key={developer.id}
            className={`flex min-w-0 items-center justify-between gap-3 overflow-hidden rounded-xl border p-3.5 transition ${selected === developer.id ? "border-indigo-400 bg-indigo-50/90 shadow-2xs" : "border-slate-200 bg-white hover:border-indigo-200"}`}
          >
            <div className="min-w-0 flex-1">
              <span className="block truncate font-semibold text-slate-900">{developer.workspaceName}</span>
              <span className="block truncate text-xs text-slate-600">
                {developer.displayName}
                {developer.handle ? ` · @${developer.handle}` : ""}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setSelected(developer.id)}
              className={`shrink-0 cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                selected === developer.id
                  ? "bg-indigo-700 text-white"
                  : "border border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
              }`}
            >
              {selected === developer.id ? "Selected" : "Select"}
            </button>
          </div>
        ))}
      </div>
      {hasMore ? (
        <button
          type="button"
          onClick={() => void loadMoreDevelopers()}
          disabled={loadingMore || searching}
          className="mt-3 w-full rounded-lg border border-indigo-200 bg-white px-3 py-2 text-sm font-semibold text-indigo-700 disabled:opacity-50"
        >
          {loadingMore ? "Loading…" : `Load more (${developers.length} of ${totalDevelopers})`}
        </button>
      ) : null}
      {project ? (
        <>
          <label className="mt-4 flex items-start gap-2.5 rounded-xl bg-indigo-50/80 p-3.5 text-xs leading-relaxed text-slate-700">
            <input
              type="checkbox"
              checked={consent}
              onChange={(event) => setConsent(event.target.checked)}
              className="mt-0.5 accent-indigo-600"
            />
            <span>
              I agree to share <strong>“{project.name}”</strong>, its project details, discovery conversation,
              requirements and evidence with the selected developer after they accept.
            </span>
          </label>
          {error ? (
            <p role="alert" className="mt-3 text-sm text-rose-700">
              {error}
            </p>
          ) : null}
          <div className="mt-4 flex justify-end">
            <button
              type="button"
              disabled={!selected || !consent || loading}
              onClick={() => void sendRequest()}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-gradient-to-r from-[#2563EB] to-[#7047EB] px-4 py-2.5 text-sm font-semibold text-white shadow-sm disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {loading ? "Sending…" : "Send Connection Request"}
            </button>
          </div>
        </>
      ) : (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-100 bg-indigo-50/70 p-3.5">
          <p className="text-xs text-[#334155]">
            Start a project in AI Discovery first so you can choose which project to share with your selected developer.
          </p>
          <Link
            href="/client"
            className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#2563EB] to-[#7047EB] px-3.5 py-2 text-xs font-semibold text-white"
          >
            Start a Project
          </Link>
        </div>
      )}
    </section>
  );

  return (
    <>
      {inline ? (
        <div className="space-y-4">
          {project && (accepted || pending || incomingPending || current?.status === "DECLINED") ? (
            <section className="rounded-2xl border border-white/90 bg-white/80 p-4 shadow-sm sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-base font-bold text-[#10152E]">Connection Status</h2>
                  <p className="mt-1 text-sm text-[#526080]">Project: {project.name}</p>
                </div>
                {action}
              </div>
              {!accepted && !pending && current?.status === "DECLINED" ? (
                <p className="mt-2 text-xs text-amber-800">
                  The previous request was declined. You can choose another developer below.
                </p>
              ) : null}
            </section>
          ) : null}
          {directoryContent && !accepted ? directoryContent : null}
          {error ? (
            <p role="alert" className="mt-2 text-sm text-rose-700">
              {error}
            </p>
          ) : null}
        </div>
      ) : compact ? (
        <div className="px-1">
          {collapsed && accepted ? (
            <button
              type="button"
              title={`Contact ${current.developer.workspaceName ?? current.developer.name ?? "your developer"}`}
              aria-label="Contact Developer"
              onClick={() => setContactOpen(true)}
              className="rounded-lg border border-emerald-100 bg-white/80 p-2 text-emerald-700"
            >
              <Check className="h-4 w-4" />
            </button>
          ) : collapsed && pending ? (
            <span
              title="Request sent · Awaiting acceptance"
              className="block rounded-lg border border-indigo-100 bg-white/80 p-2 text-indigo-700"
            >
              <Share2 className="h-4 w-4" />
            </span>
          ) : collapsed ? (
            <button
              type="button"
              title="Add My Developer"
              aria-label="Add My Developer"
              onClick={() => setOpen(true)}
              className="rounded-lg border border-indigo-100 bg-white/80 p-2 text-indigo-700"
            >
              <Share2 className="h-4 w-4" />
            </button>
          ) : accepted || pending ? (
            action
          ) : (
            <button
              type="button"
              onClick={() => {
                setOpen(true);
                setError(null);
              }}
              className="flex w-full items-center gap-2 rounded-xl border border-indigo-100 bg-white/80 px-3 py-2 text-left text-xs font-semibold text-indigo-700"
            >
              <Share2 className="h-4 w-4" />
              Add My Developer
            </button>
          )}
        </div>
      ) : (
        <section className="mt-5 rounded-2xl border border-white/90 bg-white/75 p-4 shadow-sm sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-bold text-[#10152E]">Your Developer</h2>
              <p className="mt-1 text-sm text-[#526080]">
                Connect a developer to share this project after they accept.
              </p>
            </div>
            {action}
          </div>
          {!accepted && !pending && current?.status === "DECLINED" ? (
            <p className="mt-2 text-xs text-amber-800">
              The previous request was declined. You can choose another developer.
            </p>
          ) : null}
          {error && !open ? (
            <p role="alert" className="mt-2 text-xs text-rose-700">
              {error}
            </p>
          ) : null}
        </section>
      )}
      {open && !inline ? (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/35 p-4 backdrop-blur-sm"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !loading) setOpen(false);
          }}
        >
          <div role="dialog" aria-modal="true" aria-labelledby="developer-search-title" className="w-full max-w-2xl">
            {directoryContent}
          </div>
        </div>
      ) : null}
      {contactOpen && accepted ? (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/35 p-4 backdrop-blur-sm"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !loading) setContactOpen(false);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="contact-developer-title"
            className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-3xl border border-white bg-white/95 p-5 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="contact-developer-title" className="text-lg font-bold text-slate-900">
                  Contact {current.developer.name ?? current.developer.workspaceName ?? "your developer"}
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  Messages are shared with the developer connected to “{project?.name ?? "this project"}”.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setContactOpen(false)}
                className="rounded-lg p-2 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 min-h-32 flex-1 space-y-2 overflow-y-auto rounded-2xl bg-slate-50 p-3">
              {loadingMessages ? (
                <p className="text-sm text-slate-500">Loading conversation…</p>
              ) : messages.length ? (
                messages.map((message) => (
                  <div
                    key={message.id}
                    className={`max-w-[85%] rounded-xl px-3 py-2 text-sm ${message.sender.id === current.developer.id ? "bg-white text-slate-800" : "ml-auto bg-indigo-100 text-slate-900"}`}
                  >
                    <p className="mb-1 text-[10px] font-semibold text-slate-500">
                      {message.sender.id === current.developer.id
                        ? (current.developer.workspaceName ?? "Developer")
                        : "You"}{" "}
                      · {new Date(message.createdAt).toLocaleString()}
                    </p>
                    <p className="whitespace-pre-wrap">{message.content}</p>
                  </div>
                ))
              ) : (
                <p className="text-sm text-slate-500">No messages yet. Send a note to start the conversation.</p>
              )}
            </div>
            {error ? (
              <p role="alert" className="mt-2 text-sm text-rose-700">
                {error}
              </p>
            ) : null}
            <form
              className="mt-3 flex gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                void sendMessage();
              }}
            >
              <input
                value={draft}
                onChange={(event) => {
                  if (event.target.value !== draft) setMessageKey(null);
                  setDraft(event.target.value);
                }}
                maxLength={5000}
                placeholder="Write a message…"
                className="min-w-0 flex-1 rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-400"
              />
              <button
                type="submit"
                disabled={!draft.trim() || loading}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
                Send
              </button>
            </form>
          </section>
        </div>
      ) : null}
    </>
  );
}
