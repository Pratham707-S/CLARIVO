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
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const rawDisplayName =
    user?.name?.trim() || (user?.email ? (user.email.split("@")[0] ?? user.email) : "Developer");
  const displayName = isDemoWorkspace ? "Guest Developer" : rawDisplayName;
  const displayEmail = isDemoWorkspace ? "Isolated Judge Demo Session" : (user?.email ?? "Preview Session");
  const nameWords = rawDisplayName.split(/\s+/).filter(Boolean);
  const initials = isDemoWorkspace
    ? "GD"
    : nameWords.length >= 2
      ? `${nameWords[0]![0] ?? ""}${nameWords[1]![0] ?? ""}`.toUpperCase()
      : rawDisplayName.slice(0, 2).toUpperCase();

  return (
    <header className="flex h-11 items-center justify-between gap-2 sm:h-12 sm:gap-3">
      {/* Left: Mobile drawer button + Workspace Heading */}
      <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-2.5">
        <button
          type="button"
          onClick={onOpenMobileSidebar}
          aria-label="Open navigation menu"
          className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-[10px] border border-white/90 bg-white/75 text-[#0F172A] lg:hidden"
        >
          <Menu className="h-4 w-4" />
        </button>

        <div className="flex min-w-0 items-center gap-2">
          <h1 className="truncate text-[14px] font-bold tracking-tight text-[#0F172A] sm:text-[15.5px]">
            Project Workspace
          </h1>
          {isDemoWorkspace ? (
            <span className="hidden shrink-0 items-center whitespace-nowrap rounded-full border border-[#BFDBFE] bg-[#DBEAFE]/80 px-2 py-0.5 text-[10px] font-bold tracking-wider text-[#1D4ED8] uppercase lg:inline-flex">
              Demo Workspace
            </span>
          ) : previewMode ? (
            <span className="hidden shrink-0 items-center whitespace-nowrap rounded-full border border-[#DDD6FE] bg-[#EDE9FE]/80 px-2 py-0.5 text-[10px] font-bold tracking-wider text-[#6D28D9] uppercase lg:inline-flex">
              Preview
            </span>
          ) : null}
        </div>
      </div>

      {/* Right: Search + Notifications + Mobile Analyst Toggle + Profile */}
      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
        <div className="relative hidden md:block">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]" />
          <input
            ref={searchInputRef}
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search projects, reports..."
            aria-label="Search projects"
            className="h-9 w-40 rounded-[10px] border border-white/90 bg-white/70 pr-10 pl-8 text-[12.5px] text-[#0F172A] placeholder:text-[#64748B]/80 transition-all focus:w-56 focus:border-[#2563EB]/45 focus:bg-white focus:outline-none lg:w-56 lg:focus:w-64"
          />
          <kbd
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 rounded border border-[#E2E8F0] bg-white/85 px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-[#64748B]"
          >
            ⌘K
          </kbd>
        </div>

        {/* Notifications */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setNotificationsOpen((prev) => !prev);
              setProfileOpen(false);
            }}
            aria-label="Notifications"
            className="relative inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-[10px] border border-white/90 bg-white/75 text-[#64748B] transition-colors hover:bg-white hover:text-[#0F172A] sm:h-9 sm:w-9"
          >
            <Bell className="h-4 w-4" />
            {notifications.length > 0 ? (
              <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-[#7C3AED] ring-2 ring-white" />
            ) : null}
          </button>

          <AnimatePresence>
            {notificationsOpen ? (
              <motion.div
                initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: -6, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.98 }}
                transition={{ duration: 0.16 }}
                className="absolute right-0 mt-2 w-72 rounded-[14px] border border-white/95 bg-white/95 p-3.5 shadow-[0_18px_40px_-10px_rgba(37,99,235,0.2)] backdrop-blur-xl"
              >
                <p className="text-[12px] font-bold text-[#0F172A]">Workspace Notifications</p>
                {notifications.length === 0 ? (
                  <p className="mt-1 text-[11.5px] text-[#64748B]">
                    No new notifications. Incoming AI reports and review alerts appear here.
                  </p>
                ) : (
                  <ul className="mt-2 space-y-1.5">
                    {notifications.slice(0, 5).map((item) => (
                      <li key={item.id} className="rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] p-2">
                        <p className="text-[12px] font-semibold text-[#0F172A]">{item.title}</p>
                        <p className="text-[11px] text-[#64748B]">{item.detail}</p>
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
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[10px] border border-white/90 bg-white/75 px-2 text-[12px] font-semibold text-[#2563EB] transition-colors hover:bg-white sm:h-9 sm:px-2.5 xl:hidden"
          >
            <Bot className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">AI Analyst</span>
          </button>
        ) : null}

        {/* User Avatar & Dropdown */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setProfileOpen((prev) => !prev);
              setNotificationsOpen(false);
            }}
            aria-label="User profile menu"
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[10px] border border-white/90 bg-white/75 px-1.5 text-left transition-colors hover:bg-white sm:h-9 sm:gap-2 sm:px-2.5"
          >
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#2563EB] to-[#7C3AED] text-[10px] font-bold text-white sm:h-6.5 sm:w-6.5">
              {initials}
            </span>
            <span className="hidden leading-tight sm:block">
              <span className="block max-w-[120px] truncate text-[12px] font-semibold text-[#0F172A]">
                {displayName}
              </span>
              <span className="block text-[10px] font-medium text-[#64748B]">
                {isDemoWorkspace ? "Demo Session" : "Developer"}
              </span>
            </span>
            <ChevronDown className="hidden h-3.5 w-3.5 text-[#64748B] sm:block" />
          </button>

          <AnimatePresence>
            {profileOpen ? (
              <motion.div
                initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: -6, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.98 }}
                transition={{ duration: 0.16 }}
                className="absolute right-0 mt-2 w-56 rounded-[14px] border border-white/95 bg-white/95 p-2 shadow-[0_18px_40px_-10px_rgba(37,99,235,0.2)] backdrop-blur-xl"
              >
                <div className="border-b border-[#E2E8F0] px-2.5 py-2">
                  <p className="truncate text-[12px] font-bold text-[#0F172A]">{displayName}</p>
                  <p className="truncate text-[11px] text-[#64748B]">{displayEmail}</p>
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
                    className="mt-1 flex w-full items-center gap-2 rounded-[10px] px-2.5 py-2 text-[12.5px] font-medium text-[#2563EB] hover:bg-[#DBEAFE]/50"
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
