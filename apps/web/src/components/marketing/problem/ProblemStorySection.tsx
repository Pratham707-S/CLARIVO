"use client";

import { useEffect, useRef, useState } from "react";
import { ensureGsapRegistered, gsap, gsapBreakpoints, ScrollTrigger } from "@/lib/animations/gsap-setup";
import { ClarityIntelligenceStage, PROCESSING_LABELS } from "./ClarityIntelligenceStage";
import { ClientMessageCard } from "./ClientMessageCard";
import { MissingDecisionIndicator } from "./MissingDecisionIndicator";
import { ProblemRevealCard } from "./ProblemRevealCard";
import "@/components/marketing/hero/hero.css";

const CONVERSATION_CARDS = [
  {
    id: "card-01",
    quote: "I need a website like Amazon.",
    timestamp: "10:14 AM",
    question: "Project scope?",
    connector: "right" as const,
    desktopPos: "md:top-2 md:left-0 md:w-[275px] lg:left-6 lg:w-[295px]",
    indicatorPos: "md:-bottom-4 md:right-4",
    initialOffset: { x: -38, y: 20, rotate: -4 },
    convergeOffset: { x: 105, y: 52, rotate: -5 },
    absorbOffset: { x: 240, y: -10 },
  },
  {
    id: "card-02",
    quote: "Make it modern and user-friendly.",
    timestamp: "10:15 AM",
    question: "Deliverables?",
    connector: "left" as const,
    desktopPos: "md:top-8 md:right-0 md:w-[275px] lg:right-6 lg:w-[295px]",
    indicatorPos: "md:-bottom-4 md:left-4",
    initialOffset: { x: 38, y: 20, rotate: 4 },
    convergeOffset: { x: -105, y: 48, rotate: 5 },
    absorbOffset: { x: -240, y: -18 },
  },
  {
    id: "card-03",
    quote: "Budget? We'll decide later.",
    timestamp: "10:16 AM",
    question: "Budget?",
    connector: "right" as const,
    desktopPos: "md:bottom-4 md:left-4 md:w-[270px] lg:left-14 lg:w-[285px]",
    indicatorPos: "md:-top-4 md:right-6",
    initialOffset: { x: -34, y: 26, rotate: 3.5 },
    convergeOffset: { x: 100, y: -44, rotate: 4 },
    absorbOffset: { x: 220, y: -120 },
  },
  {
    id: "card-04",
    quote: "Can we launch it soon?",
    timestamp: "10:17 AM",
    question: "Delivery deadline?",
    connector: "left" as const,
    desktopPos: "md:bottom-2 md:right-4 md:w-[270px] lg:right-14 lg:w-[285px]",
    indicatorPos: "md:-top-4 md:left-6",
    initialOffset: { x: 34, y: 26, rotate: -3.5 },
    convergeOffset: { x: -100, y: -48, rotate: -4 },
    absorbOffset: { x: -220, y: -125 },
  },
] as const;

export interface ProblemStorySectionProps {
  /**
   * Optional timeline progress (0–1) for isolated playground stage inspection.
   */
  inspectProgress?: number | null;
}

function playRapidDecayShake(
  target: gsap.DOMTarget,
  amplitudeX = 7,
  amplitudeY = 4.5,
  rotationDeg = 0.7,
  durationSec = 0.3,
) {
  gsap.fromTo(
    target,
    { x: -amplitudeX, y: amplitudeY, rotation: -rotationDeg },
    {
      keyframes: [
        { x: amplitudeX, y: -amplitudeY, rotation: rotationDeg, duration: durationSec * 0.24 },
        { x: -amplitudeX * 0.58, y: amplitudeY * 0.5, rotation: -rotationDeg * 0.55, duration: durationSec * 0.24 },
        { x: amplitudeX * 0.26, y: -amplitudeY * 0.2, rotation: rotationDeg * 0.22, duration: durationSec * 0.26 },
        { x: 0, y: 0, rotation: 0, duration: durationSec * 0.26 },
      ],
      ease: "power2.out",
      overwrite: "auto",
    },
  );
}

/**
 * Component 04 — Extended Chapter 01 Cinematic Storytelling
 * One continuous pinned ScrollTrigger scene transitioning from Problem ("Great ideas. Messy requirements.")
 * through CLARIVO Intelligence Core & Classification into the Structured Project Brief.
 */
export function ProblemStorySection({ inspectProgress = null }: ProblemStorySectionProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const sceneRef = useRef<HTMLDivElement>(null);
  const timelineRef = useRef<gsap.core.Timeline | null>(null);
  const [processingLabel, setProcessingLabel] = useState<string>(PROCESSING_LABELS[0]);
  const latchRef = useRef({
    stageB: false,
    stageC: false,
    stageD: false,
    clarityTrans: false,
    coreActivate: false,
    outputsArrive: false,
    finalBrief: false,
  });

  useEffect(() => {
    if (!sectionRef.current || !ensureGsapRegistered()) return;

    const mm = gsap.matchMedia();

    mm.add(
      {
        isDesktopOrTablet: "(min-width: 768px)",
        isMobile: gsapBreakpoints.mobile,
        reduceMotion: gsapBreakpoints.reducedMotion,
      },
      (context) => {
        const { isDesktopOrTablet, reduceMotion } = context.conditions ?? {};

        if (reduceMotion) {
          gsap.set(
            "[data-problem-header], [data-problem-card], [data-problem-indicator], [data-problem-reveal], [data-clarity-layer], [data-clarity-header], [data-clarity-core], [data-clarity-output], [data-clarity-brief]",
            { opacity: 1, x: 0, y: 0, scale: 1, rotate: 0, filter: "blur(0px)" },
          );
          setProcessingLabel(PROCESSING_LABELS[3]);
          return;
        }

        if (!isDesktopOrTablet) {
          // Mobile: clean sequential non-pinned storytelling flow
          gsap.fromTo(
            "[data-problem-header], [data-problem-card], [data-problem-reveal], [data-clarity-header], [data-clarity-core], [data-clarity-output], [data-clarity-brief]",
            { opacity: 0, y: 16 },
            {
              opacity: 1,
              y: 0,
              duration: 0.5,
              stagger: 0.08,
              ease: "power3.out",
              scrollTrigger: { trigger: sectionRef.current, start: "top 86%", once: true },
            },
          );
          setProcessingLabel(PROCESSING_LABELS[3]);
          return;
        }

        const latch = latchRef.current;
        const clarityPaths = gsap.utils.toArray<SVGPathElement>("[data-clarity-path]");
        clarityPaths.forEach((path) => {
          const length = path.getTotalLength();
          gsap.set(path, { strokeDasharray: length, strokeDashoffset: length });
        });

        // Continuous pinned ScrollTrigger covering both Problem & Clarity (~230vh)
        const tl = gsap.timeline({
          scrollTrigger: {
            trigger: sectionRef.current,
            start: "top 8%",
            end: () => `+=${Math.round(window.innerHeight * 2.3)}`,
            scrub: 0.7,
            pin: true,
            pinSpacing: true,
            anticipatePin: 1,
            onUpdate: (self) => {
              const p = self.progress;

              // Dynamic processing label in Phase B
              if (p < 0.62) {
                setProcessingLabel(PROCESSING_LABELS[0]);
              } else if (p < 0.68) {
                setProcessingLabel(PROCESSING_LABELS[1]);
              } else if (p < 0.74) {
                setProcessingLabel(PROCESSING_LABELS[2]);
              } else {
                setProcessingLabel(PROCESSING_LABELS[3]);
              }

              // 1. Problem Stage B: subtle card micro-shake + amber border pulse
              if (p >= 0.14 && !latch.stageB) {
                latch.stageB = true;
                playRapidDecayShake("[data-problem-card] article", 2.5, 1.5, 0.35, 0.2);
              } else if (p < 0.08) {
                latch.stageB = false;
              }

              // 2. Problem Stage C: scene shake on convergence
              if (p >= 0.24 && !latch.stageC && sceneRef.current) {
                latch.stageC = true;
                playRapidDecayShake(sceneRef.current, 6.5, 4, 0.6, 0.26);
              } else if (p < 0.18) {
                latch.stageC = false;
              }

              // 3. Problem Stage D: reveal scale pulse
              if (p >= 0.34 && !latch.stageD) {
                latch.stageD = true;
                gsap.fromTo("[data-problem-reveal-inner]", { scale: 0.97 }, { scale: 1, duration: 0.26 });
              } else if (p < 0.28) {
                latch.stageD = false;
              }

              // 4. Clarity Core Activation: strong cinematic impact + glow pulse
              if (p >= 0.53 && !latch.coreActivate && sceneRef.current) {
                latch.coreActivate = true;
                playRapidDecayShake(sceneRef.current, 8.5, 5, 0.85, 0.32);
                gsap.fromTo(
                  "[data-core-glow]",
                  { scale: 0.9, opacity: 0.5 },
                  { scale: 1.22, opacity: 1, duration: 0.35, ease: "power2.out", yoyo: true, repeat: 1 },
                );
              } else if (p < 0.46) {
                latch.coreActivate = false;
              }

              // 5. Structured Output Cards arrival: controlled impact shake
              if (p >= 0.78 && !latch.outputsArrive && sceneRef.current) {
                latch.outputsArrive = true;
                playRapidDecayShake(sceneRef.current, 6, 4, 0.55, 0.26);
              } else if (p < 0.7) {
                latch.outputsArrive = false;
              }

              // 6. Final Brief assembly: strong closing impact pulse
              if (p >= 0.9 && !latch.finalBrief && sceneRef.current) {
                latch.finalBrief = true;
                playRapidDecayShake(sceneRef.current, 7, 4.5, 0.65, 0.28);
              } else if (p < 0.82) {
                latch.finalBrief = false;
              }
            },
          },
        });

        // === NAMED TIMELINE LABELS ===
        tl.addLabel("problemIntro", 0);
        CONVERSATION_CARDS.forEach((card, index) => {
          tl.fromTo(
            `[data-problem-card="${card.id}"]`,
            {
              opacity: 0,
              x: card.initialOffset.x,
              y: card.initialOffset.y,
              rotate: card.initialOffset.rotate,
              filter: "blur(8px)",
            },
            {
              opacity: 1,
              x: 0,
              y: 0,
              rotate: card.initialOffset.rotate * 0.6,
              filter: "blur(0px)",
              duration: 0.08,
              ease: "power2.out",
            },
            0.02 + index * 0.02,
          );
        });

        tl.addLabel("problemIndicators", 0.12);
        tl.fromTo(
          "[data-problem-indicator]",
          { opacity: 0, y: 10, scale: 0.92 },
          { opacity: 1, y: 0, scale: 1, duration: 0.07, stagger: 0.015, ease: "power2.out" },
          "problemIndicators",
        );

        tl.addLabel("problemConverge", 0.22);
        CONVERSATION_CARDS.forEach((card) => {
          tl.to(
            `[data-problem-card="${card.id}"]`,
            {
              x: card.convergeOffset.x,
              y: card.convergeOffset.y,
              rotate: card.convergeOffset.rotate,
              duration: 0.09,
              ease: "power2.inOut",
            },
            "problemConverge",
          );
        });

        tl.addLabel("problemReveal", 0.32);
        tl.to(
          "[data-problem-card]",
          { opacity: 0.28, scale: 0.94, filter: "blur(1.5px)", duration: 0.07 },
          "problemReveal",
        );
        tl.to("[data-problem-indicator]", { opacity: 0.2, duration: 0.06 }, "problemReveal");
        tl.fromTo(
          "[data-problem-reveal]",
          { opacity: 0, y: 20, scale: 0.97, filter: "blur(6px)" },
          { opacity: 1, y: 0, scale: 1, filter: "blur(0px)", duration: 0.08, ease: "power3.out" },
          0.33,
        );

        // === SEAMLESS PROBLEM-TO-CLARITY TRANSITION ===
        tl.addLabel("clarityTransition", 0.44);
        tl.to(
          "[data-problem-header]",
          { opacity: 0, y: -16, filter: "blur(4px)", duration: 0.08, ease: "power2.inOut" },
          "clarityTransition",
        );
        tl.to(
          "[data-problem-reveal]",
          { opacity: 0.08, scale: 0.84, y: -18, filter: "blur(6px)", duration: 0.09, ease: "power2.inOut" },
          "clarityTransition",
        );
        tl.to("[data-problem-indicator]", { opacity: 0, duration: 0.06 }, "clarityTransition");

        tl.fromTo("[data-clarity-layer]", { opacity: 0 }, { opacity: 1, duration: 0.06 }, 0.46);
        tl.fromTo(
          "[data-clarity-header]",
          { opacity: 0, y: 18, filter: "blur(6px)" },
          { opacity: 1, y: 0, filter: "blur(0px)", duration: 0.08, ease: "power3.out" },
          0.47,
        );

        // === PHASE A: INTELLIGENCE ACTIVATION ===
        tl.addLabel("intelligenceCore", 0.52);
        tl.fromTo(
          "[data-clarity-core]",
          { opacity: 0, scale: 0.72, filter: "blur(8px)" },
          { opacity: 1, scale: 1, filter: "blur(0px)", duration: 0.09, ease: "back.out(1.4)" },
          "intelligenceCore",
        );
        tl.fromTo("[data-processing-badge]", { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.06 }, 0.56);
        tl.to(
          "[data-core-ring='outer']",
          { rotation: 180, scale: 1.06, duration: 0.22, ease: "none" },
          "intelligenceCore",
        );
        tl.to("[data-core-ring='inner']", { rotation: -180, duration: 0.22, ease: "none" }, "intelligenceCore");

        // === PHASE B: CLIENT INFORMATION PROCESSING ===
        tl.addLabel("clientProcessing", 0.62);
        CONVERSATION_CARDS.forEach((card) => {
          tl.to(
            `[data-problem-card="${card.id}"]`,
            {
              x: card.absorbOffset.x,
              y: card.absorbOffset.y,
              scale: 0.25,
              opacity: 0,
              filter: "blur(6px)",
              duration: 0.11,
              ease: "power2.in",
            },
            "clientProcessing",
          );
        });
        tl.fromTo(
          "[data-core-particle]",
          { opacity: 0, scale: 0.4 },
          { opacity: 1, scale: 1.2, duration: 0.06, stagger: 0.015 },
          0.63,
        );
        tl.to("[data-core-particle]", { x: 0, y: 0, opacity: 0, scale: 0.2, duration: 0.08 }, 0.69);

        // === PHASE C: STRUCTURED INTELLIGENCE ===
        tl.addLabel("structuredOutputs", 0.75);
        if (clarityPaths.length > 0) {
          tl.to(
            clarityPaths,
            { strokeDashoffset: 0, duration: 0.09, stagger: 0.02, ease: "power2.out" },
            "structuredOutputs",
          );
        }
        tl.fromTo("[data-path-particle]", { opacity: 0, scale: 0.5 }, { opacity: 1, scale: 1.1, duration: 0.05 }, 0.76);
        tl.to("[data-path-particle]", { opacity: 0, duration: 0.05 }, 0.83);

        tl.fromTo(
          "[data-clarity-output]",
          { opacity: 0, y: 20, scale: 0.95, filter: "blur(4px)" },
          { opacity: 1, y: 0, scale: 1, filter: "blur(0px)", duration: 0.08, stagger: 0.03, ease: "power3.out" },
          0.78,
        );

        // === PHASE D: FINAL PROJECT BRIEF ===
        tl.addLabel("finalBrief", 0.89);
        tl.fromTo(
          "[data-clarity-brief]",
          { opacity: 0, y: 22, scale: 0.96, filter: "blur(6px)" },
          { opacity: 1, y: 0, scale: 1, filter: "blur(0px)", duration: 0.1, ease: "power3.out" },
          "finalBrief",
        );

        timelineRef.current = tl;
      },
    );

    return () => {
      timelineRef.current = null;
      mm.revert();
    };
  }, []);

  useEffect(() => {
    if (inspectProgress === null || !timelineRef.current) return;
    const st = timelineRef.current.scrollTrigger;
    if (st) {
      const targetY = st.start + (st.end - st.start) * inspectProgress;
      window.scrollTo({ top: targetY, behavior: "instant" });
      ScrollTrigger.update();
    } else {
      timelineRef.current.progress(inspectProgress);
    }
  }, [inspectProgress]);

  return (
    <section
      id="how-it-works"
      ref={sectionRef}
      aria-labelledby="problem-heading"
      className="relative z-10 mx-auto flex w-full max-w-[1200px] scroll-mt-24 flex-col items-center px-4 py-8 sm:px-6 md:py-10"
    >
      <div ref={sceneRef} className="relative flex w-full flex-col items-center">
        {/* Chapter 01 Problem Header */}
        <div data-problem-header className="mx-auto max-w-[680px] text-center">
          <span className="inline-flex items-center rounded-full border border-[rgba(170,183,197,0.38)] bg-[rgba(230,238,246,0.6)] px-3.5 py-1 font-mono text-[11px] font-semibold uppercase tracking-widest text-[#527FA8] shadow-2xs backdrop-blur-md">
            CHAPTER 01 — THE PROBLEM
          </span>

          <h2
            id="problem-heading"
            className="mt-3 text-[34px] leading-[1.08] font-extrabold tracking-[-0.04em] text-[#0f172a] sm:text-[46px] lg:text-[54px]"
          >
            Great ideas.
            <br />
            <span className="clarivo-gradient-accent">Messy requirements.</span>
          </h2>

          <p className="mt-2.5 text-[15px] text-slate-600 sm:text-[17px]">
            A familiar conversation for every developer and agency.
          </p>
        </div>

        {/* Unified Storytelling Stage */}
        <div
          data-problem-stage
          className="relative mt-6 w-full max-w-[1040px] md:mt-8 md:min-h-[460px] md:perspective-[1200px]"
        >
          {/* Client Message Cards */}
          <div className="grid gap-4 md:block md:h-[380px]">
            {CONVERSATION_CARDS.map((card) => (
              <div key={card.id} data-problem-card={card.id} className={`relative md:absolute ${card.desktopPos}`}>
                <ClientMessageCard quote={card.quote} timestamp={card.timestamp} />
                <div
                  data-problem-indicator
                  className={`mt-2 flex justify-end md:mt-0 md:absolute ${card.indicatorPos}`}
                >
                  <MissingDecisionIndicator label={card.question} connectorDirection={card.connector} />
                </div>
              </div>
            ))}
          </div>

          {/* Problem Reveal Panel */}
          <div
            data-problem-reveal
            className="mt-6 md:pointer-events-auto md:absolute md:inset-x-0 md:top-16 md:mt-0 md:flex md:items-center md:justify-center"
          >
            <div data-problem-reveal-inner className="w-full">
              <ProblemRevealCard />
            </div>
          </div>

          {/* Extended Clarity Intelligence Transformation Layer */}
          <div className="mt-8 md:pointer-events-auto md:absolute md:inset-x-0 md:-top-24 md:mt-0">
            <ClarityIntelligenceStage processingLabel={processingLabel} />
          </div>
        </div>
      </div>
    </section>
  );
}
