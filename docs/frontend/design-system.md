# CLARIVO Design System (Light Frosted-Glass Reference Direction)

## Visual Direction

Extracted from the CLARIVO UI reference image:

- **Canvas**: Light icy-white and soft periwinkle (`#f6f8ff` → `#eef2ff`)
- **Atmospheric Waves**: Luminous cyan (`#38bdf8`), sky blue (`#60a5fa`), indigo (`#818cf8`), and soft violet (`#c084fc`)
- **Glassmorphism**: Translucent white glass surfaces (`rgba(255, 255, 255, 0.68)` / `0.84`) with `backdrop-filter: blur(18px)`, crisp white borders (`rgba(255, 255, 255, 0.86)`), and soft indigo-tinted shadows
- **Typography**: Deep slate primary (`#0f172a`), slate secondary (`#475569`), muted slate (`#64748b`), `Inter` for UI/editorial copy, `JetBrains Mono` for technical labels
- **CTAs & Accents**: Electric blue-to-violet gradient (`#1d4ed8` → `#4f46e5` → `#7c3aed`)

## Token & Background Sources

- **CSS Custom Properties & Tailwind Theme**: `apps/web/src/styles/tokens.css`, `apps/web/src/app/globals.css`
- **BrandBackground Styles & Component**: `apps/web/src/styles/brand-background.css`, `apps/web/src/components/shared/BrandBackground.tsx`
- **Typed JS/GSAP Tokens**: `apps/web/src/config/design-tokens.ts`

> [!NOTE]
> `BrandBackground` is a CSS/SVG recreation based on the CLARIVO reference image (the original Expo A source was not present in the workspace).
