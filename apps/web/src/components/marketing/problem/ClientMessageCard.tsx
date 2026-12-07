"use client";

import { motion } from "framer-motion";
import { MessageSquare } from "lucide-react";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { cn } from "@/lib/utils/cn";

export interface ClientMessageCardProps {
  quote: string;
  timestamp: string;
  clientLabel?: string;
  className?: string;
}

/**
 * Translucent glassmorphic client message card for Problem Storytelling.
 * Inner Framer Motion wrapper is isolated from outer GSAP ScrollTrigger transforms.
 */
export function ClientMessageCard({ quote, timestamp, clientLabel = "Client", className }: ClientMessageCardProps) {
  const reducedMotion = useReducedMotion();

  const hoverProps = reducedMotion
    ? {}
    : {
        whileHover: { y: -3, scale: 1.015 },
        transition: { duration: 0.2, ease: [0.22, 1, 0.36, 1] as const },
      };

  return (
    <motion.article
      {...hoverProps}
      className={cn(
        "relative rounded-2xl border border-white/85 p-4 text-left backdrop-blur-xl",
        "bg-[linear-gradient(145deg,rgba(255,255,255,0.76)_0%,rgba(230,238,246,0.54)_100%)]",
        "shadow-[0_12px_32px_rgba(36,56,85,0.08),inset_0_1px_0_rgba(255,255,255,0.85)]",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-6 w-6 items-center justify-center rounded-lg border border-[rgba(170,183,197,0.38)] bg-[rgba(230,238,246,0.75)] text-[#527FA8]">
            <MessageSquare className="h-3.5 w-3.5" strokeWidth={2} />
          </span>
          <span className="text-[11.5px] font-semibold text-[#0f172a]">{clientLabel}</span>
        </div>
        <span className="font-mono text-[10px] text-slate-500">{timestamp}</span>
      </div>

      <p className="mt-2.5 text-[14px] leading-snug font-medium text-[#0f172a] sm:text-[14.5px]">
        &ldquo;{quote}&rdquo;
      </p>
    </motion.article>
  );
}
