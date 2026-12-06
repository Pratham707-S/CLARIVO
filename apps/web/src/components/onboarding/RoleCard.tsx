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
  const isDeveloper = variant === "developer";

  return (
    <motion.section
      initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.45, delay, ease: [0.22, 1, 0.36, 1] }}
      whileHover={prefersReducedMotion ? {} : { y: -4 }}
      className={cn(
        "group relative flex flex-col justify-between overflow-hidden rounded-[30px] border p-7 sm:p-9",
        "backdrop-blur-2xl transition-all duration-300",
        isDeveloper
          ? "border-white/85 bg-[linear-gradient(135deg,rgba(235,245,255,0.52)_0%,rgba(224,238,255,0.36)_55%,rgba(219,234,254,0.28)_100%)] shadow-[0_24px_60px_-20px_rgba(37,99,235,0.22),inset_0_1px_1px_rgba(255,255,255,0.92)] hover:border-blue-300/90 hover:shadow-[0_30px_70px_-20px_rgba(37,99,235,0.3),inset_0_1px_1px_rgba(255,255,255,1)]"
          : "border-white/85 bg-[linear-gradient(135deg,rgba(243,240,255,0.52)_0%,rgba(237,233,254,0.36)_55%,rgba(232,226,255,0.28)_100%)] shadow-[0_24px_60px_-20px_rgba(112,71,235,0.2),inset_0_1px_1px_rgba(255,255,255,0.92)] hover:border-violet-300/90 hover:shadow-[0_30px_70px_-20px_rgba(112,71,235,0.28),inset_0_1px_1px_rgba(255,255,255,1)]",
      )}
    >
      {/* Subtle top-left glass specular sheen */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -left-24 h-56 w-72 rounded-full bg-[radial-gradient(circle,rgba(255,255,255,0.55)_0%,transparent_70%)] opacity-80 transition-opacity duration-300 group-hover:opacity-100"
      />

      <div className="relative z-10 flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
        {/* LEFT SIDE: Icon, Heading, Description, Highlights, CTA */}
        <div className="flex min-w-0 flex-1 flex-col">
          <div
            className={cn(
              "inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-white/90 shadow-[0_8px_20px_-8px_rgba(37,99,235,0.22),inset_0_1px_0_rgba(255,255,255,0.95)] backdrop-blur-md",
              isDeveloper ? "bg-blue-50/75 text-[#2563EB]" : "bg-violet-50/75 text-[#6D4AFF]",
            )}
          >
            {icon}
          </div>

          <h2 className="mt-5 font-display text-[30px] font-bold leading-[1.12] tracking-[-0.025em] text-[#10152E] sm:text-[34px]">
            {title}
          </h2>

          <p className="mt-2.5 max-w-[36ch] text-[15.5px] leading-[1.52] text-[#475569] sm:text-[16.5px]">
            {description}
          </p>

          <ul className="mt-5 space-y-2.5">
            {highlights.map((item) => (
              <li key={item} className="flex items-center gap-2.5 text-[15px] font-medium text-[#1e293b]">
                <CheckCircle2
                  className={cn("h-4.5 w-4.5 shrink-0", isDeveloper ? "text-[#3B82F6]" : "text-[#7C3AED]")}
                />
                <span className="sm:whitespace-nowrap">{item}</span>
              </li>
            ))}
          </ul>

          {/* Wide Pill CTA */}
          <div className="mt-7">
            <button
              type="button"
              onClick={onAction}
              disabled={loading}
              className={cn(
                "inline-flex h-[52px] w-full cursor-pointer items-center justify-center gap-2.5 rounded-full border border-white/85 px-7 text-[15.5px] font-semibold text-[#0F172A] transition-all duration-200 sm:w-auto sm:min-w-[260px]",
                isDeveloper
                  ? "bg-[linear-gradient(135deg,#DBEAFE_0%,#93C5FD_55%,#60A5FA_100%)] shadow-[0_12px_28px_-10px_rgba(59,130,246,0.45),inset_0_1px_1px_rgba(255,255,255,0.9)] hover:shadow-[0_16px_34px_-10px_rgba(59,130,246,0.55)]"
                  : "bg-[linear-gradient(135deg,#EDE9FE_0%,#DDD6FE_55%,#C4B5FD_100%)] shadow-[0_12px_28px_-10px_rgba(124,58,237,0.38),inset_0_1px_1px_rgba(255,255,255,0.9)] hover:shadow-[0_16px_34px_-10px_rgba(124,58,237,0.48)]",
                "hover:-translate-y-0.5 hover:brightness-[1.03] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]",
                "disabled:cursor-not-allowed disabled:opacity-65 disabled:hover:translate-y-0",
              )}
            >
              {loading ? (
                <>
                  <Loader2 className="h-4.5 w-4.5 animate-spin" />
                  <span>Checking access...</span>
                </>
              ) : (
                <>
                  <span>{ctaLabel}</span>
                  <ArrowRight className="h-4.5 w-4.5 transition-transform duration-200 group-hover:translate-x-1" />
                </>
              )}
            </button>
          </div>
        </div>

        {/* RIGHT SIDE: Large 3D Illustration */}
        <div className="flex items-center justify-center lg:justify-end">
          <RoleIllustration variant={variant} />
        </div>
      </div>

      {footerSlot ? <div className="relative z-10">{footerSlot}</div> : null}
    </motion.section>
  );
}
