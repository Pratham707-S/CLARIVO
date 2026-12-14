"use client";

import { motion } from "framer-motion";
import { Check, Minus } from "lucide-react";
import { PRICING_COMPARISON_GROUPS, type ComparisonCellValue, type FeatureAvailability } from "@/config/pricing";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { cn } from "@/lib/utils/cn";

function AvailabilityBadge({ availability }: { availability: FeatureAvailability }) {
  const isAvailable = availability === "available";
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-semibold tracking-tight",
        isAvailable
          ? "border border-emerald-200/80 bg-emerald-50/90 text-emerald-700"
          : "border border-[#a9aec8]/50 bg-[#eef2ff]/90 text-[#4c5c84]",
      )}
    >
      {isAvailable ? "Available" : "Planned"}
    </span>
  );
}

function ComparisonValue({ value, highlighted }: { value: ComparisonCellValue; highlighted?: boolean }) {
  if (typeof value === "boolean") {
    return value ? (
      <span
        className={cn(
          "inline-flex h-6 w-6 items-center justify-center rounded-full",
          highlighted ? "bg-[#182332] text-white" : "bg-[#e6eef6] text-[#34547a]",
        )}
        aria-label="Included"
      >
        <Check className="h-3.5 w-3.5" strokeWidth={2.4} />
      </span>
    ) : (
      <span className="inline-flex h-6 w-6 items-center justify-center text-slate-400" aria-label="Not included">
        <Minus className="h-3.5 w-3.5" strokeWidth={2} />
      </span>
    );
  }

  return (
    <span className={cn("text-[12.5px] font-semibold", highlighted ? "text-[#111827]" : "text-[#334155]")}>
      {value}
    </span>
  );
}

export function PricingComparison() {
  const reducedMotion = useReducedMotion();

  return (
    <motion.section
      aria-labelledby="comparison-heading"
      initial={reducedMotion ? false : { opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.1 }}
      transition={reducedMotion ? { duration: 0 } : { duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
      className="mx-auto mt-16 w-full max-w-[1120px] sm:mt-20"
    >
      <div className="mx-auto max-w-2xl text-center">
        <span className="inline-flex items-center rounded-full border border-[rgba(170,183,197,0.4)] bg-white/75 px-3 py-1 text-[11.5px] font-semibold uppercase tracking-[0.08em] text-[#527FA8] backdrop-blur-md">
          Feature Comparison
        </span>
        <h2
          id="comparison-heading"
          className="mt-3 text-[1.75rem] font-bold tracking-[-0.025em] text-[#111827] sm:text-[2.25rem]"
        >
          Every capability, clearly scoped
        </h2>
        <p className="mt-2.5 text-[14.5px] leading-relaxed text-[#475569] sm:text-[15.5px]">
          Compare live Round 3 workflows against upcoming team and billing capabilities.
        </p>
      </div>

      {/* Desktop / Tablet comparison table (md and up) */}
      <div className="mt-8 hidden overflow-hidden rounded-3xl border border-white/85 bg-white/75 shadow-[0_18px_44px_rgba(36,56,85,0.08)] backdrop-blur-xl md:block">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-slate-200/70 bg-white/60">
              <th
                scope="col"
                className="w-[43%] px-6 py-5 text-[12.5px] font-semibold uppercase tracking-[0.08em] text-[#475569]"
              >
                Capability
              </th>
              <th scope="col" className="w-[19%] px-4 py-5 text-center text-[14px] font-semibold text-[#111827]">
                Free
              </th>
              <th
                scope="col"
                className="w-[19%] bg-[#e6eef6]/55 px-4 py-5 text-center text-[14px] font-bold text-[#182332]"
              >
                Freelancer
              </th>
              <th scope="col" className="w-[19%] px-4 py-5 text-center text-[14px] font-semibold text-[#111827]">
                Agency / Team
              </th>
            </tr>
          </thead>
          <tbody>
            {PRICING_COMPARISON_GROUPS.map((group) => (
              <FragmentGroup key={group.category} group={group} />
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile stacked comparison cards (< md, 320px-767px) */}
      <div className="mt-7 space-y-6 md:hidden">
        {PRICING_COMPARISON_GROUPS.map((group) => (
          <div
            key={group.category}
            className="overflow-hidden rounded-2xl border border-white/85 bg-white/80 shadow-[0_12px_30px_rgba(36,56,85,0.07)] backdrop-blur-xl"
          >
            <div className="border-b border-slate-200/70 bg-[#eef2ff]/60 px-4 py-3">
              <h3 className="text-[12px] font-bold uppercase tracking-[0.08em] text-[#334155]">{group.category}</h3>
            </div>
            <div className="divide-y divide-slate-200/60">
              {group.rows.map((row) => (
                <div key={row.feature} className="p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[14px] font-semibold text-[#111827]">{row.feature}</p>
                    <AvailabilityBadge availability={row.availability} />
                  </div>
                  <p className="mt-1 text-[12.5px] leading-relaxed text-[#475569]">{row.description}</p>
                  <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl border border-slate-200/70 bg-white/70 p-2.5 text-center">
                    <div className="flex flex-col items-center gap-1">
                      <span className="text-[10.5px] font-semibold uppercase tracking-wide text-[#64748b]">Free</span>
                      <ComparisonValue value={row.free} />
                    </div>
                    <div className="flex flex-col items-center gap-1 rounded-lg bg-[#e6eef6]/60 py-1">
                      <span className="text-[10.5px] font-bold uppercase tracking-wide text-[#182332]">Freelancer</span>
                      <ComparisonValue value={row.freelancer} highlighted />
                    </div>
                    <div className="flex flex-col items-center gap-1">
                      <span className="text-[10.5px] font-semibold uppercase tracking-wide text-[#64748b]">Agency</span>
                      <ComparisonValue value={row.agency} />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </motion.section>
  );
}

function FragmentGroup({ group }: { group: (typeof PRICING_COMPARISON_GROUPS)[number] }) {
  return (
    <>
      <tr className="border-y border-slate-200/60 bg-[#f5f7fc]/85">
        <th
          colSpan={4}
          scope="colgroup"
          className="px-6 py-3 text-[11.5px] font-bold uppercase tracking-[0.09em] text-[#4C5C84]"
        >
          {group.category}
        </th>
      </tr>
      {group.rows.map((row) => (
        <tr key={row.feature} className="border-b border-slate-200/50 last:border-b-0">
          <th scope="row" className="px-6 py-4 align-top font-normal">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[14px] font-semibold text-[#111827]">{row.feature}</span>
              <AvailabilityBadge availability={row.availability} />
            </div>
            <p className="mt-1 text-[12.5px] leading-relaxed text-[#475569]">{row.description}</p>
          </th>
          <td className="px-4 py-4 text-center align-middle">
            <ComparisonValue value={row.free} />
          </td>
          <td className="bg-[#e6eef6]/35 px-4 py-4 text-center align-middle">
            <ComparisonValue value={row.freelancer} highlighted />
          </td>
          <td className="px-4 py-4 text-center align-middle">
            <ComparisonValue value={row.agency} />
          </td>
        </tr>
      ))}
    </>
  );
}
