"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Bot, ChevronRight, FileSearch, Loader2, Lock, Send, Sparkles } from "lucide-react";
import { DashboardBackground } from "@/components/dashboard/DashboardBackground";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { GlassCard } from "@/components/dashboard/glass-primitives";
import { DASHBOARD_NAV_ITEMS, type DashboardNavId } from "@/components/dashboard/DashboardSidebar";
import { clarivoApi, type AnalystConversationMessage, type AuthUser, type ProjectSummary } from "@/lib/api/endpoints";
import { ClarivoApiError } from "@/lib/api/errors";

const SUGGESTIONS = [
  "What requirements are missing?",
  "Can we start development?",
  "What technical decisions are pending?",
  "Summarize the project.",
];
const idempotencyKey = () => `analyst-${crypto.randomUUID()}`;

export function AIAnalystClient() {
  const router = useRouter();
  const params = useSearchParams();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [projectId, setProjectId] = useState(params.get("projectId"));
  const [messages, setMessages] = useState<AnalystConversationMessage[]>([]);
  const [conversationId, setConversationId] = useState<string>();
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isDemoWorkspace = Boolean(user?.email?.endsWith("@demo.clarivo.invalid"));

  const load = useCallback(async (selectedId: string) => {
    setLoading(true);
    setError(null);
    try {
      const result = await clarivoApi.projects.analystConversation(selectedId);
      setConversationId(result.conversation?.id);
      setMessages(result.conversation?.messages ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load Analyst context.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const me = await clarivoApi.auth.me(controller.signal);
        const list = await clarivoApi.projects.list(controller.signal);
        if (controller.signal.aborted) return;
        setUser(me.user);
        setProjects(list.projects);
        const selected =
          projectId && list.projects.some((p) => p.id === projectId) ? projectId : (list.projects[0]?.id ?? null);
        setProjectId(selected);
        if (selected) await load(selected);
      } catch (err) {
        if (!controller.signal.aborted)
          setError(err instanceof ClarivoApiError ? err.message : "Sign in to use the AI Analyst.");
        setLoading(false);
      }
    })();
    return () => controller.abort();
  }, [load, projectId]);

  const selectNav = (id: DashboardNavId) => {
    const target = {
      overview: "/dashboard",
      discovery: "/dashboard/discovery",
      blueprint: "/dashboard/blueprint",
      analyst: "/dashboard/ai-analyst",
      interviews: "/dashboard/interviews",
      telegram: "/dashboard/telegram",
      requirements: "/dashboard/requirements",
      readiness: "/dashboard/readiness",
      brief: "/dashboard/brief",
      history: "/dashboard/version-history",
      settings: "/dashboard/settings",
    }[id];
    if (target) router.push(projectId ? `${target}?projectId=${encodeURIComponent(projectId)}` : target);
  };
  const send = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!projectId || !message.trim() || sending) return;
    const current = message.trim();
    setMessage("");
    setSending(true);
    setError(null);
    try {
      const result = await clarivoApi.projects.askAnalyst(projectId, current, idempotencyKey(), conversationId);
      setConversationId(result.conversationId);
      setMessages((items) => [
        ...items,
        {
          id: `local-${Date.now()}`,
          role: "USER",
          content: current,
          citations: null,
          actions: null,
          createdAt: new Date().toISOString(),
        },
        {
          id: `local-answer-${Date.now()}`,
          role: "ASSISTANT",
          content: result.response.answer,
          citations: result.response.citations,
          actions: result.response.actions,
          createdAt: new Date().toISOString(),
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The Analyst could not answer. Please retry.");
      setMessage(current);
    } finally {
      setSending(false);
    }
  };

  if (!user && !loading)
    return (
      <div className="clarivo-dashboard-scope relative flex min-h-dvh items-center justify-center p-4">
        <DashboardBackground />
        <GlassCard strong className="w-full max-w-md p-7 text-center">
          <Lock className="mx-auto h-6 w-6 text-[#7047EB]" />
          <h1 className="mt-4 text-xl font-bold">Sign in to access AI Analyst</h1>
          <p className="mt-2 text-sm text-[#526080]">The Analyst can only use authorized project context.</p>
          <Link
            href="/login?next=/dashboard/ai-analyst"
            className="mt-5 inline-flex rounded-xl bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white"
          >
            Sign In
          </Link>
        </GlassCard>
      </div>
    );

  return (
    <DashboardShell
      activeNav="analyst"
      onSelectNav={selectNav}
      searchQuery=""
      onSearchChange={() => undefined}
      onNewProject={() => router.push("/dashboard")}
      user={isDemoWorkspace && user ? { ...user, email: "Guest Developer" } : user}
      onLogout={() => void clarivoApi.auth.logout().then(() => router.push("/login"))}
    >
      <div className="mx-auto grid max-w-[1400px] gap-4 xl:grid-cols-[minmax(0,1fr)_280px]">
        <GlassCard strong className="flex min-h-[calc(100dvh-140px)] flex-col overflow-hidden p-0">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/70 px-5 py-4">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-[#2563EB] to-[#7047EB] text-white">
                <Bot className="h-5 w-5" />
              </span>
              <div>
                <h1 className="text-xl font-bold">AI Analyst</h1>
                <p className="text-xs text-[#526080]">Ask about this project's evidence, decisions and readiness.</p>
              </div>
            </div>
            <select
              aria-label="Select project"
              value={projectId ?? ""}
              onChange={(e) => {
                setProjectId(e.target.value);
                void load(e.target.value);
              }}
              className="rounded-xl border border-white bg-white/80 px-3 py-2 text-sm font-semibold"
            >
              <option value="" disabled>
                Select project
              </option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex-1 space-y-4 overflow-y-auto p-5">
            {loading ? (
              <div className="flex items-center justify-center py-20 text-sm text-[#526080]">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Loading project context…
              </div>
            ) : messages.length === 0 ? (
              <div className="mx-auto max-w-xl py-16 text-center">
                <Sparkles className="mx-auto h-8 w-8 text-[#7047EB]" />
                <h2 className="mt-4 text-lg font-bold">Your project-aware analyst</h2>
                <p className="mt-2 text-sm text-[#526080]">
                  Ask a question and CLARIVO will answer from stored requirements and evidence.
                </p>
                <div className="mt-6 grid gap-2 sm:grid-cols-2">
                  {SUGGESTIONS.map((item) => (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setMessage(item)}
                      className="rounded-xl border border-white bg-white/65 px-3 py-3 text-left text-sm font-medium hover:bg-white"
                    >
                      {item}
                      <ChevronRight className="float-right h-4 w-4 text-[#7047EB]" />
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((item) => (
                <div key={item.id} className={`flex ${item.role === "USER" ? "justify-end" : "justify-start"}`}>
                  <div
                    className={`max-w-[78%] rounded-2xl px-4 py-3 text-sm ${item.role === "USER" ? "bg-[#2563EB] text-white" : "border border-white bg-white/75 text-[#10152E]"}`}
                  >
                    <p className="whitespace-pre-wrap">{item.content}</p>
                    {item.citations?.length ? (
                      <div className="mt-3 space-y-1 border-t border-white/70 pt-2 text-xs text-[#526080]">
                        {item.citations.map((c, index) => (
                          <p key={`${item.id}-${index}`}>
                            <FileSearch className="mr-1 inline h-3.5 w-3.5" />
                            {c.quotation ?? "Authorized project context"}
                          </p>
                        ))}
                      </div>
                    ) : null}
                  </div>
                </div>
              ))
            )}
          </div>
          {error ? (
            <p role="alert" className="mx-5 mb-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </p>
          ) : null}
          <form onSubmit={send} className="border-t border-white/70 p-4">
            <div className="flex items-end gap-2 rounded-2xl border border-white bg-white/75 p-2">
              <textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Ask about requirements, evidence or next steps…"
                rows={2}
                maxLength={4000}
                className="min-h-12 flex-1 resize-none bg-transparent px-2 py-2 text-sm outline-none"
              />
              <button
                type="submit"
                disabled={!message.trim() || sending || !projectId}
                aria-label="Send message"
                className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-r from-[#2563EB] to-[#7047EB] text-white disabled:opacity-50"
              >
                {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              </button>
            </div>
          </form>
        </GlassCard>
        <GlassCard className="h-fit p-5">
          <h2 className="font-bold">Project context</h2>
          <p className="mt-2 text-sm leading-6 text-[#526080]">
            Answers are grounded in authorized client messages, requirements, evidence, conflicts, blockers and
            technical recommendations.
          </p>
          <div className="mt-5 space-y-2 text-xs text-[#526080]">
            <Link
              className="block rounded-xl bg-white/70 p-3 font-semibold hover:bg-white"
              href={projectId ? `/dashboard/discovery?projectId=${projectId}` : "/dashboard/discovery"}
            >
              Open Discovery Studio
            </Link>
            <Link
              className="block rounded-xl bg-white/70 p-3 font-semibold hover:bg-white"
              href={projectId ? `/dashboard/blueprint?projectId=${projectId}` : "/dashboard/blueprint"}
            >
              Open Living Blueprint
            </Link>
          </div>
        </GlassCard>
      </div>
    </DashboardShell>
  );
}
