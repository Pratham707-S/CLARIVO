"use client";

import { motion, useReducedMotion } from "framer-motion";
import { Code2, Sparkles } from "lucide-react";

interface RoleIllustrationProps {
  variant: "developer" | "client";
}

export function RoleIllustration({ variant }: RoleIllustrationProps) {
  const prefersReducedMotion = useReducedMotion();

  if (variant === "developer") {
    return (
      <div
        className="relative flex h-[185px] w-[235px] shrink-0 items-center justify-center select-none sm:h-[205px] sm:w-[255px]"
        style={{ perspective: "900px" }}
      >
        {/* Soft ambient ice-blue glow behind laptop */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-4 rounded-full bg-[radial-gradient(circle,rgba(96,165,250,0.28)_0%,rgba(165,180,252,0.12)_55%,transparent_75%)] blur-xl"
        />

        {/* 3D Tilted Laptop / Workspace */}
        <motion.div
          animate={prefersReducedMotion ? {} : { y: [0, -5, 0] }}
          transition={{ duration: 5, repeat: Infinity, ease: "easeInOut" }}
          className="relative"
          style={{ transform: "rotateY(-14deg) rotateX(6deg)" }}
        >
          {/* Screen */}
          <div className="relative h-[132px] w-[202px] overflow-hidden rounded-[16px] border border-white/90 bg-[linear-gradient(145deg,rgba(255,255,255,0.78)_0%,rgba(224,238,255,0.52)_55%,rgba(219,234,254,0.42)_100%)] p-3 shadow-[0_20px_40px_-14px_rgba(37,99,235,0.28),inset_0_1px_1px_rgba(255,255,255,0.95)] backdrop-blur-xl sm:h-[144px] sm:w-[218px]">
            {/* Glass reflection diagonal */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-10 -left-10 h-28 w-56 -rotate-12 bg-[linear-gradient(180deg,rgba(255,255,255,0.55)_0%,transparent_100%)]"
            />

            {/* Top window bar */}
            <div className="mb-2.5 flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-blue-400/80" />
                <span className="h-2 w-2 rounded-full bg-indigo-400/75" />
                <span className="h-2 w-2 rounded-full bg-violet-400/75" />
              </div>
              <span className="h-1.5 w-14 rounded-full bg-blue-300/50" />
            </div>

            {/* Split workspace panels */}
            <div className="grid grid-cols-[62px_1fr] gap-2">
              {/* Left sidebar */}
              <div className="space-y-1.5 rounded-lg border border-white/75 bg-white/50 p-1.5">
                <div className="flex items-center gap-1">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  <span className="h-1.5 flex-1 rounded-full bg-slate-300/80" />
                </div>
                <div className="flex items-center gap-1">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                  <span className="h-1.5 flex-1 rounded-full bg-slate-200/90" />
                </div>
                <div className="flex items-center gap-1">
                  <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />
                  <span className="h-1.5 w-3/4 rounded-full bg-slate-200/90" />
                </div>
                <div className="flex items-center gap-1">
                  <span className="h-1.5 w-1.5 rounded-full bg-violet-400" />
                  <span className="h-1.5 w-4/5 rounded-full bg-slate-200/80" />
                </div>
              </div>

              {/* Right analytics + requirements */}
              <div className="flex flex-col justify-between gap-2">
                <div className="rounded-lg border border-white/75 bg-white/55 p-2">
                  <div className="h-1.5 w-3/4 rounded-full bg-blue-400/55" />
                  <div className="mt-1.5 h-1.5 w-1/2 rounded-full bg-slate-300/75" />
                </div>

                <div className="flex items-end gap-1.5 rounded-lg border border-white/75 bg-white/50 px-2 pt-2 pb-1.5">
                  <div className="h-4 w-2.5 rounded-t-sm bg-blue-400/65" />
                  <div className="h-7 w-2.5 rounded-t-sm bg-blue-500/75" />
                  <div className="h-5 w-2.5 rounded-t-sm bg-indigo-400/75" />
                  <div className="h-8 w-2.5 rounded-t-sm bg-indigo-500/80" />
                  <div className="h-6 w-2.5 rounded-t-sm bg-violet-400/80" />
                </div>
              </div>
            </div>
          </div>

          {/* Laptop base */}
          <div className="mx-auto -mt-0.5 h-2.5 w-[224px] rounded-b-xl border border-white/90 bg-[linear-gradient(180deg,rgba(255,255,255,0.92)_0%,rgba(219,234,254,0.75)_100%)] shadow-[0_10px_24px_-6px_rgba(37,99,235,0.3)] sm:w-[242px]" />
        </motion.div>

        {/* Floating 3D Glass Code Badge */}
        <motion.div
          animate={prefersReducedMotion ? {} : { y: [0, 4, 0] }}
          transition={{ duration: 4.2, repeat: Infinity, ease: "easeInOut", delay: 0.35 }}
          className="absolute right-0 bottom-5 flex h-14 w-16 items-center justify-center rounded-2xl border border-white/95 bg-[linear-gradient(135deg,rgba(147,197,253,0.92)_0%,rgba(129,140,248,0.88)_100%)] text-white shadow-[0_16px_32px_-8px_rgba(59,130,246,0.45),inset_0_1px_1px_rgba(255,255,255,0.85)] backdrop-blur-md"
        >
          <Code2 className="h-7 w-7 stroke-[2.2]" />
        </motion.div>
      </div>
    );
  }

  return (
    <div
      className="relative flex h-[185px] w-[235px] shrink-0 items-center justify-center select-none sm:h-[205px] sm:w-[255px]"
      style={{ perspective: "900px" }}
    >
      {/* Soft ambient lavender glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-4 rounded-full bg-[radial-gradient(circle,rgba(167,139,250,0.28)_0%,rgba(147,197,253,0.14)_55%,transparent_75%)] blur-xl"
      />

      {/* Top-right 3D Lavender Speech Bubble */}
      <motion.div
        animate={prefersReducedMotion ? {} : { y: [0, -4, 0] }}
        transition={{ duration: 4.4, repeat: Infinity, ease: "easeInOut" }}
        style={{ transform: "rotateY(10deg)" }}
        className="absolute top-3 right-3 flex h-[54px] w-[124px] items-center justify-center gap-2 rounded-[18px] rounded-br-[6px] border border-white/90 bg-[linear-gradient(135deg,rgba(196,181,253,0.88)_0%,rgba(167,139,250,0.82)_100%)] shadow-[0_16px_32px_-12px_rgba(124,58,237,0.38),inset_0_1px_1px_rgba(255,255,255,0.85)] backdrop-blur-xl"
      >
        <span className="h-2 w-2 rounded-full bg-white/95" />
        <span className="h-2 w-2 rounded-full bg-white/80" />
        <span className="h-2 w-2 rounded-full bg-white/65" />
      </motion.div>

      {/* Middle-left Translucent Ice-Blue Message Bubble */}
      <motion.div
        animate={prefersReducedMotion ? {} : { y: [0, 4, 0] }}
        transition={{ duration: 4.8, repeat: Infinity, ease: "easeInOut", delay: 0.3 }}
        style={{ transform: "rotateY(8deg)" }}
        className="relative -left-7 top-1 flex w-[142px] flex-col gap-2 rounded-[20px] rounded-bl-[6px] border border-white/90 bg-[linear-gradient(145deg,rgba(255,255,255,0.84)_0%,rgba(224,238,255,0.68)_100%)] p-4 shadow-[0_18px_36px_-14px_rgba(37,99,235,0.24),inset_0_1px_1px_rgba(255,255,255,0.95)] backdrop-blur-xl"
      >
        <div className="h-2 w-4/5 rounded-full bg-blue-400/50" />
        <div className="h-2 w-3/5 rounded-full bg-slate-300/80" />
        <div className="h-2 w-2/3 rounded-full bg-indigo-300/60" />
      </motion.div>

      {/* Bottom-right Luminous AI Sparkle Card */}
      <motion.div
        animate={prefersReducedMotion ? {} : { y: [0, -5, 0] }}
        transition={{ duration: 4.1, repeat: Infinity, ease: "easeInOut", delay: 0.6 }}
        style={{ transform: "rotateY(12deg)" }}
        className="absolute right-2 bottom-3 flex h-[84px] w-[104px] items-center justify-center rounded-[22px] rounded-tr-[8px] border border-white/95 bg-[linear-gradient(145deg,rgba(238,242,255,0.88)_0%,rgba(221,214,254,0.78)_60%,rgba(196,181,253,0.7)_100%)] shadow-[0_20px_40px_-12px_rgba(112,71,235,0.34),inset_0_1px_1px_rgba(255,255,255,0.95)] backdrop-blur-xl"
      >
        <Sparkles className="h-9 w-9 text-[#5B47D6] drop-shadow-[0_2px_10px_rgba(112,71,235,0.28)]" />
      </motion.div>
    </div>
  );
}
