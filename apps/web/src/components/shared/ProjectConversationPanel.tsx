"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, Loader2, MessageSquare, RefreshCw, Send } from "lucide-react";
import { GlassCard } from "@/components/dashboard/glass-primitives";
import { clarivoApi } from "@/lib/api/endpoints";

type DiscussionMessage = Awaited<ReturnType<typeof clarivoApi.discussion.list>>["messages"][number];

function makeIdempotencyKey() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `proj-msg-${crypto.randomUUID()}`;
  }
  return `proj-msg-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function ProjectConversationPanel({
  projectId,
  currentUserId,
  currentRole,
  title = "Project Conversation",
  subtitle = "Direct messages between you and your project collaborator (separate from AI Discovery).",
}: {
  projectId: string | null;
  currentUserId?: string | null;
  currentRole: "DEVELOPER" | "CLIENT";
  title?: string;
  subtitle?: string;
}) {
  const [messages, setMessages] = useState<DiscussionMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [failedDraft, setFailedDraft] = useState<{ content: string; key: string } | null>(null);
  const [draft, setDraft] = useState("");
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const loadMessages = useCallback(
    async (silent = false) => {
      if (!projectId) return;
      if (!silent) setLoading(true);
      try {
        const res = await clarivoApi.discussion.list(projectId);
        setMessages(res.messages);
        setError(null);
      } catch (err) {
        if (!silent) {
          setError(err instanceof Error ? err.message : "Unable to load project conversation.");
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [projectId],
  );

  useEffect(() => {
    setMessages([]);
    setError(null);
    if (!projectId) return;
    void loadMessages(false);
    const interval = window.setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      void loadMessages(true);
    }, 15_000);
    return () => window.clearInterval(interval);
  }, [loadMessages, projectId]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages.length]);

  async function handleSend(textOverride?: string, keyOverride?: string) {
    const content = (textOverride ?? draft).trim();
    if (!content || sending || !projectId) return;
    const key = keyOverride ?? makeIdempotencyKey();
    setSending(true);
    setError(null);
    setFailedDraft(null);
    try {
      const res = await clarivoApi.discussion.send(projectId, content, key);
      setMessages((prev) => (prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]));
      if (!textOverride) setDraft("");
    } catch (err) {
      setFailedDraft({ content, key });
      setError(err instanceof Error ? err.message : "Failed to send message. You can retry.");
    } finally {
      setSending(false);
    }
  }

  if (!projectId) return null;

  return (
    <GlassCard className="p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/70 pb-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-[#4F46E5]">
            <MessageSquare className="h-4 w-4" />
          </span>
          <div>
            <h3 className="text-[14px] font-bold text-[#0F172A]">{title}</h3>
            <p className="text-[11.5px] text-[#64748B]">{subtitle}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadMessages(false)}
          disabled={loading}
          aria-label="Refresh project conversation"
          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-white/90 bg-white/80 px-2.5 py-1 text-[11.5px] font-semibold text-[#526080] hover:text-[#2563EB] disabled:opacity-50"
        >
          <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} />
          <span>Refresh</span>
        </button>
      </div>

      <div
        ref={scrollRef}
        className="mt-3 max-h-[280px] min-h-[140px] space-y-2.5 overflow-y-auto rounded-xl border border-white/80 bg-slate-50/75 p-3"
      >
        {loading && messages.length === 0 ? (
          <div className="flex h-28 items-center justify-center text-[12.5px] text-[#64748B]">
            <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#4F46E5]" />
            Loading conversation…
          </div>
        ) : messages.length === 0 ? (
          <div className="flex h-28 flex-col items-center justify-center text-center text-[12.5px] text-[#64748B]">
            <p className="font-medium text-[#334155]">No direct messages yet.</p>
            <p className="mt-0.5 text-[11.5px]">
              Send a message to coordinate directly with your {currentRole === "DEVELOPER" ? "client" : "developer"}.
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            const isOwn = currentUserId ? msg.sender.id === currentUserId : false;
            const roleLabel =
              msg.sender.role === "DEVELOPER" ? "Developer" : msg.sender.role === "CLIENT" ? "Client" : "Collaborator";
            return (
              <div key={msg.id} className={`flex ${isOwn ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 text-[12.5px] shadow-2xs ${
                    isOwn
                      ? "bg-[linear-gradient(135deg,#2563EB_0%,#4F46E5_100%)] text-white"
                      : "border border-white bg-white/95 text-[#0F172A]"
                  }`}
                >
                  <p className={`mb-1 text-[10.5px] font-semibold ${isOwn ? "text-indigo-100" : "text-[#64748B]"}`}>
                    {isOwn ? "You" : (msg.sender.name ?? roleLabel)} · {roleLabel} ·{" "}
                    {new Date(msg.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                  </p>
                  <p className="break-words whitespace-pre-wrap leading-relaxed">{msg.content}</p>
                </div>
              </div>
            );
          })
        )}
      </div>

      {error ? (
        <div role="alert" className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[12px] text-rose-800">
          <span className="flex items-center gap-1.5">
            <AlertCircle className="h-3.5 w-3.5 shrink-0 text-rose-600" />
            {error}
          </span>
          {failedDraft ? (
            <button
              type="button"
              onClick={() => void handleSend(failedDraft.content, failedDraft.key)}
              className="cursor-pointer font-semibold underline"
            >
              Retry Send
            </button>
          ) : null}
        </div>
      ) : null}

      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void handleSend();
        }}
      >
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          maxLength={5000}
          placeholder={`Message your ${currentRole === "DEVELOPER" ? "client" : "developer"}…`}
          aria-label="Direct message input"
          className="min-w-0 flex-1 rounded-xl border border-slate-200/90 bg-white/90 px-3.5 py-2 text-[12.5px] text-[#0F172A] outline-none focus:border-[#4F46E5]"
        />
        <button
          type="submit"
          disabled={!draft.trim() || sending}
          className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-[linear-gradient(135deg,#2563EB_0%,#7047EB_100%)] px-4 py-2 text-[12.5px] font-semibold text-white shadow-xs transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {sending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
          <span>Send</span>
        </button>
      </form>
    </GlassCard>
  );
}
