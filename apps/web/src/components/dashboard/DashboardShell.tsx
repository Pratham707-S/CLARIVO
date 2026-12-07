"use client";

import type { ReactNode } from "react";
import { useState } from "react";
import type { AuthUser } from "@/lib/api/endpoints";
import "@/styles/dashboard.css";
import { AIAnalystPanel } from "./AIAnalystPanel";
import { DashboardBackground } from "./DashboardBackground";
import { DashboardSidebar, type DashboardNavId } from "./DashboardSidebar";
import { DashboardTopbar } from "./DashboardTopbar";

export interface DashboardShellProps {
  activeNav: DashboardNavId;
  onSelectNav?: (id: DashboardNavId) => void;
  selectedProjectId?: string | null;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  onNewProject: () => void;
  onQuickStartGuide?: () => void;
  onSelectQuickPrompt?: (promptId: string) => void;
  user?: AuthUser | null;
  previewMode?: boolean;
  isDemoWorkspace?: boolean;
  notifications?: Array<{ id: string; title: string; detail: string; href?: string }>;
  showAnalystPanel?: boolean;
  boundedHeight?: boolean;
  onLogout?: () => void;
  children: ReactNode;
}

export function DashboardShell({
  activeNav,
  onSelectNav,
  selectedProjectId,
  searchQuery,
  onSearchChange,
  onNewProject,
  onQuickStartGuide,
  onSelectQuickPrompt,
  user,
  previewMode = false,
  isDemoWorkspace = false,
  notifications = [],
  showAnalystPanel = false,
  boundedHeight = false,
  onLogout,
  children,
}: DashboardShellProps) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [analystOpen, setAnalystOpen] = useState(true);
  const [mobileAnalystOpen, setMobileAnalystOpen] = useState(false);

  const handleToggleAnalyst = () => {
    if (typeof window !== "undefined" && window.innerWidth < 1280) {
      setMobileAnalystOpen((prev) => !prev);
    } else {
      setAnalystOpen((prev) => !prev);
    }
  };

  return (
    <div
      className={`clarivo-dashboard-scope relative flex w-full overflow-x-hidden text-[#0F172A] ${
        boundedHeight ? "min-h-dvh lg:h-dvh lg:overflow-hidden" : "min-h-dvh"
      }`}
    >
      <DashboardBackground />

      <div className="relative z-10 flex min-w-0 flex-1 items-start">
        <DashboardSidebar
          activeNav={activeNav}
          {...(onSelectNav ? { onSelectNav } : {})}
          {...(selectedProjectId !== undefined ? { selectedProjectId } : {})}
          collapsed={sidebarCollapsed}
          onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
          onNewProject={onNewProject}
          {...(onQuickStartGuide ? { onQuickStartGuide } : {})}
          mobileOpen={mobileSidebarOpen}
          onCloseMobile={() => setMobileSidebarOpen(false)}
        />

        <div
          className={`flex min-w-0 flex-1 flex-col ${
            boundedHeight ? "min-h-dvh lg:h-dvh lg:overflow-hidden" : "min-h-dvh"
          }`}
        >
          <div className="sticky top-0 z-30 border-b border-white/75 bg-white/55 px-4 py-2.5 backdrop-blur-xl sm:px-6">
            <DashboardTopbar
              searchQuery={searchQuery}
              onSearchChange={onSearchChange}
              onOpenMobileSidebar={() => setMobileSidebarOpen(true)}
              {...(showAnalystPanel ? { onToggleAnalyst: handleToggleAnalyst, analystOpen } : {})}
              user={user ?? null}
              previewMode={previewMode}
              isDemoWorkspace={isDemoWorkspace}
              notifications={notifications}
              {...(onLogout ? { onLogout } : {})}
            />
          </div>

          <main
            className={`min-w-0 flex-1 px-4 py-4 sm:px-6 sm:py-5 ${
              boundedHeight ? "flex min-h-0 flex-col lg:overflow-hidden" : ""
            }`}
          >
            {children}
          </main>
        </div>

        {showAnalystPanel ? (
          <AIAnalystPanel
            open={analystOpen}
            mobileOpen={mobileAnalystOpen}
            onClose={() => setAnalystOpen(false)}
            onCloseMobile={() => setMobileAnalystOpen(false)}
            previewMode={previewMode}
            {...(onSelectQuickPrompt ? { onSelectQuickPrompt } : {})}
          />
        ) : null}
      </div>
    </div>
  );
}
