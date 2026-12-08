"use client";

import { useEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { AnimatedWordmark } from "./AnimatedWordmark";
import { FooterCTA } from "./FooterCTA";
import { FooterNavigation } from "./FooterNavigation";

gsap.registerPlugin(ScrollTrigger);

export function FooterSection() {
  const footerRef = useRef<HTMLElement>(null);
  const curtainRef = useRef<HTMLDivElement>(null);
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    const footer = footerRef.current;
    const curtain = curtainRef.current;
    if (!footer || !curtain || prefersReducedMotion) return undefined;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        curtain,
        {
          y: 28,
          opacity: 0.35,
          clipPath: "inset(8% 0% 0% 0%)",
        },
        {
          y: 0,
          opacity: 1,
          clipPath: "inset(0% 0% 0% 0%)",
          duration: 0.75,
          ease: "power2.out",
          clearProps: "transform,clipPath",
          scrollTrigger: {
            trigger: footer,
            start: "top 92%",
            once: true,
          },
        },
      );
    }, footer);

    return () => {
      ctx.revert();
    };
  }, [prefersReducedMotion]);

  return (
    <footer
      id="contact"
      ref={footerRef}
      aria-label="Site footer"
      className="relative z-10 w-full scroll-mt-24 overflow-hidden pt-16 pb-8 sm:pt-24 sm:pb-10"
    >
      <div ref={curtainRef} className="mx-auto flex w-full max-w-[1200px] flex-col px-4 sm:px-6 lg:px-8">
        {/* 1. Centered Final CTA */}
        <FooterCTA />

        {/* 2. Thin translucent horizontal divider */}
        <div
          aria-hidden="true"
          className="my-12 h-px w-full bg-gradient-to-r from-transparent via-blue-900/15 to-transparent sm:my-16"
        />

        {/* 3. Four-column navigation area */}
        <FooterNavigation />

        {/* 4. Oversized animated CLARIVO wordmark */}
        <div className="mt-12 sm:mt-16">
          <AnimatedWordmark />
        </div>

        {/* 5. Minimal copyright row */}
        <div className="mt-6 flex flex-col items-center justify-between gap-2 border-t border-blue-900/10 pt-6 text-[12.5px] font-medium text-[#5D6B8E] sm:flex-row">
          <span>&copy; 2026 CLARIVO.</span>
          <div className="flex items-center gap-4">
            <span id="privacy">Privacy-first evidence storage</span>
            <span aria-hidden="true">·</span>
            <span id="terms">Clarity before you build.</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
