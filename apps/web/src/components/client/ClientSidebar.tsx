"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  BellDot,
  CheckSquare,
  FileText,
  FolderKanban,
  HelpCircle,
  Layers,
  LayoutDashboard,
  LogOut,
  ShieldCheck,
  Sparkles,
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
  onContactSupport?: (() => void) | undefined;
  compact?: boolean | undefined;
}

const navItems = [
  { href: "/client/interview", label: "AI Discovery", icon: Sparkles },
  { href: "/client/dashboard", label: "Project Overview", icon: LayoutDashboard },
  { href: "/client/actions", label: "Your Next Steps", icon: BellDot, showBadge: true },
  { href: "/client/requirements", label: "Requirements", icon: CheckSquare },
  { href: "/client/blueprint", label: "Visual Blueprint", icon: Layers },
  { href: "/client/brief", label: "Project Brief", icon: FileText },
  { href: "/client/agreement", label: "Agreement", icon: ShieldCheck },
  { href: "/client/updates", label: "What Changed", icon: Activity },
] as const;

function statusLabel(status?: InterviewStatus | null): { text: string; dot: string } {
  switch (status) {
    case "COMPLETED":
      return { text: "Discovery complete", dot: "bg-emerald-500" };
    case "PAUSED":
      return { text: "Paused — ready to resume", dot: "bg-amber-500" };
    case "NEEDS_HUMAN_REVIEW":
      return { text: "Waiting for review", dot: "bg-rose-500" };
    case "ACTIVE":
      return { text: "Discovery in progress", dot: "bg-[#7047EB]" };
    default:
      return { text: "Workspace ready", dot: "bg-[#2563EB]" };
  }
}

export function ClientSidebar({
  projectName,
  interviewStatus,
  actionCount = 0,
  selectedProjectId,
  onContactSupport,
  compact = false,
}: ClientSidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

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
        "flex h-full flex-col justify-between border-r border-white/75 bg-white/55 backdrop-blur-xl",
        compact ? "w-[238px] p-4" : "w-[254px] p-5",
      )}
    >
      <div className="space-y-5">
        <div className="flex flex-col gap-0.5 px-1">
          <ClarivoLogo href="/client/dashboard" />
          <span className="pl-[34px] text-[11px] font-semibold tracking-wide text-[#64748b] uppercase">
            Client Portal
          </span>
        </div>

        <div className="space-y-2">
          <p className="px-1 text-[11px] font-semibold tracking-wider text-[#64748b] uppercase">My Project</p>
          <div className="rounded-[14px] border border-white/90 bg-white/75 p-3 shadow-[0_6px_20px_-8px_rgba(37,99,235,0.12)]">
            <div className="flex items-start gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-gradient-to-br from-[#2563EB]/12 to-[#7047EB]/18 text-[#5b3fd6]">
                <FolderKanban className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-semibold text-[#0f172a]">{projectName || "Active Project"}</p>
                <div className="mt-1 flex items-center gap-1.5">
                  <span className={cn("h-2 w-2 rounded-full", status.dot)} />
                  <span className="truncate text-[11.5px] font-medium text-[#475569]">{status.text}</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <nav aria-label="Client portal navigation" className="space-y-1">
          {navItems.map((item) => {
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
                className={cn(
                  "group flex items-center justify-between rounded-[12px] px-3 py-2.5 text-[13.5px] font-medium transition-all",
                  active
                    ? "bg-gradient-to-r from-[#2563EB]/12 via-[#7047EB]/12 to-transparent font-semibold text-[#3b27a1] shadow-[inset_0_0_0_1px_rgba(112,71,235,0.18)]"
                    : "text-[#475569] hover:bg-white/70 hover:text-[#0f172a]",
                )}
              >
                <span className="flex items-center gap-2.5">
                  <Icon
                    className={cn(
                      "h-4 w-4 transition-colors",
                      active ? "text-[#7047EB]" : "text-[#64748b] group-hover:text-[#2563EB]",
                    )}
                  />
                  <span>{item.label}</span>
                </span>
                {"showBadge" in item && item.showBadge && actionCount > 0 ? (
                  <span className="rounded-full bg-[#7047EB] px-2 py-0.5 text-[10.5px] font-bold text-white">
                    {actionCount}
                  </span>
                ) : null}
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="rounded-[16px] border border-white/90 bg-gradient-to-br from-white/80 to-[#eef2ff]/80 p-3.5 shadow-[0_10px_24px_-12px_rgba(37,99,235,0.15)]">
        <div className="flex items-center gap-2 text-[#5b3fd6]">
          <Sparkles className="h-4 w-4" />
          <p className="text-[12.5px] font-bold text-[#0f172a]">Need Help?</p>
        </div>
        <p className="mt-1 text-[11.5px] leading-relaxed text-[#475569]">
          Your developer reviews the shared project plan here. If something is unclear, continue discovery or review
          your next steps.
        </p>
        <button
          type="button"
          onClick={onContactSupport}
          className="mt-3 flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-[10px] border border-[#cbd5e1]/70 bg-white/90 px-3 py-2 text-[12px] font-semibold text-[#1e293b] transition hover:border-[#7047EB]/40 hover:text-[#5b3fd6]"
        >
          <HelpCircle className="h-3.5 w-3.5" />
          <span>Contact Developer</span>
        </button>
        <button
          type="button"
          onClick={() => void handleSignOut()}
          disabled={signingOut}
          className="mt-2 flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-[10px] border border-[#e2e8f0] bg-white/70 px-3 py-2 text-[12px] font-semibold text-[#475569] transition hover:border-rose-200 hover:bg-rose-50/70 hover:text-rose-700 disabled:opacity-60"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>{signingOut ? "Signing out..." : "Sign Out"}</span>
        </button>
      </div>
    </aside>
  );
}
