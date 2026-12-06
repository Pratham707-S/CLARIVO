"use client";

import { useCallback, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import CardSwap, { Card, type CardSwapHandle } from "@/components/ui/CardSwap";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { CLARIVO_FEATURES } from "./feature-data";
import { FeatureCardContent } from "./FeatureCardContent";

export interface FeatureCardStackProps {
  activeIndex: number;
  onActiveChange: (index: number) => void;
}

export function FeatureCardStack({ activeIndex, onActiveChange }: FeatureCardStackProps) {
  const swapRef = useRef<CardSwapHandle>(null);
  const prefersReducedMotion = useReducedMotion();
  const [isPaused, setIsPaused] = useState(false);

  const handleCardClick = useCallback(
    (clickedIndex: number) => {
      // Background cards are already brought to front by CardSwap's internal goTo(position).
      // Only advance when clicking the active front card to avoid duplicate swap triggers.
      if (clickedIndex === activeIndex) {
        swapRef.current?.next();
      }
    },
    [activeIndex],
  );

  return (
    <div className="group relative flex h-[400px] w-full items-center justify-center sm:h-[450px] lg:h-[500px]">
      {/* Subtle ambient glow behind stack */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-6 rounded-full bg-[radial-gradient(circle_at_center,rgba(184,201,222,0.22)_0%,rgba(169,174,200,0.14)_45%,transparent_72%)] blur-2xl"
      />

      {/* Discreet accessible pause toggle shown only on hover or keyboard focus */}
      {!prefersReducedMotion && (
        <button
          type="button"
          onClick={() => setIsPaused((prev) => !prev)}
          aria-pressed={isPaused}
          aria-label={isPaused ? "Resume feature card rotation" : "Pause feature card rotation"}
          className="absolute right-2 top-2 z-30 inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/80 bg-white/75 text-[#2C3A5E] opacity-0 shadow-sm backdrop-blur-md transition-opacity duration-200 hover:bg-white focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 group-hover:opacity-100"
        >
          {isPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
        </button>
      )}

      <CardSwap
        ref={swapRef}
        width={460}
        height={330}
        cardDistance={46}
        verticalDistance={52}
        depth={45}
        skewAmount={4}
        hoverSpread={0.14}
        dim={0.22}
        visibleCards={4}
        delay={4500}
        autoplay={!prefersReducedMotion && !isPaused}
        pauseOnHover
        draggable
        theme="light"
        onCardClick={handleCardClick}
        onChange={onActiveChange}
        className="!h-full !w-full max-w-[560px]"
      >
        {CLARIVO_FEATURES.map((feature) => (
          <Card key={feature.id} className="clarivo-feature-card !border-0 !bg-transparent !shadow-none">
            <FeatureCardContent feature={feature} />
          </Card>
        ))}
      </CardSwap>
    </div>
  );
}
