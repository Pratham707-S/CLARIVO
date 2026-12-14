"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { Menu, Sparkles, X } from "lucide-react";
import { DashboardBackground } from "@/components/dashboard/DashboardBackground";
import { ClientSidebar } from "./ClientSidebar";
import type { InterviewStatus } from "@/lib/api/client-portal";
import { ClarivoLogo } from "@/components/shared/ClarivoLogo";
import { DemoRoleSwitcher } from "@/components/demo/DemoRoleSwitcher";
import type { ProjectSummary } from "@/lib/api/endpoints";

export interface ClientShellProps {
  title: string;
  subtitle?: string;
  projectName?: string | null;
  interviewStatus?: InterviewStatus | null;
  actionCount?: number;
  projects?: ProjectSummary[];
  selectedProjectId?: string | null;
  onSelectProject?: (id: string) => void;
  headerRight?: ReactNode;
  boundedHeight?: boolean;
  hideHeaderNextStep?: boolean;
  children: ReactNode;
}

export function ClientShell({
  title,
  subtitle,
  projectName,
  interviewStatus,
  actionCount = 0,
  projects = [],
  selectedProjectId,
  onSelectProject,
  headerRight,
  boundedHeight = false,
  hideHeaderNextStep = false,
  children,
}: ClientShellProps) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const qs = selectedProjectId ? `?projectId=${encodeURIComponent(selectedProjectId)}` : "";
  const nextStep = !selectedProjectId
    ? { href: "/client", label: "Start a project" }
    : actionCount > 0
      ? { href: `/client/actions${qs}`, label: "Review next steps" }
      : interviewStatus === "COMPLETED"
        ? { href: `/client/brief${qs}`, label: "Review project plan" }
        : { href: `/client/interview${qs}`, label: "Continue discovery" };

  return (
    <div className="relative flex min-h-dvh w-full overflow-x-clip text-[#0f172a] lg:h-dvh lg:overflow-hidden">
      <DashboardBackground />

      <div className="relative z-10 flex min-w-0 flex-1 items-start lg:h-dvh">
        {/* Persistent Full-Height Desktop Sidebar */}
        <div className="hidden shrink-0 lg:sticky lg:top-0 lg:block lg:h-dvh">
          <ClientSidebar
            projectName={projectName}
            interviewStatus={interviewStatus}
            actionCount={actionCount}
            selectedProjectId={selectedProjectId}
            collapsed={sidebarCollapsed}
            onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
          />
        </div>

        {/* Mobile Drawer */}
        {mobileNavOpen ? (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <div
              aria-hidden="true"
              className="fixed inset-0 bg-slate-900/30 backdrop-blur-xs"
              onClick={() => setMobileNavOpen(false)}
            />
            <div className="relative z-10 h-full">
              <ClientSidebar
                compact
                projectName={projectName}
                interviewStatus={interviewStatus}
                actionCount={actionCount}
                selectedProjectId={selectedProjectId}
                onNavigate={() => setMobileNavOpen(false)}
              />
              <button
                type="button"
                aria-label="Close navigation"
                onClick={() => setMobileNavOpen(false)}
                className="absolute top-3 right-3 rounded-lg bg-white/95 p-1.5 text-slate-600 shadow"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        ) : null}

        {/* Main Workspace Frame */}
        <div className="flex min-h-dvh min-w-0 flex-1 flex-col lg:h-dvh lg:overflow-hidden">
          <header className="sticky top-0 z-30 shrink-0 border-b border-white/75 bg-white/65 px-4 py-2.5 backdrop-blur-xl sm:px-6">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <button
                  type="button"
                  aria-label="Open navigation"
                  onClick={() => setMobileNavOpen(true)}
                  className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-[10px] border border-white/90 bg-white/80 text-slate-700 lg:hidden"
                >
                  <Menu className="h-4 w-4" />
                </button>
                <div className="lg:hidden">
                  <ClarivoLogo href={`/client/home${qs}`} />
                </div>
                <div className="hidden min-w-0 sm:block">
                  <h1 className="truncate text-[16px] font-bold tracking-tight text-[#0f172a]">{title}</h1>
                  {subtitle ? <p className="truncate text-[12px] text-[#475569]">{subtitle}</p> : null}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {projects.length > 1 && onSelectProject ? (
                  <select
                    aria-label="Select project"
                    value={selectedProjectId ?? ""}
                    onChange={(e) => onSelectProject(e.target.value)}
                    className="h-9 min-w-0 max-w-[200px] truncate rounded-[10px] border border-white/90 bg-white/85 px-2.5 text-[12.5px] font-medium text-[#0f172a] shadow-2xs focus:outline-2 focus:outline-[#2563EB]"
                  >
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                ) : null}
                {headerRight}
                {!hideHeaderNextStep ? (
                  <Link
                    href={nextStep.href}
                    className="inline-flex h-9 items-center gap-1.5 rounded-[10px] bg-gradient-to-r from-[#2563EB] to-[#7047EB] px-3 text-[12px] font-semibold text-white shadow-[0_6px_18px_-6px_rgba(37,99,235,0.45)] transition hover:brightness-105"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>{nextStep.label}</span>
                  </Link>
                ) : null}
              </div>
            </div>
          </header>

          <main
            className={`min-h-0 min-w-0 flex-1 px-4 py-4 sm:px-6 sm:py-5 ${
              boundedHeight ? "flex flex-col lg:overflow-hidden" : "lg:overflow-y-auto"
            }`}
          >
            {children}
          </main>
        </div>
      </div>
      <DemoRoleSwitcher />
    </div>
  );
}
