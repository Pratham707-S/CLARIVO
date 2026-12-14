"use client";

import { useState } from "react";
import { ArrowRight, Calendar, MessageSquare, MessageSquareText } from "lucide-react";
import type { ProjectSourceMessage } from "@/lib/api/endpoints";
import { GlassCard } from "@/components/dashboard/glass-primitives";

export interface ClientRequestCardProps {
  messages: ProjectSourceMessage[];
  highlightedQuote?: string | null;
  highlightedMessageId?: string | null;
  onOpenConversation: () => void;
}

function formatChannelLabel(channel?: string): string {
  const normalized = (channel ?? "website").toLowerCase();
  if (normalized.includes("telegram")) return "Source: Telegram";
  if (normalized.includes("manual")) return "Source: Manual Analysis";
  return "Source: Website";
}

function renderMessageWithHighlight(text: string, quote: string | null | undefined) {
  const cleanQuote = quote?.trim();
  if (!cleanQuote) return text;
  const idx = text.toLowerCase().indexOf(cleanQuote.toLowerCase());
  if (idx === -1) return text;

  const before = text.slice(0, idx);
  const match = text.slice(idx, idx + cleanQuote.length);
  const after = text.slice(idx + cleanQuote.length);

  return (
    <>
      {before}
      <mark className="rounded bg-[#DDD6FE]/80 px-1 py-0.5 font-semibold text-[#10152E]">{match}</mark>
      {after}
    </>
  );
}

export function ClientRequestCard({
  messages,
  highlightedQuote,
  highlightedMessageId,
  onOpenConversation,
}: ClientRequestCardProps) {
  const [expanded, setExpanded] = useState(false);

  const primaryMessage =
    (highlightedMessageId ? messages.find((m) => m.id === highlightedMessageId) : undefined) ?? messages[0];

  const isLong = Boolean(primaryMessage && primaryMessage.content.length > 260);
  const displayContent =
    primaryMessage && isLong && !expanded && !highlightedQuote
      ? `${primaryMessage.content.slice(0, 260)}...`
      : primaryMessage?.content;

  return (
    <GlassCard className="flex flex-col justify-between p-5">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/90 bg-white/75 text-[#2563EB] shadow-2xs">
              <MessageSquare className="h-4 w-4" />
            </span>
            <h2 className="text-[15px] font-bold text-[#10152E]">Client Request</h2>
          </div>

          {primaryMessage ? (
            <span className="rounded-full border border-white/90 bg-[#EEF2FF]/90 px-3 py-1 text-[11.5px] font-semibold text-[#5B47D6]">
              {formatChannelLabel(primaryMessage.channel)}
            </span>
          ) : null}
        </div>

        {/* Original Client Message Quote Surface */}
        {primaryMessage ? (
          <div className="relative mt-4 rounded-[18px] border border-white/90 bg-[linear-gradient(145deg,rgba(238,242,255,0.72)_0%,rgba(221,214,254,0.45)_100%)] p-5 shadow-[inset_0_1px_1px_rgba(255,255,255,0.9)]">
            <span aria-hidden="true" className="block font-serif text-3xl leading-none text-[#7047EB]/35 select-none">
              &ldquo;
            </span>
            <p className="mt-1 whitespace-pre-wrap text-[14.5px] leading-[1.6] font-medium text-[#10152E]">
              {displayContent ? renderMessageWithHighlight(displayContent, highlightedQuote) : null}
            </p>
            {isLong && !highlightedQuote ? (
              <button
                type="button"
                onClick={() => setExpanded((prev) => !prev)}
                className="mt-2 cursor-pointer text-[12px] font-semibold text-[#2563EB] hover:underline"
              >
                {expanded ? "Show less" : "Expand full message"}
              </button>
            ) : null}
          </div>
        ) : (
          <div className="mt-4 rounded-[18px] border border-dashed border-[#2563EB]/25 bg-white/45 p-6 text-center">
            <p className="text-[13px] font-semibold text-[#10152E]">No client message recorded yet</p>
            <p className="mt-1 text-[12px] text-[#526080]">
              Submit a client request from Overview or share an AI interview link to capture messages here.
            </p>
          </div>
        )}
      </div>

      {/* Footer: Received Timestamp & Full Conversation Action */}
      <div className="mt-4 grid grid-cols-2 gap-3 border-t border-white/75 pt-3.5 text-[12px]">
        <div className="flex items-start gap-2">
          <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-[#526080]" />
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-[#526080]">Received</p>
            <p className="truncate font-semibold text-[#10152E]">
              {primaryMessage ? new Date(primaryMessage.createdAt).toLocaleString() : "—"}
            </p>
          </div>
        </div>

        <div className="flex items-start gap-2">
          <MessageSquareText className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB]" />
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-[#526080]">Conversation ({messages.length})</p>
            <button
              type="button"
              onClick={onOpenConversation}
              disabled={messages.length === 0}
              className="inline-flex cursor-pointer items-center gap-1 font-semibold text-[#2563EB] hover:underline disabled:cursor-not-allowed disabled:opacity-50"
            >
              <span>View Full Conversation</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </GlassCard>
  );
}
