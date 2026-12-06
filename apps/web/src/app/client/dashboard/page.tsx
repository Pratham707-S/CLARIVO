"use client";

import Link from "next/link";
import {
  Activity,
  ArrowRight,
  BellDot,
  CheckCircle2,
  FileText,
  FolderKanban,
  HelpCircle,
  Layers,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { ClientShell } from "@/components/client/ClientShell";
import { GlassCard, GradientButton } from "@/components/dashboard/glass-primitives";
import { useClientPortalData } from "@/hooks/use-client-portal";

export default function ClientDashboardPage() {
  const { loading, user, projects, selectedProjectId, setSelectedProjectId, clientView, actions, intakeSession } =
    useClientPortalData();

  const activeProjectName = clientView?.project?.name ?? intakeSession?.projectName ?? "Your Project";
  const activeStatus = clientView?.session?.status ?? intakeSession?.session?.status ?? null;
  const requirements = clientView?.requirements ?? intakeSession?.requirements ?? [];
  const clarifications = clientView?.clarifications ?? [];
  const brief = clientView?.brief ?? null;
  const agreement = clientView?.agreement ?? null;
  const activity = clientView?.activity ?? [];

  const confirmedCount = requirements.filter((r) => r.classification === "CONFIRMED").length;
  const suggestedCount = requirements.filter((r) => r.classification === "SUGGESTED").length;
  const openClarificationsCount =
    clarifications.length +
    requirements.filter((r) => r.classification === "UNCLEAR" || r.classification === "MISSING").length;

  if (loading) {
    return (
      <ClientShell title="Project Overview" subtitle="Loading your client workspace...">
        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <GlassCard key={i} className="h-32 animate-pulse p-5">
              <div className="h-4 w-28 rounded bg-slate-200/70" />
              <div className="mt-4 h-7 w-16 rounded bg-slate-200/70" />
            </GlassCard>
          ))}
        </div>
      </ClientShell>
    );
  }

  if (!user && !intakeSession) {
    return (
      <ClientShell title="Project Overview" subtitle="Client workspace">
        <GlassCard strong className="mx-auto max-w-xl p-8 text-center">
          <Sparkles className="mx-auto h-9 w-9 text-[#7047EB]" />
          <h2 className="mt-3 text-[20px] font-bold text-[#0f172a]">Welcome to CLARIVO Client Portal</h2>
          <p className="mt-2 text-[13.5px] leading-relaxed text-[#475569]">
            Start a new project discovery using an authorized intake link, or sign in to view your assigned project
            dashboard.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link href="/client/intake">
              <GradientButton>
                <span>Start AI Discovery</span>
                <ArrowRight className="h-4 w-4" />
              </GradientButton>
            </Link>
            <Link
              href="/login"
              className="inline-flex items-center rounded-[10px] border border-slate-200 bg-white px-4 py-2 text-[13.5px] font-semibold text-[#1e293b] hover:bg-slate-50"
            >
              Sign In
            </Link>
          </div>
        </GlassCard>
      </ClientShell>
    );
  }

  return (
    <ClientShell
      title="Project Overview"
      subtitle="Track your project discovery, open decisions, and shared deliverables"
      projectName={activeProjectName}
      interviewStatus={activeStatus}
      actionCount={actions.length}
      projects={projects}
      selectedProjectId={selectedProjectId}
      onSelectProject={setSelectedProjectId}
    >
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Hero Project Card */}
        <GlassCard strong className="p-6">
          <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#7047EB]/20 bg-[#f5f3ff] px-3 py-0.5 text-[11.5px] font-semibold text-[#5b3fd6]">
                <FolderKanban className="h-3.5 w-3.5" />
                <span>{activeStatus === "COMPLETED" ? "Discovery Complete" : "Active Project"}</span>
              </div>
              <h2 className="text-[22px] font-extrabold text-[#0f172a]">{activeProjectName}</h2>
              <p className="max-w-2xl text-[13.5px] leading-relaxed text-[#475569]">
                {brief?.objective ||
                  intakeSession?.lastInterpretation?.summary ||
                  "CLARIVO is organizing your business goals, confirmed requirements, and project brief for developer handover."}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <Link href="/client/interview">
                <GradientButton>
                  <Sparkles className="h-4 w-4" />
                  <span>{activeStatus === "COMPLETED" ? "Review Conversation" : "Continue AI Discovery"}</span>
                </GradientButton>
              </Link>
              <Link
                href="/client/brief"
                className="inline-flex items-center gap-1.5 rounded-[10px] border border-white/90 bg-white/85 px-4 py-2 text-[13px] font-semibold text-[#1e293b] shadow-xs hover:bg-white"
              >
                <FileText className="h-4 w-4 text-[#2563EB]" />
                <span>View Brief</span>
              </Link>
            </div>
          </div>
        </GlassCard>

        {/* Key Metrics (100% Backend-Backed Counts) */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <GlassCard className="p-4">
            <div className="flex items-center justify-between text-[#059669]">
              <span className="text-[12.5px] font-semibold text-[#475569]">Confirmed Requirements</span>
              <CheckCircle2 className="h-4.5 w-4.5" />
            </div>
            <p className="mt-2 text-[26px] font-extrabold text-[#0f172a]">{confirmedCount}</p>
            <Link
              href="/client/requirements"
              className="mt-1 inline-flex items-center gap-1 text-[12px] font-semibold text-[#2563EB] hover:underline"
            >
              <span>View all</span>
              <ArrowRight className="h-3 w-3" />
            </Link>
          </GlassCard>

          <GlassCard className="p-4">
            <div className="flex items-center justify-between text-[#7047EB]">
              <span className="text-[12.5px] font-semibold text-[#475569]">AI Suggestions</span>
              <Sparkles className="h-4.5 w-4.5" />
            </div>
            <p className="mt-2 text-[26px] font-extrabold text-[#0f172a]">{suggestedCount}</p>
            <p className="mt-1 text-[11.5px] text-[#64748b]">Awaiting your confirmation</p>
          </GlassCard>

          <GlassCard className="p-4">
            <div className="flex items-center justify-between text-[#d97706]">
              <span className="text-[12.5px] font-semibold text-[#475569]">Open Clarifications</span>
              <HelpCircle className="h-4.5 w-4.5" />
            </div>
            <p className="mt-2 text-[26px] font-extrabold text-[#0f172a]">{openClarificationsCount}</p>
            <Link
              href="/client/actions"
              className="mt-1 inline-flex items-center gap-1 text-[12px] font-semibold text-[#2563EB] hover:underline"
            >
              <span>Action required ({actions.length})</span>
              <ArrowRight className="h-3 w-3" />
            </Link>
          </GlassCard>

          <GlassCard className="p-4">
            <div className="flex items-center justify-between text-[#2563EB]">
              <span className="text-[12.5px] font-semibold text-[#475569]">Agreement Status</span>
              <ShieldCheck className="h-4.5 w-4.5" />
            </div>
            <p className="mt-2 text-[17px] font-extrabold text-[#0f172a]">{agreement?.status ?? "Pending Handover"}</p>
            <Link
              href="/client/agreement"
              className="mt-2 inline-flex items-center gap-1 text-[12px] font-semibold text-[#2563EB] hover:underline"
            >
              <span>Review approvals</span>
              <ArrowRight className="h-3 w-3" />
            </Link>
          </GlassCard>
        </div>

        {/* Two-Column Lower Section */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Action Required Preview */}
          <GlassCard className="p-5">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-[15px] font-bold text-[#0f172a]">
                <BellDot className="h-4.5 w-4.5 text-[#7047EB]" />
                <span>Action Required</span>
              </h3>
              <Link href="/client/actions" className="text-[12px] font-semibold text-[#2563EB] hover:underline">
                View all
              </Link>
            </div>
            {actions.length === 0 && clarifications.length === 0 ? (
              <p className="mt-3 text-[13px] text-[#64748b]">
                {user
                  ? "No pending actions right now. Continue AI discovery or review your project brief."
                  : "Sign in with your client account to manage formal approvals, or continue your AI discovery session."}
              </p>
            ) : (
              <ul className="mt-3 space-y-2.5">
                {actions.slice(0, 4).map((action) => (
                  <li
                    key={action.id}
                    className="flex items-start justify-between gap-3 rounded-[12px] border border-white/90 bg-white/80 p-3 text-[13px]"
                  >
                    <div>
                      <span className="text-[10.5px] font-bold tracking-wide text-[#5b3fd6] uppercase">
                        {action.type.replace(/_/g, " ")}
                      </span>
                      <p className="mt-0.5 font-medium text-[#0f172a]">{action.description}</p>
                    </div>
                    <Link
                      href={
                        action.type === "CONTINUE_INTERVIEW"
                          ? "/client/interview"
                          : action.type === "REVIEW_AGREEMENT"
                            ? "/client/agreement"
                            : "/client/actions"
                      }
                      className="shrink-0 rounded-lg bg-[#f5f3ff] px-2.5 py-1 text-[11.5px] font-semibold text-[#5b3fd6]"
                    >
                      Open
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </GlassCard>

          {/* My Projects & Recent Updates */}
          <div className="space-y-6">
            {projects.length > 0 ? (
              <GlassCard className="p-5">
                <h3 className="flex items-center gap-2 text-[15px] font-bold text-[#0f172a]">
                  <Layers className="h-4.5 w-4.5 text-[#2563EB]" />
                  <span>My Projects ({projects.length})</span>
                </h3>
                <ul className="mt-3 space-y-2">
                  {projects.map((proj) => (
                    <li key={proj.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedProjectId(proj.id)}
                        className={`flex w-full cursor-pointer items-center justify-between rounded-[12px] border px-3.5 py-2.5 text-left text-[13px] transition ${
                          proj.id === selectedProjectId
                            ? "border-[#7047EB]/35 bg-[#f5f3ff]/80 font-semibold text-[#3b27a1]"
                            : "border-white/90 bg-white/75 text-[#334155] hover:bg-white"
                        }`}
                      >
                        <span>{proj.name}</span>
                        <span className="text-[11px] text-[#64748b]">{proj.role ?? "CLIENT"}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </GlassCard>
            ) : null}

            <GlassCard className="p-5">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-[15px] font-bold text-[#0f172a]">
                  <Activity className="h-4.5 w-4.5 text-[#2563EB]" />
                  <span>Recent Updates</span>
                </h3>
                <Link href="/client/updates" className="text-[12px] font-semibold text-[#2563EB] hover:underline">
                  Timeline
                </Link>
              </div>
              {activity.length === 0 ? (
                <p className="mt-3 text-[13px] text-[#64748b]">
                  Project activity events will appear here as discovery progresses.
                </p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {activity.slice(0, 4).map((ev) => (
                    <li
                      key={ev.id}
                      className="flex items-center justify-between rounded-[10px] bg-white/75 px-3 py-2 text-[12.5px]"
                    >
                      <span className="font-medium text-[#1e293b]">{ev.action.replace(/_/g, " ")}</span>
                      <span className="text-[11px] text-[#64748b]">{new Date(ev.createdAt).toLocaleDateString()}</span>
                    </li>
                  ))}
                </ul>
              )}
            </GlassCard>
          </div>
        </div>
      </div>
    </ClientShell>
  );
}
