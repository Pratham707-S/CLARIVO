"use client";

import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

export interface GlassCardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  strong?: boolean;
}

/**
 * Reusable translucent blue-lavender frosted glass card for the CLARIVO Dashboard.
 * Uses reference-matching 16-20px panel radii, thin luminous edges, and natural layered shadows.
 */
export function GlassCard({ children, className, strong = false, ...props }: GlassCardProps) {
  return (
    <div
      className={cn(
        "relative rounded-[18px] border border-white/85 backdrop-blur-xl",
        strong
          ? "bg-[linear-gradient(145deg,rgba(245,247,255,0.78)_0%,rgba(238,242,255,0.62)_55%,rgba(221,214,254,0.42)_100%)] shadow-[0_18px_42px_-14px_rgba(37,99,235,0.16),inset_0_1px_0_rgba(255,255,255,0.92)]"
          : "bg-[linear-gradient(145deg,rgba(245,247,255,0.68)_0%,rgba(238,242,255,0.52)_60%,rgba(221,214,254,0.34)_100%)] shadow-[0_12px_30px_-12px_rgba(37,99,235,0.13),inset_0_1px_0_rgba(255,255,255,0.88)]",
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export interface GradientButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  children: ReactNode;
  size?: "sm" | "md";
}

/**
 * Reusable blue-purple gradient action button for the CLARIVO Dashboard.
 */
export function GradientButton({
  children,
  className,
  size = "md",
  type = "button",
  disabled,
  ...props
}: GradientButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled}
      className={cn(
        "inline-flex cursor-pointer items-center justify-center gap-2 rounded-[10px] font-semibold text-white",
        "bg-[linear-gradient(135deg,#2563EB_0%,#7047EB_100%)]",
        "shadow-[0_8px_20px_-6px_rgba(37,99,235,0.45),inset_0_1px_0_rgba(255,255,255,0.28)]",
        "transition-all duration-200 hover:-translate-y-0.5 hover:brightness-105 hover:shadow-[0_12px_26px_-6px_rgba(112,71,235,0.5)]",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]",
        "disabled:cursor-not-allowed disabled:opacity-55 disabled:hover:translate-y-0",
        size === "sm" ? "px-3.5 py-2 text-[12.5px]" : "px-4 py-2 text-[13.5px]",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}
