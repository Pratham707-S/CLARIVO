"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, Send } from "lucide-react";
import { clarivoApi } from "@/lib/api/endpoints";
import { createIdempotencyKey } from "@/lib/client/intake-session-store";

export function DeveloperProjectDiscussionPanel({ projectId }: { projectId: string }) {
  const [messages, setMessages] = useState<Awaited<ReturnType<typeof clarivoApi.discussion.list>>["messages"]>([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const messageKey = useRef<string | null>(null);
  const pendingContent = useRef<string | null>(null);

  const load = useCallback(async () => {
    try {
      const result = await clarivoApi.discussion.list(projectId);
      setMessages(result.messages);
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load project messages.");
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    void load();
    const interval = window.setInterval(() => void load(), 15000);
    return () => window.clearInterval(interval);
  }, [load]);

  async function send() {
    const content = draft.trim();
    if (!content || sending) return;
    setSending(true);
    setError(null);
    try {
      if (pendingContent.current !== content) messageKey.current = null;
      messageKey.current ??= createIdempotencyKey("developer-project-message");
      pendingContent.current = content;
      const result = await clarivoApi.discussion.send(projectId, content, messageKey.current);
      setMessages((current) =>
        current.some((message) => message.id === result.message.id) ? current : [...current, result.message],
      );
      setDraft("");
      messageKey.current = null;
      pendingContent.current = null;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to send your message.");
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="mb-4 rounded-2xl border border-indigo-100 bg-white/80 p-4">
      <h2 className="font-semibold text-[#10152E]">Client conversation</h2>
      <p className="mt-1 text-xs text-slate-500">Messages are private to this authorized project.</p>
      <div className="mt-3 max-h-48 space-y-2 overflow-y-auto rounded-xl bg-slate-50 p-3">
        {loading ? <p className="text-sm text-slate-500">Loading messages…</p> : null}
        {!loading && messages.length === 0 ? (
          <p className="text-sm text-slate-500">No messages in this project yet.</p>
        ) : null}
        {messages.map((message) => (
          <div
            key={message.id}
            className={`max-w-[90%] rounded-xl px-3 py-2 text-sm ${message.sender.role === "CLIENT" ? "bg-indigo-100" : "ml-auto bg-white"}`}
          >
            <p className="mb-1 text-[10px] font-semibold text-slate-500">
              {message.sender.name ?? (message.sender.role === "CLIENT" ? "Client" : "You")} ·{" "}
              {new Date(message.createdAt).toLocaleString()}
            </p>
            <p className="whitespace-pre-wrap">{message.content}</p>
          </div>
        ))}
      </div>
      {error ? (
        <p role="alert" className="mt-2 text-xs text-rose-700">
          {error}{" "}
          <button type="button" onClick={() => void load()} className="font-semibold underline">
            Retry
          </button>
        </p>
      ) : null}
      <form
        className="mt-3 flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          void send();
        }}
      >
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          maxLength={5000}
          placeholder="Reply to your client…"
          className="min-w-0 flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm"
        />
        <button
          type="submit"
          disabled={!draft.trim() || sending}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
        >
          {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} Send
        </button>
      </form>
    </section>
  );
}
