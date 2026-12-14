"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  BrainCircuit,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  HelpCircle,
  Sparkles,
} from "lucide-react";
import type { ProjectRequirementItem } from "@/lib/api/endpoints";
import { GlassCard } from "@/components/dashboard/glass-primitives";
import type { ClassificationFilter } from "./ClassificationCardsRow";

export interface DiscoveredRequirementsCardProps {
  projectId: string;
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
  projectId,
  requirements,
  activeFilter,
  onResetFilter,
  selectedRequirementId,
  onSelectRequirement,
}: DiscoveredRequirementsCardProps) {
  const [page, setPage] = useState(1);
  const [viewAllBounded, setViewAllBounded] = useState(false);
  const pageSize = 6;

  const filtered =
    activeFilter === "ALL" ? requirements : requirements.filter((req) => req.classification === activeFilter);
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const displayed = viewAllBounded
    ? filtered
    : filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  useEffect(() => {
    setPage(1);
  }, [activeFilter, requirements.length]);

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

          <div className="flex items-center gap-3">
            {filtered.length > pageSize ? (
              <button
                type="button"
                onClick={() => setViewAllBounded((prev) => !prev)}
                className="inline-flex cursor-pointer items-center gap-1 text-[12px] font-semibold text-[#2563EB] hover:underline"
              >
                <span>{viewAllBounded ? "Paginate (6)" : `View All (${filtered.length})`}</span>
              </button>
            ) : (
              <span className="text-[12px] font-semibold text-[#526080]">{filtered.length} total</span>
            )}
            <Link
              href={`/dashboard/requirements?projectId=${encodeURIComponent(projectId)}`}
              className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#4F46E5] hover:underline"
            >
              <span>Full Viewer</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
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
          <ul className={`mt-3.5 space-y-2.5 ${viewAllBounded ? "max-h-[480px] overflow-y-auto pr-1" : ""}`}>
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
                    className={`flex w-full cursor-pointer items-start justify-between gap-3 rounded-[16px] border px-3.5 py-3 text-left transition-all ${
                      isSelected
                        ? "border-[#2563EB]/50 bg-white/95 shadow-sm"
                        : "border-white/85 bg-white/65 hover:bg-white/90"
                    }`}
                  >
                    <div className="flex min-w-0 items-start gap-3">
                      <span
                        className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/90 shadow-2xs ${meta.iconWrap}`}
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="line-clamp-2 text-[13.5px] leading-snug font-semibold text-[#10152E]">
                          {req.description}
                        </p>
                        <p className="mt-1 line-clamp-1 text-[11.5px] text-[#526080]">{explanation}</p>
                      </div>
                    </div>

                    <span
                      className={`mt-0.5 shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${meta.badgeClass}`}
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

      {!viewAllBounded && filtered.length > pageSize ? (
        <div className="mt-3 flex items-center justify-between border-t border-white/80 pt-3 text-[11.5px] text-[#526080]">
          <span>
            Showing {(currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, filtered.length)} of{" "}
            {filtered.length}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              aria-label="Previous requirements page"
              className="rounded-lg border border-white bg-white/85 p-1 text-[#10152E] disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <span className="px-1.5 font-semibold text-[#10152E]">
              {currentPage}/{totalPages}
            </span>
            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              aria-label="Next requirements page"
              className="rounded-lg border border-white bg-white/85 p-1 text-[#10152E] disabled:opacity-40"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      ) : null}
    </GlassCard>
  );
}
