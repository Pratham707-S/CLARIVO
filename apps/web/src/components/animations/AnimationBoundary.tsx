"use client";

import type { ReactNode } from "react";
import { useGsapContext, type GsapScopeCallback } from "@/hooks/use-gsap-context";
import { cn } from "@/lib/utils/cn";

interface AnimationBoundaryProps {
  children: ReactNode;
  className?: string;
  onMount?: GsapScopeCallback;
}

/**
 * Client-side animation boundary that scopes GSAP animations to a wrapper element
 * and guarantees cleanup on unmount.
 */
export function AnimationBoundary({ children, className, onMount }: AnimationBoundaryProps) {
  const ref = useGsapContext<HTMLDivElement>(
    (context) => {
      onMount?.(context);
    },
    [onMount],
  );

  return (
    <div ref={ref} className={cn(className)}>
      {children}
    </div>
  );
}
