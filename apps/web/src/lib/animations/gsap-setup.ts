"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { designTokens } from "@/config/design-tokens";

let isRegistered = false;

/**
 * Registers GSAP plugins once on the client and sets baseline defaults.
 * Safe to call repeatedly; no-ops during SSR.
 */
export function ensureGsapRegistered(): boolean {
  if (typeof window === "undefined") return false;
  if (!isRegistered) {
    gsap.registerPlugin(ScrollTrigger);
    gsap.defaults({
      duration: designTokens.animation.durations.normal,
      ease: designTokens.animation.easings.standard,
    });
    isRegistered = true;
  }
  return true;
}

/**
 * Checks whether the user prefers reduced motion.
 * Always returns false during SSR to prevent hydration mismatches.
 */
export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Creates a GSAP MatchMedia instance configured with CLARIVO breakpoints.
 */
export function createResponsiveMatchMedia(): gsap.MatchMedia | null {
  if (!ensureGsapRegistered()) return null;
  return gsap.matchMedia();
}

export const gsapBreakpoints = {
  mobile: `(max-width: ${designTokens.breakpoints.md - 1}px)`,
  tablet: `(min-width: ${designTokens.breakpoints.md}px) and (max-width: ${designTokens.breakpoints.lg - 1}px)`,
  desktop: `(min-width: ${designTokens.breakpoints.lg}px)`,
  reducedMotion: "(prefers-reduced-motion: reduce)",
} as const;

export { gsap, ScrollTrigger };
