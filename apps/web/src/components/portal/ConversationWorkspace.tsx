"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowDown, PanelLeft, PanelRight, X } from "lucide-react";
import { cn } from "@/lib/utils/cn";

export interface ConversationWorkspaceProps {
  leftTitle: string;
  leftPanel: ReactNode;
  conversationHeader: ReactNode;
  messagesEndKey: string | number;
  conversationBody: ReactNode;
  conversationFooter?: ReactNode;
  rightTitle: string;
  rightPanel: ReactNode;
  className?: string;
}

export function ConversationWorkspace({
  leftTitle,
  leftPanel,
  conversationHeader,
  messagesEndKey,
  conversationBody,
  conversationFooter,
  rightTitle,
  rightPanel,
  className,
}: ConversationWorkspaceProps) {
  const [showLeftDesktop, setShowLeftDesktop] = useState(true);
  const [showRightDesktop, setShowRightDesktop] = useState(true);
  const [mobileDrawer, setMobileDrawer] = useState<"left" | "right" | null>(null);

  const scrollRef = useRef<HTMLDivElement>(null);
  const nearBottomRef = useRef(true);
  const prevKeyRef = useRef<string | number>(messagesEndKey);
  const [hasNewMessages, setHasNewMessages] = useState(false);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    const near = distance < 120;
    nearBottomRef.current = near;
    if (near) setHasNewMessages(false);
  };

  useEffect(() => {
    if (prevKeyRef.current === messagesEndKey) return;
    prevKeyRef.current = messagesEndKey;
    const el = scrollRef.current;
    if (!el) return;
    if (nearBottomRef.current) {
      el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
      setHasNewMessages(false);
    } else {
      setHasNewMessages(true);
    }
  }, [messagesEndKey]);

  const jumpToLatest = () => {
    const el = scrollRef.current;
    if (!el) return;
    nearBottomRef.current = true;
    setHasNewMessages(false);
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  };

  return (
    <div className={cn("flex min-h-0 min-w-0 flex-1 flex-col gap-3", className)}>
      {/* Main 3-Column Bounded Workspace */}
      <div className="flex min-h-0 min-w-0 flex-1 gap-3">
        {/* Left Session Panel (Desktop xl+) */}
        {showLeftDesktop ? (
          <aside
            aria-label={leftTitle}
            className="hidden min-h-0 w-[240px] shrink-0 flex-col overflow-hidden rounded-[14px] border border-white/85 bg-white/68 shadow-[0_8px_24px_-10px_rgba(37,99,235,0.09)] backdrop-blur-xl xl:flex"
          >
            <div className="flex shrink-0 items-center justify-between border-b border-white/80 px-3.5 py-2.5">
              <span className="text-[12px] font-bold tracking-wide text-[#0F172A] uppercase">{leftTitle}</span>
              <button
                type="button"
                onClick={() => setShowLeftDesktop(false)}
                aria-label={`Collapse ${leftTitle}`}
                className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-md text-[#64748B] hover:bg-white/80 hover:text-[#0F172A]"
              >
                <PanelLeft className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-3">{leftPanel}</div>
          </aside>
        ) : null}

        {/* Center Conversation Column */}
        <section className="relative flex min-h-[520px] min-w-0 flex-1 flex-col overflow-hidden rounded-[14px] border border-white/85 bg-white/72 shadow-[0_10px_28px_-12px_rgba(37,99,235,0.1)] backdrop-blur-xl lg:min-h-0">
          {/* Sticky Conversation Header + Panel Toggles */}
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-white/85 bg-white/60 px-4 py-3">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              {!showLeftDesktop ? (
                <button
                  type="button"
                  onClick={() => setShowLeftDesktop(true)}
                  aria-label={`Show ${leftTitle}`}
                  className="hidden h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-white/90 bg-white/80 text-[#64748B] hover:text-[#0F172A] xl:inline-flex"
                >
                  <PanelLeft className="h-3.5 w-3.5" />
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => setMobileDrawer("left")}
                aria-label={`Open ${leftTitle}`}
                className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-white/90 bg-white/80 text-[#64748B] hover:text-[#0F172A] xl:hidden"
              >
                <PanelLeft className="h-3.5 w-3.5" />
              </button>
              <div className="min-w-0 flex-1">{conversationHeader}</div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {!showRightDesktop ? (
                <button
                  type="button"
                  data-tour-target="dev-open-live-analysis"
                  onClick={() => setShowRightDesktop(true)}
                  aria-label={`Show ${rightTitle}`}
                  className="hidden h-7 cursor-pointer items-center gap-1 rounded-lg border border-white/90 bg-white/80 px-2 text-[11.5px] font-semibold text-[#64748B] hover:text-[#0F172A] xl:inline-flex"
                >
                  <PanelRight className="h-3.5 w-3.5" />
                  <span>Inspector</span>
                </button>
              ) : null}
              <button
                type="button"
                data-tour-target="dev-open-live-analysis"
                onClick={() => setMobileDrawer("right")}
                aria-label={`Open ${rightTitle}`}
                className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border border-white/90 bg-white/80 px-2 text-[11.5px] font-semibold text-[#64748B] hover:text-[#0F172A] xl:hidden"
              >
                <PanelRight className="h-3.5 w-3.5" />
                <span>{rightTitle}</span>
              </button>
            </div>
          </div>

          {/* Independently Scrollable Message Timeline */}
          <div
            ref={scrollRef}
            onScroll={handleScroll}
            className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5"
          >
            {conversationBody}
          </div>

          {hasNewMessages ? (
            <div className="pointer-events-none absolute inset-x-0 bottom-20 z-20 flex justify-center">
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

          {/* Sticky Footer (Current Question / Composer) */}
          {conversationFooter ? (
            <div className="shrink-0 border-t border-white/85 bg-white/65 px-4 py-3">{conversationFooter}</div>
          ) : null}
        </section>

        {/* Right Analysis Inspector (Desktop xl+) */}
        {showRightDesktop ? (
          <aside
            aria-label={rightTitle}
            className="hidden min-h-0 w-[320px] shrink-0 flex-col overflow-hidden rounded-[14px] border border-white/85 bg-white/68 shadow-[0_8px_24px_-10px_rgba(37,99,235,0.09)] backdrop-blur-xl xl:flex"
          >
            <div className="flex shrink-0 items-center justify-between border-b border-white/80 px-3.5 py-2.5">
              <span className="text-[12px] font-bold tracking-wide text-[#0F172A] uppercase">{rightTitle}</span>
              <button
                type="button"
                onClick={() => setShowRightDesktop(false)}
                aria-label={`Collapse ${rightTitle}`}
                className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-md text-[#64748B] hover:bg-white/80 hover:text-[#0F172A]"
              >
                <PanelRight className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-3.5">{rightPanel}</div>
          </aside>
        ) : null}
      </div>

      {/* Responsive Drawers for <xl */}
      {mobileDrawer ? (
        <div className="fixed inset-0 z-50 flex justify-end xl:hidden">
          <div
            aria-hidden="true"
            onClick={() => setMobileDrawer(null)}
            className="fixed inset-0 bg-[#0F172A]/25 backdrop-blur-xs"
          />
          <div className="relative z-10 flex h-full w-full max-w-[360px] flex-col border-l border-white/85 bg-[#F8FAFC]/95 shadow-2xl backdrop-blur-xl">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-4 py-3">
              <span className="text-[13px] font-bold text-[#0F172A]">
                {mobileDrawer === "left" ? leftTitle : rightTitle}
              </span>
              <button
                type="button"
                onClick={() => setMobileDrawer(null)}
                aria-label="Close drawer"
                className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#64748B]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-4">
              {mobileDrawer === "left" ? leftPanel : rightPanel}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
