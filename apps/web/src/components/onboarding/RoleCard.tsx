"use client";

import type { ReactNode } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, CheckCircle2, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { RoleIllustration } from "./RoleIllustration";

export interface RoleCardProps {
  variant: "developer" | "client";
  icon: ReactNode;
  title: string;
  description: string;
  highlights: string[];
  ctaLabel: string;
  loading?: boolean;
  onAction: () => void;
  delay?: number;
  footerSlot?: ReactNode;
}

export function RoleCard({
  variant,
  icon,
  title,
  description,
  highlights,
  ctaLabel,
  loading = false,
  onAction,
  delay = 0,
  footerSlot,
}: RoleCardProps) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <motion.section
      initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.45, delay, ease: [0.22, 1, 0.36, 1] }}
      whileHover={prefersReducedMotion ? {} : { y: -4 }}
      className={cn(
        "group relative flex flex-col justify-between overflow-hidden rounded-[24px] border border-white/90 p-6 sm:p-7",
        "bg-[linear-gradient(145deg,rgba(255,255,255,0.78)_0%,rgba(238,242,255,0.62)_55%,rgba(221,214,254,0.44)_100%)]",
        "shadow-[0_18px_46px_-18px_rgba(37,99,235,0.18),inset_0_1px_0_rgba(255,255,255,0.95)] backdrop-blur-xl",
        "transition-all duration-200 hover:border-blue-300/80 hover:shadow-[0_24px_56px_-18px_rgba(37,99,235,0.26),inset_0_1px_0_rgba(255,255,255,1)]",
      )}
    >
      {/* Top icon badge */}
      <div>
        <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/90 bg-white/80 text-[#2563EB] shadow-[0_6px_16px_-6px_rgba(37,99,235,0.2)]">
          {icon}
        </div>

        <h2 className="mt-4 font-display text-2xl font-bold tracking-[-0.02em] text-[#10152E] sm:text-[26px]">
          {title}
        </h2>

        <p className="mt-2 max-w-[38ch] text-[14.5px] leading-relaxed text-[#526080]">{description}</p>

        {/* Highlights + Illustration */}
        <div className="mt-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <ul className="space-y-2.5">
            {highlights.map((item) => (
              <li key={item} className="flex items-start gap-2.5 text-[13.5px] font-medium text-[#1e293b]">
                <CheckCircle2
                  className={cn(
                    "mt-0.5 h-4 w-4 shrink-0",
                    variant === "developer" ? "text-[#2563EB]" : "text-[#7047EB]",
                  )}
                />
                <span>{item}</span>
              </li>
            ))}
          </ul>

          <div className="self-center sm:self-end">
            <RoleIllustration variant={variant} />
          </div>
        </div>
      </div>

      {/* Primary CTA */}
      <div className="mt-6">
        <button
          type="button"
          onClick={onAction}
          disabled={loading}
          className={cn(
            "inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-full px-5 py-3 text-[14px] font-semibold text-white transition-all duration-200 sm:w-auto sm:min-w-[230px]",
            variant === "developer"
              ? "bg-[linear-gradient(135deg,#2563EB_0%,#4F46E5_100%)] shadow-[0_10px_24px_-6px_rgba(37,99,235,0.45),inset_0_1px_0_rgba(255,255,255,0.3)] hover:shadow-[0_14px_30px_-6px_rgba(37,99,235,0.55)]"
              : "bg-[linear-gradient(135deg,#4F46E5_0%,#7047EB_100%)] shadow-[0_10px_24px_-6px_rgba(112,71,235,0.42),inset_0_1px_0_rgba(255,255,255,0.3)] hover:shadow-[0_14px_30px_-6px_rgba(112,71,235,0.52)]",
            "hover:-translate-y-0.5 hover:brightness-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]",
            "disabled:cursor-not-allowed disabled:opacity-65 disabled:hover:translate-y-0",
          )}
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Checking access...</span>
            </>
          ) : (
            <>
              <span>{ctaLabel}</span>
              <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
            </>
          )}
        </button>

        {footerSlot}
      </div>
    </motion.section>
  );
}
