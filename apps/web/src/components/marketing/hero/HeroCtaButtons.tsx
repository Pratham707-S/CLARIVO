"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight, Play, Sparkles } from "lucide-react";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { cn } from "@/lib/utils/cn";
import "@/components/marketing/navbar/navbar.css";

export interface HeroPrimaryCtaProps {
  href?: string;
  onClick?: () => void;
  children: string;
}

/**
 * Blue-gradient primary hero CTA with restrained Star Border perimeter shimmer,
 * Sparkles + ArrowRight Lucide icons, and tactile Framer Motion hover/tap feedback.
 */
export function HeroPrimaryCta({ href = "/signup", onClick, children }: HeroPrimaryCtaProps) {
  const reducedMotion = useReducedMotion();

  const motionProps = reducedMotion
    ? {}
    : {
        whileHover: { y: -1.5 },
        whileTap: { scale: 0.985 },
      };

  const content = (
    <motion.span
      {...motionProps}
      transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
      className={cn(
        "group relative inline-flex items-center justify-center gap-2 rounded-xl border border-white/12 bg-[#182332] px-6 py-3 text-[14.5px] font-semibold text-white",
        "shadow-[0_4px_12px_rgba(17,24,39,0.12)] transition-all duration-200 hover:bg-[#223044] hover:shadow-[0_8px_20px_rgba(17,24,39,0.16)] sm:px-7 sm:py-3.5 sm:text-[15px]",
      )}
    >
      <Sparkles className="h-4 w-4 text-[#B8C9DE]" strokeWidth={2} />
      <span>{children}</span>
      <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" strokeWidth={2} />
    </motion.span>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="inline-flex cursor-pointer rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#759FC8]"
      >
        {content}
      </button>
    );
  }

  return (
    <Link
      href={href}
      className="inline-flex rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#759FC8]"
    >
      {content}
    </Link>
  );
}

export interface HeroSecondaryCtaProps {
  href?: string;
  onClick?: () => void;
  children: string;
}

/**
 * Translucent frosted-glass secondary hero CTA with thin luminous border and Lucide Play icon.
 */
export function HeroSecondaryCta({ href = "#how-it-works", onClick, children }: HeroSecondaryCtaProps) {
  const reducedMotion = useReducedMotion();

  const motionProps = reducedMotion
    ? {}
    : {
        whileHover: { y: -1.5 },
        whileTap: { scale: 0.985 },
      };

  const content = (
    <motion.span
      {...motionProps}
      transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
      className="group inline-flex items-center justify-center gap-2.5 rounded-xl border border-[rgba(170,183,197,0.45)] bg-[rgba(230,238,246,0.55)] px-6 py-3 text-[14.5px] font-semibold text-[#34465B] shadow-[0_4px_14px_rgba(36,56,85,0.06)] backdrop-blur-md transition-all duration-200 hover:border-[rgba(170,183,197,0.65)] hover:bg-[rgba(230,238,246,0.78)] sm:px-7 sm:py-3.5 sm:text-[15px]"
    >
      <span className="flex h-5 w-5 items-center justify-center rounded-full border border-[rgba(170,183,197,0.55)] bg-white/65 text-[#34465B] transition-colors group-hover:border-[#759FC8] group-hover:text-[#182332]">
        <Play className="ml-0.5 h-2.5 w-2.5 fill-current" strokeWidth={2} />
      </span>
      <span>{children}</span>
    </motion.span>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="inline-flex cursor-pointer rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#759FC8]"
      >
        {content}
      </button>
    );
  }

  return (
    <Link
      href={href}
      className="inline-flex rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#759FC8]"
    >
      {content}
    </Link>
  );
}
