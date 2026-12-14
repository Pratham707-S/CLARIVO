"use client";

import { Suspense, useEffect, useRef, useState, type ChangeEvent, type FormEvent, type MouseEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from "framer-motion";
import {
  AlertCircle,
  AppWindow,
  ArrowRight,
  ChevronRight,
  FileText,
  Handshake,
  KeyRound,
  Layers,
  Lightbulb,
  Loader2,
  MessageSquare,
  Paperclip,
  Send,
  Sparkles,
  X,
} from "lucide-react";
import { DashboardBackground } from "@/components/dashboard/DashboardBackground";
import { GradientButton } from "@/components/dashboard/glass-primitives";
import { ClarivoLogo } from "@/components/shared/ClarivoLogo";
import { DemoRoleSwitcher } from "@/components/demo/DemoRoleSwitcher";
import { PageGuidance, PageGuidanceTrigger } from "@/components/shared/PageGuidance";
import { VoiceInputButton } from "@/components/shared/VoiceInputButton";
import { useDemoGuidanceContext } from "@/lib/demo/use-demo-guidance";
import { publicIntakeApi } from "@/lib/api/intake-endpoints";
import { clarivoApi, type AuthUser } from "@/lib/api/endpoints";
import { ClarivoApiError } from "@/lib/api/errors";
import { redeemDemoPairFromCurrentUrl } from "@/lib/demo/pair-session";
import {
  clientAuthenticatedApi,
  type PublicIntakeResponsePayload,
  type PublicIntakeStartPayload,
} from "@/lib/api/client-portal";
import {
  createIdempotencyKey,
  loadStoredIntakeSession,
  saveStoredIntakeSession,
  type StoredIntakeMessage,
} from "@/lib/client/intake-session-store";
import {
  clearSecureLinkExchange,
  readSecureLinkExchange,
  saveSecureLinkExchange,
} from "@/lib/client/invitation-security";

const EXAMPLE_IDEAS = [
  {
    title: "Clothing E-Commerce Store",
    projectName: "Clothing E-commerce Website",
    prompt:
      "I want an online store for my clothing business. Customers should be able to browse products by category, choose sizes and colors, add items to a cart, and pay securely online.",
  },
  {
    title: "Clinic Booking Portal",
    projectName: "Patient Appointment Portal",
    prompt:
      "We run a dental clinic and need a web portal where patients can book appointments, pick their dentist, receive reminders, and upload insurance details before their visit.",
  },
  {
    title: "B2B Client Portal",
    projectName: "Client Onboarding & Billing Portal",
    prompt:
      "I run a consulting agency and want a portal where clients can submit project requests, track deliverables, approve milestones, and view invoices in one place.",
  },
];

function deriveProjectName(text: string): string {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (!cleaned) return "New Client Project";
  const words = cleaned.split(" ").slice(0, 6).join(" ");
  return words.length > 60 ? `${words.slice(0, 57)}...` : words;
}

function IntakeContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const prefersReducedMotion = useReducedMotion();
  const [guidanceOpen, setGuidanceOpen] = useState(false);
  const demoCtx = useDemoGuidanceContext();
  const urlToken = searchParams.get("token")?.trim() ?? "";
  const queryProjectId = searchParams.get("projectId")?.trim() ?? "";
  const startNewProject = searchParams.get("newProject") === "1";
  const telegramDeepLink = searchParams.get("telegram")?.trim() ?? "";

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const pendingStartKeyRef = useRef<{ signature: string; key: string } | null>(null);
  const tokenExchangeStarted = useRef(false);
  const authResolutionRef = useRef<Promise<AuthUser | null> | null>(null);

  const [linkToken, setLinkToken] = useState(urlToken);
  const [intakeExchangeId, setIntakeExchangeId] = useState<string | null>(null);
  const [linkExchangeLoading, setLinkExchangeLoading] = useState(false);
  const [showTokenRecovery, setShowTokenRecovery] = useState(false);
  const [projectName, setProjectName] = useState("");
  const [description, setDescription] = useState("");
  const [attachments, setAttachments] = useState<Array<{ name: string; contentSnippet?: string }>>([]);
  const [showExamples, setShowExamples] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [selectedChannel, setSelectedChannel] = useState<"website" | "telegram" | null>(null);
  const [telegramPlaneActive, setTelegramPlaneActive] = useState(false);
  const [telegramLoading, setTelegramLoading] = useState(false);
  const [telegramDeepLinkUrl, setTelegramDeepLinkUrl] = useState<string | null>(null);
  const [error, setError] = useState<{ code?: string; message: string } | null>(null);
  const [telegramNotice, setTelegramNotice] = useState<string | null>(null);
  const [existingStatus, setExistingStatus] = useState<"NONE" | "ACTIVE" | "COMPLETED">("NONE");
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authResolved, setAuthResolved] = useState(false);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(queryProjectId || null);
  const [projectChoice, setProjectChoice] = useState<"existing" | "new" | null>(
    startNewProject || !queryProjectId ? "new" : null,
  );

  // Subtle mouse-responsive parallax for 3D floating cards
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const smoothX = useSpring(mouseX, { stiffness: 80, damping: 22 });
  const smoothY = useSpring(mouseY, { stiffness: 80, damping: 22 });
  const parallaxLeftX = useTransform(smoothX, [-1, 1], [-8, 8]);
  const parallaxLeftY = useTransform(smoothY, [-1, 1], [-6, 6]);
  const parallaxRightX = useTransform(smoothX, [-1, 1], [8, -8]);
  const parallaxRightY = useTransform(smoothY, [-1, 1], [6, -6]);

  useEffect(() => {
    if (tokenExchangeStarted.current) return;
    tokenExchangeStarted.current = true;
    const inboundToken = urlToken || new URLSearchParams(window.location.hash.slice(1)).get("token")?.trim() || "";
    if (inboundToken) {
      const safeUrl = new URL(window.location.href);
      safeUrl.searchParams.delete("token");
      window.history.replaceState(window.history.state, "", `${safeUrl.pathname}${safeUrl.search}${safeUrl.hash}`);
      setLinkToken("");
      setShowTokenRecovery(false);
      const exchangeId = window.crypto.randomUUID();
      const expiresAt = Date.now() + 15 * 60 * 1000;
      saveSecureLinkExchange(window.sessionStorage, "intake", exchangeId, expiresAt);
      setIntakeExchangeId(exchangeId);
      setLinkExchangeLoading(true);
      void publicIntakeApi
        .exchange(inboundToken, exchangeId)
        .then((result) => {
          const serverExpiry = result.expiresAt ? Date.parse(result.expiresAt) : expiresAt;
          saveSecureLinkExchange(
            window.sessionStorage,
            "intake",
            exchangeId,
            Math.min(expiresAt, Number.isFinite(serverExpiry) ? serverExpiry : expiresAt),
          );
        })
        .catch((cause) => {
          clearSecureLinkExchange(window.sessionStorage, "intake");
          setIntakeExchangeId(null);
          setShowTokenRecovery(true);
          setError({
            message: cause instanceof ClarivoApiError ? cause.message : "This intake link is invalid or expired.",
          });
        })
        .finally(() => setLinkExchangeLoading(false));
    } else {
      setIntakeExchangeId(readSecureLinkExchange(window.sessionStorage, "intake")?.exchangeId ?? null);
    }
    const existing = loadStoredIntakeSession();
    if (existing && !startNewProject && (!queryProjectId || existing.projectId === queryProjectId)) {
      setExistingStatus(existing.session?.status === "COMPLETED" ? "COMPLETED" : "ACTIVE");
      if (!queryProjectId && existing.projectId) setActiveProjectId(existing.projectId);
    } else {
      setExistingStatus("NONE");
    }
    if (startNewProject) {
      setActiveProjectId(null);
      setProjectChoice("new");
    } else if (queryProjectId) {
      setActiveProjectId(queryProjectId);
      setProjectChoice(null);
    }
    setAuthResolved(false);
    let cancelled = false;
    // A paired demo URL must be redeemed before /auth/me resolves the Client
    // identity. Otherwise this page can race the role switcher and see no user
    // (or the previous portal session) when the first message is submitted.
    const authResolution = (async () => {
      await redeemDemoPairFromCurrentUrl("CLIENT");
      return (await clarivoApi.auth.me()).user;
    })();
    authResolutionRef.current = authResolution;
    void authResolution
      .then((user) => {
        if (!cancelled) setAuthUser(user);
      })
      .catch(() => {
        if (!cancelled) setAuthUser(null);
      })
      .finally(() => {
        if (!cancelled) setAuthResolved(true);
      });
    return () => {
      cancelled = true;
    };
  }, [urlToken, queryProjectId, startNewProject]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(Math.max(el.scrollHeight, 108), 240)}px`;
  }, [description]);

  function handleMouseMove(e: MouseEvent<HTMLDivElement>) {
    if (prefersReducedMotion) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    mouseX.set(nx);
    mouseY.set(ny);
  }

  async function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const nextAttachments: Array<{ name: string; contentSnippet?: string }> = [];
    for (const file of Array.from(files)) {
      if (file.type.startsWith("text/") || /\.(txt|md|json|csv)$/i.test(file.name)) {
        try {
          const text = await file.text();
          nextAttachments.push({ name: file.name, contentSnippet: text.slice(0, 1500) });
        } catch {
          nextAttachments.push({ name: file.name });
        }
      } else {
        nextAttachments.push({ name: file.name });
      }
    }

    setAttachments((prev) => [...prev, ...nextAttachments]);
    e.target.value = "";
  }

  async function startWebsiteDiscovery() {
    if (submitting) return;
    setError(null);
    setTelegramNotice(null);
    setSelectedChannel("website");

    const trimmedToken = linkToken.trim();
    if (linkExchangeLoading) {
      setError({ message: "Your secure intake link is being verified. Please wait a moment and try again." });
      return;
    }
    const attachmentText = attachments
      .map((a) =>
        a.contentSnippet ? `\n\n[Attached: ${a.name}]\n${a.contentSnippet}` : `\n\n[Attached file: ${a.name}]`,
      )
      .join("");
    const combinedDesc = `${description.trim()}${attachmentText}`.trim();
    const resolvedName = projectName.trim() || deriveProjectName(description.trim() || attachments[0]?.name || "");
    let currentAuthUser = authUser;
    if (!authResolved && authResolutionRef.current) {
      try {
        currentAuthUser = await authResolutionRef.current;
        setAuthUser(currentAuthUser);
        setAuthResolved(true);
      } catch {
        currentAuthUser = null;
      }
    }

    let currentExchangeId =
      intakeExchangeId ?? readSecureLinkExchange(window.sessionStorage, "intake")?.exchangeId ?? null;
    if (!trimmedToken && !currentExchangeId && currentAuthUser?.role !== "CLIENT") {
      setShowTokenRecovery(true);
      setError({
        message: "Sign in as a Client to start a private project, or paste an authorized invitation link.",
      });
      return;
    }
    if (combinedDesc.length < 20) {
      setError({
        message:
          "Please describe your business or project in at least 20 characters so CLARIVO can understand your goals.",
      });
      return;
    }

    setSubmitting(true);
    const signature = `${currentExchangeId ?? (trimmedToken ? "authorized-link" : "client-project")}::${combinedDesc}`;
    const idempotencyKey =
      pendingStartKeyRef.current?.signature === signature
        ? pendingStartKeyRef.current.key
        : createIdempotencyKey("intake-start");
    pendingStartKeyRef.current = { signature, key: idempotencyKey };

    try {
      let response: PublicIntakeResponsePayload;
      let sessionToken: string | undefined;
      if (trimmedToken) {
        currentExchangeId = window.crypto.randomUUID();
        saveSecureLinkExchange(window.sessionStorage, "intake", currentExchangeId);
        await publicIntakeApi.exchange(trimmedToken, currentExchangeId);
        setIntakeExchangeId(currentExchangeId);
        setLinkToken("");
      }
      if (
        currentAuthUser?.role === "CLIENT" &&
        !trimmedToken &&
        !currentExchangeId &&
        activeProjectId &&
        projectChoice === "existing"
      ) {
        // Reuse only after the client explicitly chooses this exact project.
        const active = await clientAuthenticatedApi.activeInterview(activeProjectId);
        const interviewSession =
          active.session?.status === "ACTIVE"
            ? active.session
            : (await clientAuthenticatedApi.createInterview(activeProjectId, createIdempotencyKey("intake-interview")))
                .session;
        response = await clientAuthenticatedApi.submitInterviewResponse(
          activeProjectId,
          interviewSession.id,
          { content: combinedDesc, expectedStateVersion: interviewSession.stateVersion },
          createIdempotencyKey("intake-message"),
        );
        setActiveProjectId(activeProjectId);
      } else if (currentAuthUser?.role === "CLIENT" && !trimmedToken && !currentExchangeId) {
        if (activeProjectId && projectChoice !== "new") {
          setError({ message: "Choose whether to continue in the selected project or start a new project." });
          return;
        }
        const project = (
          await clarivoApi.projects.createClient(
            resolvedName,
            idempotencyKey,
            combinedDesc,
            projectName.trim() ? "MANUAL" : "AUTO",
          )
        ).project;
        const interview = await clientAuthenticatedApi.createInterview(
          project.id,
          createIdempotencyKey("intake-interview"),
        );
        response = await clientAuthenticatedApi.submitInterviewResponse(
          project.id,
          interview.session.id,
          { content: combinedDesc, expectedStateVersion: interview.session.stateVersion },
          createIdempotencyKey("intake-message"),
        );
        setActiveProjectId(project.id);
      } else {
        if (!currentExchangeId) throw new Error("Open your authorized intake link again to continue.");
        const payload = (await publicIntakeApi.start(
          currentExchangeId,
          { projectName: resolvedName, content: combinedDesc, titleMode: projectName.trim() ? "MANUAL" : "AUTO" },
          idempotencyKey,
        )) as PublicIntakeStartPayload;
        response = payload.response;
        sessionToken = payload.sessionToken;
        clearSecureLinkExchange(window.sessionStorage, "intake");
        setIntakeExchangeId(null);
      }
      pendingStartKeyRef.current = null;

      const now = new Date().toISOString();
      const interpretation = response.response?.interpretation;

      const assistantReply =
        interpretation?.assistantMessage ||
        response.session.currentQuestion?.question ||
        "Thank you for sharing your vision! Let's explore a few key details to shape your project plan.";

      const initialMessages: StoredIntakeMessage[] = [
        {
          id: `welcome-${Date.now()}`,
          role: "ASSISTANT",
          content:
            "Welcome to CLARIVO! I'm your AI Business Analyst. Tell me about your business and what you're looking to build — no technical knowledge needed.",
          createdAt: now,
        },
        {
          id: `client-init-${Date.now()}`,
          role: "CLIENT",
          content: combinedDesc,
          createdAt: now,
        },
        {
          id: `ai-init-${response.response?.id ?? Date.now()}`,
          role: "ASSISTANT",
          content: assistantReply,
          createdAt: now,
          intent: interpretation?.intent,
          questionPrompt: response.session.currentQuestion?.question ?? null,
          questionPriority: response.session.currentQuestion?.priority ?? null,
        },
      ];

      saveStoredIntakeSession({
        mode: currentAuthUser?.role === "CLIENT" && !trimmedToken && !currentExchangeId ? "authenticated" : "public",
        ...(sessionToken ? { sessionToken } : {}),
        sessionId: response.session.id,
        projectId: response.session.projectId,
        projectName: resolvedName,
        session: response.session,
        requirements: response.requirements ?? [],
        report: response.report ?? null,
        lastInterpretation: interpretation ?? null,
        messages: initialMessages,
        updatedAt: now,
      });

      const resolvedProjectId = response.session.projectId ?? activeProjectId;
      router.push(`/client/interview${resolvedProjectId ? `?projectId=${encodeURIComponent(resolvedProjectId)}` : ""}`);
    } catch (err) {
      if (err instanceof ClarivoApiError) {
        if (err.code === "TOKEN_EXCHANGE_REQUIRED" || err.code === "TOKEN_EXCHANGE_EXPIRED") {
          clearSecureLinkExchange(window.sessionStorage, "intake");
          setIntakeExchangeId(null);
          setShowTokenRecovery(true);
          setError({
            code: err.code,
            message:
              "This secure intake link has expired. Reopen the original link or ask your developer for a new one.",
          });
        } else if (err.code === "INTAKE_LINK_INVALID" || err.status === 403) {
          setShowTokenRecovery(true);
          setError({
            code: err.code,
            message:
              "This intake link is invalid, expired, or has been revoked. Please request a new authorized link from your developer.",
          });
        } else if (err.code === "INTAKE_ALREADY_STARTED" || err.status === 409) {
          setError({
            code: err.code,
            message:
              "An intake session was already started with this request. You can resume your active session or adjust your description.",
          });
        } else if (err.code === "AI_NOT_CONFIGURED") {
          setError({
            code: err.code,
            message:
              "AI Discovery is not configured on this local server yet. Ask the workspace owner to add the Gemini API key, then retry.",
          });
        } else if (err.code === "AI_QUOTA_EXCEEDED") {
          setError({
            code: err.code,
            message:
              "AI Discovery has reached its current usage limit. Your description is preserved; please try again later.",
          });
        } else if (err.code === "AI_TIMEOUT" || err.code === "AI_UNAVAILABLE" || err.status === 503) {
          setError({
            code: err.code,
            message:
              "CLARIVO AI could not complete the request right now. Your description is preserved below — please retry.",
          });
        } else {
          setError({ code: err.code, message: err.message });
        }
      } else {
        setError({ message: "Unable to reach the CLARIVO server. Please check your connection and try again." });
      }
    } finally {
      setSubmitting(false);
    }
  }

  function handleFormSubmit(event: FormEvent) {
    event.preventDefault();
    void startWebsiteDiscovery();
  }

  function handleWebsiteCardClick() {
    setSelectedChannel("website");
    setTelegramNotice(null);
    const qs = activeProjectId ? `?projectId=${encodeURIComponent(activeProjectId)}` : "";
    if (projectChoice === "existing" && existingStatus === "COMPLETED") {
      router.push(`/client/summary${qs}`);
      return;
    }
    if (projectChoice === "existing" && existingStatus === "ACTIVE") {
      router.push(`/client/interview${qs}`);
      return;
    }
    if (
      authUser?.role === "CLIENT" &&
      activeProjectId &&
      projectChoice === "existing" &&
      description.trim().length < 20
    ) {
      router.push(`/client/interview?projectId=${encodeURIComponent(activeProjectId)}`);
      return;
    }
    if (description.trim().length >= 20 && (linkToken.trim() || intakeExchangeId)) {
      void startWebsiteDiscovery();
    } else if (
      !linkToken.trim() &&
      !intakeExchangeId &&
      authUser?.role !== "CLIENT" &&
      description.trim().length >= 20
    ) {
      setShowTokenRecovery(true);
      setError({
        message: "Sign in as a Client to start a private project, or paste an authorized invitation link.",
      });
    } else {
      textareaRef.current?.focus();
    }
  }

  async function handleTelegramCardClick() {
    setSelectedChannel("telegram");
    setError(null);
    setTelegramNotice(null);
    setTelegramPlaneActive(true);
    window.setTimeout(() => setTelegramPlaneActive(false), 600);

    if (authUser?.role === "CLIENT" && projectChoice === "new") {
      setTelegramNotice(
        "Start this project on the website first. Once it has its own project space, you can continue on Telegram.",
      );
      return;
    }

    // Open only a project-specific @GetClarivoBot deep link when provided; never use an unlinked generic bot URL.
    if (telegramDeepLink && /^https:\/\/t\.me\/GetClarivoBot\?start=/i.test(telegramDeepLink)) {
      setTelegramDeepLinkUrl(telegramDeepLink);
      window.open(telegramDeepLink, "_blank", "noopener,noreferrer");
      return;
    }

    const stored = loadStoredIntakeSession();
    setTelegramLoading(true);
    try {
      if (stored?.mode === "public" && stored.sessionToken) {
        const res = await publicIntakeApi.telegramLinkFromSession(stored.sessionId, stored.sessionToken);
        setTelegramDeepLinkUrl(res.telegram.deepLink);
        window.open(res.telegram.deepLink, "_blank", "noopener,noreferrer");
        return;
      }

      if (authUser && activeProjectId) {
        const res = await clarivoApi.projects.createClientTelegramLink(
          activeProjectId,
          createIdempotencyKey("tg-auth"),
        );
        const deepLink = `https://t.me/GetClarivoBot?start=${encodeURIComponent(res.telegram.token)}`;
        setTelegramDeepLinkUrl(deepLink);
        window.open(deepLink, "_blank", "noopener,noreferrer");
        return;
      }

      if (linkExchangeLoading) {
        setTelegramNotice("Your secure intake link is still being verified. Please try again in a moment.");
        return;
      }
      let activeExchangeId =
        intakeExchangeId ?? readSecureLinkExchange(window.sessionStorage, "intake")?.exchangeId ?? null;
      const activeToken = linkToken.trim();
      if (activeToken) {
        activeExchangeId = window.crypto.randomUUID();
        saveSecureLinkExchange(window.sessionStorage, "intake", activeExchangeId);
        await publicIntakeApi.exchange(activeToken, activeExchangeId);
        setIntakeExchangeId(activeExchangeId);
        setLinkToken("");
      }
      if (!activeExchangeId) {
        setShowTokenRecovery(true);
        setTelegramNotice(
          "To connect this project on Telegram, please open your invite link or paste your project intake token above first.",
        );
        return;
      }

      const resolvedProjectName =
        projectName.trim() || deriveProjectName(description.trim() || "Telegram Discovery Project");
      const res = await publicIntakeApi.telegramLinkFromToken(
        activeExchangeId,
        createIdempotencyKey("tg-intake"),
        resolvedProjectName,
      );
      saveStoredIntakeSession({
        mode: "public",
        sessionToken: res.sessionToken,
        sessionId: res.session.id,
        projectId: res.project.id,
        projectName: res.project.name ?? resolvedProjectName,
        session: res.session,
        requirements: [],
        report: null,
        lastInterpretation: null,
        messages: res.session.currentQuestion
          ? [
              {
                id: `q-${res.session.currentQuestion.id}`,
                role: "ASSISTANT",
                content: res.session.currentQuestion.question,
                createdAt: new Date().toISOString(),
              },
            ]
          : [],
        updatedAt: new Date().toISOString(),
      });
      clearSecureLinkExchange(window.sessionStorage, "intake");
      setIntakeExchangeId(null);
      setTelegramDeepLinkUrl(res.telegram.deepLink);
      window.open(res.telegram.deepLink, "_blank", "noopener,noreferrer");
    } catch (err) {
      setTelegramNotice(
        err instanceof ClarivoApiError
          ? err.message
          : "We couldn’t generate your Telegram link right now. Please try again or continue on the website above.",
      );
    } finally {
      setTelegramLoading(false);
    }
  }

  return (
    <div onMouseMove={handleMouseMove} className="relative flex min-h-dvh flex-col overflow-hidden text-[#0B1026]">
      {/* 1. Soft Layered Atmosphere, Ambient Glows & Glowing Horizon */}
      <motion.div
        initial={prefersReducedMotion ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.65 }}
        className="pointer-events-none fixed inset-0 -z-10"
      >
        <DashboardBackground />
        {/* Upper ice-blue & lavender ambient radial diffusion */}
        <div
          className="absolute inset-0"
          style={{
            background: [
              "radial-gradient(56% 42% at 50% 18%, rgba(255,255,255,0.75) 0%, rgba(224,242,254,0.35) 52%, transparent 82%)",
              "radial-gradient(48% 36% at 50% 78%, rgba(167,139,250,0.26) 0%, rgba(96,165,250,0.16) 45%, transparent 78%)",
            ].join(", "),
          }}
        />
        {/* Glowing curved horizon dome beneath the central container */}
        <svg
          aria-hidden="true"
          viewBox="0 0 1440 420"
          preserveAspectRatio="xMidYMax slice"
          className="absolute inset-x-0 bottom-0 h-[360px] w-full"
          fill="none"
        >
          <defs>
            <radialGradient id="intake-horizon-glow" cx="50%" cy="62%" r="52%">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
              <stop offset="38%" stopColor="#E9D5FF" stopOpacity="0.58" />
              <stop offset="72%" stopColor="#C4B5FD" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#EEF2FF" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="intake-horizon-rim" x1="15%" y1="0%" x2="85%" y2="0%">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
              <stop offset="30%" stopColor="#E0E7FF" stopOpacity="0.85" />
              <stop offset="50%" stopColor="#FFFFFF" stopOpacity="1" />
              <stop offset="70%" stopColor="#F5D0FE" stopOpacity="0.85" />
              <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
            </linearGradient>
          </defs>
          <ellipse cx="720" cy="340" rx="520" ry="185" fill="url(#intake-horizon-glow)" />
          <path d="M 240 310 Q 720 145 1200 310" stroke="url(#intake-horizon-rim)" strokeWidth="2.5" />
        </svg>
      </motion.div>

      {/* 2. Transparent Navbar */}
      <motion.header
        initial={prefersReducedMotion ? false : { opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.08 }}
        className="relative z-20 mx-auto flex w-full max-w-[1360px] flex-wrap items-center justify-between gap-x-3 gap-y-2.5 px-4 py-4 sm:flex-nowrap sm:px-8 sm:py-5"
      >
        <ClarivoLogo href="/" />

        <div className="flex flex-wrap items-center justify-end gap-3 sm:gap-6">
          <nav
            aria-label="Primary"
            className="hidden items-center gap-7 text-[13.5px] font-medium text-[#334155] md:flex"
          >
            <Link href="/#features" className="transition hover:text-[#0B1026]">
              Features
            </Link>
            <Link href="/#use-cases" className="transition hover:text-[#0B1026]">
              Use Cases
            </Link>
            <Link href="/#how-it-works" className="transition hover:text-[#0B1026]">
              How it Works
            </Link>
          </nav>

          <div className="flex flex-wrap items-center justify-end gap-2 sm:gap-2.5">
            <PageGuidanceTrigger open={guidanceOpen} onToggle={() => setGuidanceOpen((prev) => !prev)} />
            {existingStatus !== "NONE" ? (
              <button
                type="button"
                onClick={() => {
                  const qs = activeProjectId ? `?projectId=${encodeURIComponent(activeProjectId)}` : "";
                  router.push(existingStatus === "COMPLETED" ? `/client/summary${qs}` : `/client/interview${qs}`);
                }}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#ddd6fe] bg-white/85 px-3 py-1.5 text-[12px] font-semibold text-[#5b3fd6] shadow-xs backdrop-blur-md transition hover:bg-white sm:px-3.5 sm:text-[12.5px]"
              >
                <span>{existingStatus === "COMPLETED" ? "View Summary" : "Resume Discovery"}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            ) : null}
            {authUser ? (
              <Link
                href={`/client/dashboard${activeProjectId ? `?projectId=${encodeURIComponent(activeProjectId)}` : ""}`}
                className="inline-flex items-center rounded-full border border-slate-300/80 bg-white/75 px-3.5 py-1.5 text-[12.5px] font-semibold text-[#0B1026] shadow-[0_6px_18px_-8px_rgba(112,71,235,0.28)] backdrop-blur-md transition hover:border-[#7047EB]/45 hover:bg-white sm:px-5 sm:text-[13.5px]"
              >
                My Dashboard
              </Link>
            ) : null}
          </div>
        </div>
      </motion.header>

      <div className="relative z-20 mx-auto w-full max-w-[1040px] px-4 sm:px-8">
        <PageGuidance
          controlledOpen={guidanceOpen}
          onControlledToggle={() => setGuidanceOpen((prev) => !prev)}
          hideTrigger
          pageTitle="AI Discovery"
          purpose="Describe your business idea in plain language. CLARIVO AI turns your message into structured requirements, missing details, and clarification questions."
          actionRequired="Type your idea below or continue in Telegram."
          connectionHeading="What reaches your developer"
          connectionDetail="Your messages, extracted requirements, and open clarifications are recorded on this project and appear in the developer's Client Interviews and Requirements pages once connected."
          nextStep={
            demoCtx.isDemo && demoCtx.pairedPath
              ? "Answer CLARIVO AI's follow-up questions, then review your requirements or open the paired Developer workspace."
              : "Answer CLARIVO AI's follow-up questions, review what CLARIVO understood, and connect with a developer when ready."
          }
          primaryAction={
            activeProjectId
              ? {
                  href: `/client/dashboard?projectId=${encodeURIComponent(activeProjectId)}`,
                  label: "Open Project Overview",
                }
              : null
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

      <main className="relative z-10 mx-auto flex w-full max-w-[1360px] flex-1 flex-col items-center justify-center px-4 pt-2 pb-9 sm:px-8">
        {/* AI Project Discovery Badge */}
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.38, delay: 0.14 }}
          className="inline-flex items-center gap-2 rounded-full border border-white/95 bg-white/75 px-4 py-1.5 text-[12.5px] font-semibold text-[#334155] shadow-[0_6px_20px_-8px_rgba(37,99,235,0.22)] backdrop-blur-xl"
        >
          <Sparkles className="h-3.5 w-3.5 text-[#7047EB]" />
          <span>AI Project Discovery</span>
        </motion.div>

        {/* 3 & 4. Headline & Description */}
        <div className="mt-4 max-w-3xl text-center">
          <motion.h1
            initial={prefersReducedMotion ? false : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.2 }}
            className="text-[clamp(2.35rem,4.6vw,3.95rem)] font-extrabold leading-[1.06] tracking-[-0.035em] text-[#0B1026]"
          >
            Turn your idea into a <br className="hidden sm:inline" />
            clear{" "}
            <span className="bg-[linear-gradient(90deg,#2563EB_0%,#6D28D9_100%)] bg-clip-text text-transparent">
              project plan
            </span>
          </motion.h1>
          <motion.p
            initial={prefersReducedMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.45, delay: 0.28 }}
            className="mx-auto mt-3.5 max-w-[550px] text-[15.5px] leading-[1.55] text-[#475569] sm:text-[16.5px]"
          >
            An AI business analyst that understands your idea, discovers real requirements, and prepares a
            developer-ready project brief.
          </motion.p>
        </div>

        {/* Prompt Stage + Thin Luminous Orbital Curves + Four 3D Glass Cards */}
        <div className="relative mt-8 flex w-full max-w-[1320px] items-center justify-center">
          {/* Thin Luminous Orbital Curves */}
          <svg
            aria-hidden="true"
            viewBox="0 0 1320 420"
            className="pointer-events-none absolute inset-0 hidden h-full w-full xl:block"
            fill="none"
          >
            <defs>
              <linearGradient id="intake-orbit-l" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#93C5FD" stopOpacity="0.15" />
                <stop offset="50%" stopColor="#FFFFFF" stopOpacity="0.92" />
                <stop offset="100%" stopColor="#C4B5FD" stopOpacity="0.2" />
              </linearGradient>
              <linearGradient id="intake-orbit-r" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#C4B5FD" stopOpacity="0.15" />
                <stop offset="50%" stopColor="#FFFFFF" stopOpacity="0.92" />
                <stop offset="100%" stopColor="#93C5FD" stopOpacity="0.2" />
              </linearGradient>
            </defs>
            <motion.path
              d="M 190 48 C 92 155, 92 265, 195 365"
              stroke="url(#intake-orbit-l)"
              strokeWidth="1.75"
              {...(!prefersReducedMotion ? { animate: { opacity: [0.65, 1, 0.65] } } : {})}
              transition={{ duration: 5, repeat: Infinity, ease: "easeInOut" }}
            />
            <motion.path
              d="M 1130 48 C 1228 155, 1228 265, 1125 365"
              stroke="url(#intake-orbit-r)"
              strokeWidth="1.75"
              {...(!prefersReducedMotion ? { animate: { opacity: [0.65, 1, 0.65] } } : {})}
              transition={{ duration: 5, delay: 1.5, repeat: Infinity, ease: "easeInOut" }}
            />
          </svg>

          {/* Upper Left 3D Glass Card: Discuss Your Idea (inward-facing tilt) */}
          <motion.div
            {...(!prefersReducedMotion ? { style: { x: parallaxLeftX, y: parallaxLeftY } } : {})}
            initial={prefersReducedMotion ? false : { opacity: 0, x: -24 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.55, delay: 0.38 }}
            className="absolute -top-14 left-6 hidden xl:block"
          >
            <div style={{ perspective: "720px" }}>
              <div style={{ transform: "rotateX(12deg) rotateY(22deg) rotateZ(-5deg)", transformStyle: "preserve-3d" }}>
                <motion.div
                  {...(!prefersReducedMotion
                    ? { animate: { y: [0, -10, 0] }, whileHover: { y: -4, scale: 1.03 } }
                    : {})}
                  transition={{ duration: 5.4, repeat: Infinity, ease: "easeInOut" }}
                  className="w-[168px] rounded-[28px] bg-[linear-gradient(140deg,rgba(255,255,255,0.98)_0%,rgba(255,255,255,0.55)_45%,rgba(196,181,253,0.78)_100%)] p-[2px] shadow-[0_28px_56px_-16px_rgba(37,99,235,0.28),0_10px_24px_-10px_rgba(124,58,237,0.18)] transition-shadow hover:shadow-[0_32px_64px_-14px_rgba(124,58,237,0.36)]"
                >
                  <div className="rounded-[26px] bg-[linear-gradient(145deg,rgba(255,255,255,0.58)_0%,rgba(236,240,255,0.36)_55%,rgba(221,214,254,0.28)_100%)] px-5 py-5 text-center shadow-[inset_0_2px_4px_rgba(255,255,255,0.96),inset_0_-3px_8px_rgba(139,92,246,0.14)] backdrop-blur-2xl">
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-white/80 bg-white/55 shadow-[inset_0_1px_2px_rgba(255,255,255,0.95)]">
                      <svg
                        viewBox="0 0 24 24"
                        className="h-7 w-7"
                        fill="none"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <defs>
                          <linearGradient id="card-grad-1" x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
                            <stop offset="0%" stopColor="#3B82F6" />
                            <stop offset="100%" stopColor="#7C3AED" />
                          </linearGradient>
                        </defs>
                        <path
                          stroke="url(#card-grad-1)"
                          d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"
                        />
                        <path stroke="url(#card-grad-1)" d="M8 10h.01M12 10h.01M16 10h.01" />
                      </svg>
                    </div>
                    <p className="mt-3 text-[14px] font-bold leading-snug text-[#0B1026]">
                      Discuss <br /> Your Idea
                    </p>
                  </div>
                </motion.div>
              </div>
            </div>
          </motion.div>

          {/* Lower Left 3D Glass Card: Discover Real Requirements (outward-facing tilt) */}
          <motion.div
            {...(!prefersReducedMotion ? { style: { x: parallaxLeftX, y: parallaxLeftY } } : {})}
            initial={prefersReducedMotion ? false : { opacity: 0, x: -24 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.55, delay: 0.46 }}
            className="absolute bottom-0 left-0 hidden xl:block"
          >
            <div style={{ perspective: "720px" }}>
              <div style={{ transform: "rotateX(-8deg) rotateY(19deg) rotateZ(4deg)", transformStyle: "preserve-3d" }}>
                <motion.div
                  {...(!prefersReducedMotion
                    ? { animate: { y: [0, -12, 0] }, whileHover: { y: -4, scale: 1.03 } }
                    : {})}
                  transition={{ duration: 6.2, delay: 0.6, repeat: Infinity, ease: "easeInOut" }}
                  className="w-[186px] rounded-[28px] bg-[linear-gradient(140deg,rgba(255,255,255,0.98)_0%,rgba(255,255,255,0.58)_45%,rgba(196,181,253,0.82)_100%)] p-[2px] shadow-[0_28px_56px_-16px_rgba(124,58,237,0.28),0_10px_24px_-10px_rgba(37,99,235,0.18)] transition-shadow hover:shadow-[0_32px_64px_-14px_rgba(124,58,237,0.38)]"
                >
                  <div className="rounded-[26px] bg-[linear-gradient(145deg,rgba(255,255,255,0.58)_0%,rgba(245,243,255,0.38)_55%,rgba(221,214,254,0.3)_100%)] px-5 py-5.5 text-center shadow-[inset_0_2px_4px_rgba(255,255,255,0.96),inset_0_-3px_8px_rgba(139,92,246,0.16)] backdrop-blur-2xl">
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-white/80 bg-white/55 shadow-[inset_0_1px_2px_rgba(255,255,255,0.95)]">
                      <svg
                        viewBox="0 0 24 24"
                        className="h-7 w-7"
                        fill="none"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <defs>
                          <linearGradient id="card-grad-2" x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
                            <stop offset="0%" stopColor="#8B5CF6" />
                            <stop offset="100%" stopColor="#EC4899" />
                          </linearGradient>
                        </defs>
                        <path
                          stroke="url(#card-grad-2)"
                          d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z"
                        />
                        <path stroke="url(#card-grad-2)" d="M5 3v4M19 17v4M3 5h4M17 19h4" />
                      </svg>
                    </div>
                    <p className="mt-3 text-[14px] font-bold leading-snug text-[#0B1026]">
                      Discover <br /> Real Requirements
                    </p>
                  </div>
                </motion.div>
              </div>
            </div>
          </motion.div>

          {/* Upper Right 3D Glass Card: Get a Project Report (inward-facing tilt) */}
          <motion.div
            {...(!prefersReducedMotion ? { style: { x: parallaxRightX, y: parallaxRightY } } : {})}
            initial={prefersReducedMotion ? false : { opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.55, delay: 0.42 }}
            className="absolute -top-14 right-6 hidden xl:block"
          >
            <div style={{ perspective: "720px" }}>
              <div style={{ transform: "rotateX(12deg) rotateY(-22deg) rotateZ(5deg)", transformStyle: "preserve-3d" }}>
                <motion.div
                  {...(!prefersReducedMotion
                    ? { animate: { y: [0, -10, 0] }, whileHover: { y: -4, scale: 1.03 } }
                    : {})}
                  transition={{ duration: 5.8, delay: 0.3, repeat: Infinity, ease: "easeInOut" }}
                  className="w-[170px] rounded-[28px] bg-[linear-gradient(220deg,rgba(255,255,255,0.98)_0%,rgba(255,255,255,0.55)_45%,rgba(147,197,253,0.78)_100%)] p-[2px] shadow-[0_28px_56px_-16px_rgba(37,99,235,0.28),0_10px_24px_-10px_rgba(79,70,229,0.18)] transition-shadow hover:shadow-[0_32px_64px_-14px_rgba(37,99,235,0.36)]"
                >
                  <div className="rounded-[26px] bg-[linear-gradient(145deg,rgba(255,255,255,0.58)_0%,rgba(236,240,255,0.36)_55%,rgba(221,214,254,0.28)_100%)] px-5 py-5 text-center shadow-[inset_0_2px_4px_rgba(255,255,255,0.96),inset_0_-3px_8px_rgba(59,130,246,0.14)] backdrop-blur-2xl">
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-white/80 bg-white/55 shadow-[inset_0_1px_2px_rgba(255,255,255,0.95)]">
                      <svg
                        viewBox="0 0 24 24"
                        className="h-7 w-7"
                        fill="none"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <defs>
                          <linearGradient id="card-grad-3" x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
                            <stop offset="0%" stopColor="#2563EB" />
                            <stop offset="100%" stopColor="#7C3AED" />
                          </linearGradient>
                        </defs>
                        <path
                          stroke="url(#card-grad-3)"
                          d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z"
                        />
                        <path stroke="url(#card-grad-3)" d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65" />
                        <path stroke="url(#card-grad-3)" d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65" />
                      </svg>
                    </div>
                    <p className="mt-3 text-[14px] font-bold leading-snug text-[#0B1026]">
                      Get a <br /> Project Report
                    </p>
                  </div>
                </motion.div>
              </div>
            </div>
          </motion.div>

          {/* Lower Right 3D Glass Card: Align with Your Developer (outward-facing tilt) */}
          <motion.div
            {...(!prefersReducedMotion ? { style: { x: parallaxRightX, y: parallaxRightY } } : {})}
            initial={prefersReducedMotion ? false : { opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.55, delay: 0.52 }}
            className="absolute right-0 bottom-0 hidden xl:block"
          >
            <div style={{ perspective: "720px" }}>
              <div
                style={{ transform: "rotateX(-8deg) rotateY(-19deg) rotateZ(-4deg)", transformStyle: "preserve-3d" }}
              >
                <motion.div
                  {...(!prefersReducedMotion
                    ? { animate: { y: [0, -12, 0] }, whileHover: { y: -4, scale: 1.03 } }
                    : {})}
                  transition={{ duration: 6.6, delay: 0.9, repeat: Infinity, ease: "easeInOut" }}
                  className="w-[186px] rounded-[28px] bg-[linear-gradient(220deg,rgba(255,255,255,0.98)_0%,rgba(255,255,255,0.58)_45%,rgba(196,181,253,0.82)_100%)] p-[2px] shadow-[0_28px_56px_-16px_rgba(124,58,237,0.28),0_10px_24px_-10px_rgba(37,99,235,0.18)] transition-shadow hover:shadow-[0_32px_64px_-14px_rgba(124,58,237,0.38)]"
                >
                  <div className="rounded-[26px] bg-[linear-gradient(145deg,rgba(255,255,255,0.58)_0%,rgba(245,243,255,0.38)_55%,rgba(221,214,254,0.3)_100%)] px-5 py-5.5 text-center shadow-[inset_0_2px_4px_rgba(255,255,255,0.96),inset_0_-3px_8px_rgba(139,92,246,0.16)] backdrop-blur-2xl">
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-white/80 bg-white/55 shadow-[inset_0_1px_2px_rgba(255,255,255,0.95)]">
                      <svg
                        viewBox="0 0 24 24"
                        className="h-7 w-7"
                        fill="none"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <defs>
                          <linearGradient id="card-grad-4" x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
                            <stop offset="0%" stopColor="#6366F1" />
                            <stop offset="100%" stopColor="#9333EA" />
                          </linearGradient>
                        </defs>
                        <path stroke="url(#card-grad-4)" d="m11 17 2 2a1 1 0 1 0 3-3" />
                        <path
                          stroke="url(#card-grad-4)"
                          d="m14 14 2.5 2.5a1 1 0 1 0 3-3l-3.88-3.88a3 3 0 0 0-4.24 0l-.88.88a1 1 0 1 1-3-3l2.81-2.81a5.79 5.79 0 0 1 7.06-.87l.47.28a2 2 0 0 0 1.42.25L21 4"
                        />
                        <path stroke="url(#card-grad-4)" d="m21 3 1 11h-2" />
                        <path stroke="url(#card-grad-4)" d="M3 3 2 14l6.5 6.5a1 1 0 1 0 3-3" />
                        <path stroke="url(#card-grad-4)" d="M3 4h8" />
                      </svg>
                    </div>
                    <p className="mt-3 text-[14px] font-bold leading-snug text-[#0B1026]">
                      Align with <br /> Your Developer
                    </p>
                  </div>
                </motion.div>
              </div>
            </div>
          </motion.div>

          {/* 4. Illuminated Double-Layer Glass Container (~840px) */}
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.97, filter: "blur(6px)" }}
            animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
            transition={{ duration: 0.48, delay: 0.32, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 w-full max-w-[840px] rounded-[29px] bg-[linear-gradient(135deg,rgba(255,255,255,0.98)_0%,rgba(196,181,253,0.72)_50%,rgba(147,197,253,0.75)_100%)] p-[1.5px] shadow-[0_30px_80px_-22px_rgba(79,70,229,0.28),0_0_50px_-15px_rgba(124,58,237,0.22)]"
          >
            <form
              onSubmit={handleFormSubmit}
              className="rounded-[27.5px] bg-[linear-gradient(145deg,rgba(255,255,255,0.9)_0%,rgba(245,243,255,0.8)_55%,rgba(238,242,255,0.84)_100%)] p-6 shadow-[inset_0_1.5px_1px_rgba(255,255,255,0.98)] backdrop-blur-2xl sm:p-7"
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".txt,.md,.json,.csv"
                onChange={handleFileChange}
                className="hidden"
              />

              {/* Token Recovery Input: hidden by default when ?token= is resolved from invitation URL */}
              {showTokenRecovery && !urlToken ? (
                <div className="mb-3 flex items-center gap-2 rounded-[12px] border border-[#ddd6fe] bg-white/85 px-3 py-2">
                  <KeyRound className="h-3.5 w-3.5 shrink-0 text-[#7047EB]" />
                  <input
                    type="text"
                    aria-label="Authorized Intake Token"
                    value={linkToken}
                    onChange={(e) => setLinkToken(e.target.value)}
                    placeholder="Paste your authorized intake token..."
                    className="w-full bg-transparent text-[13px] text-[#0f172a] placeholder:text-[#94a3b8] focus:outline-none"
                  />
                </div>
              ) : null}

              {authUser?.role === "CLIENT" && activeProjectId ? (
                <section
                  className="mb-4 rounded-2xl border border-violet-200/80 bg-white/75 p-3.5"
                  aria-label="Project context"
                >
                  <p className="text-xs font-bold text-slate-800">Where should this conversation go?</p>
                  <p className="mt-1 text-xs text-slate-600">
                    A new idea will only be added to this project if you choose to continue here.
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setProjectChoice("existing");
                        setError(null);
                      }}
                      className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${projectChoice === "existing" ? "border-violet-500 bg-violet-100 text-violet-800" : "border-slate-200 bg-white text-slate-700"}`}
                    >
                      Continue in this project
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setProjectChoice("new");
                        setExistingStatus("NONE");
                        setError(null);
                      }}
                      className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${projectChoice === "new" ? "border-violet-500 bg-violet-100 text-violet-800" : "border-slate-200 bg-white text-slate-700"}`}
                    >
                      Start a new project
                    </button>
                  </div>
                </section>
              ) : null}

              <textarea
                ref={textareaRef}
                data-tour-target="client-intake-input"
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={
                  "Tell me about your business or project idea...\n(e.g. an online store for clothing with delivery, payments and inventory)"
                }
                className="w-full resize-none overflow-y-auto bg-transparent text-[15.5px] leading-relaxed text-[#0B1026] placeholder:text-[#64748b] focus:outline-none sm:text-[16px]"
              />

              {attachments.length > 0 ? (
                <div className="mt-2 flex flex-wrap gap-2">
                  {attachments.map((file, idx) => (
                    <span
                      key={`${file.name}-${idx}`}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#ddd6fe] bg-[#f5f3ff] px-3 py-1 text-[11.5px] font-semibold text-[#5b3fd6]"
                    >
                      <FileText className="h-3 w-3" />
                      <span>{file.name}</span>
                      <button
                        type="button"
                        onClick={() => setAttachments((prev) => prev.filter((_, i) => i !== idx))}
                        className="cursor-pointer rounded-full p-0.5 hover:bg-white/80"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              ) : null}

              {showExamples ? (
                <div className="mt-3 space-y-1.5 rounded-[14px] border border-slate-200/80 bg-white/95 p-3 shadow-md">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-[11px] font-bold tracking-wide text-[#64748b] uppercase">Example Ideas</span>
                    <button
                      type="button"
                      onClick={() => setShowExamples(false)}
                      className="cursor-pointer text-[11px] font-semibold text-[#64748b] hover:text-[#0f172a]"
                    >
                      Close
                    </button>
                  </div>
                  {EXAMPLE_IDEAS.map((ex) => (
                    <button
                      key={ex.title}
                      type="button"
                      onClick={() => {
                        setProjectName(ex.projectName);
                        setDescription(ex.prompt);
                        setShowExamples(false);
                        setError(null);
                      }}
                      className="block w-full cursor-pointer rounded-lg px-2.5 py-2 text-left transition hover:bg-[#f5f3ff]"
                    >
                      <p className="text-[12.5px] font-bold text-[#0f172a]">{ex.title}</p>
                      <p className="line-clamp-1 text-[11.5px] text-[#475569]">{ex.prompt}</p>
                    </button>
                  ))}
                </div>
              ) : null}

              {error ? (
                <div
                  role="alert"
                  className="mt-3 flex items-start gap-2 rounded-[10px] border border-rose-200 bg-rose-50 px-3 py-2 text-[12.5px] text-rose-900"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  <div>
                    <p>{error.message}</p>
                    {error.code ? <p className="font-mono text-[10.5px] text-rose-700">Code: {error.code}</p> : null}
                  </div>
                </div>
              ) : null}

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-slate-200/80 bg-[#f1f5f9]/85 px-4 py-2 text-[13px] font-semibold text-[#334155] transition hover:bg-white hover:text-[#0B1026]"
                  >
                    <Paperclip className="h-3.5 w-3.5" />
                    <span>Attach</span>
                  </button>
                  <VoiceInputButton
                    disabled={submitting}
                    onTranscribed={(text) => setDescription((prev) => (prev.trim() ? `${prev.trim()} ${text}` : text))}
                  />
                  <button
                    type="button"
                    onClick={() => setShowExamples((v) => !v)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-slate-200/80 bg-[#f1f5f9]/85 px-4 py-2 text-[13px] font-semibold text-[#334155] transition hover:bg-white hover:text-[#0B1026]"
                  >
                    <Lightbulb className="h-3.5 w-3.5" />
                    <span>Example Ideas</span>
                  </button>
                </div>

                <GradientButton type="submit" disabled={submitting} className="rounded-full px-6 py-3 text-[14px]">
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Starting...</span>
                    </>
                  ) : (
                    <>
                      <span>Start Conversation</span>
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </GradientButton>
              </div>

              {/* 5. Website and Telegram Cards */}
              <motion.div
                initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: 0.56 }}
                className="mt-5 grid grid-cols-1 gap-4 border-t border-white/80 pt-5 sm:grid-cols-2"
              >
                <motion.button
                  type="button"
                  data-tour-target="client-intake-submit"
                  disabled={submitting}
                  {...(!prefersReducedMotion ? { whileHover: { y: -2 }, whileTap: { scale: 0.985 } } : {})}
                  onClick={handleWebsiteCardClick}
                  className={`group flex cursor-pointer items-center justify-between gap-3 rounded-[18px] border p-4 text-left backdrop-blur-md transition ${
                    selectedChannel === "website"
                      ? "border-[#7047EB] bg-white/95 shadow-[0_12px_26px_-10px_rgba(112,71,235,0.35)]"
                      : "border-white/95 bg-white/75 shadow-[0_6px_18px_-10px_rgba(37,99,235,0.14)] hover:border-[#7047EB]/45 hover:bg-white/95 hover:shadow-[0_12px_26px_-10px_rgba(112,71,235,0.25)]"
                  }`}
                >
                  <div className="flex items-center gap-3.5">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[linear-gradient(135deg,#F3E8FF_0%,#E9D5FF_100%)] text-[#7C3AED]">
                      {submitting && selectedChannel === "website" ? (
                        <Loader2 className="h-5 w-5 animate-spin" />
                      ) : (
                        <AppWindow className="h-5.5 w-5.5" />
                      )}
                    </div>
                    <div>
                      <p className="text-[14.5px] font-bold text-[#0B1026]">Continue on Website</p>
                      <p className="text-[12px] leading-snug text-[#64748b]">Chat with CLARIVO AI directly here.</p>
                    </div>
                  </div>
                  <ArrowRight className="h-4.5 w-4.5 shrink-0 text-[#64748b] transition group-hover:translate-x-1 group-hover:text-[#7C3AED]" />
                </motion.button>

                <motion.button
                  type="button"
                  {...(!prefersReducedMotion ? { whileHover: { y: -2 }, whileTap: { scale: 0.985 } } : {})}
                  onClick={handleTelegramCardClick}
                  className={`group flex cursor-pointer items-center justify-between gap-3 rounded-[18px] border p-4 text-left backdrop-blur-md transition ${
                    selectedChannel === "telegram"
                      ? "border-sky-400 bg-white/95 shadow-[0_12px_26px_-10px_rgba(14,165,233,0.4)]"
                      : "border-white/95 bg-white/75 shadow-[0_6px_18px_-10px_rgba(14,165,233,0.16)] hover:border-sky-400/50 hover:bg-white/95 hover:shadow-[0_12px_26px_-10px_rgba(14,165,233,0.3)]"
                  }`}
                >
                  <div className="flex items-center gap-3.5">
                    <motion.div
                      {...(telegramPlaneActive && !prefersReducedMotion
                        ? { animate: { x: [0, 4, 0], y: [0, -4, 0], scale: [1, 1.12, 1] } }
                        : {})}
                      transition={{ duration: 0.45 }}
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#229ED9] text-white shadow-xs"
                    >
                      <Send className="h-5 w-5" />
                    </motion.div>
                    <div>
                      <p className="text-[14.5px] font-bold text-[#0B1026]">Continue on Telegram</p>
                      <p className="text-[12px] leading-snug text-[#64748b]">
                        Open Telegram and continue the same interview there.
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="h-4.5 w-4.5 shrink-0 text-[#64748b] transition group-hover:translate-x-1 group-hover:text-[#229ED9]" />
                </motion.button>
              </motion.div>

              {telegramDeepLinkUrl ? (
                <div className="mt-3 rounded-[10px] border border-sky-200 bg-sky-50/90 px-3.5 py-2.5 text-[12px] leading-relaxed text-sky-900">
                  <p className="font-semibold">Your secure Telegram connection link is ready (valid for 15 minutes):</p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-3">
                    <a
                      href={telegramDeepLinkUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-[#0284c7] underline hover:text-[#0369a1]"
                    >
                      <span>Open @GetClarivoBot in Telegram</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </a>
                    <Link href="/client/interview" className="font-semibold text-[#5b3fd6] hover:underline">
                      Or open Website Workspace →
                    </Link>
                  </div>
                </div>
              ) : null}

              {telegramNotice ? (
                <div className="mt-3 rounded-[10px] border border-sky-200 bg-sky-50/90 px-3.5 py-2.5 text-[12px] leading-relaxed text-sky-900">
                  {telegramNotice}
                </div>
              ) : null}
              {telegramLoading ? (
                <div className="mt-3 flex items-center gap-2 text-[12px] font-medium text-[#0284c7]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Generating your secure @GetClarivoBot connection link...</span>
                </div>
              ) : null}
            </form>
          </motion.div>
        </div>

        {/* 8. Bottom Discovery Process Strip */}
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.62 }}
          className="mt-10 flex flex-wrap items-center justify-center gap-3 sm:gap-5"
        >
          <div className="inline-flex items-center gap-2.5 rounded-full border border-white/95 bg-white/75 px-4 py-2 text-[13px] font-semibold text-[#1e293b] shadow-[0_6px_18px_-10px_rgba(37,99,235,0.2)] backdrop-blur-md">
            <span className="flex h-6.5 w-6.5 items-center justify-center rounded-full bg-[#f3e8ff] text-[#7C3AED]">
              <MessageSquare className="h-3.5 w-3.5" />
            </span>
            <span>Discuss with AI</span>
          </div>
          <ChevronRight className="h-4 w-4 text-[#94a3b8]" />
          <div className="inline-flex items-center gap-2.5 rounded-full border border-white/95 bg-white/75 px-4 py-2 text-[13px] font-semibold text-[#1e293b] shadow-[0_6px_18px_-10px_rgba(37,99,235,0.2)] backdrop-blur-md">
            <span className="flex h-6.5 w-6.5 items-center justify-center rounded-full bg-[#eef2ff] text-[#2563EB]">
              <Layers className="h-3.5 w-3.5" />
            </span>
            <span>Get a Project Report</span>
          </div>
          <ChevronRight className="h-4 w-4 text-[#94a3b8]" />
          <div className="inline-flex items-center gap-2.5 rounded-full border border-white/95 bg-white/75 px-4 py-2 text-[13px] font-semibold text-[#1e293b] shadow-[0_6px_18px_-10px_rgba(37,99,235,0.2)] backdrop-blur-md">
            <span className="flex h-6.5 w-6.5 items-center justify-center rounded-full bg-[#f3e8ff] text-[#7C3AED]">
              <Handshake className="h-3.5 w-3.5" />
            </span>
            <span>Confirm &amp; Build</span>
          </div>
        </motion.div>
      </main>
      <DemoRoleSwitcher />
    </div>
  );
}

export default function ClientIntakePage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-[#EEF2FF]" />}>
      <IntakeContent />
    </Suspense>
  );
}
