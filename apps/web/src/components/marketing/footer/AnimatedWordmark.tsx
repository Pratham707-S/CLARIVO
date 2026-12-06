"use client";

import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import ShinyText from "@/components/ui/ShinyText";
import { useReducedMotion } from "@/hooks/use-reduced-motion";

gsap.registerPlugin(ScrollTrigger);

const WORDMARK_LETTERS = ["C", "L", "A", "R", "I", "V", "O"] as const;

export function AnimatedWordmark() {
  const containerRef = useRef<HTMLDivElement>(null);
  const letterRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const prefersReducedMotion = useReducedMotion();
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;

    if (prefersReducedMotion) {
      setRevealed(true);
      return undefined;
    }

    const letters = letterRefs.current.filter((el): el is HTMLSpanElement => el !== null);
    if (letters.length === 0) return undefined;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        letters,
        { yPercent: 110, opacity: 0 },
        {
          yPercent: 0,
          opacity: 1,
          duration: 0.85,
          stagger: 0.07,
          ease: "power3.out",
          clearProps: "transform",
          scrollTrigger: {
            trigger: container,
            start: "top 90%",
            once: true,
          },
          onComplete: () => {
            setRevealed(true);
          },
        },
      );
    }, container);

    return () => {
      ctx.revert();
    };
  }, [prefersReducedMotion]);

  const typographyClass =
    "font-display font-extrabold leading-[0.88] tracking-[-0.045em] select-none text-[clamp(3.9rem,17.2vw,14.5rem)]";

  return (
    <div
      ref={containerRef}
      aria-label="CLARIVO"
      data-wordmark-revealed={revealed ? "true" : "false"}
      className="relative flex w-full items-center justify-center overflow-hidden py-2 sm:py-4"
    >
      {/* Subtle glacier-lavender ambient illumination behind the oversized wordmark */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-8 top-1/2 h-36 -translate-y-1/2 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(184,201,222,0.28)_0%,rgba(169,174,200,0.16)_48%,transparent_76%)] blur-3xl sm:h-48"
      />

      <div className="relative inline-flex w-full max-w-[95%] items-center justify-center [filter:drop-shadow(0_-1px_0_rgba(255,255,255,0.85))_drop-shadow(0_8px_22px_rgba(36,56,85,0.12))]">
        {/* Staggered letter reveal + frosted ice-blue & lavender base gradient */}
        <div aria-hidden="true" className={`${typographyClass} inline-flex items-center justify-center`}>
          {WORDMARK_LETTERS.map((letter, idx) => (
            <span key={`${letter}-${idx}`} className="inline-block overflow-hidden">
              <span
                ref={(el) => {
                  letterRefs.current[idx] = el;
                }}
                className="inline-block bg-[linear-gradient(135deg,#BBD3E9_0%,#91B5D5_40%,#D2E2EF_65%,#A9AEC8_100%)] bg-clip-text text-transparent"
              >
                {letter}
              </span>
            </span>
          ))}
        </div>

        {/* Coordinated React Bits ShinyText crystalline reflection sweep (restrained so letters remain visible) */}
        <div
          className={`pointer-events-none absolute inset-0 flex items-center justify-center transition-opacity duration-300 ${
            revealed || prefersReducedMotion ? "opacity-100" : "opacity-0"
          }`}
        >
          <ShinyText
            text="CLARIVO"
            color="rgba(169, 174, 200, 0.06)"
            shineColor="rgba(255, 255, 255, 0.44)"
            speed={6.2}
            delay={0.6}
            angle={115}
            shineWidth={22}
            softness={0.92}
            glow={0}
            trigger="loop"
            disabled={prefersReducedMotion}
            className={typographyClass}
          />
        </div>
      </div>
    </div>
  );
}
