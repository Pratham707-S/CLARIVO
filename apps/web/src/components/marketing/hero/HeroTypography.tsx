"use client";

import { useEffect, useRef } from "react";
import { Sparkles } from "lucide-react";
import { ensureGsapRegistered, gsap, prefersReducedMotion } from "@/lib/animations/gsap-setup";
import { HeroPrimaryCta, HeroSecondaryCta } from "./HeroCtaButtons";
import "./hero.css";

const HEADING_WORDS = ["Clarity", "before", "you", "build."] as const;

export interface HeroTypographyProps {
  /**
   * Optional key used in the playground to replay the coordinated GSAP sequence.
   */
  replayKey?: number;
}

/**
 * Component 02A — Cinematic Hero Typography
 * Coordinated GSAP entrance (0.00s badge -> 0.15s blur-text heading -> 0.50s description -> 0.70s CTAs)
 * paired with Framer Motion interactive button states.
 */
export function HeroTypography({ replayKey = 0 }: HeroTypographyProps) {
  const containerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!containerRef.current || !ensureGsapRegistered()) return;

    const ctx = gsap.context(() => {
      if (prefersReducedMotion()) {
        gsap.set("[data-hero-badge], [data-hero-word], [data-hero-desc], [data-hero-cta]", {
          opacity: 1,
          y: 0,
          filter: "blur(0px)",
        });
        return;
      }

      const tl = gsap.timeline();

      // 0.00s — Badge entrance
      tl.fromTo(
        "[data-hero-badge]",
        { opacity: 0, y: 12 },
        { opacity: 1, y: 0, duration: 0.45, ease: "power3.out" },
        0,
      );

      // 0.15s — Word-by-word Blur Text reveal (~110ms stagger, ~850ms duration)
      tl.fromTo(
        "[data-hero-word]",
        { opacity: 0, y: 22, filter: "blur(11px)" },
        {
          opacity: 1,
          y: 0,
          filter: "blur(0px)",
          duration: 0.85,
          stagger: 0.11,
          ease: "power3.out",
        },
        0.15,
      );

      // 0.50s — Description entrance
      tl.fromTo(
        "[data-hero-desc]",
        { opacity: 0, y: 16 },
        { opacity: 1, y: 0, duration: 0.6, ease: "power3.out" },
        0.5,
      );

      // 0.70s — CTA entrance (~1.25s total sequence)
      tl.fromTo(
        "[data-hero-cta]",
        { opacity: 0, y: 14 },
        { opacity: 1, y: 0, duration: 0.55, ease: "power3.out" },
        0.7,
      );
    }, containerRef);

    return () => {
      ctx.revert();
    };
  }, [replayKey]);

  return (
    <section
      ref={containerRef}
      aria-labelledby="hero-heading"
      className="relative z-10 mx-auto flex w-full max-w-[1120px] flex-col items-center px-5 pt-[112px] text-center sm:px-8 sm:pt-[124px] lg:pt-[132px]"
    >
      {/* Badge with Shiny Text sweep */}
      <div
        data-hero-badge
        className="inline-flex items-center gap-1.5 rounded-full border border-[rgba(170,183,197,0.38)] bg-[rgba(230,238,246,0.6)] px-3.5 py-1.5 shadow-[0_6px_18px_rgba(36,56,85,0.06)] backdrop-blur-md"
      >
        <Sparkles className="h-3.5 w-3.5 text-[#527FA8]" strokeWidth={2} />
        <span className="clarivo-shiny-text text-[12.5px] font-semibold tracking-tight sm:text-[13px]">
          Your AI Business Analyst
        </span>
      </div>

      {/* Word-by-word Blur Text Heading with animated gradient accent on "build." */}
      <h1
        id="hero-heading"
        className="mt-5 text-[36px] font-extrabold leading-[1.06] tracking-[-0.045em] text-[#111827] sm:text-[52px] md:text-[60px] lg:whitespace-nowrap lg:text-[70px]"
      >
        {HEADING_WORDS.map((word, index) => {
          const isAccent = word === "build.";
          return (
            <span key={word} data-hero-word className="inline-block will-change-[transform,opacity,filter]">
              <span className={isAccent ? "clarivo-gradient-accent" : undefined}>{word}</span>
              {index < HEADING_WORDS.length - 1 ? "\u00A0" : ""}
            </span>
          );
        })}
      </h1>

      {/* Description */}
      <p
        data-hero-desc
        className="mt-5 max-w-[680px] text-[15.5px] leading-[1.6] font-normal text-[#475569] sm:text-[18px] lg:text-[19px]"
      >
        Transform any client conversation—on the web or Telegram—into evidence-backed requirements, visual project
        blueprints and actionable briefs.
      </p>

      {/* Primary & Secondary CTAs */}
      <div
        data-hero-cta
        className="mt-7 flex flex-col items-center justify-center gap-3.5 sm:mt-8 sm:flex-row sm:gap-4"
      >
        <HeroPrimaryCta href="/signup">Analyze a client request</HeroPrimaryCta>
        <HeroSecondaryCta href="#how-it-works">Explore how it works</HeroSecondaryCta>
      </div>
    </section>
  );
}
