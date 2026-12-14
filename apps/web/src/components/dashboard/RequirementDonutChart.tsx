"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { useReducedMotion } from "@/hooks/use-reduced-motion";

export interface DonutSegment {
  id: string;
  label: string;
  value: number;
  color: string;
}

export interface RequirementDonutChartProps {
  segments: readonly DonutSegment[];
  total: number;
}

export function RequirementDonutChart({ segments, total }: RequirementDonutChartProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const prefersReducedMotion = useReducedMotion();

  const size = 132;
  const strokeWidth = 15;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  const nonZero = segments.filter((s) => s.value > 0);
  const hoveredSegment = nonZero.find((s) => s.id === hoveredId) ?? null;

  let cumulativeOffset = 0;

  return (
    <div className="relative flex h-[132px] w-[132px] shrink-0 items-center justify-center">
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90 overflow-visible"
        role="img"
        aria-label={`Requirements breakdown: ${total} total`}
      >
        {/* Subtle frosted track */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgba(255, 255, 255, 0.72)"
          strokeWidth={strokeWidth}
        />

        {total > 0
          ? nonZero.map((segment) => {
              const fraction = segment.value / total;
              const gapLength = nonZero.length > 1 ? 6 : 0;
              const dashLength = Math.max(0, fraction * circumference - gapLength);
              const dashOffset = -cumulativeOffset;
              cumulativeOffset += fraction * circumference;

              const isHovered = hoveredId === segment.id;

              return (
                <motion.circle
                  key={segment.id}
                  cx={size / 2}
                  cy={size / 2}
                  r={radius}
                  fill="none"
                  stroke={segment.color}
                  strokeWidth={isHovered ? strokeWidth + 2 : strokeWidth}
                  strokeLinecap="round"
                  strokeDasharray={`${dashLength} ${circumference}`}
                  strokeDashoffset={dashOffset}
                  initial={prefersReducedMotion ? false : { opacity: 0, strokeDasharray: `0 ${circumference}` }}
                  animate={{ opacity: 1, strokeDasharray: `${dashLength} ${circumference}` }}
                  transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
                  onMouseEnter={() => setHoveredId(segment.id)}
                  onMouseLeave={() => setHoveredId(null)}
                  className="cursor-pointer transition-[stroke-width] duration-150"
                />
              );
            })
          : null}
      </svg>

      {/* Center Label */}
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-[22px] font-extrabold leading-none tracking-tight text-[#10152E]">
          {hoveredSegment ? hoveredSegment.value : total}
        </span>
        <span className="mt-1 text-[10.5px] font-semibold text-[#526080]">
          {hoveredSegment ? hoveredSegment.label : "Total"}
        </span>
      </div>

      {/* Hover Tooltip */}
      {hoveredSegment && total > 0 ? (
        <div className="pointer-events-none absolute -top-8 left-1/2 z-20 -translate-x-1/2 whitespace-nowrap rounded-lg border border-white/90 bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-[#10152E] shadow-md">
          {hoveredSegment.label}: {hoveredSegment.value} ({Math.round((hoveredSegment.value / total) * 100)}%)
        </div>
      ) : null}
    </div>
  );
}
