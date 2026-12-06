# CLARIVO Animation Standards

## Dual-Library Architecture

- **GSAP + ScrollTrigger**:
  - Scroll-driven storytelling
  - Sticky card stacking (`createStickyCardStack`)
  - Scroll-synchronized timelines (`createScrollTimeline`)
  - Complex text reveals (`animateTextReveal`)
  - Parallax (`animateParallax`), pinned sections, and masked transitions (`animateMaskedTransition`)
- **Framer Motion (`framer-motion`)**:
  - Navbar interactions
  - Hover animations & buttons
  - Micro-interactions
  - Component entry/exit & layout transitions
  - Dropdowns and menus

> [!IMPORTANT]
> Never allow GSAP and Framer Motion to control the same `transform` or `opacity` property on the same DOM element simultaneously.

## Lifecycle & Accessibility

1. Scope all GSAP animations via `useGsapContext` (`gsap.context()`) with automatic `ctx.revert()` cleanup on unmount.
2. Register `ScrollTrigger` once on the client (`ensureGsapRegistered()`).
3. Respect `prefers-reduced-motion: reduce` in both JS (`useReducedMotion`, `prefersReducedMotion()`) and CSS (`globals.css`).
4. `LenisProvider` remains disabled globally (`enabled={false}`) until the animation playground is validated.
