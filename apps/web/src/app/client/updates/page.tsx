"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Clock,
  FileText,
  Layers,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { ClientShell } from "@/components/client/ClientShell";
import { GlassCard, GradientButton } from "@/components/dashboard/glass-primitives";
import { useClientPortalData } from "@/hooks/use-client-portal";
import { cn } from "@/lib/utils/cn";

type UpdateFilter = "ALL" | "DISCOVERY" | "REQUIREMENTS" | "APPROVALS";

interface MilestoneItem {
  id: string;
  title: string;
  description: string;
  status: "Completed" | "In Progress" | "Upcoming";
  date?: string | null | undefined;
}

export default function ClientUpdatesPage() {
  const prefersReducedMotion = useReducedMotion();
  const { loading, projects, selectedProjectId, setSelectedProjectId, clientView, actions, intakeSession, refresh } =
    useClientPortalData();

  const [filter, setFilter] = useState<UpdateFilter>("ALL");

  const activeProjectName = clientView?.project?.name ?? intakeSession?.projectName ?? "Your Project";
  const activeStatus = clientView?.session?.status ?? intakeSession?.session?.status ?? null;
  const brief = clientView?.brief ?? null;
  const snapshot = clientView?.latestSharedSnapshot ?? null;
  const agreement = clientView?.agreement ?? null;
  const activity = useMemo(() => clientView?.activity ?? [], [clientView?.activity]);
  const requirementChanges = useMemo(
    () => clientView?.requirementChanges ?? [],
    [clientView?.requirementChanges],
  );

  const milestones: MilestoneItem[] = useMemo(() => {
    const projectCreated = Boolean(clientView?.project || intakeSession?.projectId);
    const discoveryDone = activeStatus === "COMPLETED";
    const discoveryActive = Boolean(activeStatus && activeStatus !== "COMPLETED");
    const briefReady = Boolean(brief);
    const snapshotShared = Boolean(snapshot);
    const agreementDone = agreement?.status === "APPROVED";

    return [
      {
        id: "m-init",
        title: "Project Initialized",
        description: "Client project workspace and discovery session created.",
        status: projectCreated ? "Completed" : "Upcoming",
        date: clientView?.project?.createdAt ?? null,
      },
      {
        id: "m-discovery",
        title: "AI Discovery & Requirements",
        description: "Autonomous AI Business Analyst interview and requirement capture.",
        status: discoveryDone ? "Completed" : discoveryActive ? "In Progress" : "Upcoming",
        date: clientView?.session?.updatedAt ?? intakeSession?.updatedAt ?? null,
      },
      {
        id: "m-brief",
        title: "Project Brief Draft",
        description: "Draft project report and structured brief prepared for developer review.",
        status: briefReady ? "Completed" : discoveryDone ? "In Progress" : "Upcoming",
        date: brief?.updatedAt ?? null,
      },
      {
        id: "m-snapshot",
        title: "Shared Scope Snapshot",
        description: "Developer shares an immutable brief snapshot for client review.",
        status: snapshotShared ? "Completed" : briefReady ? "In Progress" : "Upcoming",
        date: snapshot?.createdAt ?? null,
      },
      {
        id: "m-agreement",
        title: "Two-Party Agreement",
        description: "Final client and developer sign-off before implementation begins.",
        status: agreementDone ? "Completed" : snapshotShared ? "In Progress" : "Upcoming",
        date: null,
      },
    ];
  }, [clientView, intakeSession, activeStatus, brief, snapshot, agreement]);

  const completedCount = milestones.filter((m) => m.status === "Completed").length;
  const inProgressCount = milestones.filter((m) => m.status === "In Progress").length;
  const upcomingCount = milestones.filter((m) => m.status === "Upcoming").length;
  const progressPct = Math.round((completedCount / milestones.length) * 100);
  const currentMilestone = milestones.find((m) => m.status === "In Progress") ?? milestones[completedCount - 1] ?? null;

  const combinedEvents = useMemo(() => {
    const auditItems = activity.map((ev) => ({
      id: ev.id,
      action: ev.action,
      createdAt: ev.createdAt,
      title: ev.action.replace(/_/g, " "),
      detail: null as string | null,
    }));
    const revisionItems = requirementChanges.map((rev) => ({
      id: `rev-${rev.id}`,
      action: "REQUIREMENT_REVISED",
      createdAt: rev.createdAt,
      title: `Requirement revised to v${rev.version} (${rev.requirement?.approvalStatus ?? "PENDING"})`,
      detail: `${rev.previousDescription ? `Previous: "${rev.previousDescription}" → Current: ` : ""}"${rev.description}"${rev.changeReason ? ` · Reason: ${rev.changeReason}` : ""}`,
    }));
    const seenIds = new Set(auditItems.map((i) => i.id));
    return [...auditItems, ...revisionItems.filter((r) => !seenIds.has(r.id))].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
  }, [activity, requirementChanges]);

  const filteredActivity = useMemo(() => {
    if (filter === "ALL") return combinedEvents;
    return combinedEvents.filter((ev) => {
      if (filter === "DISCOVERY") return ev.action.includes("INTERVIEW") || ev.action.includes("SOURCE_MESSAGE");
      if (filter === "REQUIREMENTS") return ev.action.includes("REQUIREMENT");
      if (filter === "APPROVALS") return ev.action.includes("BRIEF") || ev.action.includes("AGREEMENT") || ev.action.includes("TECHNICAL_PLAN");
      return true;
    });
  }, [combinedEvents, filter]);

  function categorizeEvent(action: string): { label: string; className: string } {
    if (action.includes("REQUIREMENT")) {
      return { label: "Requirements", className: "bg-blue-50 text-blue-700 border-blue-200" };
    }
    if (action.includes("BRIEF") || action.includes("AGREEMENT")) {
      return { label: "Approval", className: "bg-emerald-50 text-emerald-700 border-emerald-200" };
    }
    return { label: "Discovery", className: "bg-[#f3efff] text-[#5b21b6] border-[#ddd6fe]" };
  }

  return (
    <ClientShell
      title="Project Updates"
      subtitle="Stay informed at every stage of your project."
      projectName={activeProjectName}
      interviewStatus={activeStatus}
      actionCount={actions.length}
      projects={projects}
      selectedProjectId={selectedProjectId}
      onSelectProject={setSelectedProjectId}
      headerRight={
        <button
          type="button"
          onClick={() => void refresh()}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-[10px] border border-white/90 bg-white/85 px-3 py-1.5 text-[12.5px] font-semibold text-[#334155] shadow-xs transition hover:bg-white"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Refresh</span>
        </button>
      }
    >
      <div className="mx-auto max-w-6xl space-y-6">
        {loading ? (
          <GlassCard className="h-64 animate-pulse p-6">
            <div className="h-5 w-44 rounded bg-slate-200/75" />
            <div className="mt-4 h-28 w-full rounded-xl bg-slate-200/60" />
          </GlassCard>
        ) : (
          <>
            {/* Progress Hero Card */}
            <motion.section
              initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35 }}
              className="flex flex-col justify-between gap-5 rounded-[22px] border border-white/95 bg-[linear-gradient(135deg,rgba(245,243,255,0.94)_0%,rgba(238,242,255,0.88)_55%,rgba(221,214,254,0.72)_100%)] p-6 shadow-[0_20px_50px_-20px_rgba(91,33,182,0.22),inset_0_1px_0_rgba(255,255,255,0.95)] lg:flex-row lg:items-center"
            >
              <div className="flex flex-1 items-start gap-4">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[linear-gradient(135deg,#2563EB_0%,#7C3AED_100%)] text-white shadow-[0_10px_24px_-8px_rgba(124,58,237,0.5)]">
                  <Activity className="h-6 w-6" />
                </div>
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="text-[12.5px] font-bold text-[#475569]">Lifecycle Progress</span>
                    <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                      {activeStatus === "COMPLETED" ? "Discovery Complete" : activeStatus ? "Active" : "Initialized"}
                    </span>
                  </div>
                  <div className="flex items-baseline gap-3">
                    <span className="text-[30px] font-extrabold text-[#5b21b6]">{progressPct}%</span>
                    <span className="text-[12.5px] font-medium text-[#475569]">
                      {completedCount} of {milestones.length} stages completed
                    </span>
                  </div>
                  <div className="h-2.5 w-full max-w-md overflow-hidden rounded-full bg-white/80">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${progressPct}%` }}
                      transition={{ duration: prefersReducedMotion ? 0 : 0.6, ease: "easeOut" }}
                      className="h-full rounded-full bg-[linear-gradient(90deg,#2563EB_0%,#7C3AED_100%)]"
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-3">
                <div className="rounded-2xl border border-white/90 bg-white/80 px-4 py-3">
                  <p className="text-[11px] font-semibold text-[#64748b] uppercase">Current Stage</p>
                  <p className="mt-0.5 text-[13.5px] font-bold text-[#0f172a]">
                    {currentMilestone?.title ?? "Project Setup"}
                  </p>
                </div>
                <div className="rounded-2xl border border-white/90 bg-white/80 px-4 py-3">
                  <p className="text-[11px] font-semibold text-[#64748b] uppercase">Events Logged</p>
                  <p className="mt-0.5 text-[13.5px] font-bold text-[#0f172a]">{activity.length}</p>
                </div>
              </div>
            </motion.section>

            {/* 4 Milestone Stat Cards */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <GlassCard className="p-4.5">
                <div className="flex items-center justify-between">
                  <span className="text-[12.5px] font-semibold text-[#64748b]">Completed</span>
                  <CheckCircle2 className="h-4.5 w-4.5 text-[#16A34A]" />
                </div>
                <p className="mt-2 text-[26px] font-extrabold text-[#0f172a]">{completedCount}</p>
              </GlassCard>

              <GlassCard className="p-4.5">
                <div className="flex items-center justify-between">
                  <span className="text-[12.5px] font-semibold text-[#64748b]">In Progress</span>
                  <Sparkles className="h-4.5 w-4.5 text-[#7C3AED]" />
                </div>
                <p className="mt-2 text-[26px] font-extrabold text-[#7C3AED]">{inProgressCount}</p>
              </GlassCard>

              <GlassCard className="p-4.5">
                <div className="flex items-center justify-between">
                  <span className="text-[12.5px] font-semibold text-[#64748b]">Upcoming</span>
                  <Clock className="h-4.5 w-4.5 text-[#D97706]" />
                </div>
                <p className="mt-2 text-[26px] font-extrabold text-[#D97706]">{upcomingCount}</p>
              </GlassCard>

              <GlassCard className="p-4.5">
                <div className="flex items-center justify-between">
                  <span className="text-[12.5px] font-semibold text-[#64748b]">Total Stages</span>
                  <Layers className="h-4.5 w-4.5 text-[#2563EB]" />
                </div>
                <p className="mt-2 text-[26px] font-extrabold text-[#0f172a]">{milestones.length}</p>
              </GlassCard>
            </div>

            {/* Two-Column Lower Section: Milestones + Activity Timeline */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              {/* Project Milestones */}
              <GlassCard className="p-6">
                <div className="flex items-center justify-between">
                  <h2 className="flex items-center gap-2 text-[15.5px] font-bold text-[#0f172a]">
                    <Layers className="h-4.5 w-4.5 text-[#7C3AED]" />
                    <span>Project Milestones</span>
                  </h2>
                  <Link href="/client/dashboard" className="text-[12px] font-semibold text-[#2563EB] hover:underline">
                    View Overview →
                  </Link>
                </div>

                <ol className="mt-5 space-y-3 border-l-2 border-[#ddd6fe] pl-5">
                  {milestones.map((m) => (
                    <li
                      key={m.id}
                      className={cn(
                        "relative rounded-2xl border p-3.5 transition",
                        m.status === "In Progress"
                          ? "border-[#7C3AED]/35 bg-[#f5f3ff]/80"
                          : "border-white/90 bg-white/80",
                      )}
                    >
                      <span
                        className={cn(
                          "absolute top-4 -left-[27px] h-3.5 w-3.5 rounded-full border-2 border-white",
                          m.status === "Completed"
                            ? "bg-[#16A34A]"
                            : m.status === "In Progress"
                              ? "bg-[#7C3AED] ring-4 ring-[#7C3AED]/20"
                              : "bg-slate-300",
                        )}
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-[13.5px] font-bold text-[#0f172a]">{m.title}</p>
                        <div className="flex items-center gap-2">
                          <span
                            className={cn(
                              "rounded-full px-2.5 py-0.5 text-[10.5px] font-bold",
                              m.status === "Completed"
                                ? "bg-emerald-50 text-emerald-700"
                                : m.status === "In Progress"
                                  ? "bg-[#f3efff] text-[#5b21b6]"
                                  : "bg-slate-100 text-slate-600",
                            )}
                          >
                            {m.status}
                          </span>
                          {m.date ? (
                            <span className="text-[11px] text-[#64748b]">{new Date(m.date).toLocaleDateString()}</span>
                          ) : null}
                        </div>
                      </div>
                      <p className="mt-1 text-[12.5px] text-[#475569]">{m.description}</p>
                    </li>
                  ))}
                </ol>
              </GlassCard>

              {/* Activity Timeline */}
              <GlassCard className="p-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="flex items-center gap-2 text-[15.5px] font-bold text-[#0f172a]">
                    <Clock className="h-4.5 w-4.5 text-[#2563EB]" />
                    <span>Activity Timeline</span>
                  </h2>
                </div>

                <div className="mt-3.5 flex flex-wrap gap-1.5">
                  {(
                    [
                      { key: "ALL", label: "All" },
                      { key: "DISCOVERY", label: "Discovery" },
                      { key: "REQUIREMENTS", label: "Requirements" },
                      { key: "APPROVALS", label: "Brief & Approvals" },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setFilter(item.key)}
                      className={cn(
                        "cursor-pointer rounded-full border px-3 py-1 text-[11.5px] font-semibold transition",
                        filter === item.key
                          ? "border-transparent bg-[#7C3AED] text-white"
                          : "border-white/90 bg-white/80 text-[#475569] hover:bg-white",
                      )}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                {filteredActivity.length === 0 ? (
                  <div className="mt-6 rounded-2xl border border-white/90 bg-white/75 p-6 text-center">
                    <FileText className="mx-auto h-7 w-7 text-[#7C3AED]" />
                    <p className="mt-2 text-[14px] font-bold text-[#0f172a]">No Activity Recorded Yet</p>
                    <p className="mt-1 text-[12.5px] text-[#64748b]">
                      {activity.length === 0
                        ? "As you converse with CLARIVO AI and review your brief, real-time events will appear here."
                        : "No events match this category filter."}
                    </p>
                    {activity.length === 0 ? (
                      <Link href="/client/interview" className="mt-4 inline-block">
                        <GradientButton size="sm">
                          <span>Open AI Discovery</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </GradientButton>
                      </Link>
                    ) : null}
                  </div>
                ) : (
                  <ol className="mt-5 space-y-3 border-l-2 border-[#ddd6fe] pl-5">
                    {filteredActivity.map((event) => {
                      const cat = categorizeEvent(event.action);
                      return (
                        <li
                          key={event.id}
                          className="relative rounded-2xl border border-white/90 bg-white/85 p-3.5 transition hover:border-[#7C3AED]/30"
                        >
                          <span className="absolute top-4 -left-[27px] h-3 w-3 rounded-full border-2 border-white bg-[#7C3AED]" />
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[13px] font-bold text-[#0f172a]">
                              {event.action.replace(/_/g, " ")}
                            </span>
                            <span
                              className={cn(
                                "rounded-full border px-2 py-0.5 text-[10.5px] font-semibold",
                                cat.className,
                              )}
                            >
                              {cat.label}
                            </span>
                          </div>
                          <p className="mt-1 inline-flex items-center gap-1 text-[11.5px] text-[#64748b]">
                            <ShieldCheck className="h-3 w-3" />
                            <span>{new Date(event.createdAt).toLocaleString()}</span>
                          </p>
                        </li>
                      );
                    })}
                  </ol>
                )}
              </GlassCard>
            </div>
          </>
        )}
      </div>
    </ClientShell>
  );
}
