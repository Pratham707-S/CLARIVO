"use client";

import type { LucideIcon } from "lucide-react";
import {
  BrainCircuit,
  ClipboardList,
  FilePenLine,
  Inbox,
  ListFilter,
  MessageCircleQuestion,
  MessageSquareText,
  ScanSearch,
  Target,
  Workflow,
} from "lucide-react";
import LogoLoop, { type LogoItem } from "@/components/ui/LogoLoop";
import { useReducedMotion } from "@/hooks/use-reduced-motion";

interface MarqueeCapability {
  id: string;
  label: string;
  icon: LucideIcon;
  accent: string;
}

const ROW_ONE_ITEMS: readonly MarqueeCapability[] = [
  { id: "client-request", label: "Client Request", icon: MessageSquareText, accent: "#527FA8" },
  { id: "ai-analysis", label: "AI Analysis", icon: BrainCircuit, accent: "#34465B" },
  { id: "evidence-lens", label: "Evidence Lens", icon: ScanSearch, accent: "#527FA8" },
  {
    id: "requirement-classification",
    label: "Requirement Classification",
    icon: ListFilter,
    accent: "#34465B",
  },
  { id: "multi-channel-intake", label: "Multi-channel Intake", icon: Inbox, accent: "#527FA8" },
];

const ROW_TWO_ITEMS: readonly MarqueeCapability[] = [
  {
    id: "smart-clarification",
    label: "Smart Clarification",
    icon: MessageCircleQuestion,
    accent: "#527FA8",
  },
  { id: "scope-definition", label: "Scope Definition", icon: Target, accent: "#34465B" },
  {
    id: "deliverables-checklist",
    label: "Deliverables Checklist",
    icon: ClipboardList,
    accent: "#527FA8",
  },
  { id: "project-blueprint", label: "Project Blueprint", icon: Workflow, accent: "#34465B" },
  {
    id: "editable-project-brief",
    label: "Editable Project Brief",
    icon: FilePenLine,
    accent: "#7A81A3",
  },
];

function MarqueeGlassCard({ item }: { item: MarqueeCapability }) {
  const Icon = item.icon;

  return (
    <div className="clarivo-marquee-card group/card inline-flex h-[52px] items-center gap-3 rounded-2xl border border-white/85 bg-[linear-gradient(145deg,rgba(255,255,255,0.78)_0%,rgba(230,238,246,0.56)_100%)] px-4 text-[#111827] shadow-[0_8px_24px_rgba(36,56,85,0.07),inset_0_1px_0_rgba(255,255,255,0.85)] backdrop-blur-md transition-all duration-300 hover:-translate-y-0.5 hover:border-white hover:shadow-[0_12px_28px_rgba(36,56,85,0.11),inset_0_1px_0_rgba(255,255,255,0.95)] sm:h-[56px] sm:px-5">
      <span
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[rgba(170,183,197,0.3)] bg-[rgba(230,238,246,0.75)] transition-transform duration-300 group-hover/card:scale-105"
        style={{ color: item.accent }}
      >
        <Icon className="h-4 w-4" strokeWidth={2} />
      </span>
      <span className="whitespace-nowrap text-[13.5px] font-semibold tracking-[-0.01em] text-[#111827] sm:text-[14px]">
        {item.label}
      </span>
    </div>
  );
}

function toLogoItems(items: readonly MarqueeCapability[]): LogoItem[] {
  return items.map((item) => ({
    node: <MarqueeGlassCard item={item} />,
    ariaLabel: item.label,
  }));
}

const ROW_ONE_LOGOS = toLogoItems(ROW_ONE_ITEMS);
const ROW_TWO_LOGOS = toLogoItems(ROW_TWO_ITEMS);

export function MarqueeSection() {
  const prefersReducedMotion = useReducedMotion();
  const baseSpeed = prefersReducedMotion ? 0 : 42;

  return (
    <section
      aria-label="CLARIVO workflow capabilities"
      data-marquee-section
      className="relative z-10 mx-auto flex w-full max-w-[1320px] flex-col justify-center gap-3.5 overflow-hidden px-2 py-8 sm:gap-4 sm:px-6 sm:py-10 lg:px-8"
    >
      <LogoLoop
        logos={ROW_ONE_LOGOS}
        direction="left"
        speed={baseSpeed}
        gap={16}
        logoHeight={56}
        pauseOnHover
        hoverSpeed={0}
        fadeOut
        fadeOutWidth={96}
        scrollBoost={0}
        draggable={false}
        ariaLabel="Primary CLARIVO discovery capabilities"
        className="py-1"
      />

      <LogoLoop
        logos={ROW_TWO_LOGOS}
        direction="right"
        speed={baseSpeed}
        gap={16}
        logoHeight={56}
        pauseOnHover
        hoverSpeed={0}
        fadeOut
        fadeOutWidth={96}
        scrollBoost={0}
        draggable={false}
        ariaLabel="Secondary CLARIVO delivery capabilities"
        className="py-1"
      />
    </section>
  );
}
