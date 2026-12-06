"use client";

import { Activity, Clock } from "lucide-react";
import { ClientShell } from "@/components/client/ClientShell";
import { GlassCard } from "@/components/dashboard/glass-primitives";
import { useClientPortalData } from "@/hooks/use-client-portal";

export default function ClientUpdatesPage() {
  const {
    projects,
    selectedProjectId,
    setSelectedProjectId,
    clientView,
    actions,
    intakeSession,
  } = useClientPortalData();

  const activeProjectName = clientView?.project?.name ?? intakeSession?.projectName ?? "Your Project";
  const activeStatus = clientView?.session?.status ?? intakeSession?.session?.status ?? null;
  const activity = clientView?.activity ?? [];

  return (
    <ClientShell
      title="Project Updates"
      subtitle="Timeline of discovery milestones, requirement revisions, and approvals"
      projectName={activeProjectName}
      interviewStatus={activeStatus}
      actionCount={actions.length}
      projects={projects}
      selectedProjectId={selectedProjectId}
      onSelectProject={setSelectedProjectId}
    >
      <div className="mx-auto max-w-4xl">
        <GlassCard strong className="p-6">
          <h2 className="flex items-center gap-2 text-[16px] font-bold text-[#0f172a]">
            <Activity className="h-4.5 w-4.5 text-[#7047EB]" />
            <span>Activity Timeline</span>
          </h2>

          {activity.length === 0 ? (
            <p className="mt-4 text-[13.5px] text-[#64748b]">
              No project activity events recorded yet. Events will appear here as discovery and approvals progress.
            </p>
          ) : (
            <ol className="mt-5 space-y-3 border-l-2 border-[#7047EB]/25 pl-4">
              {activity.map((event) => (
                <li key={event.id} className="relative rounded-[12px] border border-white/90 bg-white/80 p-3.5">
                  <span className="absolute top-4 -left-[23px] h-3 w-3 rounded-full border-2 border-white bg-[#7047EB]" />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[13.5px] font-bold text-[#0f172a]">
                      {event.action.replace(/_/g, " ")}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11.5px] text-[#64748b]">
                      <Clock className="h-3 w-3" />
                      {new Date(event.createdAt).toLocaleString()}
                    </span>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </GlassCard>
      </div>
    </ClientShell>
  );
}
