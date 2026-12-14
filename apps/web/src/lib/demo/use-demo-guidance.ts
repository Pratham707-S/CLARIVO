"use client";

import { useEffect, useState } from "react";
import { clarivoApi } from "@/lib/api/endpoints";

export interface DemoGuidanceContext {
  isDemo: boolean;
  role: "DEVELOPER" | "CLIENT" | null;
  pairedPath: string | null;
}

/**
 * Read-only hook that checks whether the current session is an active Judge Demo
 * so contextual guidance can offer authorized cross-portal links only in demo mode.
 */
export function useDemoGuidanceContext(): DemoGuidanceContext {
  const [ctx, setCtx] = useState<DemoGuidanceContext>({
    isDemo: false,
    role: null,
    pairedPath: null,
  });

  useEffect(() => {
    let alive = true;
    void clarivoApi.demo
      .active()
      .then((res) => {
        if (!alive) return;
        if (res.active) {
          setCtx({
            isDemo: true,
            role: res.role ?? null,
            pairedPath: res.pairedPath ?? null,
          });
        }
      })
      .catch(() => {
        // Non-demo or unauthenticated state
      });
    return () => {
      alive = false;
    };
  }, []);

  return ctx;
}
