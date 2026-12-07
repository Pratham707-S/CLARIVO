"use client";

import { Fragment, useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { Building2, CodeXml, Layers, UsersRound } from "lucide-react";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { ensureGsapRegistered, gsap, prefersReducedMotion } from "@/lib/animations/gsap-setup";

const AUDIENCE_CATEGORIES = [
  { label: "Freelancers", icon: CodeXml },
  { label: "Agencies", icon: Layers },
  { label: "Product Teams", icon: UsersRound },
  { label: "Businesses", icon: Building2 },
] as const;

export interface AudienceStripProps {
  /**
   * Optional key used in playground testing to replay the ScrollTrigger entrance.
   */
  replayKey?: number;
}

/**
 * Component 03 — Built For Audience Strip
 * Compact, transparent transition strip integrated over the Experiment A background.
 */
export function AudienceStrip({ replayKey = 0 }: AudienceStripProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    if (!sectionRef.current || !ensureGsapRegistered()) return;

    const ctx = gsap.context(() => {
      if (prefersReducedMotion()) {
        gsap.set("[data-audience-item]", {
          opacity: 1,
          y: 0,
          filter: "blur(0px)",
        });
        return;
      }

      gsap.fromTo(
        "[data-audience-item]",
        {
          opacity: 0,
          y: 12,
          filter: "blur(3px)",
        },
        {
          opacity: 1,
          y: 0,
          filter: "blur(0px)",
          duration: 0.6,
          stagger: 0.11,
          ease: "power3.out",
          scrollTrigger: {
            trigger: sectionRef.current,
            start: "top 92%",
            once: true,
          },
        },
      );
    }, sectionRef);

    return () => {
      ctx.revert();
    };
  }, [replayKey]);

  const iconHoverProps = reducedMotion
    ? {}
    : {
        whileHover: { scale: 1.08, y: -1 },
        transition: { duration: 0.18, ease: [0.22, 1, 0.36, 1] as const },
      };

  return (
    <section
      id="use-cases"
      ref={sectionRef}
      aria-label="Built for"
      className="relative z-10 mx-auto w-full max-w-[960px] scroll-mt-24 px-4 py-4 sm:px-6"
    >
      <div className="flex flex-col items-center justify-center gap-4 border-y border-white/75 py-4 md:flex-row md:gap-5 lg:gap-7">
        <span data-audience-item className="text-[13px] font-medium text-slate-500">
          Built for
        </span>

        <span aria-hidden="true" className="hidden h-4 w-px bg-slate-300/65 md:block" />

        <div className="grid grid-cols-2 gap-x-8 gap-y-3 md:flex md:items-center md:gap-5 lg:gap-7">
          {AUDIENCE_CATEGORIES.map((category, index) => {
            const Icon = category.icon;
            return (
              <Fragment key={category.label}>
                <div
                  data-audience-item
                  className="group inline-flex items-center justify-center gap-2 text-[13.5px] font-semibold text-[#0f172a]"
                >
                  <motion.span
                    {...iconHoverProps}
                    className="inline-flex items-center justify-center text-slate-600 transition-colors duration-200 group-hover:text-[#2563eb]"
                  >
                    <Icon className="h-4 w-4" strokeWidth={1.9} />
                  </motion.span>
                  <span>{category.label}</span>
                </div>

                {index < AUDIENCE_CATEGORIES.length - 1 ? (
                  <span aria-hidden="true" className="hidden h-4 w-px bg-slate-300/65 md:block" />
                ) : null}
              </Fragment>
            );
          })}
        </div>
      </div>
    </section>
  );
}
