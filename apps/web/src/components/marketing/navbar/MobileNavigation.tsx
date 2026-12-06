"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, Menu, X } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { PRODUCT_CAPABILITIES } from "./ProductDropdown";
import { StarBorderButton } from "./StarBorderButton";

export interface MobileNavigationProps {
  navItems: ReadonlyArray<{ label: string; href: string }>;
}

export function MobileNavigation({ navItems }: MobileNavigationProps) {
  const [open, setOpen] = useState(false);
  const [productOpen, setProductOpen] = useState(false);
  const panelId = useId();
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open]);

  return (
    <div className="md:hidden">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={open ? "Close navigation menu" : "Open navigation menu"}
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl border border-slate-200/80 bg-white/70 text-[#0f172a] backdrop-blur-md transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-blue-600"
      >
        {open ? <X className="h-5 w-5" strokeWidth={2} /> : <Menu className="h-5 w-5" strokeWidth={2} />}
      </button>

      <AnimatePresence>
        {open ? (
          <motion.div
            id={panelId}
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -10, scale: 0.99 }}
            animate={reducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.99 }}
            transition={reducedMotion ? { duration: 0.05 } : { duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="absolute top-full right-4 left-4 z-50 mt-2 rounded-2xl border border-white/90 bg-white/90 p-4 shadow-[0_24px_50px_-14px_rgba(15,23,42,0.16)] backdrop-blur-xl"
          >
            <nav aria-label="Mobile navigation" className="flex flex-col gap-1">
              {/* Product expandable section */}
              <div>
                <button
                  type="button"
                  aria-expanded={productOpen}
                  onClick={() => setProductOpen((prev) => !prev)}
                  className="flex w-full cursor-pointer items-center justify-between rounded-xl px-3 py-2.5 text-left text-[14px] font-medium text-[#0f172a] transition-colors hover:bg-blue-50/70"
                >
                  <span>Product</span>
                  <ChevronDown
                    className={`h-4 w-4 text-slate-500 transition-transform duration-200 ${productOpen ? "rotate-180" : ""}`}
                    strokeWidth={2}
                  />
                </button>

                <AnimatePresence initial={false}>
                  {productOpen ? (
                    <motion.div
                      initial={reducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
                      animate={reducedMotion ? { opacity: 1 } : { opacity: 1, height: "auto" }}
                      exit={reducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
                      transition={reducedMotion ? { duration: 0.05 } : { duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                      className="overflow-hidden pl-2"
                    >
                      <div className="my-1 grid gap-1 border-l border-blue-100 pl-2">
                        {PRODUCT_CAPABILITIES.map((item) => {
                          const Icon = item.icon;
                          return (
                            <Link
                              key={item.title}
                              href={item.href}
                              onClick={() => setOpen(false)}
                              className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium text-slate-700 transition-colors hover:bg-blue-50/70 hover:text-[#2563eb]"
                            >
                              <Icon className="h-3.5 w-3.5 text-[#2563eb]" strokeWidth={1.9} />
                              <span>{item.title}</span>
                            </Link>
                          );
                        })}
                      </div>
                    </motion.div>
                  ) : null}
                </AnimatePresence>
              </div>

              {navItems.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setOpen(false)}
                  className="rounded-xl px-3 py-2.5 text-[14px] font-medium text-[#334155] transition-colors hover:bg-blue-50/70 hover:text-[#2563eb]"
                >
                  {item.label}
                </Link>
              ))}

              <div className="my-2 h-px bg-slate-200/70" />

              <div className="flex items-center justify-between gap-3 px-1 pt-1">
                <Link
                  href="/login"
                  onClick={() => setOpen(false)}
                  className="rounded-xl px-3 py-2 text-[14px] font-medium text-[#0f172a] transition-colors hover:bg-slate-100/80"
                >
                  Log in
                </Link>
                <StarBorderButton href="/get-started" size="sm" onClick={() => setOpen(false)}>
                  Get Started
                </StarBorderButton>
              </div>
            </nav>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
