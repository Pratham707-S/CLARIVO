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
  onSelectNav: (id: DashboardNavId) => void;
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
  onLogout?: () => void;
  children: ReactNode;
}

export function DashboardShell({
  activeNav,
  onSelectNav,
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
    <div className="clarivo-dashboard-scope relative min-h-dvh w-full overflow-x-hidden text-[#10152E] lg:h-dvh lg:overflow-hidden">
      <DashboardBackground />

      <div className="flex min-h-dvh w-full gap-4 p-4 lg:h-full lg:gap-5 lg:p-5">
        <DashboardSidebar
          activeNav={activeNav}
          onSelectNav={onSelectNav}
          collapsed={sidebarCollapsed}
          onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
          onNewProject={onNewProject}
          {...(onQuickStartGuide ? { onQuickStartGuide } : {})}
          mobileOpen={mobileSidebarOpen}
          onCloseMobile={() => setMobileSidebarOpen(false)}
        />

        <div className="flex min-w-0 flex-1 flex-col gap-4 overflow-y-auto pr-0.5 lg:gap-5">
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

          <main className="min-w-0 flex-1 pb-6">{children}</main>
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
