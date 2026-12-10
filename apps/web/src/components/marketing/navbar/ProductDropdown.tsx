"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, FileText, MessageSquare, Send, ShieldCheck, Sparkles, Workflow } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { cn } from "@/lib/utils/cn";

export const PRODUCT_CAPABILITIES = [
  {
    title: "Discovery Studio",
    description: "Convert client messages into structured, evidence-gated requirements.",
    href: "#discovery-studio",
    icon: Sparkles,
  },
  {
    title: "Living Blueprint",
    description: "Visualize confirmed scope, dependencies, and system structure.",
    href: "#living-blueprint",
    icon: Workflow,
  },
  {
    title: "AI Analyst",
    description: "Ask project-specific questions grounded in client evidence.",
    href: "#ai-analyst",
    icon: MessageSquare,
  },
  {
    title: "Client Interviews",
    description: "Run adaptive clarification follow-ups via web or Telegram.",
    href: "#client-interviews",
    icon: Send,
  },
  {
    title: "Project Readiness",
    description: "Verify whether scope is complete or what decisions are blocking.",
    href: "#project-readiness",
    icon: ShieldCheck,
  },
  {
    title: "Project Brief",
    description: "Generate, review, and export an actionable project brief.",
    href: "#project-brief",
    icon: FileText,
  },
] as const;

export function ProductDropdown() {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handlePointerDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handlePointerDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        aria-controls={menuId}
        aria-haspopup="menu"
        onClick={() => setOpen((prev) => !prev)}
        className={cn(
          "inline-flex cursor-pointer items-center gap-1 rounded-md py-1 text-[14px] font-medium transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600",
          open ? "text-[#2563eb]" : "text-[#334155] hover:text-[#2563eb]",
        )}
      >
        <span>Product</span>
        <motion.span
          animate={{ rotate: open ? 180 : 0 }}
          transition={reducedMotion ? { duration: 0 } : { duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          className="inline-flex items-center"
        >
          <ChevronDown className="h-3.5 w-3.5 opacity-75" strokeWidth={2} />
        </motion.span>
      </button>

      <AnimatePresence>
        {open ? (
          <motion.div
            id={menuId}
            role="menu"
            aria-label="Product capabilities"
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.98 }}
            animate={reducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 6, scale: 0.98 }}
            transition={reducedMotion ? { duration: 0.05 } : { duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="absolute top-full left-1/2 z-50 mt-3 w-[min(540px,calc(100vw-2rem))] -translate-x-1/2 rounded-2xl border border-white/90 bg-white/85 p-3 shadow-[0_22px_50px_-14px_rgba(37,99,235,0.18),0_4px_16px_-4px_rgba(15,23,42,0.06)] backdrop-blur-xl"
          >
            <div className="grid grid-cols-2 gap-1.5">
              {PRODUCT_CAPABILITIES.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.title}
                    role="menuitem"
                    href={item.href}
                    onClick={() => setOpen(false)}
                    className="group flex items-start gap-3 rounded-xl p-3 transition-colors duration-150 hover:bg-blue-50/75 focus-visible:bg-blue-50/75 focus-visible:outline-2 focus-visible:outline-blue-600"
                  >
                    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-blue-100/90 bg-white/90 text-[#2563eb] shadow-xs transition-colors group-hover:border-blue-200 group-hover:text-[#4f46e5]">
                      <Icon className="h-4 w-4" strokeWidth={1.85} />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[13.5px] font-semibold text-[#0f172a] transition-colors group-hover:text-[#2563eb]">
                        {item.title}
                      </p>
                      <p className="mt-0.5 text-[12px] leading-snug text-slate-500">{item.description}</p>
                    </div>
                  </Link>
                );
              })}
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
