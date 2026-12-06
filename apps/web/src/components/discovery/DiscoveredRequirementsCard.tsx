"use client";

import { useState } from "react";
import { AlertTriangle, ArrowRight, BrainCircuit, CheckCircle2, HelpCircle, Sparkles } from "lucide-react";
import type { ProjectRequirementItem } from "@/lib/api/endpoints";
import { GlassCard } from "@/components/dashboard/glass-primitives";
import type { ClassificationFilter } from "./ClassificationCardsRow";

export interface DiscoveredRequirementsCardProps {
  requirements: ProjectRequirementItem[];
  activeFilter: ClassificationFilter;
  onResetFilter: () => void;
  selectedRequirementId?: string | null;
  onSelectRequirement: (req: ProjectRequirementItem) => void;
}

const CLASSIFICATION_META: Record<
  ProjectRequirementItem["classification"],
  { label: string; badgeClass: string; iconWrap: string; icon: typeof CheckCircle2 }
> = {
  CONFIRMED: {
    label: "Confirmed",
    badgeClass: "bg-emerald-100/85 text-emerald-700",
    iconWrap: "bg-emerald-50 text-emerald-600",
    icon: CheckCircle2,
  },
  UNCLEAR: {
    label: "Unclear",
    badgeClass: "bg-amber-100/90 text-amber-800",
    iconWrap: "bg-amber-50 text-amber-600",
    icon: HelpCircle,
  },
  MISSING: {
    label: "Missing",
    badgeClass: "bg-rose-100/90 text-rose-700",
    iconWrap: "bg-rose-50 text-rose-600",
    icon: AlertTriangle,
  },
  SUGGESTED: {
    label: "AI Suggested",
    badgeClass: "bg-[#EDE9FE] text-[#6D28D9]",
    iconWrap: "bg-violet-50 text-[#7047EB]",
    icon: Sparkles,
  },
};

export function DiscoveredRequirementsCard({
  requirements,
  activeFilter,
  onResetFilter,
  selectedRequirementId,
  onSelectRequirement,
}: DiscoveredRequirementsCardProps) {
  const [showAll, setShowAll] = useState(false);

  const filtered =
    activeFilter === "ALL" ? requirements : requirements.filter((req) => req.classification === activeFilter);
  const displayed = showAll ? filtered : filtered.slice(0, 4);

  return (
    <GlassCard className="flex flex-col justify-between p-5">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/90 bg-white/75 text-[#7047EB] shadow-2xs">
              <BrainCircuit className="h-4 w-4" />
            </span>
            <h2 className="text-[15px] font-bold text-[#10152E]">AI Discovered Requirements</h2>
            {activeFilter !== "ALL" ? (
              <button
                type="button"
                onClick={onResetFilter}
                className="cursor-pointer rounded-full bg-[#EEF2FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#2563EB] hover:bg-blue-100"
              >
                {CLASSIFICATION_META[activeFilter].label} · Show All
              </button>
            ) : null}
          </div>

          {filtered.length > 4 ? (
            <button
              type="button"
              onClick={() => setShowAll((prev) => !prev)}
              className="inline-flex cursor-pointer items-center gap-1 text-[12px] font-semibold text-[#2563EB] hover:underline"
            >
              <span>{showAll ? "Show Fewer" : `View All (${filtered.length})`}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          ) : (
            <span className="text-[12px] font-semibold text-[#526080]">{filtered.length} total</span>
          )}
        </div>

        {filtered.length === 0 ? (
          <div className="mt-4 rounded-[18px] border border-dashed border-[#2563EB]/25 bg-white/45 p-6 text-center">
            <p className="text-[13px] font-semibold text-[#10152E]">
              {activeFilter === "ALL"
                ? "No requirements discovered yet"
                : `No ${CLASSIFICATION_META[activeFilter].label.toLowerCase()} requirements`}
            </p>
            {activeFilter !== "ALL" ? (
              <button
                type="button"
                onClick={onResetFilter}
                className="mt-2 cursor-pointer text-[12px] font-semibold text-[#2563EB] hover:underline"
              >
                Return to all requirements
              </button>
            ) : null}
          </div>
        ) : (
          <ul className="mt-3.5 space-y-2.5">
            {displayed.map((req) => {
              const meta = CLASSIFICATION_META[req.classification] ?? CLASSIFICATION_META.UNCLEAR;
              const Icon = meta.icon;
              const isSelected = selectedRequirementId === req.id;
              const evidenceQuote = req.evidence?.[0]?.quotedText;
              const explanation = evidenceQuote
                ? `Evidence: "${evidenceQuote}"`
                : (req.evidence?.[0]?.validationReason ?? `${req.category.replaceAll("_", " ")} · v${req.version}`);

              return (
                <li key={req.id}>
                  <button
                    type="button"
                    onClick={() => onSelectRequirement(req)}
                    className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-[16px] border px-3.5 py-3 text-left transition-all ${
                      isSelected
                        ? "border-[#2563EB]/50 bg-white/95 shadow-sm"
                        : "border-white/85 bg-white/65 hover:bg-white/90"
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/90 shadow-2xs ${meta.iconWrap}`}
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-[13.5px] font-semibold text-[#10152E]">{req.description}</p>
                        <p className="truncate text-[11.5px] text-[#526080]">{explanation}</p>
                      </div>
                    </div>

                    <span
                      className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${meta.badgeClass}`}
                    >
                      {meta.label}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </GlassCard>
  );
}
