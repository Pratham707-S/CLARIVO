"use client";

/**
 * Dashboard Flowing Silk-Wave Background
 * Reproduces CLARIVO's original flowing S-curve silk ribbons with localized cyan
 * illumination, lavender reflections, and luminous white edge contours, scoped
 * exclusively to the dashboard without modifying the landing page.
 */
export function DashboardBackground() {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[#EEF2FF]">
      {/* Pearl-indigo base with localized cyan & lavender halos */}
      <div
        className="absolute inset-0"
        style={{
          background: [
            "radial-gradient(46% 32% at 52% 24%, rgba(56,189,248,0.22) 0%, rgba(112,71,235,0.12) 48%, transparent 76%)",
            "radial-gradient(42% 28% at 12% 14%, rgba(14,165,233,0.20) 0%, rgba(37,99,235,0.09) 55%, transparent 82%)",
            "radial-gradient(44% 30% at 88% 18%, rgba(112,71,235,0.22) 0%, rgba(221,214,254,0.22) 55%, transparent 84%)",
            "radial-gradient(40% 28% at 84% 82%, rgba(167,139,250,0.20) 0%, rgba(14,165,233,0.10) 55%, transparent 80%)",
            "linear-gradient(180deg, #F5F7FF 0%, #EEF2FF 52%, #F5F7FF 100%)",
          ].join(", "),
        }}
      />

      {/* Sculpted Overlapping SVG Silk Ribbons */}
      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 h-full w-full"
        fill="none"
      >
        <defs>
          <radialGradient id="dash-silk-l" cx="16%" cy="22%" r="65%">
            <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.42" />
            <stop offset="48%" stopColor="#60A5FA" stopOpacity="0.26" />
            <stop offset="82%" stopColor="#DDD6FE" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </radialGradient>

          <linearGradient id="dash-silk-r" x1="100%" y1="10%" x2="18%" y2="88%">
            <stop offset="0%" stopColor="#7047EB" stopOpacity="0.34" />
            <stop offset="48%" stopColor="#60A5FA" stopOpacity="0.22" />
            <stop offset="84%" stopColor="#DDD6FE" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>

          <linearGradient id="dash-silk-mid" x1="0%" y1="20%" x2="100%" y2="80%">
            <stop offset="0%" stopColor="#E0F2FE" stopOpacity="0.34" />
            <stop offset="48%" stopColor="#C4B5FD" stopOpacity="0.26" />
            <stop offset="100%" stopColor="#E0F2FE" stopOpacity="0.18" />
          </linearGradient>

          <linearGradient id="dash-edge-l" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.25" />
            <stop offset="42%" stopColor="#FFFFFF" stopOpacity="0.92" />
            <stop offset="78%" stopColor="#E0F2FE" stopOpacity="0.6" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>

          <linearGradient id="dash-edge-r" x1="100%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.28" />
            <stop offset="46%" stopColor="#FFFFFF" stopOpacity="0.9" />
            <stop offset="80%" stopColor="#DDD6FE" stopOpacity="0.58" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Left sweeping silk fold */}
        <path d="M-160 40 C90 -10, 260 190, 610 250 C410 310, 150 365, -160 285 Z" fill="url(#dash-silk-l)" />
        <path d="M-120 155 C125 98, 355 245, 650 268" stroke="url(#dash-edge-l)" strokeWidth="2" />

        {/* Right sweeping silk fold */}
        <path d="M1600 60 C1310 15, 1140 215, 790 265 C1010 340, 1280 390, 1600 320 Z" fill="url(#dash-silk-r)" />
        <path d="M1560 165 C1295 110, 1085 255, 775 275" stroke="url(#dash-edge-r)" strokeWidth="2" />

        {/* Mid-workspace flowing wave */}
        <path
          d="M-120 430 C240 355, 580 515, 960 415 C1210 350, 1390 385, 1560 445 L1560 660 C1230 570, 940 695, 580 610 C280 540, 60 580, -120 620 Z"
          fill="url(#dash-silk-mid)"
        />
        <path
          d="M-100 445 C255 372, 590 522, 970 422 C1215 358, 1395 392, 1550 450"
          stroke="rgba(255,255,255,0.72)"
          strokeWidth="1.5"
        />
      </svg>
    </div>
  );
}
