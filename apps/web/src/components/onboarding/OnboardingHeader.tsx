"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ClarivoLogo } from "@/components/shared/ClarivoLogo";

export function OnboardingHeader() {
  return (
    <header className="relative z-20 mx-auto flex w-full max-w-[1200px] items-center justify-between gap-4 px-5 pt-6 pb-2 sm:px-8">
      <div className="flex items-center gap-3">
        <ClarivoLogo href="/" />
        <span className="hidden h-4 w-px bg-slate-300/80 sm:inline-block" aria-hidden="true" />
        <span className="hidden text-[13px] font-medium text-slate-600 sm:inline-block">AI Business Analyst</span>
      </div>

      <div className="flex items-center gap-3.5">
        <span className="hidden text-[13px] font-medium text-slate-600 sm:inline-block">Have an account?</span>
        <Link
          href="/login"
          className="group inline-flex items-center gap-1.5 rounded-full border border-white/90 bg-white/75 px-4 py-2 text-[13px] font-semibold text-[#10152E] shadow-[0_6px_18px_-8px_rgba(37,99,235,0.2)] backdrop-blur-md transition-all duration-200 hover:-translate-y-0.5 hover:bg-white hover:text-[#2563EB] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
        >
          <span>Sign In</span>
          <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
        </Link>
      </div>
    </header>
  );
}
