"use client";

import {
  ArrowRight,
  Bot,
  Compass,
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
import { useEffect } from "react";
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
  | "brief"
  | "history"
  | "settings";

export const DASHBOARD_NAV_ITEMS: ReadonlyArray<{
  id: DashboardNavId;
  label: string;
  href: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: "overview", label: "Overview", href: "/dashboard", icon: LayoutDashboard },
  { id: "discovery", label: "Discovery Studio", href: "/dashboard/discovery", icon: Compass },
  { id: "blueprint", label: "Living Blueprint", href: "/dashboard/blueprint", icon: Workflow },
  { id: "analyst", label: "AI Analyst", href: "/dashboard/ai-analyst", icon: Bot },
  { id: "interviews", label: "Client Interviews", href: "/dashboard/interviews", icon: MessageSquareText },
  { id: "telegram", label: "Telegram Integration", href: "/dashboard/telegram", icon: Send },
  { id: "requirements", label: "Requirements", href: "/dashboard/requirements", icon: ListChecks },
  { id: "readiness", label: "Project Readiness", href: "/dashboard/readiness", icon: ShieldCheck },
  { id: "brief", label: "Project Brief", href: "/dashboard/brief", icon: FileText },
  { id: "history", label: "Version History", href: "/dashboard/version-history", icon: History },
  { id: "settings", label: "Settings", href: "/dashboard/settings", icon: Settings },
];

const SIDEBAR_SPRING = {
  type: "spring",
  stiffness: 320,
  damping: 30,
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

  useEffect(() => {
    if (!mobileOpen || !onCloseMobile) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onCloseMobile();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [mobileOpen, onCloseMobile]);

  const renderSidebarBody = (isMobileDrawer: boolean) => {
    const isCompact = collapsed && !isMobileDrawer;

    return (
      <motion.div
        layout={!prefersReducedMotion}
        {...(isMobileDrawer ? {} : { animate: { width: isCompact ? 76 : 258 } })}
        transition={prefersReducedMotion ? { duration: 0 } : SIDEBAR_SPRING}
        className={cn(
          "relative flex h-full flex-col justify-between overflow-y-auto rounded-[22px] border border-white/85 bg-[linear-gradient(165deg,rgba(255,255,255,0.62)_0%,rgba(238,242,255,0.48)_55%,rgba(221,214,254,0.36)_100%)] p-4 shadow-[0_14px_42px_rgba(99,102,241,0.10),inset_0_1px_0_rgba(255,255,255,0.92)] backdrop-blur-xl",
          isMobileDrawer ? "w-[min(266px,calc(100vw-1.5rem))]" : "",
        )}
      >
        <div>
          {/* Brand + Collapse */}
          <div className={cn("flex items-center", isCompact ? "justify-center" : "justify-between px-1")}>
            <Link
              href="/"
              className="inline-flex items-center gap-2 rounded-lg text-[#10152E] focus-visible:outline-2 focus-visible:outline-[#2563EB]"
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" className="h-[24px] w-[24px] shrink-0" fill="none">
                <defs>
                  <linearGradient id="clarivo-dash-star" x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#0EA5E9" />
                    <stop offset="52%" stopColor="#2563EB" />
                    <stop offset="100%" stopColor="#7047EB" />
                  </linearGradient>
                </defs>
                <path
                  d="M12 1.5L14.8 9.2L22.5 12L14.8 14.8L12 22.5L9.2 14.8L1.5 12L9.2 9.2L12 1.5Z"
                  fill="url(#clarivo-dash-star)"
                />
              </svg>
              {!isCompact ? (
                <span className="text-[16.5px] font-extrabold tracking-tight text-[#10152E]">CLARIVO</span>
              ) : null}
            </Link>

            {isMobileDrawer ? (
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close navigation drawer"
                className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-[10px] border border-white/80 bg-white/55 text-[#526080] hover:bg-white hover:text-[#10152E]"
              >
                <X className="h-4 w-4" />
              </button>
            ) : (
              !isCompact && (
                <button
                  type="button"
                  onClick={onToggleCollapse}
                  aria-label="Collapse sidebar"
                  title="Collapse sidebar"
                  className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-[8px] border border-white/80 bg-white/50 text-[#526080] transition-colors hover:bg-white hover:text-[#10152E]"
                >
                  <PanelLeftClose className="h-3.5 w-3.5" />
                </button>
              )
            )}
          </div>

          {isCompact ? (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Expand sidebar"
              title="Expand sidebar"
              className="mx-auto mt-2.5 flex h-7 w-7 cursor-pointer items-center justify-center rounded-[8px] border border-white/80 bg-white/55 text-[#526080] transition-colors hover:bg-white hover:text-[#10152E]"
            >
              <PanelLeftOpen className="h-3.5 w-3.5" />
            </button>
          ) : null}

          {/* Gradient New Project CTA */}
          <div className="mt-3.5">
            <GradientButton
              onClick={onNewProject}
              size="sm"
              className={cn("w-full rounded-[11px]", isCompact ? "px-0" : "")}
              aria-label="New Project"
              title={isCompact ? "New Project" : undefined}
            >
              <Plus className="h-4 w-4 shrink-0" strokeWidth={2.2} />
              {!isCompact ? <span>New Project</span> : null}
            </GradientButton>
          </div>

          {/* Workspace Navigation */}
          {!isCompact ? (
            <p className="mt-4 px-2.5 text-[10px] font-bold tracking-[0.12em] text-[#526080]/80 uppercase">WORKSPACE</p>
          ) : null}
          <nav aria-label="Dashboard navigation" className="mt-1.5 space-y-0.5">
            {DASHBOARD_NAV_ITEMS.map((item, idx) => {
              const Icon = item.icon;
              const isActive = activeNav === item.id;
              const isSettings = item.id === "settings";
              return (
                <div key={item.id} className={isSettings ? "mt-2 border-t border-white/65 pt-2" : undefined}>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectNav(item.id);
                      if (isMobileDrawer) onCloseMobile?.();
                    }}
                    title={isCompact ? item.label : undefined}
                    aria-label={item.label}
                    aria-current={isActive ? "page" : undefined}
                    className={cn(
                      "relative flex w-full cursor-pointer items-center gap-3 rounded-[11px] px-3 py-2 text-left text-[13px] transition-all duration-150",
                      isCompact ? "justify-center px-0" : "",
                      isActive
                        ? "font-semibold text-[#10152E]"
                        : "font-medium text-[#526080] hover:bg-white/45 hover:text-[#10152E]",
                    )}
                    data-nav-index={idx}
                  >
                    {isActive ? (
                      <motion.span
                        layoutId={isMobileDrawer ? "sidebar-active-pill-mobile" : "sidebar-active-pill"}
                        transition={prefersReducedMotion ? { duration: 0 } : SIDEBAR_SPRING}
                        aria-hidden="true"
                        className="absolute inset-0 rounded-[10px] border border-white/90 bg-[linear-gradient(135deg,rgba(255,255,255,0.85)_0%,rgba(238,242,255,0.75)_100%)] shadow-[0_4px_14px_-4px_rgba(37,99,235,0.2)]"
                      />
                    ) : null}
                    <Icon
                      className={cn("relative z-10 h-4 w-4 shrink-0", isActive ? "text-[#2563EB]" : "text-[#526080]")}
                      strokeWidth={1.9}
                    />
                    {!isCompact ? <span className="relative z-10 truncate">{item.label}</span> : null}
                  </button>
                </div>
              );
            })}
          </nav>
        </div>

        {/* Bottom Workspace Quick Start Card (Matches Reference) */}
        {!isCompact ? (
          <div className="relative mt-3 overflow-hidden rounded-[16px] border border-white/90 bg-[linear-gradient(155deg,rgba(255,255,255,0.72)_0%,rgba(238,242,255,0.58)_55%,rgba(221,214,254,0.46)_100%)] p-3.5 shadow-[0_10px_28px_-10px_rgba(99,102,241,0.16)]">
            <div
              aria-hidden="true"
              className="pointer-events-none -right-6 -top-6 absolute h-20 w-24 rounded-full bg-[radial-gradient(circle,rgba(112,71,235,0.22)_0%,rgba(14,165,233,0.16)_55%,transparent_80%)] blur-xl"
            />
            <p className="relative z-10 text-[12.5px] font-bold text-[#10152E]">Need help getting started?</p>
            <p className="relative z-10 mt-1 text-[11px] leading-snug text-[#526080]">
              Create a project and turn client ideas into clear, actionable briefs.
            </p>
            <button
              type="button"
              onClick={onQuickStartGuide ?? onNewProject}
              className="relative z-10 mt-2.5 inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-[10px] border border-white/95 bg-white/85 px-3 py-2 text-[11.5px] font-semibold text-[#10152E] shadow-2xs transition-all hover:bg-white hover:text-[#2563EB]"
            >
              <span>View Quick Start guide</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : null}
      </motion.div>
    );
  };

  return (
    <>
      <aside className="hidden h-full shrink-0 lg:block">{renderSidebarBody(false)}</aside>

      {mobileOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Developer portal navigation"
          className="fixed inset-0 z-50 flex lg:hidden"
        >
          <div aria-hidden="true" onClick={onCloseMobile} className="fixed inset-0 bg-[#10152E]/25 backdrop-blur-xs" />
          <div className="relative z-10 h-full p-3">{renderSidebarBody(true)}</div>
        </div>
      ) : null}
    </>
  );
}
