import * as React from "react";
import { cn } from "@/lib/utils/cn";

export interface CenterLightBeamProps {
  className?: string;
  intensity?: number;
  refined?: boolean;
}

export function CenterLightBeam({ className, intensity = 1, refined = false }: CenterLightBeamProps) {
  if (refined) {
    return (
      <div
        aria-hidden="true"
        data-gsap="center-beam"
        style={{ opacity: intensity }}
        className={cn("pointer-events-none absolute left-1/2 -translate-x-1/2 select-none", className)}
      >
        {/* Broad luminous SVG Bézier light cone originating below CTA -> widening behind product preview */}
        <svg
          viewBox="0 0 920 360"
          className="h-[290px] w-[760px] max-w-[98vw] overflow-visible sm:h-[340px] sm:w-[920px]"
          fill="none"
        >
          <defs>
            {/* Outer Lavender-Blue Soft Bloom */}
            <linearGradient id="beam-outer-grad" x1="460" y1="0" x2="460" y2="360" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.92" />
              <stop offset="22%" stopColor="#7DD3FC" stopOpacity="0.68" />
              <stop offset="56%" stopColor="#60A5FA" stopOpacity="0.42" />
              <stop offset="84%" stopColor="#C4B5FD" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
            </linearGradient>

            {/* Mid Cyan-Blue Translucent Cone */}
            <linearGradient id="beam-mid-grad" x1="460" y1="0" x2="460" y2="335" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="1" />
              <stop offset="26%" stopColor="#38BDF8" stopOpacity="0.78" />
              <stop offset="66%" stopColor="#6366F1" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
            </linearGradient>

            {/* White-Hot Origin & Cyan Central Core */}
            <linearGradient id="beam-core-grad" x1="460" y1="0" x2="460" y2="290" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="1" />
              <stop offset="32%" stopColor="#E0F2FE" stopOpacity="0.95" />
              <stop offset="72%" stopColor="#7DD3FC" stopOpacity="0.46" />
              <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
            </linearGradient>

            {/* Thin Illuminated Curved Streaks */}
            <linearGradient id="beam-streak-grad" x1="460" y1="0" x2="460" y2="305" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.98" />
              <stop offset="45%" stopColor="#BAE6FD" stopOpacity="0.68" />
              <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
            </linearGradient>

            <filter id="beam-soft-blur" x="-22%" y="-12%" width="144%" height="135%">
              <feGaussianBlur stdDeviation="14" />
            </filter>
          </defs>

          {/* Outer Lavender-Blue Smooth Diffusion Cone */}
          <path
            d="M424 0 C418 82, 325 192, 48 345 L872 345 C595 192, 502 82, 496 0 Z"
            fill="url(#beam-outer-grad)"
            filter="url(#beam-soft-blur)"
          />

          {/* Mid Cyan-Blue Outward-Curving Beam */}
          <path
            d="M436 0 C432 76, 365 182, 165 328 L755 328 C555 182, 488 76, 484 0 Z"
            fill="url(#beam-mid-grad)"
            filter="url(#beam-soft-blur)"
          />

          {/* Bright White-Cyan Central Core */}
          <path d="M446 0 C444 68, 412 158, 320 282 L600 282 C508 158, 476 68, 474 0 Z" fill="url(#beam-core-grad)" />

          {/* Thin Illuminated Curved Streaks Inside the Beam */}
          <path d="M438 2 C432 86, 368 186, 192 310" stroke="url(#beam-streak-grad)" strokeWidth="1.6" />
          <path d="M482 2 C488 86, 552 186, 728 310" stroke="url(#beam-streak-grad)" strokeWidth="1.6" />
          <path d="M452 2 C450 76, 424 168, 345 288" stroke="url(#beam-streak-grad)" strokeWidth="1.2" opacity="0.82" />
          <path d="M468 2 C470 76, 496 168, 575 288" stroke="url(#beam-streak-grad)" strokeWidth="1.2" opacity="0.82" />
        </svg>
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      data-gsap="center-beam"
      style={{ opacity: intensity }}
      className={cn("pointer-events-none absolute left-1/2 -translate-x-1/2 select-none", className)}
    >
      {/* Core bright cyan-white origin beneath primary CTA */}
      <div className="mx-auto h-28 w-72 rounded-full bg-[radial-gradient(ellipse_at_50%_20%,rgba(255,255,255,0.95)_0%,rgba(56,189,248,0.68)_36%,rgba(99,102,241,0.32)_68%,transparent_88%)] blur-xl" />
      {/* Downward spreading light cone toward floating product preview */}
      <div
        className="-mt-16 mx-auto h-72 w-[560px] max-w-[92vw]"
        style={{
          background:
            "conic-gradient(from 180deg at 50% 0%, transparent 132deg, rgba(186,230,253,0.55) 162deg, rgba(255,255,255,0.82) 180deg, rgba(165,180,252,0.52) 198deg, transparent 228deg)",
          maskImage: "radial-gradient(ellipse 75% 95% at 50% 5%, black 20%, transparent 88%)",
          WebkitMaskImage: "radial-gradient(ellipse 75% 95% at 50% 5%, black 20%, transparent 88%)",
        }}
      />
    </div>
  );
}
