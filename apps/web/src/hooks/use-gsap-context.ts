"use client";

import { useEffect, useRef, type DependencyList, type RefObject } from "react";
import { ensureGsapRegistered, gsap } from "@/lib/animations/gsap-setup";
import { useReducedMotion } from "./use-reduced-motion";

export type GsapScopeCallback = (context: { gsap: typeof gsap; reducedMotion: boolean }) => void;

/**
 * Safely scopes GSAP animations to a container ref and reverts them on unmount.
 */
export function useGsapContext<T extends HTMLElement = HTMLDivElement>(
  callback: GsapScopeCallback,
  deps: DependencyList = [],
): RefObject<T | null> {
  const scopeRef = useRef<T | null>(null);
  const callbackRef = useRef<GsapScopeCallback>(callback);
  callbackRef.current = callback;
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    if (!scopeRef.current || !ensureGsapRegistered()) return;

    const ctx = gsap.context(() => {
      callbackRef.current({ gsap, reducedMotion });
    }, scopeRef);

    return () => {
      ctx.revert();
    };
  }, [reducedMotion, ...deps]);

  return scopeRef;
}
