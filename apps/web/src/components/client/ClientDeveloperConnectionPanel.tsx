"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, Loader2, Search, Send, Share2, X } from "lucide-react";
import { clarivoApi } from "@/lib/api/endpoints";
import { ClarivoApiError } from "@/lib/api/errors";
import { createIdempotencyKey } from "@/lib/client/intake-session-store";

type ProjectRef = { id: string; name: string };
type ConnectionRequest = Awaited<ReturnType<typeof clarivoApi.connections.clientRequests>>["requests"][number];

export function ClientDeveloperConnectionPanel({
  project,
  compact = false,
  collapsed = false,
}: {
  project: ProjectRef;
  compact?: boolean;
  collapsed?: boolean;
}) {
  const [requests, setRequests] = useState<ConnectionRequest[]>([]);
  const [query, setQuery] = useState("");
  const [developers, setDevelopers] = useState<
    Awaited<ReturnType<typeof clarivoApi.connections.searchDevelopers>>["developers"]
  >([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);
  const [messages, setMessages] = useState<Awaited<ReturnType<typeof clarivoApi.discussion.list>>["messages"]>([]);
  const [draft, setDraft] = useState("");
  const [messageKey, setMessageKey] = useState<string | null>(null);
  const [loadingMessages, setLoadingMessages] = useState(false);

  const loadRequests = useCallback(async () => {
    const result = await clarivoApi.connections.clientRequests();
    setRequests(result.requests.filter((request) => request.project.id === project.id));
  }, [project.id]);

  useEffect(() => {
    let alive = true;
    void clarivoApi.connections
      .clientRequests()
      .then((result) => {
        if (alive) setRequests(result.requests.filter((request) => request.project.id === project.id));
      })
      .catch(() => {
        if (alive) setError("We couldn’t load your developer connection status. Try again.");
      });
    const timer = window.setInterval(() => {
      void clarivoApi.connections
        .clientRequests()
        .then((result) => {
          if (alive) setRequests(result.requests.filter((request) => request.project.id === project.id));
        })
        .catch(() => undefined);
    }, 15000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [project.id]);

  useEffect(() => {
    const term = query.trim();
    if (term.length < 2) {
      setDevelopers([]);
      setSearching(false);
      return;
    }
    let alive = true;
    const timer = window.setTimeout(() => {
      setSearching(true);
      setError(null);
      void clarivoApi.connections
        .searchDevelopers(term)
        .then((result) => {
          if (alive) setDevelopers(result.developers);
        })
        .catch((err: unknown) => {
          if (alive) {
            setDevelopers([]);
            setError(err instanceof Error ? err.message : "Search failed. Try again.");
          }
        })
        .finally(() => {
          if (alive) setSearching(false);
        });
    }, 250);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [query]);

  const current = useMemo(
    () => requests.find((request) => request.status === "PENDING" || request.status === "ACCEPTED") ?? requests[0],
    [requests],
  );
  const accepted = current?.status === "ACCEPTED";
  const pending = current?.status === "PENDING";

  useEffect(() => {
    if (!contactOpen || !accepted) return;
    let alive = true;
    setLoadingMessages(true);
    void clarivoApi.discussion
      .list(project.id)
      .then((result) => {
        if (alive) setMessages(result.messages);
      })
      .catch((err: unknown) => {
        if (alive) setError(err instanceof Error ? err.message : "Unable to load this discussion.");
      })
      .finally(() => {
        if (alive) setLoadingMessages(false);
      });
    return () => {
      alive = false;
    };
  }, [accepted, contactOpen, project.id]);

  async function sendMessage() {
    const content = draft.trim();
    if (!content || loading) return;
    setLoading(true);
    setError(null);
    try {
      const key = messageKey ?? createIdempotencyKey("client-developer-message");
      setMessageKey(key);
      const result = await clarivoApi.discussion.send(project.id, content, key);
      setMessages((existing) => [...existing, result.message]);
      setDraft("");
      setMessageKey(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to send your message. Try again.");
    } finally {
      setLoading(false);
    }
  }

  async function sendRequest() {
    if (!selected || !consent || loading) return;
    setLoading(true);
    setError(null);
    try {
      await clarivoApi.connections.createProjectRequest(
        project.id,
        selected,
        createIdempotencyKey("connection-request"),
      );
      await loadRequests();
      setOpen(false);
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
        className="text-sm font-semibold text-indigo-700 underline"
      >
        Contact Developer
      </button>
    </div>
  ) : pending ? (
    <div className="text-sm">
      <span className="font-semibold text-indigo-800">Request sent · Awaiting acceptance</span>
      <span className="ml-2 text-slate-600">
        {current.developer.workspaceName ?? current.developer.name ?? "Selected developer"}
      </span>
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

  return (
    <>
      {compact ? (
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
      {open ? (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/35 p-4 backdrop-blur-sm"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !loading) setOpen(false);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="developer-search-title"
            className="w-full max-w-xl rounded-3xl border border-white bg-white/95 p-5 shadow-2xl sm:p-6"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="developer-search-title" className="text-lg font-bold text-slate-900">
                  Add My Developer
                </h2>
                <p className="mt-1 text-sm text-slate-600">Search by a developer, workspace or unique handle.</p>
              </div>
              <button
                type="button"
                aria-label="Close"
                disabled={loading}
                onClick={() => setOpen(false)}
                className="rounded-lg p-2 hover:bg-slate-100 disabled:opacity-50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <label className="relative mt-5 block">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                autoFocus
                value={query}
                onChange={(event) => {
                  setSelected(null);
                  setQuery(event.target.value);
                }}
                placeholder="Developer name, workspace or @handle"
                className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-10 pr-3 text-sm outline-none focus:border-indigo-400"
              />
            </label>
            {searching ? (
              <p className="py-4 text-sm text-slate-500">Searching public workspaces…</p>
            ) : query.trim().length >= 2 && developers.length === 0 && !error ? (
              <p className="py-4 text-sm text-slate-500">
                No discoverable workspaces matched. Check the spelling or try a handle.
              </p>
            ) : null}
            <div className="mt-3 max-h-52 space-y-2 overflow-y-auto">
              {developers.map((developer) => (
                <button
                  key={developer.id}
                  type="button"
                  onClick={() => setSelected(developer.id)}
                  className={`w-full rounded-xl border p-3 text-left ${selected === developer.id ? "border-indigo-400 bg-indigo-50" : "border-slate-200 bg-white"}`}
                >
                  <span className="block font-semibold text-slate-900">{developer.workspaceName}</span>
                  <span className="text-xs text-slate-600">
                    {developer.displayName}
                    {developer.handle ? ` · @${developer.handle}` : ""}
                  </span>
                  {selected === developer.id ? <Check className="float-right -mt-5 h-4 w-4 text-indigo-600" /> : null}
                </button>
              ))}
            </div>
            <label className="mt-4 flex items-start gap-2 rounded-xl bg-indigo-50/80 p-3 text-xs leading-relaxed text-slate-700">
              <input
                type="checkbox"
                checked={consent}
                onChange={(event) => setConsent(event.target.checked)}
                className="mt-0.5 accent-indigo-600"
              />
              I agree to share “{project.name}”, its project details, discovery conversation, requirements and evidence
              with the selected developer after they accept.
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
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#2563EB] to-[#7047EB] px-4 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                {loading ? "Sending…" : "Send Connection Request"}
              </button>
            </div>
          </section>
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
            className="flex max-h-[80vh] w-full max-w-xl flex-col rounded-3xl border border-white bg-white/95 p-5 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="contact-developer-title" className="text-lg font-bold text-slate-900">
                  Contact {current.developer.name ?? current.developer.workspaceName ?? "your developer"}
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  Messages are shared with the developer connected to “{project.name}”.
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
