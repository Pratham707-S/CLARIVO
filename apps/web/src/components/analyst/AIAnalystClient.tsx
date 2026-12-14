"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowDown,
  Bot,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  FileSearch,
  Loader2,
  Lock,
  PanelRight,
  RefreshCw,
  Send,
  Sparkles,
  X,
} from "lucide-react";
import { DashboardBackground } from "@/components/dashboard/DashboardBackground";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { PageGuidance, PageGuidanceTrigger } from "@/components/shared/PageGuidance";
import { VoiceInputButton } from "@/components/shared/VoiceInputButton";
import { GlassCard } from "@/components/dashboard/glass-primitives";
import { DASHBOARD_NAV_ITEMS, type DashboardNavId } from "@/components/dashboard/DashboardSidebar";
import { PortalMarkdown } from "@/components/portal/PortalMarkdown";
import {
  clarivoApi,
  type AnalystConversationMessage,
  type AuthUser,
  type ProjectClarificationItem,
  type ProjectIntelligence,
  type ProjectSummary,
} from "@/lib/api/endpoints";
import { ClarivoApiError } from "@/lib/api/errors";
import { getStoredDeveloperProjectId, setStoredDeveloperProjectId } from "@/lib/developer/selected-project";

const SUGGESTIONS = [
  {
    title: "Missing requirements",
    prompt: "What requirements are missing or still need client confirmation?",
  },
  {
    title: "Development readiness",
    prompt: "Can we start development now, or what blockers remain?",
  },
  {
    title: "Pending technical decisions",
    prompt: "What technical decisions or architecture choices are pending?",
  },
  {
    title: "Executive summary",
    prompt: "Summarize the project scope, budget, and timeline from verified evidence.",
  },
] as const;

type UIMessage = AnalystConversationMessage & {
  deliveryState?: "sending" | "failed";
  idempotencyKey?: string;
};

const makeIdempotencyKey = () =>
  `analyst-${typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : Date.now()}`;

export function AIAnalystClient() {
  const router = useRouter();
  const params = useSearchParams();
  const queryProjectId = params.get("projectId");

  const [user, setUser] = useState<AuthUser | null>(null);
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [projectId, setProjectId] = useState<string | null>(queryProjectId);
  const [messages, setMessages] = useState<UIMessage[]>([]);
  const [conversationId, setConversationId] = useState<string>();
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [contextOpen, setContextOpen] = useState(true);
  const [mobileContextOpen, setMobileContextOpen] = useState(false);
  const [guidanceOpen, setGuidanceOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [expandedCitations, setExpandedCitations] = useState<Record<string, boolean>>({});
  const [hasNewMessages, setHasNewMessages] = useState(false);
  const [intelligence, setIntelligence] = useState<ProjectIntelligence | null>(null);
  const [clarifications, setClarifications] = useState<ProjectClarificationItem[]>([]);

  const scrollRef = useRef<HTMLDivElement>(null);
  const nearBottomRef = useRef(true);

  const isDemoWorkspace = Boolean(user?.email?.endsWith("@demo.clarivo.invalid"));

  const load = useCallback(async (selectedId: string) => {
    setLoading(true);
    setError(null);
    try {
      const [result, intelligenceResult, clarificationsResult] = await Promise.all([
        clarivoApi.projects.analystConversation(selectedId),
        clarivoApi.intelligence.get(selectedId).catch(() => null),
        clarivoApi.projects.clarifications(selectedId).catch(() => ({ clarifications: [] })),
      ]);
      setConversationId(result.conversation?.id);
      setMessages(result.conversation?.messages ?? []);
      setIntelligence(intelligenceResult);
      setClarifications(clarificationsResult.clarifications);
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
        const [me, list] = await Promise.all([
          clarivoApi.auth.me(controller.signal),
          clarivoApi.projects.list(controller.signal),
        ]);
        if (controller.signal.aborted) return;
        setUser(me.user);
        setProjects(list.projects);
        const stored = getStoredDeveloperProjectId();
        const selected =
          (queryProjectId && list.projects.some((p) => p.id === queryProjectId) ? queryProjectId : null) ??
          (stored && list.projects.some((p) => p.id === stored) ? stored : null) ??
          list.projects[0]?.id ??
          null;
        setProjectId(selected);
        if (selected) {
          setStoredDeveloperProjectId(selected);
          await load(selected);
        } else {
          setLoading(false);
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(err instanceof ClarivoApiError ? err.message : "Sign in to use the AI Analyst.");
          setLoading(false);
        }
      }
    })();
    return () => controller.abort();
  }, [load, queryProjectId]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    const near = distance < 120;
    nearBottomRef.current = near;
    if (near) setHasNewMessages(false);
  };

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    if (nearBottomRef.current) {
      el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
      setHasNewMessages(false);
    } else if (messages.length > 0) {
      setHasNewMessages(true);
    }
  }, [messages.length, sending]);

  const jumpToLatest = () => {
    const el = scrollRef.current;
    if (!el) return;
    nearBottomRef.current = true;
    setHasNewMessages(false);
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  };

  const selectNav = (id: DashboardNavId) => {
    const target = DASHBOARD_NAV_ITEMS.find((item) => item.id === id)?.href;
    if (target) router.push(projectId && id !== "overview" ? `${target}?projectId=${encodeURIComponent(projectId)}` : target);
  };

  const submitPrompt = async (promptText: string, existingLocalId?: string, existingKey?: string) => {
    if (!projectId || !promptText.trim() || sending) return;
    const trimmed = promptText.trim();
    const key = existingKey ?? makeIdempotencyKey();
    const localUserId = existingLocalId ?? `optimistic-user-${Date.now()}`;

    setError(null);
    setSending(true);
    nearBottomRef.current = true;

    if (existingLocalId) {
      setMessages((items) =>
        items.map((item) => (item.id === existingLocalId ? { ...item, deliveryState: "sending" } : item)),
      );
    } else {
      setMessage("");
      setMessages((items) => [
        ...items,
        {
          id: localUserId,
          role: "USER",
          content: trimmed,
          citations: null,
          actions: null,
          createdAt: new Date().toISOString(),
          deliveryState: "sending",
          idempotencyKey: key,
        },
      ]);
    }

    try {
      const result = await clarivoApi.projects.askAnalyst(projectId, trimmed, key, conversationId);
      setConversationId(result.conversationId);
      setMessages((items) => {
        const updated = items.map((item): UIMessage => {
          if (item.id !== localUserId) return item;
          const next = { ...item };
          delete next.deliveryState;
          delete next.idempotencyKey;
          return next;
        });
        return [
          ...updated,
          {
            id: `local-answer-${Date.now()}`,
            role: "ASSISTANT",
            content: result.response.answer,
            citations: result.response.citations,
            actions: result.response.actions,
            createdAt: new Date().toISOString(),
          },
        ];
      });
    } catch (err) {
      setMessages((items) =>
        items.map((item) => (item.id === localUserId ? { ...item, deliveryState: "failed" } : item)),
      );
      setError(
        err instanceof Error
          ? err.message
          : "The AI Analyst could not respond right now. Use Retry on your message to try again.",
      );
    } finally {
      setSending(false);
    }
  };

  const handleSend = (event: React.FormEvent) => {
    event.preventDefault();
    void submitPrompt(message);
  };

  const handleCopy = async (id: string, content: string) => {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedId(id);
      setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  if (!user && !loading) {
    return (
      <div className="clarivo-dashboard-scope relative flex min-h-dvh items-center justify-center p-4">
        <DashboardBackground />
        <GlassCard strong className="w-full max-w-md p-7 text-center">
          <Lock className="mx-auto h-6 w-6 text-[#4F46E5]" />
          <h1 className="mt-4 text-xl font-bold text-[#0F172A]">Sign in to access AI Analyst</h1>
          <p className="mt-2 text-sm text-[#64748B]">The Analyst can only use authorized project context.</p>
          <Link
            href="/login?next=/dashboard/ai-analyst"
            className="mt-5 inline-flex rounded-xl bg-[#4F46E5] px-4 py-2.5 text-sm font-semibold text-white"
          >
            Sign In
          </Link>
        </GlassCard>
      </div>
    );
  }

  const contextPanelContent = (
    <div className="space-y-4">
      <div>
        <h2 className="text-[13px] font-bold text-[#0F172A]">Grounded Project Context</h2>
        <p className="mt-1 text-[12px] leading-relaxed text-[#64748B]">
          Answers are strictly grounded in authorized client messages, verified requirements, conflicts, blockers, and
          technical recommendations.
        </p>
      </div>

      {intelligence ? (
        <div className="space-y-2 rounded-[12px] border border-indigo-200/80 bg-indigo-50/70 p-3 text-[12px]">
          <p className="text-[11px] font-bold tracking-wider text-indigo-900 uppercase">Intelligence Findings</p>
          <div className="grid grid-cols-2 gap-1.5 text-[11.5px] text-slate-700">
            <span>Conflicts: <strong>{intelligence.openConflicts}</strong></span>
            <span>Revisions: <strong>{intelligence.result.contradictions.length}</strong></span>
            <span>Dependencies: <strong>{intelligence.result.dependencies.length}</strong></span>
            <span>Scope impacts: <strong>{intelligence.result.scopeImpacts.length}</strong></span>
          </div>
          {intelligence.result.contradictions.slice(0, 2).map((c, idx) => (
            <div key={idx} className="rounded-lg border border-amber-200/80 bg-white/85 p-2 text-[11px]">
              <p className="font-semibold text-amber-900">{c.kind === "CONTRADICTION" ? "Contradiction" : "Revision"}</p>
              <p className="mt-0.5 text-slate-700">{c.rationale}</p>
            </div>
          ))}
        </div>
      ) : null}

      {clarifications.filter((c) => c.status === "OPEN").length > 0 ? (
        <div className="space-y-2 rounded-[12px] border border-amber-200/80 bg-amber-50/70 p-3 text-[12px]">
          <p className="text-[11px] font-bold tracking-wider text-amber-900 uppercase">
            Prioritized Clarifications ({clarifications.filter((c) => c.status === "OPEN").length})
          </p>
          <ul className="space-y-1.5">
            {clarifications
              .filter((c) => c.status === "OPEN")
              .sort((a, b) => {
                const order = { HIGH: 0, MEDIUM: 1, LOW: 2 } as const;
                return (order[a.priority] ?? 1) - (order[b.priority] ?? 1);
              })
              .slice(0, 4)
              .map((c) => (
                <li key={c.id} className="rounded-lg border border-white bg-white/85 p-2 text-[11px] text-slate-800">
                  <span className="mr-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[9.5px] font-bold text-amber-900">
                    {c.priority}
                  </span>
                  {c.question}
                </li>
              ))}
          </ul>
        </div>
      ) : null}

      <div className="space-y-1.5">
        <p className="text-[11px] font-bold tracking-wider text-[#64748B] uppercase">Quick Links</p>
        {[
          { label: "Discovery Studio", href: "/dashboard/discovery" },
          { label: "Requirements", href: "/dashboard/requirements" },
          { label: "Project Readiness", href: "/dashboard/readiness" },
          { label: "Project Brief", href: "/dashboard/brief" },
        ].map((link) => (
          <Link
            key={link.href}
            href={projectId ? `${link.href}?projectId=${encodeURIComponent(projectId)}` : link.href}
            className="flex items-center justify-between rounded-[10px] border border-white/90 bg-white/75 px-3 py-2 text-[12.5px] font-semibold text-[#0F172A] transition-colors hover:bg-white hover:text-[#4F46E5]"
          >
            <span>{link.label}</span>
            <ChevronRight className="h-3.5 w-3.5 text-[#64748B]" />
          </Link>
        ))}
      </div>
    </div>
  );

  return (
    <DashboardShell
      activeNav="analyst"
      onSelectNav={selectNav}
      selectedProjectId={projectId}
      searchQuery=""
      onSearchChange={() => undefined}
      onNewProject={() => router.push("/dashboard?newProject=1")}
      user={user}
      isDemoWorkspace={isDemoWorkspace}
      showAnalystPanel={false}
      boundedHeight
      onLogout={() => void clarivoApi.auth.logout().then(() => router.push("/login"))}
    >
      <div className="flex min-h-0 min-w-0 flex-1 gap-4">
        {/* Main Chat Workspace */}
        <section className="relative flex min-h-[540px] min-w-0 flex-1 flex-col overflow-hidden rounded-[14px] border border-white/85 bg-white/72 shadow-[0_10px_28px_-12px_rgba(37,99,235,0.1)] backdrop-blur-xl lg:min-h-0">
          {/* Sticky Header */}
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-white/85 bg-white/60 px-4 py-3 sm:px-5">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-gradient-to-br from-[#2563EB] to-[#4F46E5] text-white shadow-sm">
                <Bot className="h-4.5 w-4.5" />
              </span>
              <div className="min-w-0">
                <h1 className="truncate text-[16px] font-bold text-[#0F172A] sm:text-[18px]">AI Analyst</h1>
                <p className="truncate text-[12px] text-[#64748B]">
                  Ask project-specific questions grounded in verified client evidence.
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <PageGuidanceTrigger open={guidanceOpen} onToggle={() => setGuidanceOpen((prev) => !prev)} />
              <select
                aria-label="Select project"
                value={projectId ?? ""}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setProjectId(nextId);
                  setStoredDeveloperProjectId(nextId);
                  void load(nextId);
                }}
                className="h-9 max-w-[200px] rounded-[10px] border border-white/90 bg-white/85 px-3 text-[12.5px] font-semibold text-[#0F172A] focus:outline-none"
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

              <button
                type="button"
                onClick={() => setContextOpen((v) => !v)}
                aria-label="Toggle project context"
                className="hidden h-9 cursor-pointer items-center gap-1.5 rounded-[10px] border border-white/90 bg-white/80 px-2.5 text-[12px] font-semibold text-[#64748B] hover:text-[#0F172A] xl:inline-flex"
              >
                <PanelRight className="h-3.5 w-3.5" />
                <span>{contextOpen ? "Hide Context" : "Context"}</span>
              </button>

              <button
                type="button"
                onClick={() => setMobileContextOpen(true)}
                aria-label="Open project context"
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-[10px] border border-white/90 bg-white/80 px-2.5 text-[12px] font-semibold text-[#64748B] hover:text-[#0F172A] xl:hidden"
              >
                <PanelRight className="h-3.5 w-3.5" />
                <span>Context</span>
              </button>
            </div>
          </div>

          <div className="px-4 pt-3 sm:px-5">
            <PageGuidance
              controlledOpen={guidanceOpen}
              onControlledToggle={() => setGuidanceOpen((prev) => !prev)}
              hideTrigger
              pageTitle="AI Analyst"
              purpose="Ask questions about your project's requirements, contradictions, prioritized clarifications, and missing information."
              connectionHeading="How it connects to the project"
              connectionDetail="Answers are grounded in your project's persisted source evidence, requirement versions, and EGRR intelligence findings."
              nextStep={
                projectId
                  ? "Use findings from AI Analyst to resolve open clarifications or approve reviewed requirements."
                  : "Select a project to inspect its AI Analyst findings."
              }
              primaryAction={
                projectId
                  ? { href: `/dashboard/requirements?projectId=${encodeURIComponent(projectId)}`, label: "Open Requirements" }
                  : { href: "/dashboard", label: "Go to Overview" }
              }
            />
          </div>

          {/* Independently Scrollable Conversation */}
          <div ref={scrollRef} onScroll={handleScroll} className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-5 sm:px-6">
            {loading ? (
              <div className="flex items-center justify-center py-20 text-[13.5px] text-[#64748B]">
                <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#4F46E5]" />
                Loading project intelligence context…
              </div>
            ) : messages.length === 0 ? (
              <div className="mx-auto max-w-2xl py-10 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-[#DDD6FE] bg-[#EDE9FE]/80 text-[#4F46E5] shadow-2xs">
                  <Sparkles className="h-6 w-6" />
                </div>
                <h2 className="mt-4 text-[18px] font-semibold text-[#0F172A]">Your evidence-grounded project analyst</h2>
                <p className="mx-auto mt-1.5 max-w-md text-[14px] text-[#64748B]">
                  Ask about scope gaps, client evidence, blockers, or readiness. Responses cite stored project records.
                </p>

                <div className="mt-6 grid gap-2.5 text-left sm:grid-cols-2">
                  {SUGGESTIONS.map((item) => (
                    <button
                      key={item.title}
                      type="button"
                      onClick={() => void submitPrompt(item.prompt)}
                      className="group cursor-pointer rounded-[12px] border border-white/90 bg-white/75 p-3.5 transition-all hover:border-[#4F46E5]/35 hover:bg-white hover:shadow-sm"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13px] font-semibold text-[#0F172A] group-hover:text-[#4F46E5]">
                          {item.title}
                        </span>
                        <ChevronRight className="h-4 w-4 shrink-0 text-[#64748B] group-hover:text-[#4F46E5]" />
                      </div>
                      <p className="mt-1 text-[12.5px] leading-snug text-[#64748B]">{item.prompt}</p>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((item) => {
                const isUser = item.role === "USER";
                const citationsOpen = Boolean(expandedCitations[item.id]);
                return (
                  <div key={item.id} className={`flex min-w-0 ${isUser ? "justify-end" : "justify-start"}`}>
                    <div
                      className={`min-w-0 max-w-[85%] rounded-[14px] px-4 py-3 sm:max-w-[78%] ${
                        isUser
                          ? "bg-[#4F46E5] text-white shadow-sm"
                          : "border border-white/90 bg-white/85 text-[#0F172A] shadow-2xs"
                      }`}
                    >
                      {isUser ? (
                        <p className="text-[14.5px] leading-relaxed break-words whitespace-pre-wrap">{item.content}</p>
                      ) : (
                        <PortalMarkdown content={item.content} />
                      )}

                      {isUser && item.deliveryState === "sending" ? (
                        <p className="mt-1.5 flex items-center gap-1.5 text-[11px] text-indigo-100">
                          <Loader2 className="h-3 w-3 animate-spin" />
                          <span>Sending…</span>
                        </p>
                      ) : null}

                      {isUser && item.deliveryState === "failed" ? (
                        <div className="mt-2 flex items-center gap-2 border-t border-white/20 pt-2 text-[11.5px]">
                          <span className="text-rose-200">Failed to send</span>
                          <button
                            type="button"
                            onClick={() => void submitPrompt(item.content, item.id, item.idempotencyKey)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-white/20 px-2 py-0.5 font-semibold text-white hover:bg-white/30"
                          >
                            <RefreshCw className="h-3 w-3" />
                            <span>Retry</span>
                          </button>
                        </div>
                      ) : null}

                      {!isUser ? (
                        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0]/70 pt-2">
                          <div className="flex flex-wrap items-center gap-2">
                            {item.citations?.length ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedCitations((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
                                }
                                className="inline-flex cursor-pointer items-center gap-1 text-[11.5px] font-semibold text-[#4F46E5] hover:underline"
                              >
                                <FileSearch className="h-3.5 w-3.5" />
                                <span>
                                  {item.citations.length} source reference{item.citations.length === 1 ? "" : "s"}
                                </span>
                                <ChevronDown
                                  className={`h-3.5 w-3.5 transition-transform ${citationsOpen ? "rotate-180" : ""}`}
                                />
                              </button>
                            ) : (
                              <span className="text-[11px] text-[#64748B]">Authorized project context</span>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => void handleCopy(item.id, item.content)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-0.5 text-[11.5px] font-medium text-[#64748B] hover:bg-slate-100 hover:text-[#0F172A]"
                          >
                            {copiedId === item.id ? (
                              <>
                                <Check className="h-3 w-3 text-[#059669]" />
                                <span className="text-[#059669]">Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                        </div>
                      ) : null}

                      {!isUser && citationsOpen && item.citations?.length ? (
                        <div className="mt-2 space-y-1.5 rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 text-[12px] text-[#334155]">
                          {item.citations.map((c, index) => (
                            <p key={`${item.id}-cite-${index}`} className="break-words">
                              • &ldquo;{c.quotation ?? "Authorized project reference"}&rdquo;
                            </p>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  </div>
                );
              })
            )}

            {sending ? (
              <div className="flex justify-start">
                <div className="inline-flex items-center gap-2 rounded-[14px] border border-white/90 bg-white/85 px-4 py-2.5 text-[13px] text-[#64748B] shadow-2xs">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#4F46E5]" />
                  <span>Analyzing project evidence…</span>
                </div>
              </div>
            ) : null}
          </div>

          {hasNewMessages ? (
            <div className="pointer-events-none absolute inset-x-0 bottom-24 z-20 flex justify-center">
              <button
                type="button"
                onClick={jumpToLatest}
                className="pointer-events-auto inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#BFDBFE] bg-white/95 px-3 py-1.5 text-[12px] font-semibold text-[#2563EB] shadow-md backdrop-blur-md hover:bg-[#DBEAFE]/60"
              >
                <ArrowDown className="h-3.5 w-3.5" />
                <span>Jump to latest</span>
              </button>
            </div>
          ) : null}

          {error ? (
            <div
              role="alert"
              className="mx-4 mb-2 flex items-center justify-between gap-2 rounded-[10px] border border-rose-200 bg-rose-50/90 px-3 py-2 text-[12.5px] text-rose-700 sm:mx-5"
            >
              <span>{error}</span>
            </div>
          ) : null}

          {/* Sticky Bottom Composer */}
          <form
            data-tour-target="dev-analyst-input"
            onSubmit={handleSend}
            className="shrink-0 border-t border-white/85 bg-white/65 px-4 py-3 sm:px-5"
          >
            <div className="flex items-end gap-2 rounded-[12px] border border-[#E2E8F0] bg-white/90 p-2 shadow-2xs focus-within:border-[#4F46E5]/50">
              <textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    if (message.trim() && !sending && projectId) {
                      e.currentTarget.form?.requestSubmit();
                    }
                  }
                }}
                placeholder="Ask about requirements, client evidence, or blockers… (Enter to send, Shift+Enter for newline)"
                rows={2}
                maxLength={4000}
                className="min-h-11 flex-1 resize-none bg-transparent px-2 py-1.5 text-[14px] text-[#0F172A] placeholder:text-[#64748B]/75 outline-none"
              />
              <VoiceInputButton
                disabled={sending || !projectId}
                onTranscribed={(text) => setMessage((prev) => (prev.trim() ? `${prev.trim()} ${text}` : text))}
              />
              <button
                type="submit"
                disabled={!message.trim() || sending || !projectId}
                aria-label="Send message"
                className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-[10px] bg-gradient-to-r from-[#2563EB] to-[#4F46E5] text-white shadow-xs transition hover:brightness-105 disabled:opacity-50"
              >
                {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              </button>
            </div>
          </form>
        </section>

        {/* Collapsible Right Project Context Panel */}
        {contextOpen ? (
          <aside
            aria-label="Project context"
            className="hidden min-h-0 w-[290px] shrink-0 flex-col overflow-y-auto rounded-[14px] border border-white/85 bg-white/68 p-4 shadow-[0_8px_24px_-10px_rgba(37,99,235,0.09)] backdrop-blur-xl xl:flex"
          >
            {contextPanelContent}
          </aside>
        ) : null}
      </div>

      {/* Mobile Context Drawer */}
      {mobileContextOpen ? (
        <div className="fixed inset-0 z-50 flex justify-end xl:hidden">
          <div
            aria-hidden="true"
            onClick={() => setMobileContextOpen(false)}
            className="fixed inset-0 bg-[#0F172A]/25 backdrop-blur-xs"
          />
          <div className="relative z-10 flex h-full w-full max-w-[340px] flex-col border-l border-white/85 bg-[#F8FAFC]/95 p-4 shadow-2xl backdrop-blur-xl">
            <div className="mb-3 flex items-center justify-between border-b border-[#E2E8F0] pb-2.5">
              <span className="text-[13px] font-bold text-[#0F172A]">Project Context</span>
              <button
                type="button"
                onClick={() => setMobileContextOpen(false)}
                aria-label="Close context"
                className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#64748B]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">{contextPanelContent}</div>
          </div>
        </div>
      ) : null}
    </DashboardShell>
  );
}
