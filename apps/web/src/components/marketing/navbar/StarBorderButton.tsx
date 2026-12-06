"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import type { ReactNode } from "react";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { cn } from "@/lib/utils/cn";
import "./navbar.css";

export interface StarBorderButtonProps {
  children: ReactNode;
  href?: string;
  onClick?: () => void;
  className?: string;
  size?: "sm" | "md";
  showArrow?: boolean;
}

/**
 * Dark navy pill CTA inspired by React Bits Star Border with restrained
 * cyan-blue and violet perimeter highlights, subtle blue glow, and tactile motion.
 */
export function StarBorderButton({
  children,
  href,
  onClick,
  className,
  size = "md",
  showArrow = true,
}: StarBorderButtonProps) {
  const reducedMotion = useReducedMotion();

  const motionInteractionProps = reducedMotion
    ? {}
    : {
        whileHover: { y: -1.5 },
        whileTap: { scale: 0.985 },
      };

  const innerContent = (
    <motion.span
      {...motionInteractionProps}
      transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
      className={cn(
        "group relative inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/12 bg-[#182332] font-semibold text-white",
        "shadow-[0_4px_12px_rgba(17,24,39,0.12)] transition-all duration-200 hover:bg-[#223044] hover:shadow-[0_8px_20px_rgba(17,24,39,0.16)]",
        size === "sm" ? "px-4 py-2 text-[13px]" : "px-5 py-2.5 text-[13.5px]",
      )}
    >
      <span>{children}</span>
      {showArrow ? (
        <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
      ) : null}
    </motion.span>
  );

  if (href) {
    return (
      <Link
        href={href}
        className={cn(
          "inline-flex rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#759FC8]",
          className,
        )}
      >
        {innerContent}
      </Link>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "inline-flex cursor-pointer rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#759FC8]",
        className,
      )}
    >
      {innerContent}
    </button>
  );
}
