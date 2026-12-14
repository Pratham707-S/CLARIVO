"use client";

import Lenis from "lenis";
import { ensureGsapRegistered, gsap, prefersReducedMotion, ScrollTrigger } from "./gsap-setup";

export interface LenisController {
  instance: Lenis | null;
  destroy: () => void;
}

/**
 * Initializes Lenis smooth scrolling synchronized with GSAP ScrollTrigger.
 * Not enabled globally during Phase 00; opt-in only for playground testing.
 */
export function createLenisController(enabled: boolean): LenisController {
  if (!enabled || typeof window === "undefined" || prefersReducedMotion()) {
    return {
      instance: null,
      destroy: () => undefined,
    };
  }

  ensureGsapRegistered();

  const lenis = new Lenis({
    duration: 1.1,
    smoothWheel: true,
    touchMultiplier: 1.5,
  });

  const onScroll = () => {
    ScrollTrigger.update();
  };

  const onTick = (time: number) => {
    lenis.raf(time * 1000);
  };

  lenis.on("scroll", onScroll);
  gsap.ticker.add(onTick);
  gsap.ticker.lagSmoothing(0);

  return {
    instance: lenis,
    destroy: () => {
      lenis.off("scroll", onScroll);
      gsap.ticker.remove(onTick);
      lenis.destroy();
    },
  };
}
