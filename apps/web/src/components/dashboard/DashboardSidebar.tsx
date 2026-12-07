"use client";

import {
  ArrowRight,
  Bot,
  Compass,
  FileBarChart2,
  FileText,
  History,
  LayoutDashboard,
  ListChecks,
  MessageSquareText,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Send,
  Settings,
  ShieldCheck,
  Workflow,
  X,
} from "lucide-react";
import { motion } from "framer-motion";
import Link from "next/link";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { cn } from "@/lib/utils/cn";
import { GradientButton } from "./glass-primitives";

export type DashboardNavId =
  | "overview"
  | "discovery"
  | "blueprint"
  | "analyst"
  | "interviews"
  | "telegram"
  | "requirements"
  | "readiness"
  | "reports"
  | "brief"
  | "history"
  | "settings";

export interface DashboardNavItem {
  id: DashboardNavId;
  label: string;
  href: string;
  icon: typeof LayoutDashboard;
  group: "Discovery" | "Specification" | "Delivery";
}

export const DASHBOARD_NAV_ITEMS: ReadonlyArray<DashboardNavItem> = [
  { id: "overview", label: "Overview", href: "/dashboard", icon: LayoutDashboard, group: "Discovery" },
  { id: "discovery", label: "Discovery Studio", href: "/dashboard/discovery", icon: Compass, group: "Discovery" },
  { id: "interviews", label: "Client Interviews", href: "/dashboard/interviews", icon: MessageSquareText, group: "Discovery" },
  { id: "analyst", label: "AI Analyst", href: "/dashboard/ai-analyst", icon: Bot, group: "Discovery" },
  { id: "requirements", label: "Requirements", href: "/dashboard/requirements", icon: ListChecks, group: "Specification" },
  { id: "blueprint", label: "Living Blueprint", href: "/dashboard/blueprint", icon: Workflow, group: "Specification" },
  { id: "brief", label: "Project Brief", href: "/dashboard/brief", icon: FileText, group: "Specification" },
  { id: "history", label: "Version History", href: "/dashboard/version-history", icon: History, group: "Specification" },
  { id: "readiness", label: "Project Readiness", href: "/dashboard/readiness", icon: ShieldCheck, group: "Delivery" },
  { id: "reports", label: "AI Reports", href: "/dashboard/reports", icon: FileBarChart2, group: "Delivery" },
  { id: "telegram", label: "Telegram", href: "/dashboard/telegram", icon: Send, group: "Delivery" },
  { id: "settings", label: "Settings", href: "/dashboard/settings", icon: Settings, group: "Delivery" },
];

const NAV_GROUPS: ReadonlyArray<DashboardNavItem["group"]> = ["Discovery", "Specification", "Delivery"];

const SIDEBAR_SPRING = {
  type: "spring",
  stiffness: 340,
  damping: 32,
  mass: 0.8,
} as const;

export interface DashboardSidebarProps {
  activeNav: DashboardNavId;
  onSelectNav: (id: DashboardNavId) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onNewProject: () => void;
  onQuickStartGuide?: () => void;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

export function DashboardSidebar({
  activeNav,
  onSelectNav,
  collapsed,
  onToggleCollapse,
  onNewProject,
  onQuickStartGuide,
  mobileOpen = false,
  onCloseMobile,
}: DashboardSidebarProps) {
  const prefersReducedMotion = useReducedMotion();

  const renderSidebarBody = (isMobileDrawer: boolean) => {
    const isCompact = collapsed && !isMobileDrawer;

    return (
      <motion.div
        layout={!prefersReducedMotion}
        {...(isMobileDrawer ? {} : { animate: { width: isCompact ? 68 : 224 } })}
        transition={prefersReducedMotion ? { duration: 0 } : SIDEBAR_SPRING}
        className={cn(
          "relative flex h-full flex-col justify-between overflow-y-auto rounded-[16px] border border-white/85 bg-white/70 p-3 shadow-[0_12px_36px_-12px_rgba(37,99,235,0.12),inset_0_1px_0_rgba(255,255,255,0.92)] backdrop-blur-xl",
          isMobileDrawer ? "w-[244px]" : "",
        )}
      >
        <div className="min-w-0">
          {/* Brand + Collapse */}
          <div className={cn("flex h-9 items-center", isCompact ? "justify-center" : "justify-between px-1")}>
            <Link
              href="/"
              className="inline-flex min-w-0 items-center gap-2 rounded-lg text-[#0F172A] focus-visible:outline-2 focus-visible:outline-[#2563EB]"
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" className="h-[22px] w-[22px] shrink-0" fill="none">
                <defs>
                  <linearGradient id="clarivo-dash-star" x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#0EA5E9" />
                    <stop offset="52%" stopColor="#2563EB" />
                    <stop offset="100%" stopColor="#7C3AED" />
                  </linearGradient>
                </defs>
                <path
                  d="M12 1.5L14.8 9.2L22.5 12L14.8 14.8L12 22.5L9.2 14.8L1.5 12L9.2 9.2L12 1.5Z"
                  fill="url(#clarivo-dash-star)"
                />
              </svg>
              {!isCompact ? (
                <span className="truncate text-[15.5px] font-extrabold tracking-tight text-[#0F172A]">CLARIVO</span>
              ) : null}
            </Link>

            {isMobileDrawer ? (
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close navigation drawer"
                className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-[8px] border border-white/85 bg-white/70 text-[#64748B] hover:bg-white hover:text-[#0F172A]"
              >
                <X className="h-4 w-4" />
              </button>
            ) : !isCompact ? (
              <button
                type="button"
                onClick={onToggleCollapse}
                aria-label="Collapse sidebar"
                title="Collapse sidebar"
                className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-[8px] border border-white/85 bg-white/60 text-[#64748B] transition-colors hover:bg-white hover:text-[#0F172A]"
              >
                <PanelLeftClose className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>

          {isCompact ? (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Expand sidebar"
              title="Expand sidebar"
              className="mx-auto mt-2 flex h-7 w-7 cursor-pointer items-center justify-center rounded-[8px] border border-white/85 bg-white/65 text-[#64748B] transition-colors hover:bg-white hover:text-[#0F172A]"
            >
              <PanelLeftOpen className="h-3.5 w-3.5" />
            </button>
          ) : null}

          {/* New Project CTA */}
          <div className="mt-3">
            <GradientButton
              onClick={onNewProject}
              size="sm"
              className={cn("h-9 w-full rounded-[10px] text-[12.5px]", isCompact ? "px-0" : "")}
              aria-label="New Project"
              title={isCompact ? "New Project" : undefined}
            >
              <Plus className="h-4 w-4 shrink-0" strokeWidth={2.2} />
              {!isCompact ? <span>New Project</span> : null}
            </GradientButton>
          </div>

          {/* Grouped Workspace Navigation */}
          <nav aria-label="Dashboard navigation" className="mt-3 space-y-3">
            {NAV_GROUPS.map((group) => {
              const items = DASHBOARD_NAV_ITEMS.filter((item) => item.group === group);
              return (
                <div key={group}>
                  {!isCompact ? (
                    <p className="mb-1 px-2 text-[10px] font-bold tracking-[0.11em] text-[#64748B]/85 uppercase">
                      {group}
                    </p>
                  ) : null}
                  <div className="space-y-0.5">
                    {items.map((item) => {
                      const Icon = item.icon;
                      const isActive = activeNav === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            onSelectNav(item.id);
                            if (isMobileDrawer) onCloseMobile?.();
                          }}
                          title={isCompact ? item.label : undefined}
                          aria-label={item.label}
                          aria-current={isActive ? "page" : undefined}
                          className={cn(
                            "relative flex w-full cursor-pointer items-center gap-2.5 rounded-[10px] px-2.5 py-1.5 text-left text-[12.5px] transition-colors duration-150",
                            isCompact ? "justify-center px-0 py-2" : "",
                            isActive
                              ? "font-semibold text-[#0F172A]"
                              : "font-medium text-[#64748B] hover:bg-white/60 hover:text-[#0F172A]",
                          )}
                        >
                          {isActive ? (
                            <motion.span
                              layoutId={isMobileDrawer ? "sidebar-active-pill-mobile" : "sidebar-active-pill"}
                              transition={prefersReducedMotion ? { duration: 0 } : SIDEBAR_SPRING}
                              aria-hidden="true"
                              className="absolute inset-0 rounded-[10px] border border-white/95 bg-white/90 shadow-[0_4px_14px_-4px_rgba(37,99,235,0.18)]"
                            />
                          ) : null}
                          <Icon
                            className={cn(
                              "relative z-10 h-4 w-4 shrink-0",
                              isActive ? "text-[#2563EB]" : "text-[#64748B]",
                            )}
                            strokeWidth={1.9}
                          />
                          {!isCompact ? <span className="relative z-10 truncate">{item.label}</span> : null}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </nav>
        </div>

        {/* Functional Quick-Start Action (Only rendered when handler is provided) */}
        {!isCompact && onQuickStartGuide ? (
          <div className="mt-4 rounded-[12px] border border-white/90 bg-white/60 p-3 shadow-2xs">
            <p className="text-[12px] font-bold text-[#0F172A]">Quick Intake</p>
            <p className="mt-0.5 text-[11px] leading-snug text-[#64748B]">
              Paste a client message to extract requirements in seconds.
            </p>
            <button
              type="button"
              onClick={() => {
                onQuickStartGuide();
                if (isMobileDrawer) onCloseMobile?.();
              }}
              className="mt-2.5 inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-[9px] border border-[#E2E8F0] bg-white/90 px-2.5 py-1.5 text-[11.5px] font-semibold text-[#0F172A] transition-colors hover:border-[#2563EB]/30 hover:text-[#2563EB]"
            >
              <span>Paste Request</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : null}
      </motion.div>
    );
  };

  return (
    <>
      <aside className="hidden shrink-0 lg:sticky lg:top-4 lg:block lg:h-[calc(100dvh-2rem)]">
        {renderSidebarBody(false)}
      </aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div aria-hidden="true" onClick={onCloseMobile} className="fixed inset-0 bg-[#0F172A]/25 backdrop-blur-xs" />
          <div className="relative z-10 h-full p-3">{renderSidebarBody(true)}</div>
        </div>
      ) : null}
    </>
  );
}
