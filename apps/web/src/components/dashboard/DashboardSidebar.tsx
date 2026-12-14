"use client";

import {
  ArrowRight,
  Bot,
  ChevronDown,
  ClipboardList,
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
  Users,
  Workflow,
  X,
} from "lucide-react";
import { useState } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils/cn";
import { GradientButton } from "./glass-primitives";

export type DashboardNavId =
  | "overview"
  | "clients"
  | "discovery"
  | "blueprint"
  | "execution-plan"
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
  group: "Workspace" | "Discovery" | "Specification" | "Delivery" | "System";
}

export const DASHBOARD_NAV_ITEMS: ReadonlyArray<DashboardNavItem> = [
  { id: "overview", label: "Overview", href: "/dashboard", icon: LayoutDashboard, group: "Workspace" },
  { id: "clients", label: "Clients & Collaboration", href: "/dashboard/clients", icon: Users, group: "Workspace" },
  { id: "discovery", label: "Discovery Studio", href: "/dashboard/discovery", icon: Compass, group: "Discovery" },
  { id: "interviews", label: "Client Interviews", href: "/dashboard/interviews", icon: MessageSquareText, group: "Discovery" },
  { id: "analyst", label: "AI Analyst", href: "/dashboard/ai-analyst", icon: Bot, group: "Discovery" },
  { id: "requirements", label: "Requirements", href: "/dashboard/requirements", icon: ListChecks, group: "Specification" },
  { id: "blueprint", label: "Living Blueprint", href: "/dashboard/blueprint", icon: Workflow, group: "Specification" },
  { id: "execution-plan", label: "Execution Plan", href: "/dashboard/execution-plan", icon: ClipboardList, group: "Specification" },
  { id: "brief", label: "Project Brief", href: "/dashboard/brief", icon: FileText, group: "Specification" },
  { id: "history", label: "Version History", href: "/dashboard/version-history", icon: History, group: "Specification" },
  { id: "readiness", label: "Project Readiness", href: "/dashboard/readiness", icon: ShieldCheck, group: "Delivery" },
  { id: "reports", label: "AI Reports", href: "/dashboard/reports", icon: FileBarChart2, group: "Delivery" },
  { id: "telegram", label: "Telegram", href: "/dashboard/telegram", icon: Send, group: "Delivery" },
  { id: "settings", label: "Settings", href: "/dashboard/settings", icon: Settings, group: "System" },
];

const NAV_GROUPS: ReadonlyArray<Exclude<DashboardNavItem["group"], "System">> = [
  "Workspace",
  "Discovery",
  "Specification",
  "Delivery",
];

export interface DashboardSidebarProps {
  activeNav: DashboardNavId;
  onSelectNav?: (id: DashboardNavId) => void;
  selectedProjectId?: string | null;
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
  selectedProjectId,
  collapsed,
  onToggleCollapse,
  onNewProject,
  onQuickStartGuide,
  mobileOpen = false,
  onCloseMobile,
}: DashboardSidebarProps) {
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const toggleGroup = (group: string) => {
    setCollapsedGroups((prev) => ({ ...prev, [group]: !prev[group] }));
  };

  const buildHref = (item: DashboardNavItem) => {
    if (item.id !== "overview" && selectedProjectId) {
      return `${item.href}?projectId=${encodeURIComponent(selectedProjectId)}`;
    }
    return item.href;
  };

  const renderSidebarBody = (isMobileDrawer: boolean) => {
    const isCompact = collapsed && !isMobileDrawer;

    return (
      <div
        className={cn(
          "flex h-full flex-col justify-between overflow-y-auto border-r border-white/80 bg-white/62 p-3.5 backdrop-blur-xl transition-[width] duration-200",
          isMobileDrawer ? "w-[256px]" : isCompact ? "w-[72px]" : "w-[240px]",
        )}
      >
        <div className="min-w-0">
          {/* Brand + Collapse */}
          <div className={cn("flex h-9 items-center", isCompact ? "justify-center" : "justify-between px-1")}>
            <Link
              href="/"
              className="inline-flex min-w-0 items-center gap-2 rounded-lg text-[#0F172A] focus-visible:outline-2 focus-visible:outline-[#4F46E5]"
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" className="h-[22px] w-[22px] shrink-0" fill="none">
                <defs>
                  <linearGradient id="clarivo-dash-star" x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#0EA5E9" />
                    <stop offset="52%" stopColor="#2563EB" />
                    <stop offset="100%" stopColor="#4F46E5" />
                  </linearGradient>
                </defs>
                <path
                  d="M12 1.5L14.8 9.2L22.5 12L14.8 14.8L12 22.5L9.2 14.8L1.5 12L9.2 9.2L12 1.5Z"
                  fill="url(#clarivo-dash-star)"
                />
              </svg>
              {!isCompact ? (
                <span className="truncate text-[16px] font-extrabold tracking-tight text-[#0F172A]">CLARIVO</span>
              ) : null}
            </Link>

            {isMobileDrawer ? (
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close navigation drawer"
                className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-[8px] border border-white/90 bg-white/75 text-[#64748B] hover:bg-white hover:text-[#0F172A]"
              >
                <X className="h-4 w-4" />
              </button>
            ) : !isCompact ? (
              <button
                type="button"
                onClick={onToggleCollapse}
                aria-label="Collapse sidebar"
                title="Collapse sidebar"
                className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-[8px] border border-white/90 bg-white/65 text-[#64748B] transition-colors hover:bg-white hover:text-[#0F172A]"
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
              className="mx-auto mt-2 flex h-7 w-7 cursor-pointer items-center justify-center rounded-[8px] border border-white/90 bg-white/70 text-[#64748B] transition-colors hover:bg-white hover:text-[#0F172A]"
            >
              <PanelLeftOpen className="h-3.5 w-3.5" />
            </button>
          ) : null}

          {/* New Project CTA */}
          <div className="mt-3.5">
            <GradientButton
              data-tour-target="dev-new-project-cta"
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

          {/* Grouped Workspace Navigation using real Next.js Links */}
          <nav aria-label="Dashboard navigation" className="mt-4 space-y-3">
            {NAV_GROUPS.map((group) => {
              const items = DASHBOARD_NAV_ITEMS.filter((item) => item.group === group);
              const isGroupCollapsed = Boolean(collapsedGroups[group]) && !isCompact;
              return (
                <div key={group}>
                  {!isCompact ? (
                    <button
                      type="button"
                      onClick={() => toggleGroup(group)}
                      aria-expanded={!isGroupCollapsed}
                      className="mb-1 flex w-full cursor-pointer items-center justify-between px-2.5 py-0.5 text-[10px] font-bold tracking-[0.12em] text-[#64748B]/90 uppercase hover:text-[#0F172A]"
                    >
                      <span>{group}</span>
                      <ChevronDown
                        className={cn("h-3 w-3 transition-transform duration-150", isGroupCollapsed && "-rotate-90")}
                      />
                    </button>
                  ) : null}
                  {!isGroupCollapsed ? (
                    <div className="space-y-0.5">
                      {items.map((item) => {
                        const Icon = item.icon;
                        const isActive = activeNav === item.id;
                        return (
                          <Link
                            key={item.id}
                            href={buildHref(item)}
                            data-tour-target={item.id === "interviews" ? "dev-nav-interviews" : undefined}
                            onClick={() => {
                              onSelectNav?.(item.id);
                              if (isMobileDrawer) onCloseMobile?.();
                            }}
                            title={isCompact ? item.label : undefined}
                            aria-label={item.label}
                            aria-current={isActive ? "page" : undefined}
                            className={cn(
                              "flex w-full items-center gap-2.5 rounded-[10px] px-2.5 py-1.5 text-[13px] transition-all duration-150",
                              isCompact ? "justify-center px-0" : "",
                              isActive
                                ? "border border-white/95 bg-white/92 font-semibold text-[#0F172A] shadow-[0_4px_14px_-4px_rgba(79,70,229,0.18)]"
                                : "border border-transparent font-medium text-[#64748B] hover:bg-white/60 hover:text-[#0F172A]",
                            )}
                          >
                            <Icon
                              className={cn("h-4 w-4 shrink-0", isActive ? "text-[#4F46E5]" : "text-[#64748B]")}
                              strokeWidth={1.9}
                            />
                            {!isCompact ? <span className="truncate">{item.label}</span> : null}
                          </Link>
                        );
                      })}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </nav>
        </div>

        {/* Bottom System Actions: Settings + Compact Quick Intake */}
        <div className="mt-4 space-y-2 border-t border-white/80 pt-3">
          {(() => {
            const settingsItem = DASHBOARD_NAV_ITEMS.find((item) => item.id === "settings");
            if (!settingsItem) return null;
            const Icon = settingsItem.icon;
            const isActive = activeNav === "settings";
            return (
              <Link
                href={buildHref(settingsItem)}
                onClick={() => {
                  onSelectNav?.("settings");
                  if (isMobileDrawer) onCloseMobile?.();
                }}
                title={isCompact ? settingsItem.label : undefined}
                aria-label={settingsItem.label}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "flex w-full items-center gap-2.5 rounded-[10px] px-2.5 py-1.5 text-[13px] transition-all duration-150",
                  isCompact ? "justify-center px-0" : "",
                  isActive
                    ? "border border-white/95 bg-white/92 font-semibold text-[#0F172A] shadow-[0_4px_14px_-4px_rgba(79,70,229,0.18)]"
                    : "border border-transparent font-medium text-[#64748B] hover:bg-white/60 hover:text-[#0F172A]",
                )}
              >
                <Icon className={cn("h-4 w-4 shrink-0", isActive ? "text-[#4F46E5]" : "text-[#64748B]")} strokeWidth={1.9} />
                {!isCompact ? <span className="truncate">{settingsItem.label}</span> : null}
              </Link>
            );
          })()}

          {!isCompact && onQuickStartGuide ? (
            <button
              type="button"
              onClick={() => {
                onQuickStartGuide();
                if (isMobileDrawer) onCloseMobile?.();
              }}
              className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-[10px] border border-white/90 bg-white/75 px-2.5 py-2 text-[12px] font-semibold text-[#0F172A] shadow-2xs transition-colors hover:border-[#4F46E5]/35 hover:text-[#4F46E5]"
            >
              <span>Quick Intake</span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#4F46E5]" />
            </button>
          ) : null}
        </div>
      </div>
    );
  };

  return (
    <>
      <aside className="hidden shrink-0 lg:sticky lg:top-0 lg:block lg:h-dvh">{renderSidebarBody(false)}</aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div aria-hidden="true" onClick={onCloseMobile} className="fixed inset-0 bg-[#0F172A]/25 backdrop-blur-xs" />
          <div className="relative z-10 h-full">{renderSidebarBody(true)}</div>
        </div>
      ) : null}
    </>
  );
}
