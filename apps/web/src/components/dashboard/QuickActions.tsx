"use client";

import { ArrowRight, FileText, Layers, MessageCircleMore, Sparkles } from "lucide-react";
import type { DashboardNavId } from "./DashboardSidebar";
import { GlassCard } from "./glass-primitives";

const QUICK_ACTION_ITEMS: ReadonlyArray<{
  id: string;
  navTarget: DashboardNavId;
  title: string;
  description: string;
  icon: typeof Sparkles;
  iconColor: string;
}> = [
  {
    id: "ai-analysis",
    navTarget: "discovery",
    title: "AI Analysis",
    description: "Extract and classify requirements.",
    icon: Sparkles,
    iconColor: "text-[#2563EB]",
  },
  {
    id: "view-blueprint",
    navTarget: "blueprint",
    title: "View Blueprint",
    description: "See a visual project structure.",
    icon: Layers,
    iconColor: "text-[#7047EB]",
  },
  {
    id: "ask-analyst",
    navTarget: "analyst",
    title: "Ask AI Analyst",
    description: "Get project-specific answers.",
    icon: MessageCircleMore,
    iconColor: "text-[#2563EB]",
  },
  {
    id: "create-brief",
    navTarget: "brief",
    title: "Create Brief",
    description: "Generate a professional project brief.",
    icon: FileText,
    iconColor: "text-[#7047EB]",
  },
];

export interface QuickActionsProps {
  onSelectAction: (navTarget: DashboardNavId) => void;
}

export function QuickActions({ onSelectAction }: QuickActionsProps) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {QUICK_ACTION_ITEMS.map((item) => {
        const Icon = item.icon;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelectAction(item.navTarget)}
            onMouseMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              e.currentTarget.style.setProperty("--glare-x", `${e.clientX - rect.left}px`);
              e.currentTarget.style.setProperty("--glare-y", `${e.clientY - rect.top}px`);
            }}
            className="group relative cursor-pointer text-left focus-visible:outline-2 focus-visible:outline-[#2563EB]"
          >
            <GlassCard className="relative h-full overflow-hidden rounded-[16px] p-3.5 transition-all duration-200 group-hover:-translate-y-0.5 group-hover:border-white group-hover:shadow-[0_14px_32px_-10px_rgba(37,99,235,0.22)]">
              {/* Restrained Aceternity Glare Card hover reflection */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
                style={{
                  background:
                    "radial-gradient(220px circle at var(--glare-x, 50%) var(--glare-y, 50%), rgba(255,255,255,0.52), rgba(221,214,254,0.14) 45%, transparent 75%)",
                }}
              />
              <div className="relative z-10 flex items-start justify-between gap-2">
                <Icon
                  className={`h-5 w-5 ${item.iconColor} transition-transform duration-200 group-hover:scale-105`}
                  strokeWidth={1.85}
                />
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-white/85 bg-white/55 text-[#526080] transition-all duration-200 group-hover:border-[#2563EB]/30 group-hover:bg-white group-hover:text-[#2563EB]">
                  <ArrowRight className="h-3 w-3 transition-transform duration-200 group-hover:translate-x-0.5" />
                </span>
              </div>
              <h3 className="relative z-10 mt-2.5 text-[13px] font-bold text-[#10152E]">{item.title}</h3>
              <p className="relative z-10 mt-0.5 text-[11.5px] leading-snug text-[#526080]">{item.description}</p>
            </GlassCard>
          </button>
        );
      })}
    </div>
  );
}
