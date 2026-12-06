"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { useState, type ReactNode } from "react";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { cn } from "@/lib/utils/cn";

export interface NavLinkProps {
  href: string;
  children: ReactNode;
  className?: string;
  onClick?: () => void;
}

/**
 * Desktop navigation link with subtle blue-purple text transition and
 * animated Framer Motion underline on hover/focus.
 */
export function NavLink({ href, children, className, onClick }: NavLinkProps) {
  const [hovered, setHovered] = useState(false);
  const reducedMotion = useReducedMotion();

  return (
    <Link
      href={href}
      {...(onClick ? { onClick } : {})}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setHovered(true)}
      onBlur={() => setHovered(false)}
      className={cn(
        "relative inline-flex items-center py-1 text-[14px] font-medium text-[#334155] transition-colors duration-200 hover:text-[#2563eb] focus-visible:text-[#2563eb] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600 rounded-md",
        className,
      )}
    >
      <span>{children}</span>
      <motion.span
        aria-hidden="true"
        initial={false}
        animate={{
          scaleX: hovered ? 1 : 0,
          opacity: hovered ? 1 : 0,
        }}
        transition={reducedMotion ? { duration: 0 } : { duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
        style={{ originX: 0 }}
        className="pointer-events-none absolute right-0 -bottom-0.5 left-0 h-[1.5px] rounded-full bg-[linear-gradient(90deg,#2563eb_0%,#6366f1_100%)]"
      />
    </Link>
  );
}
