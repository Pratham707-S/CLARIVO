import { AlertCircle } from "lucide-react";

/**
 * Central frosted-glass Problem Reveal card shown at Stage D (80–100%).
 */
export function ProblemRevealCard() {
  return (
    <div className="relative mx-auto w-full max-w-[540px]">
      {/* Subtle luminous glacier-lavender ambient glow behind the panel */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-6 rounded-[36px] bg-[radial-gradient(ellipse_at_50%_50%,rgba(184,201,222,0.24)_0%,rgba(169,174,200,0.14)_45%,transparent_75%)] blur-2xl"
      />

      <div className="relative rounded-[28px] border border-white/85 bg-[linear-gradient(145deg,rgba(255,255,255,0.78)_0%,rgba(230,238,246,0.58)_100%)] p-6 text-center shadow-[0_14px_36px_rgba(36,56,85,0.09),inset_0_1px_0_rgba(255,255,255,0.88)] backdrop-blur-2xl sm:p-8">
        <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-200/90 bg-amber-50/85 px-3 py-1 text-[12px] font-semibold text-amber-800">
          <AlertCircle className="h-3.5 w-3.5 text-amber-600" strokeWidth={2.1} />
          <span>4 unresolved decisions.</span>
        </div>

        <h3 className="mt-4 text-[26px] font-extrabold tracking-[-0.03em] text-[#0f172a] sm:text-[32px]">
          What exactly are we building?
        </h3>

        <p className="mt-3 text-[15px] font-medium text-slate-600 sm:text-[16px]">
          The problem isn&apos;t the idea. It&apos;s the missing clarity.
        </p>
      </div>
    </div>
  );
}
