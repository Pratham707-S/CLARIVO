"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertCircle, CheckCircle2, FileText, MessageSquareText, X } from "lucide-react";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { cn } from "@/lib/utils/cn";
import { DEMO_PROJECT } from "./showcase-data";

const SIDE_TRANSITION = {
  duration: 0.34,
  ease: [0.22, 1, 0.36, 1] as const,
};

/**
 * Left floating Client Request glass card.
 * Heading and quote remain fully visible; expands on hover, focus, or tap to reveal detected gaps.
 */
export function ClientRequestCard() {
  const [hovered, setHovered] = useState(false);
  const [pinnedOpen, setPinnedOpen] = useState(false);
  const reducedMotion = useReducedMotion();

  const isExpanded = hovered || pinnedOpen;

  return (
    <div className="relative h-full lg:perspective-[1100px]">
      <motion.div
        role="button"
        tabIndex={0}
        aria-expanded={isExpanded}
        aria-label="Client Request demonstration card"
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onFocus={() => setHovered(true)}
        onBlur={() => setHovered(false)}
        onClick={() => setPinnedOpen((prev) => !prev)}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            setPinnedOpen((prev) => !prev);
          } else if (event.key === "Escape") {
            setPinnedOpen(false);
            setHovered(false);
          }
        }}
        animate={
          reducedMotion
            ? { opacity: 1 }
            : isExpanded
              ? { x: -24, y: -10, rotateY: 0, rotateZ: 0, scale: 1.03 }
              : { x: 0, y: 0, rotateY: 12, rotateZ: -3, scale: 1 }
        }
        transition={reducedMotion ? { duration: 0.05 } : SIDE_TRANSITION}
        style={{ zIndex: isExpanded ? 30 : 5 }}
        className={cn(
          "relative cursor-pointer rounded-2xl border p-4 text-left transition-shadow duration-300 focus-visible:outline-2 focus-visible:outline-[#759FC8] lg:pr-6",
          "bg-[linear-gradient(145deg,rgba(255,255,255,0.78)_0%,rgba(230,238,246,0.58)_100%)] backdrop-blur-xl",
          isExpanded
            ? "border-white shadow-[0_18px_40px_rgba(36,56,85,0.12),inset_0_1px_0_rgba(255,255,255,0.9)]"
            : "border-white/85 shadow-[0_12px_32px_rgba(36,56,85,0.08),inset_0_1px_0_rgba(255,255,255,0.85)]",
        )}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-[rgba(170,183,197,0.38)] bg-[rgba(230,238,246,0.75)] text-[#527FA8]">
            <MessageSquareText className="h-3.5 w-3.5" strokeWidth={2} />
          </span>
          {pinnedOpen ? (
            <button
              type="button"
              aria-label="Close Client Request details"
              onClick={(event) => {
                event.stopPropagation();
                setPinnedOpen(false);
                setHovered(false);
              }}
              className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-white/80 text-slate-500 hover:text-slate-900 lg:hidden"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>

        <h3 className="mt-2.5 text-[13.5px] font-bold text-[#0f172a]">Client Request</h3>
        <p className="mt-1 text-[11.5px] leading-relaxed text-slate-600">&ldquo;{DEMO_PROJECT.clientQuote}&rdquo;</p>

        <AnimatePresence initial={false}>
          {isExpanded ? (
            <motion.div
              initial={reducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
              animate={reducedMotion ? { opacity: 1 } : { opacity: 1, height: "auto" }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
              transition={reducedMotion ? { duration: 0.05 } : { duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="overflow-hidden"
            >
              <div className="mt-3 space-y-1.5 border-t border-blue-200/60 pt-2.5 text-[11px] text-slate-600">
                <p className="font-mono text-[9.5px] font-semibold uppercase tracking-wider text-[#2563eb]">
                  Detected Information Gaps
                </p>
                {DEMO_PROJECT.detectedGaps.map((gap) => (
                  <div key={gap} className="flex items-start gap-1.5">
                    <AlertCircle className="mt-0.5 h-3 w-3 shrink-0 text-amber-500" />
                    <span className="leading-snug">{gap}</span>
                  </div>
                ))}
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}

/**
 * Right floating Project Brief glass card.
 * Heading and readable brief content remain fully visible; expands on hover, focus, or tap.
 */
export function ProjectBriefCard() {
  const [hovered, setHovered] = useState(false);
  const [pinnedOpen, setPinnedOpen] = useState(false);
  const reducedMotion = useReducedMotion();

  const isExpanded = hovered || pinnedOpen;

  return (
    <div className="relative h-full lg:perspective-[1100px]">
      <motion.div
        role="button"
        tabIndex={0}
        aria-expanded={isExpanded}
        aria-label="Project Brief demonstration card"
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onFocus={() => setHovered(true)}
        onBlur={() => setHovered(false)}
        onClick={() => setPinnedOpen((prev) => !prev)}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            setPinnedOpen((prev) => !prev);
          } else if (event.key === "Escape") {
            setPinnedOpen(false);
            setHovered(false);
          }
        }}
        animate={
          reducedMotion
            ? { opacity: 1 }
            : isExpanded
              ? { x: 24, y: -10, rotateY: 0, rotateZ: 0, scale: 1.03 }
              : { x: 0, y: 0, rotateY: -12, rotateZ: 3, scale: 1 }
        }
        transition={reducedMotion ? { duration: 0.05 } : SIDE_TRANSITION}
        style={{ zIndex: isExpanded ? 30 : 5 }}
        className={cn(
          "relative cursor-pointer rounded-2xl border p-4 text-left transition-shadow duration-300 focus-visible:outline-2 focus-visible:outline-[#759FC8] lg:pl-6",
          "bg-[linear-gradient(145deg,rgba(255,255,255,0.78)_0%,rgba(230,238,246,0.58)_100%)] backdrop-blur-xl",
          isExpanded
            ? "border-white shadow-[0_18px_40px_rgba(36,56,85,0.12),inset_0_1px_0_rgba(255,255,255,0.9)]"
            : "border-white/85 shadow-[0_12px_32px_rgba(36,56,85,0.08),inset_0_1px_0_rgba(255,255,255,0.85)]",
        )}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-[rgba(170,183,197,0.38)] bg-[rgba(230,238,246,0.75)] text-[#527FA8]">
            <FileText className="h-3.5 w-3.5" strokeWidth={2} />
          </span>
          {pinnedOpen ? (
            <button
              type="button"
              aria-label="Close Project Brief details"
              onClick={(event) => {
                event.stopPropagation();
                setPinnedOpen(false);
                setHovered(false);
              }}
              className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-white/80 text-slate-500 hover:text-slate-900 lg:hidden"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>

        <h3 className="mt-2.5 text-[13.5px] font-bold text-[#111827]">Project Brief</h3>
        <p className="mt-1 text-[11.5px] font-semibold text-[#527FA8]">{DEMO_PROJECT.title}</p>
        <p className="mt-0.5 text-[11px] leading-snug text-slate-600">{DEMO_PROJECT.objective}</p>

        <AnimatePresence initial={false}>
          {isExpanded ? (
            <motion.div
              initial={reducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
              animate={reducedMotion ? { opacity: 1 } : { opacity: 1, height: "auto" }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
              transition={reducedMotion ? { duration: 0.05 } : { duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="overflow-hidden"
            >
              <div className="mt-3 space-y-2 border-t border-[rgba(170,183,197,0.35)] pt-2.5 text-[11px] text-[#475569]">
                <div>
                  <p className="font-mono text-[9.5px] font-semibold uppercase tracking-wider text-[#527FA8]">
                    Confirmed &amp; Deliverables
                  </p>
                  {DEMO_PROJECT.deliverables.map((item) => (
                    <div key={item} className="mt-1 flex items-start gap-1.5 font-medium text-[#0f172a]">
                      <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-emerald-600" />
                      <span className="leading-snug">{item}</span>
                    </div>
                  ))}
                </div>
                <div>
                  <p className="font-mono text-[9.5px] font-semibold uppercase tracking-wider text-amber-600">
                    Open Decisions
                  </p>
                  {DEMO_PROJECT.openDecisions.map((item) => (
                    <p key={item} className="mt-0.5 text-[10.5px] leading-snug text-slate-600">
                      • {item}
                    </p>
                  ))}
                </div>
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}
