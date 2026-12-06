"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  Bot,
  CheckCircle2,
  ChevronRight,
  Compass,
  Layers,
  Maximize2,
  MessageSquarePlus,
  Minimize2,
  MoreHorizontal,
  Paperclip,
  Send,
  Sparkles,
  X,
  Zap,
} from "lucide-react";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { clarivoApi } from "@/lib/api/endpoints";
import { cn } from "@/lib/utils/cn";
import { GradientButton } from "./glass-primitives";

const CAPABILITIES = [
  "Understand and extract requirements.",
  "Find what's unclear or missing.",
  "Ask the right follow-up questions.",
  "Turn conversations into a clear project brief.",
] as const;

const QUICK_PROMPTS = [
  { id: "analyze", label: "Analyze a client request", icon: Zap },
  { id: "interview", label: "Start a client interview", icon: MessageSquarePlus },
  { id: "review", label: "Review an existing project", icon: Layers },
  { id: "explore", label: "Help me explore features", icon: Compass },
] as const;

export interface AIAnalystPanelProps {
  open: boolean;
  mobileOpen?: boolean;
  onClose: () => void;
  onCloseMobile?: () => void;
  onSelectQuickPrompt?: (promptId: string) => void;
  previewMode?: boolean;
}

export function AIAnalystPanel({
  open,
  mobileOpen = false,
  onClose,
  onCloseMobile,
  onSelectQuickPrompt,
  previewMode = false,
}: AIAnalystPanelProps) {
  const [message, setMessage] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [serviceReady, setServiceReady] = useState<"checking" | "ready" | "standby">(
    previewMode ? "standby" : "checking",
  );
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    if (previewMode) return;
    const controller = new AbortController();
    clarivoApi.health
      .ready(controller.signal)
      .then((res) => {
        setServiceReady(res.status === "ok" ? "ready" : "standby");
      })
      .catch(() => {
        setServiceReady("standby");
      });
    return () => controller.abort();
  }, [previewMode]);

  if (!open && !mobileOpen) return null;

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim()) return;
    setNotice(
      "Direct AI Analyst chat requires an active project session. Use Analyze Request in the workspace to run live extraction.",
    );
    setMessage("");
  };

  const renderPanelContent = (isMobileSheet: boolean) => (
    <div
      className={cn(
        "relative flex h-full flex-col justify-between overflow-hidden rounded-[20px] border border-white/80 bg-[linear-gradient(165deg,rgba(255,255,255,0.58)_0%,rgba(238,242,255,0.46)_55%,rgba(221,214,254,0.36)_100%)] p-3.5 shadow-[0_12px_40px_rgba(99,102,241,0.10),inset_0_1px_0_rgba(255,255,255,0.9)] backdrop-blur-xl",
      )}
    >
      {/* Localized silk-wave glow near the bottom composer */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-10 -right-8 h-40 w-52 rounded-full bg-[radial-gradient(circle,rgba(112,71,235,0.20)_0%,rgba(14,165,233,0.14)_55%,transparent_80%)] blur-2xl"
      />

      <div className="relative z-10 min-h-0 flex-1 space-y-3 overflow-y-auto pr-0.5">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/70 pb-2.5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-gradient-to-br from-[#2563EB] to-[#7047EB] text-white shadow-sm">
              <Bot className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-[13.5px] font-bold text-[#10152E]">AI Analyst</h2>
              <div className="flex items-center gap-1.5 text-[10.5px] font-medium text-[#526080]">
                <span
                  className={cn(
                    "h-1.5 w-1.5 rounded-full",
                    serviceReady === "ready"
                      ? "bg-emerald-500"
                      : serviceReady === "checking"
                        ? "bg-amber-400"
                        : "bg-slate-400",
                  )}
                />
                <span>
                  {serviceReady === "ready"
                    ? "API Connected"
                    : serviceReady === "checking"
                      ? "Checking service..."
                      : "Preview Standby"}
                </span>
              </div>
            </div>
          </div>

          <div className="relative flex items-center gap-1">
            {!isMobileSheet ? (
              <button
                type="button"
                onClick={() => setExpanded((prev) => !prev)}
                aria-label={expanded ? "Restore AI Analyst width" : "Expand AI Analyst width"}
                className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-[8px] border border-white/80 bg-white/55 text-[#526080] hover:bg-white hover:text-[#10152E]"
              >
                {expanded ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-label="AI Analyst options"
              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-[8px] border border-white/80 bg-white/55 text-[#526080] hover:bg-white hover:text-[#10152E]"
            >
              <MoreHorizontal className="h-3.5 w-3.5" />
            </button>

            {isMobileSheet ? (
              <button
                type="button"
                onClick={onCloseMobile ?? onClose}
                aria-label="Close AI Analyst panel"
                className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-[8px] border border-white/80 bg-white/55 text-[#526080] hover:bg-white hover:text-[#10152E]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : null}

            {menuOpen ? (
              <div className="absolute right-0 top-8 z-30 w-44 rounded-[12px] border border-white/90 bg-white/95 p-1.5 shadow-lg backdrop-blur-xl">
                <button
                  type="button"
                  onClick={() => {
                    setNotice(null);
                    setMenuOpen(false);
                  }}
                  className="w-full cursor-pointer rounded-[8px] px-2.5 py-1.5 text-left text-[11.5px] font-medium text-[#10152E] hover:bg-[#EEF2FF]"
                >
                  Clear notices
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    if (isMobileSheet) (onCloseMobile ?? onClose)();
                    else onClose();
                  }}
                  className="w-full cursor-pointer rounded-[8px] px-2.5 py-1.5 text-left text-[11.5px] font-medium text-[#526080] hover:bg-[#EEF2FF]"
                >
                  Hide panel
                </button>
              </div>
            ) : null}
          </div>
        </div>

        {/* Frosted Welcome Card */}
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.22 }}
          className="rounded-[14px] border border-white/85 bg-white/65 p-3.5 shadow-2xs"
        >
          <div className="flex items-center gap-2 text-[12.5px] font-bold text-[#10152E]">
            <Sparkles className="h-3.5 w-3.5 text-[#7047EB]" />
            <span>Hi! I&apos;m your AI Business Analyst.</span>
          </div>
          <ul className="mt-2.5 space-y-1.5">
            {CAPABILITIES.map((cap) => (
              <li key={cap} className="flex items-start gap-2 text-[11.5px] leading-snug text-[#526080]">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2563EB]" />
                <span>{cap}</span>
              </li>
            ))}
          </ul>
        </motion.div>

        {/* Quick Actions */}
        <div>
          <p className="mb-2 text-[11px] font-bold text-[#10152E]">Quick Actions</p>
          <div className="space-y-1.5">
            {QUICK_PROMPTS.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelectQuickPrompt?.(item.id);
                    setNotice(null);
                  }}
                  className="group flex w-full cursor-pointer items-center justify-between rounded-[11px] border border-white/80 bg-white/55 px-3 py-2 text-left text-[12px] font-medium text-[#10152E] transition-all hover:border-white hover:bg-white/90"
                >
                  <span className="flex items-center gap-2">
                    <Icon className="h-3.5 w-3.5 text-[#7047EB]" strokeWidth={1.9} />
                    <span>{item.label}</span>
                  </span>
                  <ChevronRight className="h-3.5 w-3.5 text-[#526080] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[#2563EB]" />
                </button>
              );
            })}
          </div>
        </div>

        {notice ? (
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-[12px] border border-[#DDD6FE] bg-[#EEF2FF]/90 p-3 text-[11.5px] leading-relaxed text-[#10152E]"
          >
            {notice}
          </motion.div>
        ) : null}
      </div>

      {/* Bottom Composer */}
      <form onSubmit={handleSend} className="relative z-10 mt-3 shrink-0 pt-2">
        <div className="flex items-center gap-1.5 rounded-[12px] border border-white/90 bg-white/80 p-1.5 shadow-[0_8px_20px_-8px_rgba(37,99,235,0.16)]">
          <button
            type="button"
            onClick={() => setNotice("Attach source conversations inside a project Discovery Studio.")}
            aria-label="Attach context"
            className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-[8px] text-[#526080] hover:bg-[#EEF2FF] hover:text-[#10152E]"
          >
            <Paperclip className="h-3.5 w-3.5" />
          </button>
          <input
            type="text"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Ask CLARIVO anything..."
            aria-label="Message AI Analyst"
            className="min-w-0 flex-1 bg-transparent text-[12px] text-[#10152E] placeholder:text-[#526080]/75 focus:outline-none"
          />
          <GradientButton
            type="submit"
            size="sm"
            aria-label="Send message"
            className="h-7 w-7 shrink-0 rounded-[9px] p-0"
          >
            <Send className="h-3.5 w-3.5 shrink-0 text-white" />
          </GradientButton>
        </div>
      </form>
    </div>
  );

  return (
    <>
      {open ? (
        <aside
          aria-label="AI Analyst assistant"
          className={cn(
            "hidden h-full shrink-0 transition-[width] duration-200 xl:block",
            expanded ? "w-[376px]" : "w-[310px]",
          )}
        >
          {renderPanelContent(false)}
        </aside>
      ) : null}

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex justify-end xl:hidden">
          <div
            aria-hidden="true"
            onClick={onCloseMobile ?? onClose}
            className="fixed inset-0 bg-[#10152E]/25 backdrop-blur-xs"
          />
          <div className="relative z-10 h-full w-full max-w-[340px] p-3">{renderPanelContent(true)}</div>
        </div>
      ) : null}
    </>
  );
}
