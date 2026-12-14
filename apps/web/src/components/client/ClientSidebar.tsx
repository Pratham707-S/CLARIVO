"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  BellDot,
  CheckSquare,
  FileText,
  FolderKanban,
  Layers,
  LayoutDashboard,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  ShieldCheck,
  Sparkles,
  UserRoundPlus,
} from "lucide-react";
import { ClarivoLogo } from "@/components/shared/ClarivoLogo";
import { clarivoApi } from "@/lib/api/endpoints";
import { cn } from "@/lib/utils/cn";
import type { InterviewStatus } from "@/lib/api/client-portal";

export interface ClientSidebarProps {
  projectName?: string | null | undefined;
  interviewStatus?: InterviewStatus | null | undefined;
  actionCount?: number | undefined;
  selectedProjectId?: string | null | undefined;
  compact?: boolean | undefined;
  collapsed?: boolean | undefined;
  onToggleCollapse?: (() => void) | undefined;
  onNavigate?: (() => void) | undefined;
}

const navItems = [
  { href: "/client/home", label: "My Workspace", icon: FolderKanban, group: "Workspace" },
  { href: "/client/connect-developer", label: "Connect Developer", icon: UserRoundPlus, group: "Workspace" },
  { href: "/client/interview", label: "AI Discovery", icon: Sparkles, group: "Discovery" },
  { href: "/client/dashboard", label: "Project Overview", icon: LayoutDashboard, group: "Discovery" },
  { href: "/client/actions", label: "Your Next Steps", icon: BellDot, showBadge: true, group: "Discovery" },
  { href: "/client/requirements", label: "Requirements", icon: CheckSquare, group: "Scope & Agreement" },
  { href: "/client/blueprint", label: "Visual Blueprint", icon: Layers, group: "Scope & Agreement" },
  { href: "/client/brief", label: "Project Brief", icon: FileText, group: "Scope & Agreement" },
  { href: "/client/agreement", label: "Agreement", icon: ShieldCheck, group: "Scope & Agreement" },
  { href: "/client/updates", label: "What Changed", icon: Activity, group: "Scope & Agreement" },
] as const;

const CLIENT_GROUPS = ["Workspace", "Discovery", "Scope & Agreement"] as const;

function statusLabel(status?: InterviewStatus | null): { text: string; dot: string } {
  switch (status) {
    case "COMPLETED":
      return { text: "Discovery complete", dot: "bg-emerald-500" };
    case "PAUSED":
      return { text: "Paused — ready to resume", dot: "bg-amber-500" };
    case "NEEDS_HUMAN_REVIEW":
      return { text: "Waiting for review", dot: "bg-rose-500" };
    case "ACTIVE":
      return { text: "Discovery in progress", dot: "bg-[#4F46E5]" };
    default:
      return { text: "Workspace ready", dot: "bg-[#2563EB]" };
  }
}

export function ClientSidebar({
  projectName,
  interviewStatus,
  actionCount = 0,
  selectedProjectId,
  compact = false,
  collapsed = false,
  onToggleCollapse,
  onNavigate,
}: ClientSidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);
  const [connectedDeveloperLabel, setConnectedDeveloperLabel] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void clarivoApi.auth
      .me()
      .then(async (me) => {
        if (!alive) return;
        setIsAuthenticated(Boolean(me.user));
        if (me.user?.role === "CLIENT") {
          const { connections } = await clarivoApi.connections.clientDeveloperConnections().catch(() => ({ connections: [] }));
          if (!alive) return;
          const match = connections[0];
          if (match) {
            const devName = match.developer.name?.trim() || match.developer.workspaceHandle || "your developer";
            const ws = match.developer.workspaceName?.trim();
            setConnectedDeveloperLabel(ws ? `${devName} (${ws})` : devName);
          } else {
            setConnectedDeveloperLabel(null);
          }
        }
      })
      .catch(() => {
        if (!alive) return;
        setIsAuthenticated(false);
        setConnectedDeveloperLabel(null);
      });
    return () => {
      alive = false;
    };
  }, [selectedProjectId]);

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await clarivoApi.auth.logout();
    } finally {
      router.push("/login");
    }
  }
  const status = statusLabel(interviewStatus);

  return (
    <aside
      className={cn(
        "flex h-full flex-col justify-between overflow-y-auto border-r border-white/80 bg-white/62 backdrop-blur-xl transition-[width] duration-200",
        collapsed ? "w-[74px] p-3" : compact ? "w-[248px] p-4" : "w-[240px] p-4",
      )}
    >
      <div className="space-y-4">
        <div className={cn("flex items-center", collapsed ? "justify-center" : "justify-between px-1")}>
          {!collapsed ? (
            <div className="flex min-w-0 flex-col gap-0.5">
              <ClarivoLogo href="/client/home" />
              <span className="pl-[34px] text-[10.5px] font-semibold tracking-wide text-[#64748b] uppercase">
                Client Portal
              </span>
            </div>
          ) : null}
          {onToggleCollapse ? (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              className="hidden h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-white/90 bg-white/75 text-[#64748B] hover:text-[#0F172A] lg:inline-flex"
            >
              {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
            </button>
          ) : null}
        </div>

        {!collapsed ? (
          <div className="space-y-1.5">
            <p className="px-1 text-[10.5px] font-semibold tracking-wider text-[#64748b] uppercase">My Project</p>
            <div className="rounded-[12px] border border-white/90 bg-white/80 p-2.5 shadow-2xs">
              <div className="flex items-start gap-2">
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] bg-indigo-50 text-[#4F46E5]">
                  <FolderKanban className="h-3.5 w-3.5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12.5px] font-semibold text-[#0f172a]">
                    {projectName || "No project selected"}
                  </p>
                  <div className="mt-0.5 flex items-center gap-1.5">
                    <span className={cn("h-2 w-2 shrink-0 rounded-full", status.dot)} />
                    <span className="truncate text-[11px] font-medium text-[#475569]">{status.text}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : null}

        <nav aria-label="Client portal navigation" className="space-y-3">
          {CLIENT_GROUPS.map((group) => {
            const items = navItems.filter((item) => item.group === group);
            return (
              <div key={group}>
                {!collapsed ? (
                  <p className="mb-1 px-2.5 text-[10px] font-bold tracking-[0.12em] text-[#64748b]/90 uppercase">
                    {group}
                  </p>
                ) : null}
                <div className="space-y-0.5">
                  {items.map((item) => {
                    const Icon = item.icon;
                    const href = selectedProjectId
                      ? `${item.href}?projectId=${encodeURIComponent(selectedProjectId)}`
                      : item.href;
                    const active =
                      pathname === item.href || (item.href === "/client/interview" && pathname === "/client/summary");
                    return (
                      <Link
                        key={item.href}
                        href={href}
                        {...(onNavigate ? { onClick: onNavigate } : {})}
                        title={collapsed ? item.label : undefined}
                        aria-label={item.label}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "group flex items-center rounded-[10px] py-1.5 text-[13px] font-medium transition-all",
                          collapsed ? "justify-center px-0" : "justify-between px-2.5",
                          active
                            ? "border border-white/95 bg-white/92 font-semibold text-[#0F172A] shadow-[0_4px_14px_-4px_rgba(79,70,229,0.18)]"
                            : "border border-transparent text-[#64748B] hover:bg-white/65 hover:text-[#0f172a]",
                        )}
                      >
                        <span className={cn("flex items-center", collapsed ? "" : "gap-2.5 min-w-0")}>
                          <Icon
                            className={cn(
                              "h-4 w-4 shrink-0 transition-colors",
                              active ? "text-[#4F46E5]" : "text-[#64748b] group-hover:text-[#2563EB]",
                            )}
                          />
                          {!collapsed ? <span className="truncate">{item.label}</span> : null}
                        </span>
                        {!collapsed && "showBadge" in item && item.showBadge && actionCount > 0 ? (
                          <span className="rounded-full bg-[#4F46E5] px-2 py-0.5 text-[10.5px] font-bold text-white">
                            {actionCount}
                          </span>
                        ) : null}
                      </Link>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>
      </div>

      <div className="mt-4 space-y-2">
        {!collapsed ? (
          <div className="rounded-[12px] border border-white/90 bg-white/75 p-3 shadow-2xs">
            <div className="flex items-center gap-1.5 text-[#4F46E5]">
              <Sparkles className="h-3.5 w-3.5" />
              <p className="text-[12px] font-bold text-[#0f172a]">Need Help?</p>
            </div>
            <p className="mt-1 text-[11px] leading-snug text-[#475569]">
              Your developer reviews confirmed requirements and shares the final agreement here.
            </p>
            <p className="mt-2 text-[11px] text-[#64748B]">
              {connectedDeveloperLabel
                ? `Connected with ${connectedDeveloperLabel}.`
                : "Once connected, your developer will appear here."}
            </p>
          </div>
        ) : null}

        {isAuthenticated ? (
          <button
            type="button"
            onClick={() => void handleSignOut()}
            disabled={signingOut}
            title="Sign Out"
            aria-label="Sign Out"
            className={cn(
              "flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-[10px] border border-[#e2e8f0] bg-white/75 px-2.5 py-2 text-[12px] font-semibold text-[#475569] transition hover:border-rose-200 hover:bg-rose-50/70 hover:text-rose-700 disabled:opacity-60",
            )}
          >
            <LogOut className="h-3.5 w-3.5 shrink-0" />
            {!collapsed ? <span>{signingOut ? "Signing out..." : "Sign Out"}</span> : null}
          </button>
        ) : null}
      </div>
    </aside>
  );
}
