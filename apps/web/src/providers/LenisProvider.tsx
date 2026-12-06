"use client";

import { useEffect, type ReactNode } from "react";
import { createLenisController } from "@/lib/animations/lenis";

interface LenisProviderProps {
  children: ReactNode;
  /**
   * Smooth scrolling is intentionally disabled by default until the
   * animation playground has been tested.
   */
  enabled?: boolean;
}

export function LenisProvider({ children, enabled = false }: LenisProviderProps) {
  useEffect(() => {
    const controller = createLenisController(enabled);
    return () => {
      controller.destroy();
    };
  }, [enabled]);

  return <>{children}</>;
}
