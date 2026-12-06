"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { Menu, MessageSquare, Sparkles, X } from "lucide-react";
import { DashboardBackground } from "@/components/dashboard/DashboardBackground";
import { GlassCard } from "@/components/dashboard/glass-primitives";
import { ClientSidebar } from "./ClientSidebar";
import type { InterviewStatus } from "@/lib/api/client-portal";
import { ClarivoLogo } from "@/components/shared/ClarivoLogo";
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
  children,
}: ClientShellProps) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);
  const interviewHref = selectedProjectId
    ? `/client/interview?projectId=${encodeURIComponent(selectedProjectId)}`
    : "/client/interview";
  const nextStep =
    actionCount > 0
      ? { href: "/client/actions", label: "Review next steps" }
      : interviewStatus === "COMPLETED"
        ? { href: "/client/brief", label: "Review project plan" }
        : { href: interviewHref, label: "Continue discovery" };

  return (
    <div className="relative min-h-dvh text-[#0f172a]">
      <DashboardBackground />

      <div className="mx-auto flex min-h-dvh max-w-[1600px]">
        {/* Desktop Sidebar */}
        <div className="hidden lg:block lg:shrink-0">
          <div className="sticky top-0 h-dvh">
            <ClientSidebar
              projectName={projectName}
              interviewStatus={interviewStatus}
              actionCount={actionCount}
              selectedProjectId={selectedProjectId}
              onContactSupport={() => setContactOpen(true)}
            />
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileNavOpen ? (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <div className="fixed inset-0 bg-slate-900/30 backdrop-blur-xs" onClick={() => setMobileNavOpen(false)} />
            <div className="relative z-10 h-full">
              <ClientSidebar
                projectName={projectName}
                interviewStatus={interviewStatus}
                actionCount={actionCount}
                selectedProjectId={selectedProjectId}
                onContactSupport={() => {
                  setMobileNavOpen(false);
                  setContactOpen(true);
                }}
              />
              <button
                type="button"
                aria-label="Close navigation"
                onClick={() => setMobileNavOpen(false)}
                className="absolute top-4 right-3 rounded-lg bg-white/90 p-1.5 text-slate-600 shadow"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        ) : null}

        {/* Main Content */}
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-20 border-b border-white/75 bg-white/55 px-4 py-3.5 backdrop-blur-xl sm:px-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  aria-label="Open navigation"
                  onClick={() => setMobileNavOpen(true)}
                  className="rounded-[10px] border border-white/80 bg-white/80 p-2 text-slate-700 lg:hidden"
                >
                  <Menu className="h-4 w-4" />
                </button>
                <div className="lg:hidden">
                  <ClarivoLogo href="/client/dashboard" />
                </div>
                <div className="hidden sm:block">
                  <h1 className="text-[17px] font-bold tracking-tight text-[#0f172a]">{title}</h1>
                  {subtitle ? <p className="text-[12.5px] text-[#475569]">{subtitle}</p> : null}
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                {projects.length > 1 && onSelectProject ? (
                  <select
                    aria-label="Select project"
                    value={selectedProjectId ?? ""}
                    onChange={(e) => onSelectProject(e.target.value)}
                    className="rounded-[10px] border border-white/90 bg-white/85 px-3 py-1.5 text-[12.5px] font-medium text-[#0f172a] shadow-xs focus:outline-2 focus:outline-[#2563EB]"
                  >
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                ) : null}
                {headerRight}
                <Link
                  href={nextStep.href}
                  className="inline-flex items-center gap-1.5 rounded-[10px] bg-gradient-to-r from-[#2563EB] to-[#7047EB] px-3.5 py-2 text-[12.5px] font-semibold text-white shadow-[0_6px_18px_-6px_rgba(37,99,235,0.45)] transition hover:brightness-105"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>{nextStep.label}</span>
                </Link>
              </div>
            </div>
          </header>

          <main className="flex-1 p-4 sm:p-6">{children}</main>
        </div>
      </div>

      {/* Contact Developer Modal */}
      {contactOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 p-4 backdrop-blur-xs">
          <GlassCard strong className="w-full max-w-md p-6">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#2563EB] to-[#7047EB] text-white">
                  <MessageSquare className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-[16px] font-bold text-[#0f172a]">Developer Handover & Support</h2>
                  <p className="text-[12px] text-[#475569]">How CLARIVO connects you with your developer</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setContactOpen(false)}
                className="rounded-lg p-1 text-slate-500 hover:bg-white/70"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-[13px] leading-relaxed text-[#334155]">
              <p>
                CLARIVO automatically syncs your confirmed requirements, unresolved questions, and draft project report
                directly to your developer&apos;s workspace.
              </p>
              <p>
                For pricing, timeline commitments, or scope sign-off, your developer reviews the shared snapshot and
                posts it to your <strong>Agreement</strong> tab.
              </p>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <Link
                href="/client/agreement"
                onClick={() => setContactOpen(false)}
                className="rounded-[10px] border border-slate-200 bg-white px-3.5 py-2 text-[12.5px] font-semibold text-slate-700 hover:bg-slate-50"
              >
                View Agreement
              </Link>
              <button
                type="button"
                onClick={() => setContactOpen(false)}
                className="cursor-pointer rounded-[10px] bg-gradient-to-r from-[#2563EB] to-[#7047EB] px-4 py-2 text-[12.5px] font-semibold text-white"
              >
                Got it
              </button>
            </div>
          </GlassCard>
        </div>
      ) : null}
    </div>
  );
}
