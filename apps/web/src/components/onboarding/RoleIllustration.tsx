"use client";

import { motion, useReducedMotion } from "framer-motion";
import { Code2, FileCheck2, MessageSquare, Sparkles } from "lucide-react";

interface RoleIllustrationProps {
  variant: "developer" | "client";
}

export function RoleIllustration({ variant }: RoleIllustrationProps) {
  const prefersReducedMotion = useReducedMotion();

  if (variant === "developer") {
    return (
      <div className="relative flex h-32 w-36 shrink-0 items-center justify-center select-none sm:h-36 sm:w-44">
        <motion.div
          animate={prefersReducedMotion ? {} : { y: [0, -4, 0] }}
          transition={{ duration: 4.5, repeat: Infinity, ease: "easeInOut" }}
          className="relative w-36 rounded-2xl border border-white/90 bg-[linear-gradient(145deg,rgba(255,255,255,0.88)_0%,rgba(238,242,255,0.72)_100%)] p-2.5 shadow-[0_14px_30px_-12px_rgba(37,99,235,0.24),inset_0_1px_0_rgba(255,255,255,0.95)] backdrop-blur-md sm:w-40"
        >
          {/* Window dots */}
          <div className="mb-2 flex items-center gap-1">
            <span className="h-1.5 w-1.5 rounded-full bg-blue-400/70" />
            <span className="h-1.5 w-1.5 rounded-full bg-indigo-400/70" />
            <span className="h-1.5 w-1.5 rounded-full bg-violet-400/70" />
          </div>

          {/* Requirement rows */}
          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5 rounded-lg bg-white/80 px-2 py-1">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              <span className="h-1.5 flex-1 rounded-full bg-slate-200" />
            </div>
            <div className="flex items-center gap-1.5 rounded-lg bg-white/75 px-2 py-1">
              <span className="h-2 w-2 rounded-full bg-amber-400" />
              <span className="h-1.5 w-3/4 rounded-full bg-slate-200" />
            </div>
          </div>

          {/* Mini readiness bars */}
          <div className="mt-2.5 flex items-end gap-1.5 px-1">
            <div className="h-4 w-2.5 rounded-t bg-blue-400/55" />
            <div className="h-6 w-2.5 rounded-t bg-blue-500/65" />
            <div className="h-5 w-2.5 rounded-t bg-indigo-500/70" />
            <div className="h-7 w-2.5 rounded-t bg-violet-500/75" />
            <FileCheck2 className="ml-auto h-4 w-4 text-[#2563EB]" />
          </div>
        </motion.div>

        {/* Floating code badge */}
        <motion.div
          animate={prefersReducedMotion ? {} : { y: [0, 3, 0] }}
          transition={{ duration: 3.8, repeat: Infinity, ease: "easeInOut", delay: 0.4 }}
          className="absolute -right-1 bottom-2 flex h-10 w-10 items-center justify-center rounded-xl border border-white/90 bg-[linear-gradient(135deg,#2563EB_0%,#7047EB_100%)] text-white shadow-[0_10px_24px_-6px_rgba(37,99,235,0.45)]"
        >
          <Code2 className="h-5 w-5" />
        </motion.div>
      </div>
    );
  }

  return (
    <div className="relative flex h-32 w-36 shrink-0 items-center justify-center select-none sm:h-36 sm:w-44">
      {/* Top bubble */}
      <motion.div
        animate={prefersReducedMotion ? {} : { y: [0, -3, 0] }}
        transition={{ duration: 4.2, repeat: Infinity, ease: "easeInOut" }}
        className="absolute top-2 right-2 flex h-10 w-24 items-center justify-center gap-1.5 rounded-2xl rounded-br-md border border-white/90 bg-[linear-gradient(135deg,rgba(124,58,237,0.85)_0%,rgba(99,102,241,0.85)_100%)] px-3 shadow-[0_12px_24px_-10px_rgba(112,71,235,0.45)]"
      >
        <span className="h-1.5 w-1.5 rounded-full bg-white/90" />
        <span className="h-1.5 w-1.5 rounded-full bg-white/75" />
        <span className="h-1.5 w-1.5 rounded-full bg-white/60" />
      </motion.div>

      {/* Middle bubble */}
      <motion.div
        animate={prefersReducedMotion ? {} : { y: [0, 3, 0] }}
        transition={{ duration: 4.6, repeat: Infinity, ease: "easeInOut", delay: 0.3 }}
        className="relative -left-3 flex w-28 flex-col gap-1.5 rounded-2xl rounded-bl-md border border-white/90 bg-white/85 p-3 shadow-[0_14px_30px_-14px_rgba(37,99,235,0.25)] backdrop-blur-md"
      >
        <div className="flex items-center gap-1.5">
          <MessageSquare className="h-3.5 w-3.5 text-[#2563EB]" />
          <span className="h-1.5 flex-1 rounded-full bg-slate-300/80" />
        </div>
        <span className="h-1.5 w-4/5 rounded-full bg-slate-200/90" />
      </motion.div>

      {/* Sparkle AI bubble */}
      <motion.div
        animate={prefersReducedMotion ? {} : { y: [0, -4, 0] }}
        transition={{ duration: 4.0, repeat: Infinity, ease: "easeInOut", delay: 0.6 }}
        className="absolute right-1 bottom-2 flex h-12 w-14 items-center justify-center rounded-2xl rounded-tr-md border border-white/95 bg-[linear-gradient(145deg,rgba(238,242,255,0.92)_0%,rgba(221,214,254,0.82)_100%)] shadow-[0_12px_26px_-10px_rgba(112,71,235,0.3)] backdrop-blur-md"
      >
        <Sparkles className="h-5 w-5 text-[#7047EB]" />
      </motion.div>
    </div>
  );
}
