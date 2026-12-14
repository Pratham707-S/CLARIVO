"use client";

import { useEffect, useRef } from "react";
import { ensureGsapRegistered, gsap, prefersReducedMotion } from "@/lib/animations/gsap-setup";
import { CentralAnalysisPanel } from "./CentralAnalysisPanel";
import { ClientRequestCard, ProjectBriefCard } from "./FloatingSideCards";

export interface HeroShowcaseProps {
  /**
   * Optional key used in the playground to replay the coordinated GSAP sequence.
   */
  replayKey?: number;
}

/**
 * Component 02B — Interactive Hero Product Showcase
 * Three-panel composition (Client Request + Central Project Analysis + Project Brief)
 * with coordinated GSAP entrance rising from the CenterLightBeam and Framer Motion
 * hover/focus/tap interactions on the side cards.
 */
export function HeroShowcase({ replayKey = 0 }: HeroShowcaseProps) {
  const showcaseRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!showcaseRef.current || !ensureGsapRegistered()) return;

    const ctx = gsap.context(() => {
      const blueprintPaths = gsap.utils.toArray<SVGPathElement>("[data-blueprint-line]");

      if (prefersReducedMotion()) {
        gsap.set("[data-showcase-center], [data-showcase-left], [data-showcase-right]", {
          opacity: 1,
          x: 0,
          y: 0,
          scale: 1,
          rotateX: 0,
          clearProps: "transform",
        });
        blueprintPaths.forEach((path) => {
          path.style.strokeDasharray = "none";
          path.style.strokeDashoffset = "0";
        });
        return;
      }

      blueprintPaths.forEach((path) => {
        const length = path.getTotalLength();
        gsap.set(path, {
          strokeDasharray: length,
          strokeDashoffset: length,
        });
      });

      const tl = gsap.timeline({ delay: 0.78 });

      // 1. Central glass panel rises from the cyan light beam
      tl.fromTo(
        "[data-showcase-center]",
        {
          opacity: 0,
          y: 44,
          scale: 0.93,
          rotateX: 8,
          transformPerspective: 1200,
        },
        {
          opacity: 1,
          y: 0,
          scale: 1,
          rotateX: 0,
          duration: 0.85,
          ease: "power3.out",
          clearProps: "transform",
        },
        0,
      );

      // 2. Left & right side cards emerge from behind the central panel
      tl.fromTo(
        "[data-showcase-left]",
        { opacity: 0, x: 48, y: 18, scale: 0.92 },
        {
          opacity: 1,
          x: 0,
          y: 0,
          scale: 1,
          duration: 0.72,
          ease: "power3.out",
          clearProps: "transform",
        },
        0.34,
      );

      tl.fromTo(
        "[data-showcase-right]",
        { opacity: 0, x: -48, y: 18, scale: 0.92 },
        {
          opacity: 1,
          x: 0,
          y: 0,
          scale: 1,
          duration: 0.72,
          ease: "power3.out",
          clearProps: "transform",
        },
        0.34,
      );

      // 3. Blueprint SVG connecting lines draw cleanly
      if (blueprintPaths.length > 0) {
        tl.to(
          blueprintPaths,
          {
            strokeDashoffset: 0,
            duration: 0.75,
            stagger: 0.1,
            ease: "power2.out",
          },
          0.52,
        );
      }
    }, showcaseRef);

    return () => {
      ctx.revert();
    };
  }, [replayKey]);

  return (
    <section
      ref={showcaseRef}
      aria-label="Interactive CLARIVO product showcase"
      className="relative z-10 mx-auto mt-10 w-full max-w-[1320px] px-4 pb-16 sm:mt-12 sm:px-6 lg:mt-14 lg:px-8"
    >
      <div className="relative mx-auto flex flex-col items-center justify-center gap-5 lg:flex-row lg:items-center lg:gap-0">
        {/* Left Floating Client Request Card */}
        <div
          data-showcase-left
          className="order-2 w-full max-w-[340px] hover:z-30 focus-within:z-30 md:max-w-[260px] lg:order-1 lg:-mr-7 lg:w-[225px] lg:shrink-0 lg:z-[5] xl:w-[248px]"
        >
          <ClientRequestCard />
        </div>

        {/* Central Project Analysis Panel */}
        <div
          data-showcase-center
          className="order-1 relative z-10 w-full max-w-[820px] lg:order-2 lg:w-[66%] lg:max-w-[860px]"
        >
          <CentralAnalysisPanel />
        </div>

        {/* Right Floating Project Brief Card */}
        <div
          data-showcase-right
          className="order-3 w-full max-w-[340px] hover:z-30 focus-within:z-30 md:max-w-[260px] lg:order-3 lg:-ml-7 lg:w-[225px] lg:shrink-0 lg:z-[5] xl:w-[248px]"
        >
          <ProjectBriefCard />
        </div>
      </div>
    </section>
  );
}
