"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Bell, Bot, ChevronDown, LogOut, Menu, Search, User } from "lucide-react";
import Link from "next/link";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import type { AuthUser } from "@/lib/api/endpoints";

export interface DashboardNotificationItem {
  id: string;
  title: string;
  detail: string;
  href?: string;
}

export interface DashboardTopbarProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  onOpenMobileSidebar: () => void;
  onToggleAnalyst?: () => void;
  analystOpen?: boolean;
  user?: AuthUser | null;
  previewMode?: boolean;
  isDemoWorkspace?: boolean;
  notifications?: DashboardNotificationItem[];
  onLogout?: () => void;
}

export function DashboardTopbar({
  searchQuery,
  onSearchChange,
  onOpenMobileSidebar,
  onToggleAnalyst,
  analystOpen,
  user,
  previewMode = false,
  isDemoWorkspace = false,
  notifications = [],
  onLogout,
}: DashboardTopbarProps) {
  const [profileOpen, setProfileOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const notificationsRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
      if (e.key === "Escape") {
        setNotificationsOpen(false);
        setProfileOpen(false);
      }
    };
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (notificationsRef.current && !notificationsRef.current.contains(target)) {
        setNotificationsOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(target)) {
        setProfileOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onPointerDown);
    };
  }, []);

  const rawLocalPart = user?.email ? (user.email.split("@")[0] ?? user.email) : "Developer";
  const displayName = isDemoWorkspace ? "Guest Developer" : rawLocalPart;
  const displayEmail = isDemoWorkspace ? "Isolated Judge Demo Session" : (user?.email ?? "Preview Session");
  const initials = isDemoWorkspace ? "GD" : rawLocalPart.slice(0, 2).toUpperCase();

  return (
    <header className="relative z-20 flex items-center justify-between gap-3 rounded-[16px] border border-white/80 bg-[linear-gradient(145deg,rgba(255,255,255,0.52)_0%,rgba(238,242,255,0.42)_100%)] px-4 py-2.5 shadow-[0_8px_28px_rgba(99,102,241,0.08),inset_0_1px_0_rgba(255,255,255,0.88)] backdrop-blur-xl sm:px-5">
      {/* Left: Mobile drawer button + Workspace Heading */}
      <div className="flex min-w-0 items-center gap-2.5">
        <button
          type="button"
          onClick={onOpenMobileSidebar}
          aria-label="Open navigation menu"
          className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-[10px] border border-white/85 bg-white/60 text-[#10152E] lg:hidden"
        >
          <Menu className="h-4 w-4" />
        </button>

        <div className="min-w-0">
          <div className="flex items-center gap-1.5 sm:gap-2">
            <h1 className="truncate text-[14px] font-bold tracking-tight text-[#10152E] sm:text-[16px]">
              Project Workspace
            </h1>
            {isDemoWorkspace ? (
              <span className="shrink-0 whitespace-nowrap rounded-md border border-blue-200 bg-blue-50/85 px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wider text-[#2563EB] sm:px-2 sm:text-[10px]">
                <span className="sm:hidden">Demo</span>
                <span className="hidden sm:inline">Demo Workspace</span>
              </span>
            ) : previewMode ? (
              <span className="shrink-0 rounded-md border border-[#DDD6FE] bg-white/75 px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wider text-[#7047EB]">
                Preview
              </span>
            ) : null}
          </div>
          <p className="hidden truncate text-[11.5px] text-[#526080] sm:block">
            Turn client conversations into a clear, actionable project.
          </p>
        </div>
      </div>

      {/* Right: Search + Shortcut + Notifications + Mobile Analyst Toggle + Profile */}
      <div className="flex shrink-0 items-center gap-2">
        <div className="relative hidden md:block">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#526080]" />
          <input
            ref={searchInputRef}
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search projects, clients, reports..."
            aria-label="Search projects"
            className="h-9 w-56 rounded-[11px] border border-white/85 bg-white/55 pr-12 pl-8 text-[12.5px] text-[#10152E] placeholder:text-[#526080]/75 transition-all focus:w-72 focus:border-[#2563EB]/45 focus:bg-white/85 focus:outline-none"
          />
          <kbd
            aria-hidden="true"
            className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded border border-slate-200/80 bg-white/75 px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-[#526080]"
          >
            ⌘K
          </kbd>
        </div>

        {/* Notifications */}
        <div ref={notificationsRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setNotificationsOpen((prev) => !prev);
              setProfileOpen(false);
            }}
            aria-expanded={notificationsOpen}
            aria-label="Notifications"
            className="relative inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-[11px] border border-white/85 bg-white/55 text-[#526080] transition-colors hover:bg-white/85 hover:text-[#10152E] focus-visible:outline-2 focus-visible:outline-[#2563EB]"
          >
            <Bell className="h-4 w-4" />
            {notifications.length > 0 ? (
              <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-[#7047EB] ring-2 ring-white" />
            ) : null}
          </button>

          <AnimatePresence>
            {notificationsOpen ? (
              <motion.div
                initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: -6, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.98 }}
                transition={{ duration: 0.16 }}
                className="fixed top-[72px] right-4 left-4 z-50 rounded-[14px] border border-white/90 bg-white/95 p-3.5 shadow-[0_18px_40px_-10px_rgba(37,99,235,0.2)] backdrop-blur-xl sm:absolute sm:top-auto sm:left-auto sm:right-0 sm:mt-2 sm:w-72"
              >
                <p className="text-[12px] font-bold text-[#10152E]">Workspace Notifications</p>
                {notifications.length === 0 ? (
                  <p className="mt-1 text-[11.5px] text-[#526080]">
                    No new notifications. Incoming AI reports and review alerts appear here.
                  </p>
                ) : (
                  <ul className="mt-2 space-y-1.5">
                    {notifications.slice(0, 5).map((item) => (
                      <li key={item.id} className="rounded-[10px] border border-slate-100 bg-slate-50/80 p-2">
                        <p className="text-[12px] font-semibold text-[#10152E]">{item.title}</p>
                        <p className="text-[11px] text-[#526080]">{item.detail}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>

        {onToggleAnalyst ? (
          <button
            type="button"
            onClick={onToggleAnalyst}
            aria-pressed={analystOpen}
            aria-label={analystOpen ? "Hide AI Analyst panel" : "Show AI Analyst panel"}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-[11px] border border-white/85 bg-white/60 px-2.5 text-[12px] font-semibold text-[#2563EB] transition-colors hover:bg-white xl:hidden"
          >
            <Bot className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">AI Analyst</span>
          </button>
        ) : null}

        {/* User Avatar & Dropdown */}
        <div ref={profileRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setProfileOpen((prev) => !prev);
              setNotificationsOpen(false);
            }}
            aria-expanded={profileOpen}
            aria-label="User profile menu"
            className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-[11px] border border-white/85 bg-white/60 px-2.5 text-left transition-colors hover:bg-white/90 focus-visible:outline-2 focus-visible:outline-[#2563EB]"
          >
            <span className="flex h-6.5 w-6.5 items-center justify-center rounded-full bg-gradient-to-br from-[#2563EB] to-[#7047EB] text-[10.5px] font-bold text-white">
              {initials}
            </span>
            <span className="hidden leading-tight sm:block">
              <span className="block max-w-[140px] truncate text-[12px] font-semibold text-[#10152E]">
                {displayName}
              </span>
              <span className="block text-[10px] font-medium text-[#526080]">Developer</span>
            </span>
            <ChevronDown className="h-3.5 w-3.5 text-[#526080]" />
          </button>

          <AnimatePresence>
            {profileOpen ? (
              <motion.div
                initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: -6, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.98 }}
                transition={{ duration: 0.16 }}
                className="absolute right-0 z-50 mt-2 w-[min(14rem,calc(100vw-2rem))] rounded-[14px] border border-white/90 bg-white/95 p-2 shadow-[0_18px_40px_-10px_rgba(37,99,235,0.2)] backdrop-blur-xl"
              >
                <div className="border-b border-slate-200/70 px-2.5 py-2">
                  <p className="truncate text-[12px] font-bold text-[#10152E]">{displayName}</p>
                  <p className="truncate text-[11px] text-[#526080]">{displayEmail}</p>
                </div>
                {user && onLogout ? (
                  <button
                    type="button"
                    onClick={onLogout}
                    className="mt-1 flex w-full cursor-pointer items-center gap-2 rounded-[10px] px-2.5 py-2 text-left text-[12.5px] font-medium text-rose-600 hover:bg-rose-50"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>Sign out</span>
                  </button>
                ) : (
                  <Link
                    href="/login"
                    className="mt-1 flex w-full items-center gap-2 rounded-[10px] px-2.5 py-2 text-[12.5px] font-medium text-[#2563EB] hover:bg-[#EEF2FF]"
                  >
                    <User className="h-3.5 w-3.5" />
                    <span>Sign in to workspace</span>
                  </Link>
                )}
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>
      </div>
    </header>
  );
}
