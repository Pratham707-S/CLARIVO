"use client";

import { CircleAlert, CircleCheck, CircleHelp, FileCheck, Sparkles } from "lucide-react";

export const PROCESSING_LABELS = [
  "Understanding context.",
  "Identifying requirement gaps.",
  "Organizing findings.",
  "Analysis complete.",
] as const;

const OUTPUT_CARDS = [
  {
    id: "confirmed",
    title: "Confirmed",
    body: "E-commerce website.",
    meta: "Source identified.",
    icon: CircleCheck,
    borderCls: "border-emerald-200/85",
    bgCls: "bg-[linear-gradient(145deg,rgba(255,255,255,0.78)_0%,rgba(236,253,245,0.68)_100%)]",
    badgeCls: "bg-emerald-100/85 text-emerald-700",
    iconCls: "text-emerald-600",
  },
  {
    id: "unclear",
    title: "Unclear",
    body: "Design preferences and delivery deadline.",
    meta: "Clarification needed.",
    icon: CircleHelp,
    borderCls: "border-amber-200/85",
    bgCls: "bg-[linear-gradient(145deg,rgba(255,255,255,0.78)_0%,rgba(255,251,235,0.68)_100%)]",
    badgeCls: "bg-amber-100/85 text-amber-700",
    iconCls: "text-amber-600",
  },
  {
    id: "missing",
    title: "Missing",
    body: "Budget and detailed scope.",
    meta: "Open decisions.",
    icon: CircleAlert,
    borderCls: "border-fuchsia-200/85",
    bgCls: "bg-[linear-gradient(145deg,rgba(255,255,255,0.78)_0%,rgba(250,245,255,0.68)_100%)]",
    badgeCls: "bg-fuchsia-100/80 text-fuchsia-700",
    iconCls: "text-fuchsia-600",
  },
] as const;

export interface ClarityIntelligenceStageProps {
  processingLabel: string;
}

/**
 * CLARIVO Intelligence & Clarity transformation overlay rendered inside the
 * single continuous Chapter 01 pinned storytelling scene.
 */
export function ClarityIntelligenceStage({ processingLabel }: ClarityIntelligenceStageProps) {
  return (
    <div data-clarity-layer className="relative flex w-full flex-col items-center">
      {/* Clarity Heading */}
      <div data-clarity-header className="mx-auto max-w-[660px] text-center">
        <h3 className="text-[30px] leading-[1.08] font-extrabold tracking-[-0.04em] text-[#0f172a] sm:text-[42px] lg:text-[48px]">
          From chaos to <span className="clarivo-gradient-accent">clarity.</span>
        </h3>
        <p className="mt-2 text-[14.5px] font-medium text-slate-600 sm:text-[16px]">
          Intelligence that connects every missing piece.
        </p>
      </div>

      {/* Phase A & B: Central Luminous Intelligence Sphere + Orbital Rings + Particles */}
      <div className="relative mt-5 flex flex-col items-center">
        <div data-clarity-core className="relative flex h-24 w-24 items-center justify-center sm:h-28 sm:w-28">
          {/* Ambient glow expansion (frosted ice-blue & soft lavender) */}
          <div
            data-core-glow
            aria-hidden="true"
            className="pointer-events-none absolute -inset-8 rounded-full bg-[radial-gradient(circle,rgba(184,201,222,0.36)_0%,rgba(169,174,200,0.24)_45%,transparent_75%)] blur-xl"
          />

          {/* Layered orbital energy rings */}
          <div
            data-core-ring="outer"
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-full border border-[#B8C9DE]/75 shadow-[0_0_18px_rgba(184,201,222,0.28)]"
          />
          <div
            data-core-ring="inner"
            aria-hidden="true"
            className="pointer-events-none absolute inset-2.5 rounded-full border border-[#A9AEC8]/70"
          />

          {/* Inward traveling particles */}
          <span
            data-core-particle
            aria-hidden="true"
            className="pointer-events-none absolute -top-3 left-2 h-2 w-2 rounded-full bg-[#B8C9DE] shadow-[0_0_8px_rgba(184,201,222,0.75)]"
          />
          <span
            data-core-particle
            aria-hidden="true"
            className="pointer-events-none absolute -right-3 top-4 h-2 w-2 rounded-full bg-[#A9AEC8] shadow-[0_0_8px_rgba(169,174,200,0.75)]"
          />
          <span
            data-core-particle
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-2 left-4 h-1.5 w-1.5 rounded-full bg-[#B8C9DE] shadow-[0_0_8px_rgba(184,201,222,0.75)]"
          />
          <span
            data-core-particle
            aria-hidden="true"
            className="pointer-events-none absolute -left-3 bottom-5 h-1.5 w-1.5 rounded-full bg-[#E6EEF6] shadow-[0_0_8px_rgba(230,238,246,0.85)]"
          />

          {/* Core Glass Sphere (Frosted Ice-Blue Glass) */}
          <div className="relative flex h-16 w-16 items-center justify-center rounded-full border border-white/95 bg-[radial-gradient(circle_at_32%_28%,rgba(255,255,255,0.96)_0%,rgba(230,238,246,0.9)_42%,rgba(184,201,222,0.88)_78%,rgba(169,174,200,0.85)_100%)] shadow-[0_12px_28px_rgba(36,56,85,0.16),inset_0_2px_6px_rgba(255,255,255,0.95)] sm:h-18 sm:w-18">
            <Sparkles className="h-6 w-6 text-[#182332]" strokeWidth={2} />
          </div>
        </div>

        {/* Processing Label */}
        <div
          data-processing-badge
          className="mt-2.5 inline-flex items-center gap-2 rounded-full border border-[rgba(170,183,197,0.4)] bg-[rgba(230,238,246,0.7)] px-3.5 py-1 font-mono text-[11px] font-semibold text-[#34465B] shadow-xs backdrop-blur-md"
        >
          <span className="h-1.5 w-1.5 rounded-full bg-[#759FC8]" />
          <span>{processingLabel}</span>
        </div>
      </div>

      {/* Phase C: Connecting SVG Paths & Traveling Energy Particles */}
      <div className="relative hidden w-full max-w-[780px] md:block">
        <svg aria-hidden="true" viewBox="0 0 780 64" className="h-[58px] w-full overflow-visible" fill="none">
          <defs>
            <linearGradient id="clarity-path-l" x1="390" y1="0" x2="130" y2="64" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#B8C9DE" />
              <stop offset="100%" stopColor="#059669" />
            </linearGradient>
            <linearGradient id="clarity-path-m" x1="390" y1="0" x2="390" y2="64" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#A9AEC8" />
              <stop offset="100%" stopColor="#D97706" />
            </linearGradient>
            <linearGradient id="clarity-path-r" x1="390" y1="0" x2="650" y2="64" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#B8C9DE" />
              <stop offset="100%" stopColor="#A9AEC8" />
            </linearGradient>
          </defs>
          <path
            data-clarity-path
            d="M390 0 C390 30, 130 22, 130 62"
            stroke="url(#clarity-path-l)"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            data-clarity-path
            d="M390 0 L390 62"
            stroke="url(#clarity-path-m)"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            data-clarity-path
            d="M390 0 C390 30, 650 22, 650 62"
            stroke="url(#clarity-path-r)"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <circle data-path-particle cx="260" cy="30" r="3.5" fill="#759FC8" />
          <circle data-path-particle cx="390" cy="34" r="3.5" fill="#A9AEC8" />
          <circle data-path-particle cx="520" cy="30" r="3.5" fill="#759FC8" />
        </svg>
      </div>

      {/* Phase C: Three Structured Output Cards */}
      <div className="mt-4 grid w-full max-w-[900px] gap-3 md:mt-0 md:grid-cols-3 md:gap-4">
        {OUTPUT_CARDS.map((card) => {
          const Icon = card.icon;
          return (
            <article
              key={card.id}
              data-clarity-output={card.id}
              className={`rounded-2xl border p-4 text-left shadow-[0_18px_40px_-14px_rgba(37,99,235,0.16),inset_0_1px_0_rgba(255,255,255,0.95)] backdrop-blur-xl ${card.borderCls} ${card.bgCls}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${card.badgeCls}`}
                >
                  <Icon className={`h-3.5 w-3.5 ${card.iconCls}`} strokeWidth={2.2} />
                  <span>{card.title}</span>
                </span>
              </div>
              <p className="mt-2.5 text-[13.5px] font-semibold text-[#0f172a]">{card.body}</p>
              <p className="mt-1 text-[11.5px] text-slate-600">{card.meta}</p>
            </article>
          );
        })}
      </div>

      {/* Phase D: Final Structured Project Brief Panel */}
      <div data-clarity-brief className="relative mt-4 w-full max-w-[680px]">
        <div className="rounded-2xl border border-white/95 bg-[linear-gradient(145deg,rgba(255,255,255,0.82)_0%,rgba(239,246,255,0.72)_54%,rgba(238,242,255,0.78)_100%)] p-4 text-center shadow-[0_24px_60px_-16px_rgba(37,99,235,0.22),inset_0_1px_0_rgba(255,255,255,0.98)] backdrop-blur-2xl sm:p-5">
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-emerald-200/80 bg-emerald-50/90 text-emerald-600">
              <FileCheck className="h-4 w-4" strokeWidth={2.1} />
            </span>
            <h4 className="text-[16px] font-bold tracking-tight text-[#0f172a] sm:text-[18px]">
              Structured Project Brief
            </h4>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/85 bg-emerald-50/90 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              Status: Draft ready.
            </span>
          </div>

          <p className="mt-2 text-[13px] text-slate-600">Evidence-backed requirements and open decisions.</p>
          <p className="mt-1.5 text-[13.5px] font-semibold text-[#527FA8]">Less uncertainty. Better decisions.</p>
        </div>
      </div>
    </div>
  );
}
