"use client";

import { designTokens } from "@/config/design-tokens";
import { ensureGsapRegistered, gsap, prefersReducedMotion, ScrollTrigger } from "./gsap-setup";

export interface ScrollTriggerOptions {
  trigger: gsap.DOMTarget;
  start?: string;
  end?: string;
  scrub?: boolean | number;
  pin?: boolean | gsap.DOMTarget;
  markers?: boolean;
  toggleActions?: string;
}

export function createScrollTriggerConfig(options: ScrollTriggerOptions): ScrollTrigger.Vars {
  return {
    trigger: options.trigger,
    start: options.start ?? "top 82%",
    end: options.end ?? "bottom 20%",
    scrub: options.scrub ?? false,
    pin: options.pin ?? false,
    markers: options.markers ?? false,
    toggleActions: options.toggleActions ?? "play none none reverse",
  };
}

export function createScrollTimeline(options: ScrollTriggerOptions): gsap.core.Timeline | null {
  if (!ensureGsapRegistered()) return null;
  if (prefersReducedMotion()) {
    return gsap.timeline({ paused: true });
  }
  return gsap.timeline({
    scrollTrigger: createScrollTriggerConfig(options),
  });
}

export interface TextRevealOptions {
  target: gsap.DOMTarget;
  y?: number;
  duration?: number;
  stagger?: number;
  scrollTrigger?: ScrollTriggerOptions;
}

export function animateTextReveal(options: TextRevealOptions): gsap.core.Tween | null {
  if (!ensureGsapRegistered()) return null;
  if (prefersReducedMotion()) {
    return gsap.set(options.target, { opacity: 1, y: 0 }) as unknown as gsap.core.Tween;
  }

  return gsap.fromTo(
    options.target,
    { opacity: 0, y: options.y ?? 24 },
    {
      opacity: 1,
      y: 0,
      duration: options.duration ?? designTokens.animation.durations.slow,
      stagger: options.stagger ?? 0.06,
      ease: designTokens.animation.easings.standard,
      ...(options.scrollTrigger ? { scrollTrigger: createScrollTriggerConfig(options.scrollTrigger) } : {}),
    },
  );
}

export interface StaggerEntryOptions {
  targets: gsap.DOMTarget;
  y?: number;
  scale?: number;
  stagger?: number;
  duration?: number;
  scrollTrigger?: ScrollTriggerOptions;
}

export function animateStaggerEntry(options: StaggerEntryOptions): gsap.core.Tween | null {
  if (!ensureGsapRegistered()) return null;
  if (prefersReducedMotion()) {
    return gsap.set(options.targets, { opacity: 1, y: 0, scale: 1 }) as unknown as gsap.core.Tween;
  }

  return gsap.fromTo(
    options.targets,
    {
      opacity: 0,
      y: options.y ?? 28,
      scale: options.scale ?? 0.98,
    },
    {
      opacity: 1,
      y: 0,
      scale: 1,
      duration: options.duration ?? designTokens.animation.durations.slow,
      stagger: options.stagger ?? 0.08,
      ease: designTokens.animation.easings.spring,
      ...(options.scrollTrigger ? { scrollTrigger: createScrollTriggerConfig(options.scrollTrigger) } : {}),
    },
  );
}

export interface MaskedTransitionOptions {
  target: gsap.DOMTarget;
  direction?: "up" | "down" | "left" | "right";
  duration?: number;
  scrollTrigger?: ScrollTriggerOptions;
}

const CLIP_FROM: Record<NonNullable<MaskedTransitionOptions["direction"]>, string> = {
  up: "inset(100% 0% 0% 0%)",
  down: "inset(0% 0% 100% 0%)",
  left: "inset(0% 100% 0% 0%)",
  right: "inset(0% 0% 0% 100%)",
};

export function animateMaskedTransition(options: MaskedTransitionOptions): gsap.core.Tween | null {
  if (!ensureGsapRegistered()) return null;
  if (prefersReducedMotion()) {
    return gsap.set(options.target, { clipPath: "inset(0% 0% 0% 0%)", opacity: 1 }) as unknown as gsap.core.Tween;
  }

  const direction = options.direction ?? "up";
  return gsap.fromTo(
    options.target,
    { clipPath: CLIP_FROM[direction], opacity: 0.2 },
    {
      clipPath: "inset(0% 0% 0% 0%)",
      opacity: 1,
      duration: options.duration ?? designTokens.animation.durations.cinematic,
      ease: designTokens.animation.easings.spring,
      ...(options.scrollTrigger ? { scrollTrigger: createScrollTriggerConfig(options.scrollTrigger) } : {}),
    },
  );
}

export interface HorizontalTrackOptions {
  container: gsap.DOMTarget;
  track: HTMLElement;
  distancePx?: number;
}

export function animateHorizontalTrack(options: HorizontalTrackOptions): gsap.core.Tween | null {
  if (!ensureGsapRegistered()) return null;
  if (prefersReducedMotion()) return null;

  const distance = options.distancePx ?? Math.max(0, options.track.scrollWidth - options.track.clientWidth);
  if (distance <= 0) return null;

  return gsap.to(options.track, {
    x: -distance,
    ease: designTokens.animation.easings.linear,
    scrollTrigger: createScrollTriggerConfig({
      trigger: options.container,
      start: "top top",
      end: `+=${distance}`,
      scrub: true,
      pin: true,
    }),
  });
}

export interface ParallaxOptions {
  target: gsap.DOMTarget;
  trigger: gsap.DOMTarget;
  yPercent?: number;
}

export function animateParallax(options: ParallaxOptions): gsap.core.Tween | null {
  if (!ensureGsapRegistered()) return null;
  if (prefersReducedMotion()) return null;

  const offset = options.yPercent ?? 12;
  return gsap.fromTo(
    options.target,
    { yPercent: -offset },
    {
      yPercent: offset,
      ease: designTokens.animation.easings.linear,
      scrollTrigger: createScrollTriggerConfig({
        trigger: options.trigger,
        start: "top bottom",
        end: "bottom top",
        scrub: true,
      }),
    },
  );
}

export interface StickyCardStackOptions {
  cards: HTMLElement[];
  minScale?: number;
  scaleStep?: number;
  start?: string;
  end?: string;
}

/**
 * Scroll-driven sticky card stacking helper.
 * Reference for Phase 05 (Feature Storytelling Cards): https://youtu.be/MRCAX4EgLV8
 */
export function createStickyCardStack(options: StickyCardStackOptions): gsap.core.Tween[] {
  if (!ensureGsapRegistered()) return [];
  if (prefersReducedMotion() || options.cards.length === 0) return [];

  const minScale = options.minScale ?? 0.9;
  const scaleStep = options.scaleStep ?? 0.03;

  return options.cards.map((card, index) => {
    const targetScale = Math.max(minScale, 1 - (options.cards.length - 1 - index) * scaleStep);
    return gsap.to(card, {
      scale: targetScale,
      ease: designTokens.animation.easings.linear,
      scrollTrigger: {
        trigger: card,
        start: options.start ?? "top 15%",
        end: options.end ?? "bottom 15%",
        scrub: true,
      },
    });
  });
}

export interface MicroInteractionOptions {
  target: gsap.DOMTarget;
  scale?: number;
  y?: number;
  duration?: number;
}

export function animateMicroInteraction(options: MicroInteractionOptions): gsap.core.Tween | null {
  if (!ensureGsapRegistered()) return null;
  if (prefersReducedMotion()) return null;

  return gsap.to(options.target, {
    scale: options.scale ?? 1.02,
    y: options.y ?? -2,
    duration: options.duration ?? designTokens.animation.durations.fast,
    ease: designTokens.animation.easings.standard,
  });
}

export { ScrollTrigger };
