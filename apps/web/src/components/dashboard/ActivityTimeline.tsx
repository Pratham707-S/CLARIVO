"use client";

import { motion } from "framer-motion";
import { CheckCircle2, FileText, FolderKanban, Sparkles, Workflow } from "lucide-react";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import type { ProjectSummary } from "@/lib/api/endpoints";
import { cn } from "@/lib/utils/cn";

export interface ActivityItem {
  id: string;
  projectName: string;
  description: string;
  timestamp: string;
  status: string;
  statusTone: "indigo" | "amber" | "emerald";
  kind: "analysis" | "blueprint" | "brief" | "project";
}

const STATUS_STYLE: Record<ActivityItem["statusTone"], string> = {
  indigo: "border-[#DDD6FE] bg-[#EEF2FF] text-[#7047EB]",
  amber: "border-amber-200/80 bg-amber-50/90 text-amber-700",
  emerald: "border-emerald-200/80 bg-emerald-50/90 text-emerald-700",
};

const ICON_MAP = {
  analysis: Sparkles,
  blueprint: Workflow,
  brief: FileText,
  project: FolderKanban,
} as const;

const DOT_COLOR: Record<ActivityItem["statusTone"], string> = {
  indigo: "bg-[#2563EB]",
  amber: "bg-amber-500",
  emerald: "bg-emerald-500",
};

export interface ActivityTimelineProps {
  items: readonly ActivityItem[];
  onSelectProject?: (item: ActivityItem) => void;
}

export function buildActivityFromProjects(projects: readonly ProjectSummary[], previewMode: boolean): ActivityItem[] {
  if (previewMode) {
    const descriptions: ReadonlyArray<
      Pick<ActivityItem, "description" | "timestamp" | "status" | "statusTone" | "kind">
    > = [
      {
        description: "Requirements analyzed",
        timestamp: "2h ago",
        status: "In Progress",
        statusTone: "indigo",
        kind: "analysis",
      },
      {
        description: "Blueprint updated",
        timestamp: "5h ago",
        status: "Review",
        statusTone: "amber",
        kind: "blueprint",
      },
      {
        description: "Project brief generated",
        timestamp: "1d ago",
        status: "Completed",
        statusTone: "emerald",
        kind: "brief",
      },
    ];

    return projects.slice(0, 3).map((project, idx) => {
      const template = descriptions[idx] ?? {
        description: "Workspace created",
        timestamp: "Recently",
        status: project.role ?? "Active",
        statusTone: "indigo" as const,
        kind: "project" as const,
      };
      return {
        id: project.id,
        projectName: project.name,
        ...template,
      };
    });
  }

  return projects.slice(0, 4).map((project) => {
    const created = new Date(project.createdAt);
    const formatted = Number.isNaN(created.getTime())
      ? "Recently"
      : created.toLocaleDateString(undefined, { month: "short", day: "numeric" });
    return {
      id: project.id,
      projectName: project.name,
      description: `Workspace role: ${project.role ?? "Member"}`,
      timestamp: formatted,
      status: project.role ?? "Active",
      statusTone: "indigo" as const,
      kind: "project" as const,
    };
  });
}

export function ActivityTimeline({ items, onSelectProject }: ActivityTimelineProps) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <div className="relative space-y-2">
      {items.map((item, idx) => {
        const Icon = ICON_MAP[item.kind] ?? CheckCircle2;
        const isLast = idx === items.length - 1;

        return (
          <motion.div
            key={item.id}
            initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.22, delay: idx * 0.05 }}
            className="relative flex items-stretch gap-3"
          >
            {/* Timeline Dot & Vertical Connector */}
            <div className="relative flex w-4 shrink-0 flex-col items-center pt-3.5">
              <span className={cn("h-2 w-2 rounded-full ring-4 ring-white/70", DOT_COLOR[item.statusTone])} />
              {!isLast ? <span aria-hidden="true" className="mt-1 w-px flex-1 bg-white/80" /> : null}
            </div>

            {/* Activity Row Card */}
            <button
              type="button"
              onClick={() => onSelectProject?.(item)}
              className="flex min-w-0 flex-1 cursor-pointer items-center justify-between gap-2.5 rounded-[12px] border border-white/80 bg-white/55 px-3 py-2 text-left transition-all hover:border-white hover:bg-white/85"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] border border-white/85 bg-white/75 text-[#2563EB]">
                  <Icon className="h-3.5 w-3.5" strokeWidth={2} />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-[12.5px] font-semibold text-[#10152E]">{item.projectName}</p>
                  <p className="truncate text-[11px] text-[#526080]">
                    {item.description} · {item.timestamp}
                  </p>
                </div>
              </div>

              <span
                className={cn(
                  "shrink-0 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold",
                  STATUS_STYLE[item.statusTone],
                )}
              >
                {item.status}
              </span>
            </button>
          </motion.div>
        );
      })}
    </div>
  );
}
