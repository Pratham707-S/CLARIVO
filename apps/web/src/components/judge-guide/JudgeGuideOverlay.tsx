"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { useReducedMotion } from "framer-motion";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  ChevronLeft,
  ChevronRight,
  Compass,
  Copy,
  RotateCcw,
  SkipForward,
  Sparkles,
  X,
} from "lucide-react";
import { findVisibleElementBySelectors } from "@/lib/judge-guide/navigation";
import { detectPortalFromPath } from "@/lib/judge-guide/storage";
import type { GuideArrowDirection } from "@/lib/judge-guide/types";
import { cn } from "@/lib/utils/cn";
import { useJudgeGuide } from "./JudgeGuideProvider";

interface TargetRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

function ArrowBadge({ direction, stepNumber }: { direction: GuideArrowDirection; stepNumber: number }) {
  const Icon =
    direction === "up"
      ? ArrowUp
      : direction === "down"
        ? ArrowDown
        : direction === "left"
          ? ArrowLeft
          : ArrowRight;
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-[linear-gradient(135deg,#2563EB_0%,#7C3AED_100%)] px-2 py-0.5 text-[10.5px] font-bold text-white shadow-xs">
      <Icon className="h-3 w-3" aria-hidden="true" />
      <span>#{stepNumber}</span>
    </span>
  );
}

export function JudgeGuideOverlay() {
  const pathname = usePathname() ?? "/";
  const prefersReducedMotion = useReducedMotion();
  const {
    state,
    currentStep,
    modeSteps,
    currentIndex,
    isQuickComplete,
    isCompleteDone,
    projectMismatch,
    canAdvance,
    nextStep,
    prevStep,
    skipStep,
    closeGuide,
    resumeGuide,
    restartGuide,
    continueFullDemo,
  } = useJudgeGuide();

  const cardRef = useRef<HTMLElement | null>(null);
  const [targetRect, setTargetRect] = useState<TargetRect | null>(null);
  const [cardHeight, setCardHeight] = useState(320);
  const [viewport, setViewport] = useState({ width: 1440, height: 900 });
  const [copiedSample, setCopiedSample] = useState(false);
  const [mobileCollapsed, setMobileCollapsed] = useState(false);

  const portal = detectPortalFromPath(pathname);
  const isSuppressedRoute = portal === "auth" || portal === "public";
  const isClientInterview = pathname === "/client/interview";

  // Escape key closes the guide cleanly while preserving progress
  useEffect(() => {
    if (!state?.active || state.closed || isSuppressedRoute) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeGuide();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [closeGuide, isSuppressedRoute, state?.active, state?.closed]);

  useEffect(() => {
    setCopiedSample(false);
  }, [currentStep?.id]);

  useEffect(() => {
    const syncViewport = () => setViewport({ width: window.innerWidth, height: window.innerHeight });
    syncViewport();
    window.addEventListener("resize", syncViewport);
    return () => window.removeEventListener("resize", syncViewport);
  }, []);

  useLayoutEffect(() => {
    if (!state?.active || state.closed || !currentStep || isSuppressedRoute || projectMismatch || isQuickComplete || isCompleteDone) {
      setTargetRect(null);
      return;
    }
    if (portal !== currentStep.portal) {
      setTargetRect(null);
      return;
    }

    const updateRect = (scrollIfNeeded = false) => {
      setViewport({ width: window.innerWidth, height: window.innerHeight });
      const found = findVisibleElementBySelectors(
        (selector) => document.querySelectorAll(selector),
        currentStep.targetSelector,
        currentStep.fallbackSelector,
      );
      if (!found) {
        setTargetRect(null);
        return;
      }
      const { element: el, rect } = found;
      if (scrollIfNeeded && (rect.top < 64 || rect.bottom > window.innerHeight - 64)) {
        el.scrollIntoView({ behavior: prefersReducedMotion ? "auto" : "smooth", block: "center", inline: "nearest" });
      }
      setTargetRect({ top: rect.top, left: rect.left, width: rect.width, height: rect.height });
    };

    updateRect(true);
    const onUpdate = () => updateRect(false);
    window.addEventListener("scroll", onUpdate, true);
    window.addEventListener("resize", onUpdate);
    const observer = new MutationObserver(onUpdate);
    observer.observe(document.body, { childList: true, subtree: true, attributes: true });

    return () => {
      window.removeEventListener("scroll", onUpdate, true);
      window.removeEventListener("resize", onUpdate);
      observer.disconnect();
    };
  }, [currentStep, isQuickComplete, isSuppressedRoute, pathname, portal, prefersReducedMotion, projectMismatch, state?.active, state?.closed]);

  useLayoutEffect(() => {
    if (cardRef.current) {
      const h = cardRef.current.offsetHeight;
      if (h > 0 && Math.abs(h - cardHeight) > 4) {
        setCardHeight(h);
      }
    }
  });

  const isMobile = viewport.width < 640;

  if (!state?.active || isSuppressedRoute) return null;

  // Closed state: compact floating Resume pill
  if (state.closed) {
    return (
      <div className={cn("fixed right-4 z-[70]", isClientInterview || isMobile ? "top-20" : "bottom-16")}>
        <button
          type="button"
          onClick={resumeGuide}
          className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#DBEAFE] bg-white/95 px-4 py-2 text-[12.5px] font-semibold text-[#0F172A] shadow-[0_14px_34px_-12px_rgba(37,99,235,0.35)] backdrop-blur-xl transition hover:border-[#2563EB] hover:text-[#2563EB] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
          aria-label="Resume Judge Guided Demo"
        >
          <Compass className="h-4 w-4 text-[#2563EB]" />
          <span>Resume Guide ({currentIndex + 1}/{modeSteps.length})</span>
        </button>
      </div>
    );
  }

  if (!currentStep) return null;

  const portalBadge =
    currentStep.portal === "developer"
      ? "Demo Developer"
      : currentStep.portal === "client"
        ? "Demo Client"
        : "Judge Demo";

  // Quick Demo completion summary card
  if (isQuickComplete) {
    return (
      <div
        role="dialog"
        aria-label="Quick Guided Demo Complete"
        className="fixed right-4 bottom-4 z-50 w-[min(420px,calc(100vw-2rem))] rounded-2xl border border-[#DBEAFE] bg-white/95 p-5 shadow-[0_22px_50px_-16px_rgba(37,99,235,0.3)] backdrop-blur-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="inline-flex items-center gap-2 rounded-full bg-[#EDE9FE] px-2.5 py-1 text-[11px] font-bold text-[#7C3AED]">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Quick Guided Demo Complete</span>
          </div>
          <button
            type="button"
            onClick={closeGuide}
            aria-label="Close Guide"
            className="cursor-pointer rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <p className="mt-3 text-[13.5px] leading-relaxed font-medium text-[#0F172A]">
          You have experienced how CLARIVO converts client conversations into traceable project requirements and keeps
          developers informed when the scope changes.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={continueFullDemo}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[linear-gradient(135deg,#2563EB_0%,#7C3AED_100%)] px-3.5 py-2 text-[12.5px] font-semibold text-white shadow-sm hover:brightness-105"
          >
            <span>Continue Full Demo</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => restartGuide("quick")}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-[12px] font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Restart</span>
          </button>
        </div>
      </div>
    );
  }

  // Complete Guided Demo (33/33) completion card
  if (isCompleteDone) {
    return (
      <div
        role="dialog"
        aria-label="Complete Guided Demo Finished"
        className="fixed right-4 bottom-4 z-[70] w-[min(420px,calc(100vw-2rem))] rounded-2xl border border-[#DBEAFE] bg-white/95 p-5 shadow-[0_22px_50px_-16px_rgba(37,99,235,0.3)] backdrop-blur-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="inline-flex items-center gap-2 rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-800">
            <Check className="h-3.5 w-3.5" />
            <span>Complete Guided Demo Finished</span>
          </div>
          <button
            type="button"
            onClick={closeGuide}
            aria-label="Close Guide"
            className="cursor-pointer rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <h3 className="mt-3 text-[16px] font-bold text-[#0F172A]">33-step walkthrough completed</h3>
        <p className="mt-1.5 text-[13px] leading-relaxed text-[#475569]">
          You have completed the full Developer–Client guided walkthrough. Official project approval remains governed by
          readiness checks and authorized account sign-off.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => restartGuide("complete")}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[linear-gradient(135deg,#2563EB_0%,#7C3AED_100%)] px-3.5 py-2 text-[12px] font-semibold text-white shadow-xs hover:brightness-105"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Restart Complete Demo</span>
          </button>
          <button
            type="button"
            onClick={closeGuide}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-[12px] font-semibold text-slate-700 hover:bg-slate-50"
          >
            <span>Close</span>
          </button>
        </div>
      </div>
    );
  }

  // Compute clamped floating tooltip coordinates + actual pointer direction using real measured cardHeight
  const cardWidth = 304;
  let tooltipStyle: React.CSSProperties = {
    right: 16,
    ...(isClientInterview ? { top: 80 } : { bottom: 16 }),
    width: cardWidth,
  };
  let pointerSide: GuideArrowDirection = currentStep.arrow;
  let pointerOffset = 28;

  if (!isMobile && targetRect) {
    const gap = 18;
    const fitsRight = targetRect.left + targetRect.width + gap + cardWidth <= viewport.width - 12;
    const fitsLeft = targetRect.left - gap - cardWidth >= 12;
    const fitsAbove = targetRect.top - gap - cardHeight >= 12;
    const fitsBelow = targetRect.top + targetRect.height + gap + cardHeight <= viewport.height - 12;

    let top = targetRect.top;
    let left = targetRect.left;

    const placeRight = () => {
      top = targetRect.top + targetRect.height / 2 - 48;
      left = targetRect.left + targetRect.width + gap;
      pointerSide = "left";
    };
    const placeLeft = () => {
      top = targetRect.top + targetRect.height / 2 - 48;
      left = targetRect.left - cardWidth - gap;
      pointerSide = "right";
    };
    const placeAbove = () => {
      top = targetRect.top - cardHeight - gap;
      left = targetRect.left + targetRect.width / 2 - cardWidth / 2;
      pointerSide = "down";
    };
    const placeBelow = () => {
      top = targetRect.top + targetRect.height + gap;
      left = targetRect.left + targetRect.width / 2 - cardWidth / 2;
      pointerSide = "up";
    };

    const isClientFormStep = currentStep.id === "step-08" || currentStep.id === "step-10";
    const isModalInputStep =
      currentStep.id === "step-03" &&
      typeof document !== "undefined" &&
      Boolean(document.querySelector('[data-tour-target="dev-create-project-btn"]'));
    if (isModalInputStep && fitsRight) placeRight();
    else if (isModalInputStep && fitsLeft) placeLeft();
    else if (isModalInputStep && fitsAbove) placeAbove();
    else if (isClientFormStep && fitsLeft) placeLeft();
    else if (isClientFormStep && fitsRight) placeRight();
    else if (currentStep.id === "step-06" && fitsAbove) placeAbove();
    else if (currentStep.id === "step-06" && fitsBelow) placeBelow();
    else if (currentStep.arrow === "left" && fitsRight) placeRight();
    else if (currentStep.arrow === "right" && fitsLeft) placeLeft();
    else if (currentStep.arrow === "up" && fitsBelow) placeBelow();
    else if (currentStep.arrow === "down" && fitsAbove && targetRect.top > viewport.height * 0.48) placeAbove();
    else if (fitsRight) placeRight();
    else if (fitsLeft) placeLeft();
    else if (fitsBelow) placeBelow();
    else if (fitsAbove) placeAbove();
    else {
      top = 16;
      left = viewport.width - cardWidth - 16;
      pointerSide = currentStep.arrow;
    }

    top = Math.max(12, Math.min(viewport.height - cardHeight - 72, top));
    left = Math.max(12, Math.min(viewport.width - cardWidth - 12, left));
    tooltipStyle = { top, left, width: cardWidth };

    if (pointerSide === "left" || pointerSide === "right") {
      pointerOffset = Math.max(24, Math.min(cardHeight - 36, targetRect.top + targetRect.height / 2 - top));
    } else {
      pointerOffset = Math.max(24, Math.min(cardWidth - 36, targetRect.left + targetRect.width / 2 - left));
    }
  }

  const wrongPortal = portal !== currentStep.portal;

  async function handleCopySample() {
    if (!currentStep?.samplePrompt) return;
    try {
      await navigator.clipboard.writeText(currentStep.samplePrompt.text);
      setCopiedSample(true);
      setTimeout(() => setCopiedSample(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  }

  return (
    <>
      {/* Non-blocking target spotlight outline (above modals/drawers) */}
      {targetRect && !wrongPortal && !projectMismatch ? (
        <div
          data-tour-spotlight="active"
          aria-hidden="true"
          className={cn(
            "pointer-events-none fixed z-[60] rounded-2xl border-[3px] border-[#2563EB] bg-blue-500/[0.04] shadow-[0_0_0_5px_rgba(59,130,246,0.28),0_14px_34px_-10px_rgba(37,99,235,0.45)] transition-all duration-200",
            !prefersReducedMotion && "animate-pulse",
          )}
          style={{
            top: Math.max(4, targetRect.top - 5),
            left: Math.max(4, targetRect.left - 5),
            width: targetRect.width + 10,
            height: targetRect.height + 10,
          }}
        >
          <span className="absolute -top-3.5 -left-2.5 inline-flex items-center gap-1 rounded-full bg-[linear-gradient(135deg,#2563EB_0%,#7C3AED_100%)] px-2.5 py-0.5 text-[10.5px] font-bold text-white shadow-md">
            <span>Step {currentStep.stepNumber}</span>
          </span>
        </div>
      ) : null}

      {/* Floating Glass Tooltip Card (or collapsible bottom card on mobile) */}
      <aside
        ref={cardRef}
        data-tour-card="active"
        data-tour-arrow={pointerSide}
        role="region"
        aria-label={`Judge Guided Demo Step ${currentIndex + 1} of ${modeSteps.length}`}
        style={isMobile ? undefined : tooltipStyle}
        className={cn(
          "pointer-events-auto fixed z-[70] rounded-2xl border-2 border-[#93C5FD] bg-white/97 p-3.5 shadow-[0_24px_56px_-16px_rgba(37,99,235,0.34),inset_0_1px_0_rgba(255,255,255,0.95)] backdrop-blur-2xl",
          isMobile && "right-3 left-3 p-3.5",
          isMobile && (isClientInterview ? "top-20 max-h-[45dvh] overflow-y-auto" : "bottom-3"),
        )}
      >
        {/* Prominent directional pointer arrow aimed directly at the target */}
        {!isMobile && targetRect && !wrongPortal && !projectMismatch ? (
          <div
            data-tour-pointer={pointerSide}
            aria-hidden="true"
            style={
              pointerSide === "left"
                ? { top: pointerOffset, left: -11 }
                : pointerSide === "right"
                  ? { top: pointerOffset, right: -11 }
                  : pointerSide === "up"
                    ? { top: -11, left: pointerOffset }
                    : { bottom: -11, left: pointerOffset }
            }
            className={cn(
              "pointer-events-none absolute flex h-5 w-5 -translate-x-0 -translate-y-0 rotate-45 items-center justify-center border-[#2563EB] bg-[#2563EB] shadow-sm",
              pointerSide === "left" && "border-b-2 border-l-2",
              pointerSide === "right" && "border-t-2 border-r-2",
              pointerSide === "up" && "border-t-2 border-l-2",
              pointerSide === "down" && "border-r-2 border-b-2",
            )}
          />
        ) : null}
        {/* Header row */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <ArrowBadge direction={pointerSide} stepNumber={currentStep.stepNumber} />
            <span className="rounded-full bg-[#DBEAFE]/80 px-2 py-0.5 text-[10.5px] font-semibold text-[#2563EB]">
              {portalBadge}
            </span>
            <span className="text-[11px] font-semibold text-[#64748B]">
              {currentIndex + 1} / {modeSteps.length}
            </span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setMobileCollapsed((prev) => !prev)}
              className="cursor-pointer rounded-lg px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100"
            >
              {mobileCollapsed ? "Expand" : "Minimize"}
            </button>
            <button
              type="button"
              onClick={() => restartGuide()}
              title="Restart Guide"
              aria-label="Restart Guide"
              className="cursor-pointer rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-[#2563EB]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={closeGuide}
              title="Close Guide (Esc)"
              aria-label="Close Guide"
              className="cursor-pointer rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-[#2563EB]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Progress bar */}
        <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-slate-100">
          <div
            className="h-full rounded-full bg-[linear-gradient(90deg,#2563EB_0%,#7C3AED_100%)] transition-all duration-300"
            style={{ width: `${Math.round(((currentIndex + 1) / modeSteps.length) * 100)}%` }}
          />
        </div>

        {!mobileCollapsed ? (
          <>
            <h4 className="mt-2.5 text-[14px] font-bold text-[#0F172A]">{currentStep.heading}</h4>
            <p className="mt-1 text-[12.5px] leading-relaxed text-[#475569]">{currentStep.copy}</p>

            {!wrongPortal && !projectMismatch ? (
              currentStep.actionDriven ? (
                canAdvance ? (
                  <p className="mt-2 rounded-xl border border-emerald-200/80 bg-emerald-50/90 px-2.5 py-1.5 text-[11.5px] font-medium text-emerald-800">
                    Action completed · Click <strong>Next</strong> to continue.
                  </p>
                ) : (
                  <p className="mt-2 rounded-xl border border-amber-200/90 bg-amber-50/90 px-2.5 py-1.5 text-[11.5px] font-medium text-amber-900">
                    <strong>Action required:</strong> {currentStep.advanceWhen}
                  </p>
                )
              ) : (
                <p className="mt-2 rounded-xl border border-blue-200/70 bg-blue-50/70 px-2.5 py-1.5 text-[11.5px] font-medium text-[#1E40AF]">
                  Overview step · Click <strong>Next</strong> anytime.
                </p>
              )
            ) : null}

            {projectMismatch ? (
              <p className="mt-2 rounded-xl border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11.5px] font-medium text-amber-900">
                Active project differs from demo project{state.projectName ? ` (${state.projectName})` : ""}. Switch back to
                continue this walkthrough.
              </p>
            ) : wrongPortal ? (
              <p className="mt-2 rounded-xl border border-[#DBEAFE] bg-[#EFF6FF] px-2.5 py-1.5 text-[11.5px] font-medium text-[#1E40AF]">
                Expected portal: <strong>{portalBadge}</strong>
                {state.projectName ? ` · ${state.projectName}` : ""}. Switch to that tab or screen to continue.
              </p>
            ) : !targetRect ? (
              <p className="mt-2 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11.5px] text-slate-600">
                Waiting for <strong>{currentStep.advanceWhen}</strong> on {currentStep.routeMatch}.
              </p>
            ) : null}

            {currentStep.crossTabInstruction ? (
              <p className="mt-2 rounded-xl border border-[#EDE9FE] bg-[#F5F3FF] px-2.5 py-1.5 text-[11.5px] font-medium text-[#5B21B6]">
                {currentStep.crossTabInstruction}
              </p>
            ) : null}

            {currentStep.samplePrompt ? (
              <div className="mt-2.5 rounded-xl border border-slate-200 bg-slate-50/80 p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-600">{currentStep.samplePrompt.label}</span>
                  <button
                    type="button"
                    onClick={() => void handleCopySample()}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-[#2563EB] hover:bg-blue-50"
                  >
                    {copiedSample ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                    <span>{copiedSample ? "Copied" : "Copy sample"}</span>
                  </button>
                </div>
                <p className="mt-1 line-clamp-2 text-[11px] text-slate-600">{currentStep.samplePrompt.text}</p>
              </div>
            ) : null}

            {/* Controls */}
            <div className="mt-3 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={prevStep}
                disabled={currentIndex === 0}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11.5px] font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>Previous</span>
              </button>

              <div className="flex items-center gap-1.5">
                {currentStep.optional ? (
                  <button
                    type="button"
                    onClick={skipStep}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11.5px] font-semibold text-slate-600 hover:bg-slate-50"
                  >
                    <SkipForward className="h-3 w-3" />
                    <span>Skip</span>
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={nextStep}
                  disabled={!canAdvance}
                  title={!canAdvance ? `Complete first: ${currentStep.advanceWhen}` : currentStep.nextActionLabel}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[linear-gradient(135deg,#2563EB_0%,#7C3AED_100%)] px-3 py-1.5 text-[11.5px] font-semibold text-white shadow-xs hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <span>Next</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </>
        ) : null}
      </aside>
    </>
  );
}
