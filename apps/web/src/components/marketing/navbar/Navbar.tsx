"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { useEffect, useState } from "react";
import { ClarivoLogo } from "@/components/shared/ClarivoLogo";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { cn } from "@/lib/utils/cn";
import { MobileNavigation } from "./MobileNavigation";
import { NavLink } from "./NavLink";
import { ProductDropdown } from "./ProductDropdown";
import { StarBorderButton } from "./StarBorderButton";

const PRIMARY_NAV_ITEMS = [
  { label: "Use Cases", href: "#use-cases" },
  { label: "How it Works", href: "#how-it-works" },
  { label: "Pricing", href: "/pricing" },
] as const;

export function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    const updateScroll = () => {
      setScrolled(window.scrollY > 16);
    };

    updateScroll();
    window.addEventListener("scroll", updateScroll, { passive: true });
    return () => window.removeEventListener("scroll", updateScroll);
  }, []);

  return (
    <motion.header
      initial={reducedMotion ? false : { opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={reducedMotion ? { duration: 0 } : { duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
      className={cn(
        "fixed top-0 right-0 left-0 z-[var(--z-navbar)] w-full transition-all duration-300",
        scrolled
          ? "border-b border-white/50 bg-white/55 shadow-[0_4px_24px_-12px_rgba(15,23,42,0.06)] backdrop-blur-md"
          : "border-b border-transparent bg-transparent shadow-none",
      )}
    >
      <div className="relative mx-auto flex h-[76px] w-full max-w-[1440px] items-center justify-between px-5 sm:px-8 md:h-[78px] md:px-10 lg:px-16">
        {/* Left: Original CLARIVO mark + wordmark */}
        <ClarivoLogo href="/" />

        {/* Center: Desktop primary links */}
        <nav aria-label="Primary" className="hidden items-center gap-8 md:flex lg:gap-10">
          <ProductDropdown />
          {PRIMARY_NAV_ITEMS.map((item) => (
            <NavLink key={item.href} href={item.href}>
              {item.label}
            </NavLink>
          ))}
        </nav>

        {/* Right: Desktop auth + Star Border CTA */}
        <div className="hidden items-center gap-6 md:flex">
          <Link
            href="/login"
            className="rounded-md py-1 text-[14px] font-medium text-[#0f172a] transition-colors duration-200 hover:text-[#2563eb] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600"
          >
            Log in
          </Link>
          <StarBorderButton href="/get-started">Get Started</StarBorderButton>
        </div>

        {/* Mobile: Compact CTA (where space permits) + Menu trigger */}
        <div className="flex items-center gap-2.5 md:hidden">
          <div className="hidden sm:inline-flex">
            <StarBorderButton href="/get-started" size="sm">
              Get Started
            </StarBorderButton>
          </div>
          <MobileNavigation navItems={PRIMARY_NAV_ITEMS} />
        </div>
      </div>
    </motion.header>
  );
}
