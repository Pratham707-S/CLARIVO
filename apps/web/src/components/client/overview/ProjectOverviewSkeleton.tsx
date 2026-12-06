"use client";

import { GlassCard } from "@/components/dashboard/glass-primitives";

export function ProjectOverviewSkeleton() {
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <GlassCard strong className="animate-pulse p-6">
        <div className="h-5 w-32 rounded-full bg-slate-200/80" />
        <div className="mt-3 h-7 w-64 rounded-lg bg-slate-200/80" />
        <div className="mt-2 h-4 w-full max-w-xl rounded bg-slate-200/70" />
        <div className="mt-4 flex gap-4">
          <div className="h-4 w-28 rounded bg-slate-200/70" />
          <div className="h-4 w-28 rounded bg-slate-200/70" />
        </div>
      </GlassCard>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <GlassCard key={i} className="animate-pulse p-5">
            <div className="h-4 w-28 rounded bg-slate-200/70" />
            <div className="mt-3 h-8 w-14 rounded bg-slate-200/80" />
          </GlassCard>
        ))}
      </div>

      <GlassCard className="animate-pulse p-6">
        <div className="h-5 w-40 rounded bg-slate-200/80" />
        <div className="mt-4 h-12 w-full rounded-xl bg-slate-200/60" />
      </GlassCard>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <GlassCard className="h-48 animate-pulse p-6">
          <div className="h-5 w-36 rounded bg-slate-200/80" />
          <div className="mt-4 space-y-2">
            <div className="h-4 w-full rounded bg-slate-200/60" />
            <div className="h-4 w-4/5 rounded bg-slate-200/60" />
          </div>
        </GlassCard>
        <GlassCard className="h-48 animate-pulse p-6">
          <div className="h-5 w-36 rounded bg-slate-200/80" />
          <div className="mt-4 space-y-2">
            <div className="h-4 w-full rounded bg-slate-200/60" />
            <div className="h-4 w-4/5 rounded bg-slate-200/60" />
          </div>
        </GlassCard>
      </div>
    </div>
  );
}
