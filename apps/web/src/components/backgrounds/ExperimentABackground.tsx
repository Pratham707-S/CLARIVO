"use client";

import * as React from "react";
import gsap from "gsap";

export interface ExperimentABackgroundProps {
  paused?: boolean;
}

/**
 * Experiment A — CSS + SVG + GSAP (High-Fidelity Static-First Reconstruction)
 * - Clean pearl-white (#fafbff / #ffffff) base with localized lighting
 * - Individually sculpted, overlapping SVG silk ribbons with fabric-like S-curves
 * - Thin luminous white edge contours and soft inner shading
 */
export function ExperimentABackground({ paused = true }: ExperimentABackgroundProps) {
  const rootRef = React.useRef<HTMLDivElement>(null);
  const tlRef = React.useRef<gsap.core.Timeline | null>(null);

  React.useEffect(() => {
    const prefersReduced =
      typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReduced || paused || !rootRef.current) {
      if (tlRef.current) tlRef.current.pause(0);
      return;
    }

    const ctx = gsap.context(() => {
      const tl = gsap.timeline({ repeat: -1, yoyo: true });
      tl.to("[data-ribbon='hero-left']", {
        x: 10,
        y: -5,
        duration: 8,
        ease: "sine.inOut",
      })
        .to(
          "[data-ribbon='hero-right']",
          {
            x: -12,
            y: 6,
            duration: 9,
            ease: "sine.inOut",
          },
          0,
        )
        .to(
          "[data-ribbon='mid-accent']",
          {
            x: 8,
            y: 5,
            duration: 10,
            ease: "sine.inOut",
          },
          0,
        );
      tlRef.current = tl;
    }, rootRef);

    return () => {
      tlRef.current = null;
      ctx.revert();
    };
  }, [paused]);

  return (
    <div
      ref={rootRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[#fafbff]"
    >
      {/* Clean Pearl-White Canvas with Subtle Localized Halos */}
      <div
        className="absolute inset-0"
        style={{
          background: [
            "radial-gradient(42% 24% at 8% 15%, rgba(125,211,252,0.34) 0%, rgba(147,197,253,0.12) 55%, transparent 80%)",
            "radial-gradient(46% 26% at 92% 13%, rgba(59,130,246,0.38) 0%, rgba(167,139,250,0.14) 55%, transparent 82%)",
            "radial-gradient(36% 22% at 86% 52%, rgba(216,180,254,0.18) 0%, rgba(244,208,245,0.12) 50%, transparent 78%)",
            "radial-gradient(38% 22% at 14% 78%, rgba(147,197,253,0.16) 0%, rgba(221,214,254,0.10) 50%, transparent 78%)",
            "linear-gradient(180deg, #ffffff 0%, #f8faff 48%, #fafbff 100%)",
          ].join(", "),
        }}
      />

      {/* Sculpted Overlapping SVG Silk Ribbons */}
      <svg
        viewBox="0 0 1440 1700"
        preserveAspectRatio="xMidYMin slice"
        className="absolute inset-0 h-full w-full"
        fill="none"
      >
        <defs>
          {/* Left Hero Silk Layers */}
          <radialGradient id="silk-l-outer" cx="15%" cy="22%" r="65%" fx="8%" fy="12%">
            <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.64" />
            <stop offset="42%" stopColor="#60A5FA" stopOpacity="0.44" />
            <stop offset="76%" stopColor="#C4B5FD" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </radialGradient>

          <linearGradient id="silk-l-fold1" x1="0%" y1="15%" x2="90%" y2="75%">
            <stop offset="0%" stopColor="#BAE6FD" stopOpacity="0.72" />
            <stop offset="40%" stopColor="#93C5FD" stopOpacity="0.42" />
            <stop offset="78%" stopColor="#F5D0FE" stopOpacity="0.26" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>

          <linearGradient id="silk-l-fold2" x1="8%" y1="30%" x2="82%" y2="85%">
            <stop offset="0%" stopColor="#E0F2FE" stopOpacity="0.68" />
            <stop offset="55%" stopColor="#DDD6FE" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>

          {/* Right Hero Silk Layers */}
          <radialGradient id="silk-r-outer" cx="88%" cy="16%" r="68%" fx="94%" fy="10%">
            <stop offset="0%" stopColor="#2563EB" stopOpacity="0.62" />
            <stop offset="38%" stopColor="#38BDF8" stopOpacity="0.48" />
            <stop offset="74%" stopColor="#818CF8" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </radialGradient>

          <linearGradient id="silk-r-fold1" x1="100%" y1="8%" x2="18%" y2="86%">
            <stop offset="0%" stopColor="#60A5FA" stopOpacity="0.52" />
            <stop offset="46%" stopColor="#A78BFA" stopOpacity="0.32" />
            <stop offset="82%" stopColor="#F5D0FE" stopOpacity="0.24" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>

          <linearGradient id="silk-r-fold2" x1="95%" y1="20%" x2="25%" y2="90%">
            <stop offset="0%" stopColor="#BAE6FD" stopOpacity="0.55" />
            <stop offset="55%" stopColor="#E9D5FF" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>

          {/* Mid-Page & Lower Sculpted Folds */}
          <linearGradient id="silk-mid-fold" x1="0%" y1="20%" x2="100%" y2="80%">
            <stop offset="0%" stopColor="#E0F2FE" stopOpacity="0.28" />
            <stop offset="48%" stopColor="#C4B5FD" stopOpacity="0.24" />
            <stop offset="100%" stopColor="#FCE7F3" stopOpacity="0.22" />
          </linearGradient>

          <linearGradient id="silk-low-fold" x1="95%" y1="10%" x2="5%" y2="90%">
            <stop offset="0%" stopColor="#93C5FD" stopOpacity="0.28" />
            <stop offset="52%" stopColor="#C4B5FD" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>

          {/* Luminous White Edge Contours */}
          <linearGradient id="edge-white-l" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.28" />
            <stop offset="38%" stopColor="#FFFFFF" stopOpacity="0.98" />
            <stop offset="76%" stopColor="#E0F2FE" stopOpacity="0.72" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>

          <linearGradient id="edge-white-r" x1="100%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.32" />
            <stop offset="44%" stopColor="#FFFFFF" stopOpacity="0.98" />
            <stop offset="78%" stopColor="#EDE9FE" stopOpacity="0.65" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Left Sweeping Silk Fabric Layers */}
        <g data-ribbon="hero-left">
          <path d="M-160 45 C75 5, 220 195, 560 278 C370 330, 140 375, -160 295 Z" fill="url(#silk-l-outer)" />
          <path d="M-140 135 C95 72, 285 245, 625 292 C415 368, 170 422, -140 370 Z" fill="url(#silk-l-fold1)" />
          <path d="M-120 220 C110 158, 305 295, 540 328 C345 385, 130 435, -120 405 Z" fill="url(#silk-l-fold2)" />
          <path d="M-110 176 C120 112, 330 268, 635 294" stroke="url(#edge-white-l)" strokeWidth="2.3" />
          <path d="M-125 246 C125 180, 315 304, 575 320" stroke="url(#edge-white-l)" strokeWidth="1.5" opacity="0.82" />
        </g>

        {/* Right Sweeping Silk Fabric Layers */}
        <g data-ribbon="hero-right">
          <path d="M1600 -25 C1310 68, 1095 225, 760 298 C995 352, 1310 385, 1600 265 Z" fill="url(#silk-r-outer)" />
          <path d="M1600 85 C1335 152, 1115 282, 815 335 C1065 405, 1355 442, 1600 358 Z" fill="url(#silk-r-fold1)" />
          <path d="M1600 185 C1355 232, 1150 328, 880 368 C1120 432, 1380 468, 1600 415 Z" fill="url(#silk-r-fold2)" />
          <path d="M1575 65 C1285 134, 1055 260, 752 302" stroke="url(#edge-white-r)" strokeWidth="2.5" />
          <path
            d="M1585 168 C1315 218, 1100 315, 815 336"
            stroke="url(#edge-white-r)"
            strokeWidth="1.6"
            opacity="0.85"
          />
        </g>

        {/* Mid-Page Asymmetric Silk Fold */}
        <g data-ribbon="mid-accent">
          <path
            d="M720 675 C980 580, 1265 530, 1580 620 L1580 830 C1280 740, 995 790, 720 675 Z"
            fill="url(#silk-mid-fold)"
          />
          <path
            d="M735 676 C990 586, 1270 538, 1570 624"
            stroke="url(#edge-white-r)"
            strokeWidth="1.8"
            opacity="0.78"
          />
        </g>

        {/* Lower Workflow & Analysis Silk Fold */}
        <g data-ribbon="lower-accent">
          <path
            d="M-140 1260 C180 1165, 510 1350, 920 1275 C640 1405, 240 1455, -140 1400 Z"
            fill="url(#silk-low-fold)"
          />
          <path
            d="M-120 1264 C195 1174, 515 1355, 910 1278"
            stroke="url(#edge-white-l)"
            strokeWidth="1.6"
            opacity="0.72"
          />
        </g>
      </svg>
    </div>
  );
}
