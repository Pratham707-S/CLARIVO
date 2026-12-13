"use client";

import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  AlertCircle,
  ArrowRight,
  Bell,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  FileText,
  FolderKanban,
  HelpCircle,
  Loader2,
  Menu,
  MessageCircle,
  Mic,
  MicOff,
  Paperclip,
  Pause,
  Play,
  RefreshCw,
  Send,
  Sparkles,
  X,
} from "lucide-react";
import { DashboardBackground } from "@/components/dashboard/DashboardBackground";
import { GradientButton } from "@/components/dashboard/glass-primitives";
import { ClientSidebar } from "@/components/client/ClientSidebar";
import { DemoRoleSwitcher } from "@/components/demo/DemoRoleSwitcher";
import { MarkdownMessage } from "@/components/client/MarkdownMessage";
import { PageGuidance, PageGuidanceTrigger } from "@/components/shared/PageGuidance";
import { useDemoGuidanceContext } from "@/lib/demo/use-demo-guidance";
import { publicIntakeApi } from "@/lib/api/intake-endpoints";
import { clarivoApi, type ProjectSummary } from "@/lib/api/endpoints";
import { projectPortalApi } from "@/lib/api/portal-endpoints";
import { ClarivoApiError } from "@/lib/api/errors";
import {
  clientAuthenticatedApi,
  type ClientRequirement,
  type ClientViewResponse,
  type InterviewSessionView,
  type PublicIntakeResponsePayload,
  type ReportStatusView,
} from "@/lib/api/client-portal";
import {
  createIdempotencyKey,
  loadStoredIntakeSession,
  saveStoredIntakeSession,
  turnsToStoredMessages,
  type StoredIntakeMessage,
  type StoredIntakeSession,
} from "@/lib/client/intake-session-store";
import type { InterviewInterpretation } from "@clarivo/contracts";
import { cn } from "@/lib/utils/cn";
import { selectClientProject } from "@/lib/client/select-client-project";

interface SpeechRecognitionEventLike {
  results: {
    [index: number]: {
      [index: number]: {
        transcript: string;
      };
    };
  };
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

const PIPELINE_STEPS = ["Idea", "Discovery", "Report", "Review", "Agreement"] as const;

const SUGGESTED_PROJECT_IDEAS = [
  {
    label: "Clothing E-Commerce",
    prompt:
      "I want an online store for my clothing business where customers can browse by category, pick sizes and colors, pay securely, and track orders.",
  },
  {
    label: "Clinic Booking Portal",
    prompt:
      "We run a dental clinic and need a web portal where patients can book appointments, choose their dentist, and upload insurance details.",
  },
  {
    label: "B2B Client Portal",
    prompt:
      "I run an agency and need a client portal to manage project requests, milestone approvals, deliverables, and invoices.",
  },
];

const QUICK_SUGGESTIONS = [
  "Can you explain what options I have for this feature?",
  "What hidden requirements or integrations should I plan for?",
  "I want to keep the first version simple and launch quickly.",
];

function deriveProjectName(text: string): string {
  const cleaned = text
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^(hi|hello|hey)[,!.\s]+/i, "")
    .replace(
      /^(i\s+want\s+to\s+(build|create|make)|i\s+want|we\s+need\s+to\s+(build|create)|we\s+need|build|create)\s+(?:(an|a|the)\s+)?/i,
      "",
    );
  if (!cleaned) return "New Client Project";
  const words = cleaned
    .split(" ")
    .slice(0, 5)
    .join(" ")
    .replace(/[.,!?;:]+$/, "");
  const titled = words.charAt(0).toUpperCase() + words.slice(1);
  return titled.length > 48 ? `${titled.slice(0, 45).trimEnd()}...` : titled;
}

function priorityLabel(priority: string): string {
  return priority === "HIGH" ? "Important" : priority === "LOW" ? "Optional" : "Helpful to decide";
}

export default function ClientInterviewPage() {
  const router = useRouter();
  const prefersReducedMotion = useReducedMotion();
  const [guidanceOpen, setGuidanceOpen] = useState(false);
  const demoCtx = useDemoGuidanceContext();
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const messagesScrollRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const [initializing, setInitializing] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);
  const [authenticatedProject, setAuthenticatedProject] = useState<ProjectSummary | null>(null);
  const [stored, setStored] = useState<StoredIntakeSession | null>(null);
  const [session, setSession] = useState<InterviewSessionView | null>(null);
  const [requirements, setRequirements] = useState<ClientRequirement[]>([]);
  const [report, setReport] = useState<ReportStatusView | null>(null);
  const [lastInterpretation, setLastInterpretation] = useState<InterviewInterpretation | null>(null);
  const [messages, setMessages] = useState<StoredIntakeMessage[]>([]);
  const [latestStreamedId, setLatestStreamedId] = useState<string | null>(null);

  const [draft, setDraft] = useState("");
  const [attachments, setAttachments] = useState<Array<{ name: string; contentSnippet?: string }>>([]);
  const [listening, setListening] = useState(false);
  const [sending, setSending] = useState(false);
  const sendingRef = useRef(false);
  const [completing, setCompleting] = useState(false);
  const [locallyPaused, setLocallyPaused] = useState(false);
  const [telegramOpening, setTelegramOpening] = useState(false);
  const [telegramLinkUrl, setTelegramLinkUrl] = useState<string | null>(null);
  const [quickOpen, setQuickOpen] = useState(false);
  const [showJumpToLatest, setShowJumpToLatest] = useState(false);
  const [messageStatusMap, setMessageStatusMap] = useState<Record<string, "sending" | "delivered" | "failed">>({});
  const [error, setError] = useState<{
    code?: string;
    message: string;
    retryable?: boolean;
    blocked?: boolean;
    needsAuth?: boolean;
  } | null>(null);
  const [lastFailedSubmission, setLastFailedSubmission] = useState<{
    content: string;
    idempotencyKey: string;
    optimisticId: string;
  } | null>(null);

  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  async function handleContinueOnTelegram() {
    setTelegramOpening(true);
    setError(null);
    try {
      const projectId = authenticatedProject?.id ?? session?.projectId ?? stored?.projectId;
      if (isAuthenticated && projectId) {
        const [link, status] = await Promise.all([
          clarivoApi.projects.createClientTelegramLink(projectId, createIdempotencyKey("tg-link")),
          clarivoApi.projects.status(),
        ]);
        const username = status.bot?.username ?? "GetClarivoBot";
        const url = `https://t.me/${encodeURIComponent(username)}?start=${encodeURIComponent(link.telegram.token)}`;
        setTelegramLinkUrl(url);
        window.open(url, "_blank", "noopener,noreferrer");
        return;
      }

      if (stored?.mode === "public" && stored.sessionToken) {
        const res = await publicIntakeApi.telegramLinkFromSession(stored.sessionId, stored.sessionToken);
        setTelegramLinkUrl(res.telegram.deepLink);
        window.open(res.telegram.deepLink, "_blank", "noopener,noreferrer");
        return;
      }
    } catch (cause) {
      setError({
        message:
          cause instanceof ClarivoApiError
            ? cause.message
            : "Telegram is temporarily unavailable. You can continue right here on the website.",
      });
    } finally {
      setTelegramOpening(false);
    }
  }

  const persistState = useCallback(
    (next: {
      base: StoredIntakeSession;
      session: InterviewSessionView;
      requirements: ClientRequirement[];
      report: ReportStatusView | null;
      lastInterpretation: InterviewInterpretation | null;
      messages: StoredIntakeMessage[];
    }) => {
      const updated: StoredIntakeSession = {
        ...next.base,
        session: next.session,
        requirements: next.requirements,
        report: next.report,
        lastInterpretation: next.lastInterpretation,
        messages: next.messages,
        updatedAt: new Date().toISOString(),
      };
      setStored(updated);
      saveStoredIntakeSession(updated);
    },
    [],
  );

  const bootstrap = useCallback(async () => {
    setInitializing(true);
    setError(null);

    let authed = false;
    try {
      await clarivoApi.auth.me();
      authed = true;
      setIsAuthenticated(true);
    } catch {
      setIsAuthenticated(false);
    }

    const requestedProjectId =
      typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("projectId") : null;

    const existing = loadStoredIntakeSession();
    const hasMatchingPublicSession =
      existing?.mode === "public" &&
      Boolean(existing.sessionToken) &&
      (!requestedProjectId || existing.projectId === requestedProjectId);

    if (authed && !hasMatchingPublicSession) {
      try {
        const projectsRes = await clarivoApi.projects.list(undefined, "client");
        const clientProject = selectClientProject(projectsRes.projects, requestedProjectId);
        if (clientProject) {
          setAuthenticatedProject(clientProject);
          const activeRes = await clientAuthenticatedApi.activeInterview(clientProject.id);
          if (!activeRes.session) {
            setStored(null);
            setSession(null);
            setRequirements([]);
            setReport(null);
            setLastInterpretation(null);
            setMessages([]);
            setInitializing(false);
            return;
          }

          const activeSession = activeRes.session;
          let loadedReqs: ClientRequirement[] = [];
          try {
            const viewRes = (await projectPortalApi.clientView(clientProject.id)) as ClientViewResponse;
            loadedReqs = viewRes.requirements ?? [];
          } catch {
            // ignore
          }

          const history = await clientAuthenticatedApi.interviewHistory(clientProject.id, activeSession.id);
          const loadedMessages = turnsToStoredMessages(history.turns);

          const authSession: StoredIntakeSession = {
            mode: "authenticated",
            projectId: clientProject.id,
            projectName: clientProject.name,
            sessionId: activeSession.id,
            session: activeSession,
            requirements: loadedReqs,
            report: null,
            lastInterpretation: null,
            messages: loadedMessages,
            updatedAt: new Date().toISOString(),
          };
          setStored(authSession);
          setSession(activeSession);
          if (activeSession.status === "PAUSED") setLocallyPaused(true);
          setRequirements(loadedReqs);
          setMessages(loadedMessages);
          saveStoredIntakeSession(authSession);
          setInitializing(false);
          return;
        }
      } catch {
        // Fall through to stored session if client project lookup fails
      }
    }

    if (existing && (!requestedProjectId || existing.projectId === requestedProjectId)) {
      setStored(existing);
      setSession(existing.session);
      setRequirements(existing.requirements);
      setReport(existing.report);
      setLastInterpretation(existing.lastInterpretation);
      setMessages(existing.messages);

      if (existing.mode === "public" && existing.sessionToken) {
        try {
          const [fresh, viewRes] = await Promise.all([
            publicIntakeApi.session(existing.sessionId, existing.sessionToken),
            publicIntakeApi.clientView(existing.sessionId, existing.sessionToken).catch(() => null),
          ]);
          const hydratedMessages =
            fresh.turns && fresh.turns.length > 0 ? turnsToStoredMessages(fresh.turns) : existing.messages;
          const hydratedProjectName = viewRes?.project?.name ?? fresh.projectName ?? existing.projectName;
          const hydratedRequirements = viewRes?.requirements ?? existing.requirements;
          const updatedPublic: StoredIntakeSession = {
            ...existing,
            projectName: hydratedProjectName,
            session: fresh.session,
            requirements: hydratedRequirements,
            messages: hydratedMessages,
            updatedAt: new Date().toISOString(),
          };
          setStored(updatedPublic);
          setSession(fresh.session);
          setRequirements(hydratedRequirements);
          setMessages(hydratedMessages);
          if (fresh.session.status === "PAUSED") setLocallyPaused(true);
          saveStoredIntakeSession(updatedPublic);
        } catch (err) {
          if (err instanceof ClarivoApiError && (err.status === 401 || err.status === 403)) {
            setError({
              code: err.code,
              message:
                "Your intake session has expired or is no longer valid. Please request a new authorized intake link.",
              blocked: true,
            });
          }
        }
      }
      setInitializing(false);
      return;
    }

    setInitializing(false);
  }, []);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  useEffect(() => {
    const container = messagesScrollRef.current;
    if (!container) {
      messagesEndRef.current?.scrollIntoView({ behavior: prefersReducedMotion ? "auto" : "smooth" });
      return;
    }
    const distanceFromBottom = container.scrollHeight - container.scrollTop - container.clientHeight;
    if (distanceFromBottom < 140 || sending) {
      messagesEndRef.current?.scrollIntoView({ behavior: prefersReducedMotion ? "auto" : "smooth" });
    }
  }, [messages.length, sending, prefersReducedMotion]);

  useEffect(() => {
    const el = composerRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(Math.max(el.scrollHeight, 52), 180)}px`;
  }, [draft]);

  async function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const next: Array<{ name: string; contentSnippet?: string }> = [];
    for (const file of Array.from(files)) {
      if (file.type.startsWith("text/") || /\.(txt|md|json|csv)$/i.test(file.name)) {
        try {
          const text = await file.text();
          next.push({ name: file.name, contentSnippet: text.slice(0, 1200) });
        } catch {
          next.push({ name: file.name });
        }
      } else {
        next.push({ name: file.name });
      }
    }
    setAttachments((prev) => [...prev, ...next]);
    e.target.value = "";
  }

  function handleVoiceToggle() {
    setError(null);
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechRec = win.SpeechRecognition ?? win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setError({ message: "Voice input is not supported in this browser. Please type your message instead." });
      return;
    }

    const rec = new SpeechRec();
    rec.lang = "en-US";
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript ?? "";
      if (transcript) {
        setDraft((prev) => (prev.trim() ? `${prev.trim()} ${transcript}` : transcript));
      }
    };
    rec.onerror = () => {
      setListening(false);
      setError({ message: "Could not capture voice input. Please check microphone permissions." });
    };
    rec.onend = () => {
      setListening(false);
    };

    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  }

  const startNewAuthenticatedConversation = useCallback(
    async (combinedContent: string) => {
      if (isAuthenticated === false) {
        setError({
          message: "Please sign in to start a new AI discovery conversation, or open an authorized intake link.",
          needsAuth: true,
        });
        return;
      }

      setSending(true);
      setError(null);
      try {
        const project = authenticatedProject;
        const projectName = project?.name ?? deriveProjectName(combinedContent);
        const targetProject =
          project ??
          (await clarivoApi.projects.createClient(projectName, createIdempotencyKey("proj"), combinedContent, "AUTO"))
            .project;
        const { session: createdSession } = await clientAuthenticatedApi.createInterview(
          targetProject.id,
          createIdempotencyKey("int"),
        );
        const responsePayload = await clientAuthenticatedApi.submitInterviewResponse(
          targetProject.id,
          createdSession.id,
          { content: combinedContent, expectedStateVersion: createdSession.stateVersion },
          createIdempotencyKey("msg-init"),
        );

        const now = new Date().toISOString();
        const interpretation = responsePayload.response?.interpretation ?? null;
        const assistantReply =
          interpretation?.assistantMessage ||
          responsePayload.session.currentQuestion?.question ||
          "Great! Let's explore your project requirements together.";

        const aiId = `ai-${responsePayload.response?.id ?? Date.now()}`;
        const initialMessages: StoredIntakeMessage[] = [
          {
            id: `client-init-${Date.now()}`,
            role: "CLIENT",
            content: combinedContent,
            createdAt: now,
          },
          {
            id: aiId,
            role: "ASSISTANT",
            content: assistantReply,
            createdAt: now,
            intent: interpretation?.intent,
            questionPrompt: responsePayload.session.currentQuestion?.question ?? null,
            questionPriority: responsePayload.session.currentQuestion?.priority ?? null,
          },
        ];

        const nextStored: StoredIntakeSession = {
          mode: "authenticated",
          sessionId: responsePayload.session.id,
          projectId: targetProject.id,
          projectName: targetProject.name,
          session: responsePayload.session,
          requirements: responsePayload.requirements ?? [],
          report: responsePayload.report ?? null,
          lastInterpretation: interpretation,
          messages: initialMessages,
          updatedAt: now,
        };

        setLatestStreamedId(aiId);
        setStored(nextStored);
        setSession(responsePayload.session);
        setRequirements(responsePayload.requirements ?? []);
        setReport(responsePayload.report ?? null);
        setLastInterpretation(interpretation);
        setMessages(initialMessages);
        saveStoredIntakeSession(nextStored);
        setDraft("");
        setAttachments([]);
      } catch (err) {
        setError({
          message: err instanceof ClarivoApiError ? err.message : "Unable to start your AI discovery conversation.",
          retryable: true,
        });
      } finally {
        setSending(false);
      }
    },
    [authenticatedProject, isAuthenticated],
  );

  const sendMessage = useCallback(
    async (text: string, retryIdempotencyKey?: string) => {
      const trimmed = text.trim();
      const attachmentText = attachments
        .map((a) =>
          a.contentSnippet ? `\n\n[Attached: ${a.name}]\n${a.contentSnippet}` : `\n\n[Attached file: ${a.name}]`,
        )
        .join("");
      const combinedContent = `${trimmed}${attachmentText}`.trim();

      if (!combinedContent || sending || sendingRef.current || locallyPaused) return;

      // Empty state: start new conversation
      if (!stored || !session) {
        await startNewAuthenticatedConversation(combinedContent);
        return;
      }

      if (session.status !== "ACTIVE" && session.status !== "NEEDS_HUMAN_REVIEW") {
        setError({
          code: "INTERVIEW_NOT_ACTIVE",
          message: "This interview is paused or complete. Resume it before sending another message.",
        });
        return;
      }

      sendingRef.current = true;
      setSending(true);
      setQuickOpen(false);
      setError(null);

      const matchedFailed =
        lastFailedSubmission &&
        (retryIdempotencyKey === lastFailedSubmission.idempotencyKey ||
          combinedContent === lastFailedSubmission.content)
          ? lastFailedSubmission
          : null;
      const existingOptimistic = matchedFailed ? messages.some((m) => m.id === matchedFailed.optimisticId) : false;
      const optimisticId =
        existingOptimistic && matchedFailed ? matchedFailed.optimisticId : `client-opt-${Date.now()}`;
      const idempotencyKey = retryIdempotencyKey ?? matchedFailed?.idempotencyKey ?? createIdempotencyKey("msg");
      const now = new Date().toISOString();

      setLastFailedSubmission(null);
      setDraft("");
      setAttachments([]);
      setMessageStatusMap((prev) => ({ ...prev, [optimisticId]: "sending" }));

      const nextMessages = existingOptimistic
        ? messages
        : [
            ...messages,
            {
              id: optimisticId,
              role: "CLIENT" as const,
              content: combinedContent,
              createdAt: now,
            },
          ];
      if (!existingOptimistic) {
        setMessages(nextMessages);
      }

      try {
        let payload: PublicIntakeResponsePayload & { analysisStatus?: "SUCCEEDED" | "FAILED" | "IN_PROGRESS" };
        if (stored.mode === "public" && stored.sessionToken) {
          payload = (await publicIntakeApi.message(
            stored.sessionId,
            stored.sessionToken,
            { content: combinedContent, expectedStateVersion: session.stateVersion },
            idempotencyKey,
          )) as PublicIntakeResponsePayload & { analysisStatus?: "SUCCEEDED" | "FAILED" | "IN_PROGRESS" };
        } else {
          payload = (await clientAuthenticatedApi.submitInterviewResponse(
            stored.projectId,
            stored.sessionId,
            { content: combinedContent, expectedStateVersion: session.stateVersion },
            idempotencyKey,
          )) as PublicIntakeResponsePayload & { analysisStatus?: "SUCCEEDED" | "FAILED" | "IN_PROGRESS" };
        }

        setMessageStatusMap((prev) => ({ ...prev, [optimisticId]: "delivered" }));

        const interpretation = payload.response?.interpretation ?? null;
        const assistantContent =
          interpretation?.assistantMessage ||
          payload.session.currentQuestion?.question ||
          "Thanks, I've updated your project discovery.";

        const aiId = `ai-${payload.response?.id ?? Date.now()}`;
        const aiMsg: StoredIntakeMessage = {
          id: aiId,
          role: "ASSISTANT",
          content: assistantContent,
          createdAt: new Date().toISOString(),
          intent: interpretation?.intent,
          questionPrompt: payload.session.currentQuestion?.question ?? null,
          questionPriority: payload.session.currentQuestion?.priority ?? null,
        };

        const finalMessages = [...nextMessages, aiMsg];
        setLatestStreamedId(aiId);
        setSession(payload.session);
        setRequirements(payload.requirements ?? requirements);
        setReport(payload.report ?? report);
        setLastInterpretation(interpretation);
        setMessages(finalMessages);
        setLastFailedSubmission(null);

        persistState({
          base: stored,
          session: payload.session,
          requirements: payload.requirements ?? requirements,
          report: payload.report ?? report,
          lastInterpretation: interpretation,
          messages: finalMessages,
        });
      } catch (err) {
        setMessageStatusMap((prev) => ({ ...prev, [optimisticId]: "failed" }));
        setDraft(trimmed);
        setLastFailedSubmission({ content: combinedContent, idempotencyKey, optimisticId });

        const tryReconcileFromServer = async (): Promise<boolean> => {
          try {
            let refreshedSession: InterviewSessionView;
            let serverTurns: Parameters<typeof turnsToStoredMessages>[0] = [];
            if (stored.mode === "public" && stored.sessionToken) {
              const reloaded = await publicIntakeApi.session(stored.sessionId, stored.sessionToken);
              refreshedSession = reloaded.session;
              serverTurns = reloaded.turns ?? [];
            } else {
              const [reloaded, history] = await Promise.all([
                clientAuthenticatedApi.interview(stored.projectId, stored.sessionId),
                clientAuthenticatedApi.interviewHistory(stored.projectId, stored.sessionId),
              ]);
              refreshedSession = reloaded.session;
              serverTurns = history.turns ?? [];
            }
            setSession(refreshedSession);
            const persistedClientTurn = serverTurns.some(
              (turn) => turn.role === "CLIENT" && turn.content.trim() === combinedContent,
            );
            if (persistedClientTurn) {
              const reconciledMessages = turnsToStoredMessages(serverTurns);
              setMessages(reconciledMessages);
              setDraft("");
              setLastFailedSubmission(null);
              persistState({
                base: stored,
                session: refreshedSession,
                requirements,
                report,
                lastInterpretation,
                messages: reconciledMessages,
              });
              return true;
            }
          } catch {
            // Fall through to standard retryable error handling.
          }
          return false;
        };

        if (err instanceof ClarivoApiError) {
          if (
            err.code === "INTERVIEW_STATE_CONFLICT" ||
            err.code === "INTERVIEW_RESPONSE_IN_PROGRESS" ||
            err.code === "REQUEST_TIMEOUT"
          ) {
            const reconciled = await tryReconcileFromServer();
            if (reconciled) {
              setError(null);
              return;
            }
          }
          if (err.code === "INTERVIEW_STATE_CONFLICT") {
            setError({
              code: err.code,
              message: "The session state was updated. We refreshed your session — click Retry to send.",
              retryable: true,
            });
          } else if (err.code === "INTERVIEW_RESPONSE_IN_PROGRESS") {
            setError({
              code: err.code,
              message: "Your previous message is still being processed. Wait a moment, then click Retry.",
              retryable: true,
            });
          } else if (err.status === 401 || err.status === 403) {
            setError({
              code: err.code,
              message: "Your intake session is invalid or expired. Please request a new authorized link.",
              blocked: true,
            });
          } else if (
            err.code === "REQUEST_TIMEOUT" ||
            err.status === 502 ||
            err.status === 503 ||
            err.code === "INVALID_AI_OUTPUT" ||
            err.code.startsWith("AI_")
          ) {
            setError({
              code: err.code,
              message: "We couldn't finish processing that message right now. Your draft is preserved — click Retry.",
              retryable: true,
            });
          } else {
            setError({ code: err.code, message: err.message, retryable: true });
          }
        } else {
          setError({
            message: "Network error while sending your message. Please try again.",
            retryable: true,
          });
        }
      } finally {
        sendingRef.current = false;
        setSending(false);
      }
    },
    [
      attachments,
      stored,
      session,
      sending,
      locallyPaused,
      messages,
      requirements,
      report,
      persistState,
      startNewAuthenticatedConversation,
    ],
  );

  function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    void sendMessage(draft);
  }

  async function handleSkipQuestion() {
    if (!stored || !session || sending || locallyPaused) return;
    if (stored.mode === "authenticated") {
      setSending(true);
      setError(null);
      try {
        const updatedSession = await clientAuthenticatedApi.skipQuestion(stored.projectId, stored.sessionId, {
          reason: "Client selected Not Sure / Skip",
          expectedStateVersion: session.stateVersion,
        });
        setSession(updatedSession);
        const sysMsg: StoredIntakeMessage = {
          id: `skip-${Date.now()}`,
          role: "ASSISTANT",
          content: updatedSession.currentQuestion
            ? `No problem, we can revisit that later. Next question: ${updatedSession.currentQuestion.question}`
            : "No problem, we left that decision open so it does not look confirmed. You can return to it from Your Next Steps.",
          createdAt: new Date().toISOString(),
          questionPrompt: updatedSession.currentQuestion?.question ?? null,
          questionPriority: updatedSession.currentQuestion?.priority ?? null,
        };
        const nextMessages = [...messages, sysMsg];
        setMessages(nextMessages);
        persistState({
          base: stored,
          session: updatedSession,
          requirements,
          report,
          lastInterpretation,
          messages: nextMessages,
        });
      } catch (err) {
        setError({
          message: err instanceof ClarivoApiError ? err.message : "Could not skip question right now.",
        });
      } finally {
        setSending(false);
      }
      return;
    }

    if (stored.mode === "public" && stored.sessionToken) {
      setSending(true);
      setError(null);
      try {
        const updatedSession = (await publicIntakeApi.skipQuestion(stored.sessionId, stored.sessionToken, {
          reason: "Client selected I will decide later",
          expectedStateVersion: session.stateVersion,
        })) as InterviewSessionView;
        setSession(updatedSession);
        const sysMsg: StoredIntakeMessage = {
          id: `skip-${Date.now()}`,
          role: "ASSISTANT",
          content: updatedSession.currentQuestion
            ? `No problem, we can revisit that later. Next question: ${updatedSession.currentQuestion.question}`
            : "No problem, we left that decision open so it does not look confirmed. You can return to it from Your Next Steps.",
          createdAt: new Date().toISOString(),
          questionPrompt: updatedSession.currentQuestion?.question ?? null,
          questionPriority: updatedSession.currentQuestion?.priority ?? null,
        };
        const nextMessages = [...messages, sysMsg];
        setMessages(nextMessages);
        persistState({
          base: stored,
          session: updatedSession,
          requirements,
          report,
          lastInterpretation,
          messages: nextMessages,
        });
      } catch (err) {
        setError({ message: err instanceof ClarivoApiError ? err.message : "Could not skip question right now." });
      } finally {
        setSending(false);
      }
      return;
    }

    await sendMessage("I'm not sure about this yet — let's skip it for now or revisit it later.");
  }

  async function handleFinishDiscovery() {
    if (!stored || !session || completing) return;
    setCompleting(true);
    setError(null);

    try {
      let result: { session: InterviewSessionView; report: ReportStatusView };
      if (stored.mode === "public" && stored.sessionToken) {
        result = (await publicIntakeApi.complete(stored.sessionId, stored.sessionToken, {
          expectedStateVersion: session.stateVersion,
        })) as { session: InterviewSessionView; report: ReportStatusView };
      } else {
        result = await clientAuthenticatedApi.completeInterview(
          stored.projectId,
          stored.sessionId,
          session.stateVersion,
        );
      }

      setSession(result.session);
      setReport(result.report);
      persistState({
        base: stored,
        session: result.session,
        requirements,
        report: result.report,
        lastInterpretation,
        messages,
      });

      router.push("/client/summary");
    } catch (err) {
      if (err instanceof ClarivoApiError) {
        setError({ code: err.code, message: err.message });
      } else {
        setError({ message: "Unable to complete discovery right now. Please try again." });
      }
    } finally {
      setCompleting(false);
    }
  }

  const hasActiveConversation = Boolean(stored && session && messages.length > 0);
  const isCompleted = session?.status === "COMPLETED";
  const isHumanReview = session?.status === "NEEDS_HUMAN_REVIEW";
  const isInputDisabled = sending || completing || locallyPaused || Boolean(isCompleted) || Boolean(error?.blocked);
  const activeStepIndex = !hasActiveConversation
    ? 0
    : report?.status === "SUCCEEDED"
      ? 3
      : isCompleted || report?.status === "PENDING" || report?.status === "RUNNING"
        ? 2
        : 1;

  return (
    <div className="relative flex h-dvh overflow-hidden text-[#0f172a]">
      <DashboardBackground />

      {/* Existing CLARIVO Sidebar — preserved unchanged */}
      <div className="hidden h-full shrink-0 lg:block">
        <ClientSidebar
          compact
          projectName={stored?.projectName ?? "New Project"}
          interviewStatus={locallyPaused ? "PAUSED" : (session?.status ?? null)}
          selectedProjectId={authenticatedProject?.id ?? session?.projectId ?? stored?.projectId ?? null}
        />
      </div>

      {/* Mobile Left Drawer */}
      {mobileNavOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-slate-900/30 backdrop-blur-xs" onClick={() => setMobileNavOpen(false)} />
          <div className="relative z-10 h-full">
            <ClientSidebar
              compact
              projectName={stored?.projectName ?? "New Project"}
              interviewStatus={locallyPaused ? "PAUSED" : (session?.status ?? null)}
              selectedProjectId={authenticatedProject?.id ?? session?.projectId ?? stored?.projectId ?? null}
              onNavigate={() => setMobileNavOpen(false)}
            />
            <button
              type="button"
              aria-label="Close navigation"
              onClick={() => setMobileNavOpen(false)}
              className="absolute top-4 right-3 rounded-lg bg-white/90 p-1.5 text-slate-600 shadow"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      ) : null}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Top Header */}
        <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 px-4 py-2.5 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              aria-label="Open navigation"
              onClick={() => setMobileNavOpen(true)}
              className="rounded-[10px] border border-white/85 bg-white/80 p-2 text-slate-700 lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-[11px] border border-white/90 bg-white/85 text-[#5b3fd6] shadow-xs sm:flex">
                <FolderKanban className="h-4.5 w-4.5" />
              </div>
              <div className="min-w-0">
                <h1
                  data-tour-target="client-interview-question"
                  className="max-w-[160px] truncate text-[14.5px] font-bold text-[#0f172a] sm:max-w-[240px]"
                >
                  {stored?.projectName ?? "AI Discovery"}
                </h1>
                <p className="hidden text-[11.5px] font-medium text-[#64748b] sm:block">AI Project Discovery</p>
              </div>
            </div>
          </div>

          {/* 5-Stage Progress Stepper */}
          <nav
            data-tour-target="client-interview-heading"
            aria-label="Discovery progress"
            className="hidden items-start xl:flex"
          >
            {PIPELINE_STEPS.map((label, idx) => {
              const done = idx < activeStepIndex;
              const current = idx === activeStepIndex;
              return (
                <div key={label} className="flex items-start">
                  <div className="flex flex-col items-center">
                    <span
                      className={cn(
                        "flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold transition",
                        done
                          ? "bg-[#7047EB] text-white shadow-xs"
                          : current
                            ? "bg-gradient-to-r from-[#2563EB] to-[#7047EB] text-white ring-4 ring-[#7047EB]/20"
                            : "border border-slate-300 bg-white/90 text-slate-400",
                      )}
                    >
                      {done ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : current ? (
                        <ChevronRight className="h-3.5 w-3.5" />
                      ) : null}
                    </span>
                    <span
                      className={cn(
                        "mt-1 text-[11px]",
                        current ? "font-bold text-[#0f172a]" : done ? "font-semibold text-[#5b3fd6]" : "text-[#64748b]",
                      )}
                    >
                      {label}
                    </span>
                  </div>
                  {idx < PIPELINE_STEPS.length - 1 ? (
                    <div
                      className={cn(
                        "mx-1.5 mt-3 h-[2px] w-9 rounded-full",
                        done ? "bg-[#7047EB]/60" : "bg-slate-300/75",
                      )}
                    />
                  ) : null}
                </div>
              );
            })}
          </nav>

          {/* Right Controls */}
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            {!isCompleted &&
            ((isAuthenticated && (authenticatedProject?.id || session?.projectId || stored?.projectId)) ||
              (stored?.mode === "public" && Boolean(stored.sessionToken))) ? (
              <button
                type="button"
                disabled={telegramOpening}
                onClick={() => void handleContinueOnTelegram()}
                aria-label="Continue on Telegram"
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#bfdbfe] bg-[#eff6ff] px-2.5 py-1.5 text-[12px] font-semibold text-[#1d4ed8] shadow-xs transition hover:bg-[#dbeafe] disabled:opacity-60 sm:px-3"
              >
                {telegramOpening ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <MessageCircle className="h-3.5 w-3.5" />
                )}
                <span className="hidden md:inline">Continue on Telegram</span>
                <span className="sm:hidden">Telegram</span>
              </button>
            ) : null}
            {hasActiveConversation && !isCompleted ? (
              <>
                <button
                  type="button"
                  onClick={() => setLocallyPaused((p) => !p)}
                  className="hidden cursor-pointer items-center gap-1.5 rounded-full border border-white/90 bg-white/85 px-3 py-1.5 text-[12px] font-semibold text-[#334155] shadow-xs transition hover:bg-white sm:inline-flex"
                >
                  {locallyPaused ? (
                    <Play className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Pause className="h-3.5 w-3.5" />
                  )}
                  <span>{locallyPaused ? "Resume" : "Pause"}</span>
                </button>

                <GradientButton
                  size="sm"
                  data-tour-target="client-finish-discovery"
                  className="rounded-full"
                  disabled={completing || sending || session?.status !== "ACTIVE"}
                  onClick={() => void handleFinishDiscovery()}
                >
                  {completing ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  )}
                  <span>Finish Discovery</span>
                </GradientButton>
              </>
            ) : isCompleted ? (
              <Link
                href="/client/summary"
                className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#2563EB] to-[#7047EB] px-3.5 py-1.5 text-[12.5px] font-semibold text-white shadow"
              >
                <span>View Summary</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            ) : null}

            <Link
              href="/client/actions"
              aria-label="Notifications and actions"
              className="hidden h-9 w-9 items-center justify-center rounded-full border border-white/90 bg-white/80 text-[#334155] shadow-xs hover:bg-white sm:flex"
            >
              <Bell className="h-4 w-4" />
            </Link>
            <PageGuidanceTrigger open={guidanceOpen} onToggle={() => setGuidanceOpen((prev) => !prev)} />
          </div>
        </header>

        <div className="px-4 sm:px-6">
          <PageGuidance
            controlledOpen={guidanceOpen}
            onControlledToggle={() => setGuidanceOpen((prev) => !prev)}
            hideTrigger
            pageTitle="AI Discovery"
            purpose="Answer CLARIVO AI's questions about your project. The AI extracts requirements, detects conflicts, and tracks open clarifications."
            actionRequired="Reply to the latest AI question or click Finish Discovery when you have covered the main scope."
            connectionHeading="What reaches your developer"
            connectionDetail="Every message, extracted requirement, and clarification answer synchronizes to your developer's Client Interviews and Requirements pages."
            nextStep={
              isCompleted
                ? "Review your Discovery Summary and extracted requirements, or connect with a developer."
                : "Keep answering questions until key scope, budget, and timeline details are clear, then review Requirements."
            }
            primaryAction={
              isCompleted
                ? { href: "/client/summary", label: "View Discovery Summary" }
                : { href: "/client/requirements", label: "Review Requirements" }
            }
            secondaryAction={
              demoCtx.isDemo && demoCtx.pairedPath
                ? {
                    href: demoCtx.pairedPath.replace("/dashboard?", "/dashboard/interviews?"),
                    label: "Open Paired Client Interviews",
                    externalTab: true,
                  }
                : null
            }
          />
        </div>

        {telegramLinkUrl ? (
          <div className="mx-4 mb-2 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#bfdbfe] bg-[#eff6ff]/95 px-4 py-2.5 text-[12.5px] text-[#1e3a8a] sm:mx-6">
            <div className="flex flex-wrap items-center gap-2">
              <MessageCircle className="h-4 w-4 shrink-0 text-[#2563EB]" />
              <span>
                Telegram link ready (valid for 15 minutes):{" "}
                <a
                  href={telegramLinkUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold underline hover:text-[#1d4ed8]"
                >
                  Open @GetClarivoBot in Telegram
                </a>
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void bootstrap()}
                className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#93c5fd] bg-white px-2.5 py-1 text-[11.5px] font-semibold text-[#1d4ed8] hover:bg-blue-50"
              >
                <RefreshCw className="h-3 w-3" />
                <span>Sync messages</span>
              </button>
              <button
                type="button"
                aria-label="Dismiss Telegram link"
                onClick={() => setTelegramLinkUrl(null)}
                className="cursor-pointer rounded-full p-1 text-[#1d4ed8] hover:bg-blue-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ) : null}

        {/* Workspace Body: Full-Width ChatGPT Conversation */}
        <div className="grid min-h-0 flex-1 grid-cols-1 px-4 pb-4 sm:px-6 sm:pb-5">
          {/* Center ChatGPT-Style Conversation Workspace */}
          <section className="flex min-h-0 flex-col overflow-hidden rounded-[22px] border border-white/90 bg-white/75 shadow-[0_20px_50px_-20px_rgba(37,99,235,0.16)] backdrop-blur-xl">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".txt,.md,.json,.csv,.pdf,.doc,.docx"
              onChange={handleFileChange}
              className="hidden"
            />

            {initializing ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6">
                <Loader2 className="h-7 w-7 animate-spin text-[#7047EB]" />
                <p className="text-[13.5px] font-semibold text-[#475569]">Loading your AI Discovery workspace...</p>
              </div>
            ) : !hasActiveConversation ? (
              /* ChatGPT-Style Empty Conversation State */
              <div className="flex flex-1 flex-col items-center justify-center overflow-y-auto px-4 py-8 sm:px-8">
                <motion.div
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3 }}
                  className="w-full max-w-[720px] text-center"
                >
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[linear-gradient(135deg,#2563EB_0%,#7C3AED_100%)] text-white shadow-[0_12px_28px_-10px_rgba(124,58,237,0.55)]">
                    <Sparkles className="h-6 w-6" />
                  </div>
                  <h2 className="mt-4 text-[26px] font-extrabold tracking-tight text-[#0f172a] sm:text-[32px]">
                    Let&apos;s discover your project
                  </h2>
                  <p className="mx-auto mt-2 max-w-lg text-[14.5px] leading-relaxed text-[#475569]">
                    Tell me about your idea in your own words. I&apos;ll explain each question, keep your answers saved,
                    and show you what still needs a decision.
                  </p>

                  {/* Centered Prompt Composer */}
                  <form onSubmit={handleFormSubmit} className="mt-7 text-left">
                    <div className="rounded-[22px] border border-slate-200/85 bg-white/95 p-3 shadow-[0_18px_42px_-16px_rgba(37,99,235,0.2)]">
                      {attachments.length > 0 ? (
                        <div className="mb-2 flex flex-wrap gap-1.5 px-2">
                          {attachments.map((file, idx) => (
                            <span
                              key={`${file.name}-${idx}`}
                              className="inline-flex items-center gap-1 rounded-full border border-[#ddd6fe] bg-[#f5f3ff] px-2.5 py-0.5 text-[11px] font-semibold text-[#5b3fd6]"
                            >
                              <FileText className="h-3 w-3" />
                              <span>{file.name}</span>
                              <button
                                type="button"
                                onClick={() => setAttachments((prev) => prev.filter((_, i) => i !== idx))}
                                className="cursor-pointer rounded-full p-0.5 hover:bg-white"
                              >
                                <X className="h-2.5 w-2.5" />
                              </button>
                            </span>
                          ))}
                        </div>
                      ) : null}

                      <textarea
                        ref={composerRef}
                        rows={3}
                        disabled={sending}
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && !e.shiftKey) {
                            e.preventDefault();
                            void sendMessage(draft);
                          }
                        }}
                        placeholder="Describe your business or project idea... (Enter to send, Shift+Enter for new line)"
                        className="w-full resize-none bg-transparent px-2.5 py-2 text-[14.5px] leading-relaxed text-[#0f172a] placeholder:text-[#94a3b8] focus:outline-none disabled:opacity-60"
                      />

                      <div className="mt-2 flex items-center justify-between gap-2 pt-1">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={sending}
                            aria-label="Attach file"
                            onClick={() => fileInputRef.current?.click()}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-[12px] font-semibold text-[#334155] transition hover:bg-white"
                          >
                            <Paperclip className="h-3.5 w-3.5" />
                            <span>Attach</span>
                          </button>
                          <button
                            type="button"
                            disabled={sending}
                            aria-label="Voice input"
                            onClick={handleVoiceToggle}
                            className={cn(
                              "inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12px] font-semibold transition",
                              listening
                                ? "border-rose-300 bg-rose-50 text-rose-700"
                                : "border-slate-200 bg-slate-50 text-[#334155] hover:bg-white",
                            )}
                          >
                            {listening ? (
                              <MicOff className="h-3.5 w-3.5 animate-pulse" />
                            ) : (
                              <Mic className="h-3.5 w-3.5" />
                            )}
                            <span>{listening ? "Listening..." : "Voice"}</span>
                          </button>
                        </div>

                        <button
                          type="submit"
                          disabled={sending || (!draft.trim() && attachments.length === 0)}
                          aria-label="Send message"
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[linear-gradient(135deg,#2563EB_0%,#7C3AED_100%)] px-4 py-2 text-[13px] font-semibold text-white shadow-[0_8px_20px_-6px_rgba(124,58,237,0.5)] transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-45"
                        >
                          {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                          <span>{sending ? "Starting..." : "Send"}</span>
                        </button>
                      </div>
                    </div>
                  </form>

                  {error ? (
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-rose-200 bg-rose-50 px-4 py-2.5 text-left text-[12.5px] text-rose-900">
                      <span className="flex items-center gap-2">
                        <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
                        {error.message}
                      </span>
                      {error.needsAuth ? (
                        <div className="flex items-center gap-2">
                          <Link
                            href="/login?next=/client/interview"
                            className="rounded-lg bg-[#7047EB] px-3 py-1 text-[12px] font-semibold text-white"
                          >
                            Sign In
                          </Link>
                          <Link
                            href="/client/intake"
                            className="rounded-lg border border-slate-200 bg-white px-3 py-1 text-[12px] font-semibold text-slate-700"
                          >
                            Use Intake Token
                          </Link>
                        </div>
                      ) : null}
                    </div>
                  ) : null}

                  {/* Suggested Project Ideas */}
                  <div className="mt-6">
                    <p className="text-[11.5px] font-bold tracking-wider text-[#64748b] uppercase">
                      Suggested Project Ideas
                    </p>
                    <div className="mt-2.5 flex flex-wrap justify-center gap-2">
                      {SUGGESTED_PROJECT_IDEAS.map((idea) => (
                        <button
                          key={idea.label}
                          type="button"
                          onClick={() => {
                            setDraft(idea.prompt);
                            composerRef.current?.focus();
                          }}
                          className="cursor-pointer rounded-full border border-white/95 bg-white/85 px-3.5 py-2 text-[12.5px] font-medium text-[#334155] shadow-xs transition hover:border-[#7C3AED]/40 hover:bg-white hover:text-[#5b21b6]"
                        >
                          {idea.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </motion.div>
              </div>
            ) : (
              /* Active ChatGPT-Inspired Conversation Interface */
              <>
                {/* Status Banners */}
                {locallyPaused && !isCompleted ? (
                  <div className="flex items-center justify-between border-b border-amber-200 bg-amber-50/90 px-5 py-2.5 text-[12.5px] text-amber-900">
                    <span>Conversation is paused. Your progress is saved.</span>
                    <button
                      type="button"
                      onClick={() => setLocallyPaused(false)}
                      className="cursor-pointer font-bold text-[#5b3fd6] underline"
                    >
                      Resume Conversation
                    </button>
                  </div>
                ) : null}

                {isHumanReview ? (
                  <div className="flex items-center justify-between border-b border-orange-200 bg-orange-50/90 px-5 py-2.5 text-[12.5px] text-orange-900">
                    <span>
                      CLARIVO flagged an ambiguity or contradiction for developer review. You can review your summary or
                      check Live Discovery.
                    </span>
                    <Link href="/client/summary" className="shrink-0 font-bold text-orange-800 underline">
                      View Summary
                    </Link>
                  </div>
                ) : null}

                {isCompleted ? (
                  <div className="flex items-center justify-between border-b border-emerald-200 bg-emerald-50/90 px-5 py-2.5 text-[12.5px] text-emerald-900">
                    <span className="font-medium">
                      {report?.status === "SUCCEEDED"
                        ? "Discovery completed! Your project report and brief are ready."
                        : report?.status === "FAILED"
                          ? "Discovery completed! Report generation encountered an issue — retry from Dashboard."
                          : "Discovery completed! Your draft project report is processing."}
                    </span>
                    <div className="flex items-center gap-3">
                      <Link href="/client/summary" className="font-bold text-emerald-800 underline">
                        Summary
                      </Link>
                      <Link href="/client/dashboard" className="font-bold text-[#5b3fd6] underline">
                        Dashboard
                      </Link>
                    </div>
                  </div>
                ) : null}

                {/* Spacious Scrollable Conversation Stream */}
                <div
                  ref={messagesScrollRef}
                  onScroll={(e) => {
                    const el = e.currentTarget;
                    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
                    setShowJumpToLatest(!nearBottom);
                  }}
                  className="relative flex-1 overflow-y-auto px-4 py-6 sm:px-6"
                >
                  <div className="mx-auto max-w-[760px] space-y-6">
                    <div className="rounded-2xl border border-white/90 bg-white/75 px-4 py-3 text-[12px] leading-relaxed text-[#475569] shadow-2xs">
                      <span className="font-bold text-[#0f172a]">How AI Discovery works: </span>
                      Answer in plain language — each reply extracts structured requirements for your developer in real
                      time. Messages show <span className="font-semibold text-[#1e293b]">Sending</span>,{" "}
                      <span className="font-semibold text-emerald-700">Delivered</span>, or{" "}
                      <span className="font-semibold text-rose-700">Retry</span> if a slow connection occurs, and{" "}
                      <span className="font-semibold text-[#1e293b]">Finish Discovery</span> prepares your summary &amp;
                      brief.
                    </div>
                    <AnimatePresence initial={false}>
                      {messages.map((msg, msgIndex) => {
                        const isClient = msg.role === "CLIENT";
                        const delivery = messageStatusMap[msg.id];
                        const activeQuestionText =
                          session?.currentQuestion && session.status === "ACTIVE" && !sending && !locallyPaused
                            ? session.currentQuestion.question.trim()
                            : "";
                        const isLastAssistantBubble = !isClient && msgIndex === messages.length - 1;
                        let renderedAssistantContent = msg.content;
                        if (isLastAssistantBubble && activeQuestionText) {
                          const trimmed = renderedAssistantContent.trim();
                          if (trimmed === activeQuestionText) {
                            return null;
                          }
                          if (trimmed.endsWith(activeQuestionText)) {
                            renderedAssistantContent = trimmed
                              .slice(0, trimmed.length - activeQuestionText.length)
                              .trim();
                          }
                        }
                        if (isClient) {
                          return (
                            <motion.div
                              key={msg.id}
                              initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                              animate={{ opacity: 1, y: 0 }}
                              transition={{ duration: 0.2 }}
                              className="flex flex-col items-end"
                            >
                              <div className="max-w-[82%] break-words rounded-[20px] rounded-br-[6px] bg-[linear-gradient(135deg,#4F46E5_0%,#7C3AED_100%)] px-4 py-3 text-[14.5px] leading-relaxed text-white shadow-[0_8px_20px_-8px_rgba(79,70,229,0.45)] sm:max-w-[74%]">
                                <p className="whitespace-pre-wrap break-words">{msg.content}</p>
                              </div>
                              <span className="mt-1 flex items-center gap-2 pr-1 text-[10.5px] text-[#94a3b8]">
                                {delivery === "sending" ? (
                                  <span className="text-[#4F46E5]">Sending...</span>
                                ) : delivery === "failed" ? (
                                  <span className="font-semibold text-rose-600">Failed to send</span>
                                ) : delivery === "delivered" ? (
                                  <span className="text-emerald-600">Delivered</span>
                                ) : null}
                                <span>
                                  {new Date(msg.createdAt).toLocaleTimeString([], {
                                    hour: "2-digit",
                                    minute: "2-digit",
                                  })}
                                </span>
                              </span>
                            </motion.div>
                          );
                        }

                        return (
                          <motion.div
                            key={msg.id}
                            initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.2 }}
                            className="flex items-start gap-3.5"
                          >
                            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#ddd6fe] bg-white text-[#7C3AED] shadow-2xs">
                              <Sparkles className="h-4 w-4" />
                            </div>
                            <div className="min-w-0 flex-1 space-y-1.5">
                              <div className="flex items-center gap-2">
                                <span className="text-[13px] font-bold text-[#0f172a]">CLARIVO AI</span>
                                <span className="rounded-full bg-[#f3efff] px-2 py-0.5 text-[10.5px] font-semibold text-[#5b21b6]">
                                  Your AI Business Analyst
                                </span>
                                <span className="text-[10.5px] text-[#94a3b8]">
                                  {new Date(msg.createdAt).toLocaleTimeString([], {
                                    hour: "2-digit",
                                    minute: "2-digit",
                                  })}
                                </span>
                              </div>
                              <MarkdownMessage
                                content={renderedAssistantContent}
                                stream={msg.id === latestStreamedId}
                              />
                            </div>
                          </motion.div>
                        );
                      })}
                    </AnimatePresence>

                    {/* Interactive AI Question Card */}
                    {session?.currentQuestion && session.status === "ACTIVE" && !sending && !locallyPaused ? (
                      <motion.div
                        initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="ml-11.5 rounded-[16px] border border-[#ddd6fe]/80 bg-white/95 p-4 shadow-[0_10px_24px_-12px_rgba(124,58,237,0.16)]"
                      >
                        <div className="flex items-start gap-3">
                          <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#f3efff] text-[#7C3AED]">
                            <HelpCircle className="h-4 w-4" />
                          </div>
                          <div className="flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-bold tracking-wide text-[#5b21b6] uppercase">
                                One question to make the plan clearer
                              </span>
                              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                                {priorityLabel(session.currentQuestion.priority)}
                              </span>
                            </div>
                            <p className="mt-1 text-[14px] font-semibold text-[#0f172a]">
                              {session.currentQuestion.question}
                            </p>
                            <div className="mt-3 flex flex-wrap gap-2">
                              {(() => {
                                const q = session.currentQuestion.question.trim();
                                const startsBooleanVerb =
                                  /^(do|does|did|would|will|should|can|could|is|are|have|has)\b/i.test(q);
                                const isOpenEndedRequest =
                                  /\b(what|which|who|where|when|how|why)\b/i.test(q) ||
                                  /^(can|could|would|will)\s+you\s+(tell|share|describe|explain|specify|list|clarify|provide|walk|let)\b/i.test(
                                    q,
                                  );
                                const isEitherOr = /\bor\b/i.test(q);
                                return startsBooleanVerb && !isOpenEndedRequest && !isEitherOr;
                              })() ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => void sendMessage("Yes, I need this for my project.")}
                                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[linear-gradient(135deg,#2563EB_0%,#7C3AED_100%)] px-3.5 py-1.5 text-[12px] font-semibold text-white shadow-xs transition hover:brightness-105"
                                  >
                                    <Check className="h-3.5 w-3.5" />
                                    <span>Yes, I need this</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void sendMessage("No, this is not required for my project.")}
                                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-[12px] font-semibold text-[#334155] transition hover:bg-slate-50"
                                  >
                                    <span>Not required</span>
                                  </button>
                                </>
                              ) : null}
                              <button
                                type="button"
                                onClick={() =>
                                  void sendMessage(
                                    "Could you explain more about this and why it matters for my project? What are my options?",
                                  )
                                }
                                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#ddd6fe] bg-[#f5f3ff] px-3.5 py-1.5 text-[12px] font-semibold text-[#5b21b6] transition hover:bg-[#ede9fe]"
                              >
                                <Sparkles className="h-3.5 w-3.5" />
                                <span>Tell me more</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleSkipQuestion()}
                                className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-[12px] font-medium text-[#64748b] transition hover:bg-slate-100"
                              >
                                <span>I&apos;ll decide later</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      </motion.div>
                    ) : null}

                    {/* AI Typing Indicator */}
                    {sending ? (
                      <div className="flex items-center gap-3.5">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#ddd6fe] bg-white text-[#7C3AED]">
                          <Sparkles className="h-4 w-4 animate-pulse" />
                        </div>
                        <div className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-white px-4 py-2 shadow-2xs">
                          <span className="h-2 w-2 animate-bounce rounded-full bg-[#7C3AED] [animation-delay:-0.3s]" />
                          <span className="h-2 w-2 animate-bounce rounded-full bg-[#5b21b6] [animation-delay:-0.15s]" />
                          <span className="h-2 w-2 animate-bounce rounded-full bg-[#2563EB]" />
                        </div>
                      </div>
                    ) : null}

                    <div ref={messagesEndRef} />
                  </div>
                </div>

                {/* Error & Retry Banner */}
                {error ? (
                  <div className="mx-auto mb-2 flex w-full max-w-[760px] items-center justify-between gap-3 rounded-[12px] border border-rose-200 bg-rose-50 px-4 py-2.5 text-[12.5px] text-rose-900">
                    <div className="flex items-center gap-2">
                      <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
                      <span>{error.message}</span>
                    </div>
                    {error.retryable && lastFailedSubmission ? (
                      <button
                        type="button"
                        onClick={() =>
                          void sendMessage(lastFailedSubmission.content, lastFailedSubmission.idempotencyKey)
                        }
                        className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 text-[11.5px] font-semibold text-white hover:bg-rose-700"
                      >
                        <RefreshCw className="h-3 w-3" />
                        <span>Retry</span>
                      </button>
                    ) : null}
                  </div>
                ) : null}

                {/* Floating Jump to Latest button when user scrolls up */}
                {showJumpToLatest ? (
                  <div className="flex justify-center pb-1">
                    <button
                      type="button"
                      onClick={() => {
                        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
                        setShowJumpToLatest(false);
                      }}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#ddd6fe] bg-white/95 px-3.5 py-1 text-[11.5px] font-semibold text-[#4F46E5] shadow-md hover:bg-indigo-50"
                    >
                      <ChevronDown className="h-3.5 w-3.5" />
                      <span>Jump to Latest</span>
                    </button>
                  </div>
                ) : null}

                {/* Sticky Bottom ChatGPT-Style Composer */}
                <form onSubmit={handleFormSubmit} className="relative px-4 pb-4 pt-1 sm:px-6">
                  <div className="mx-auto max-w-[760px]">
                    {quickOpen ? (
                      <div className="mb-2 space-y-1.5 rounded-[14px] border border-slate-200 bg-white p-2.5 shadow-lg">
                        <p className="px-1 text-[11px] font-bold tracking-wide text-[#64748b] uppercase">
                          Quick Suggestions
                        </p>
                        {QUICK_SUGGESTIONS.map((item) => (
                          <button
                            key={item}
                            type="button"
                            onClick={() => void sendMessage(item)}
                            className="block w-full cursor-pointer rounded-lg px-2.5 py-1.5 text-left text-[12.5px] font-medium text-[#1e293b] transition hover:bg-[#f5f3ff] hover:text-[#5b21b6]"
                          >
                            {item}
                          </button>
                        ))}
                      </div>
                    ) : null}

                    <div className="rounded-[20px] border border-slate-200/85 bg-white p-2.5 shadow-[0_8px_24px_-10px_rgba(15,23,42,0.1)]">
                      {attachments.length > 0 ? (
                        <div className="mb-2 flex flex-wrap gap-1.5 px-1">
                          {attachments.map((file, idx) => (
                            <span
                              key={`${file.name}-${idx}`}
                              className="inline-flex items-center gap-1 rounded-full border border-[#ddd6fe] bg-[#f5f3ff] px-2.5 py-0.5 text-[11px] font-semibold text-[#5b3fd6]"
                            >
                              <FileText className="h-3 w-3" />
                              <span>{file.name}</span>
                              <button
                                type="button"
                                onClick={() => setAttachments((prev) => prev.filter((_, i) => i !== idx))}
                                className="cursor-pointer rounded-full p-0.5 hover:bg-white"
                              >
                                <X className="h-2.5 w-2.5" />
                              </button>
                            </span>
                          ))}
                        </div>
                      ) : null}

                      <textarea
                        ref={composerRef}
                        data-tour-target="client-interview-composer"
                        data-tour-corroborated={
                          !sending && messages.some((t) => t.role === "CLIENT") ? "step-10" : undefined
                        }
                        rows={2}
                        disabled={isInputDisabled}
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && !e.shiftKey) {
                            e.preventDefault();
                            void sendMessage(draft);
                          }
                        }}
                        placeholder={
                          isCompleted
                            ? "Discovery is complete. View your summary or open the dashboard."
                            : locallyPaused
                              ? "Conversation paused. Click Resume to continue."
                              : "Message CLARIVO AI..."
                        }
                        className="w-full resize-none bg-transparent px-2.5 py-1 text-[14px] text-[#0f172a] placeholder:text-[#94a3b8] focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
                      />
                      {!sending && messages.filter((t) => t.role === "CLIENT").length >= 2 ? (
                        <span data-tour-corroborated="step-15" className="sr-only" />
                      ) : null}
                      <div className="mt-1 flex items-center justify-between gap-2 pt-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isInputDisabled}
                            aria-label="Attach file"
                            onClick={() => fileInputRef.current?.click()}
                            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-slate-200 bg-white text-[#475569] transition hover:bg-slate-50 disabled:opacity-50"
                          >
                            <Paperclip className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={isInputDisabled}
                            aria-label="Voice input"
                            onClick={handleVoiceToggle}
                            className={cn(
                              "inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border transition disabled:opacity-50",
                              listening
                                ? "border-rose-300 bg-rose-50 text-rose-700"
                                : "border-slate-200 bg-white text-[#475569] hover:bg-slate-50",
                            )}
                          >
                            {listening ? (
                              <MicOff className="h-3.5 w-3.5 animate-pulse" />
                            ) : (
                              <Mic className="h-3.5 w-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            disabled={isInputDisabled}
                            onClick={() => setQuickOpen((o) => !o)}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#ddd6fe] bg-[#f5f3ff] px-3 py-1.5 text-[12px] font-semibold text-[#5b21b6] transition hover:bg-[#ede9fe] disabled:opacity-50"
                          >
                            <Sparkles className="h-3.5 w-3.5" />
                            <span>Quick Suggestions</span>
                            <ChevronDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={isInputDisabled}
                            onClick={() => void handleSkipQuestion()}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[12px] font-medium text-[#475569] transition hover:bg-slate-50 disabled:opacity-50"
                          >
                            <span>Not Sure</span>
                          </button>
                        </div>

                        <button
                          type="submit"
                          data-tour-target="client-interview-send"
                          disabled={isInputDisabled || (!draft.trim() && attachments.length === 0)}
                          aria-label="Send message"
                          className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[linear-gradient(135deg,#2563EB_0%,#7C3AED_100%)] text-white shadow-[0_8px_18px_-6px_rgba(124,58,237,0.55)] transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-45"
                        >
                          <Send className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                </form>
              </>
            )}
          </section>
        </div>
      </div>
      <DemoRoleSwitcher />
    </div>
  );
}
