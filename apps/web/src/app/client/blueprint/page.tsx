"use client";

import { ArrowRight, CheckCircle2, Layers, Link2, Sparkles } from "lucide-react";
import Link from "next/link";
import { ClientShell } from "@/components/client/ClientShell";
import { GlassCard } from "@/components/dashboard/glass-primitives";
import { useClientPortalData } from "@/hooks/use-client-portal";

export default function ClientBlueprintPage() {
  const { projects, selectedProjectId, setSelectedProjectId, clientView, actions, intakeSession } =
    useClientPortalData();

  const activeProjectName = clientView?.project?.name ?? intakeSession?.projectName ?? "Your Project";
  const activeStatus = clientView?.session?.status ?? intakeSession?.session?.status ?? null;
  const requirements = clientView?.requirements ?? intakeSession?.requirements ?? [];
  const brief = clientView?.brief ?? null;

  const functional = requirements.filter((r) => r.category === "FUNCTIONAL");
  const nonFunctional = requirements.filter((r) => r.category === "NON_FUNCTIONAL");
  const deliverables = requirements.filter((r) => r.category === "DELIVERABLE");

  return (
    <ClientShell
      title="Visual Blueprint"
      subtitle="Structured view of your project capabilities, quality standards, and deliverables"
      projectName={activeProjectName}
      interviewStatus={activeStatus}
      actionCount={actions.length}
      projects={projects}
      selectedProjectId={selectedProjectId}
      onSelectProject={setSelectedProjectId}
    >
      <div className="mx-auto max-w-6xl space-y-6">
        <GlassCard strong className="p-6">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <span className="text-[11px] font-bold tracking-wider text-[#5b3fd6] uppercase">
                Blueprint Architecture
              </span>
              <h2 className="mt-1 text-[20px] font-extrabold text-[#0f172a]">{activeProjectName}</h2>
              <p className="mt-1 text-[13px] text-[#475569]">
                {brief?.objective ||
                  intakeSession?.lastInterpretation?.summary ||
                  "Automatically organized from your confirmed and suggested project requirements."}
              </p>
            </div>
            <Link
              href="/client/interview"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-[10px] border border-white/90 bg-white/85 px-4 py-2 text-[12.5px] font-semibold text-[#334155] shadow-xs hover:bg-white"
            >
              <span>Refine in AI Discovery</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </GlassCard>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <GlassCard className="p-5">
            <h3 className="flex items-center gap-2 text-[14.5px] font-bold text-[#0f172a]">
              <Layers className="h-4.5 w-4.5 text-[#2563EB]" />
              <span>Core Capabilities ({functional.length})</span>
            </h3>
            {functional.length === 0 ? (
              <p className="mt-3 text-[12.5px] text-[#64748b]">No functional capabilities mapped yet.</p>
            ) : (
              <ul className="mt-3 space-y-2">
                {functional.map((req) => (
                  <li key={req.id} className="rounded-[10px] border border-white/90 bg-white/80 p-3 text-[12.5px]">
                    <div className="flex items-start gap-2">
                      {req.classification === "CONFIRMED" ? (
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                      ) : (
                        <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#7047EB]" />
                      )}
                      <span className="font-medium text-[#0f172a]">{req.description}</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </GlassCard>

          <GlassCard className="p-5">
            <h3 className="flex items-center gap-2 text-[14.5px] font-bold text-[#0f172a]">
              <Link2 className="h-4.5 w-4.5 text-[#7047EB]" />
              <span>
                Quality & Standards ({nonFunctional.length + (brief?.nonFunctionalRequirements?.length ?? 0)})
              </span>
            </h3>
            {nonFunctional.length === 0 && (brief?.nonFunctionalRequirements?.length ?? 0) === 0 ? (
              <p className="mt-3 text-[12.5px] text-[#64748b]">No non-functional standards mapped yet.</p>
            ) : (
              <ul className="mt-3 space-y-2">
                {nonFunctional.map((req) => (
                  <li
                    key={req.id}
                    className="rounded-[10px] border border-white/90 bg-white/80 p-3 text-[12.5px] text-[#0f172a]"
                  >
                    {req.description}
                  </li>
                ))}
                {(brief?.nonFunctionalRequirements ?? []).map((item) => (
                  <li
                    key={item}
                    className="rounded-[10px] border border-white/90 bg-white/80 p-3 text-[12.5px] text-[#0f172a]"
                  >
                    {item}
                  </li>
                ))}
              </ul>
            )}
          </GlassCard>

          <GlassCard className="p-5">
            <h3 className="flex items-center gap-2 text-[14.5px] font-bold text-[#0f172a]">
              <CheckCircle2 className="h-4.5 w-4.5 text-emerald-600" />
              <span>Deliverables ({deliverables.length + (brief?.deliverables?.length ?? 0)})</span>
            </h3>
            {deliverables.length === 0 && (brief?.deliverables?.length ?? 0) === 0 ? (
              <p className="mt-3 text-[12.5px] text-[#64748b]">
                Deliverables will appear as your project brief is generated.
              </p>
            ) : (
              <ul className="mt-3 space-y-2">
                {deliverables.map((req) => (
                  <li
                    key={req.id}
                    className="rounded-[10px] border border-emerald-100 bg-white/80 p-3 text-[12.5px] text-[#0f172a]"
                  >
                    {req.description}
                  </li>
                ))}
                {(brief?.deliverables ?? []).map((item) => (
                  <li
                    key={item}
                    className="rounded-[10px] border border-emerald-100 bg-white/80 p-3 text-[12.5px] text-[#0f172a]"
                  >
                    {item}
                  </li>
                ))}
              </ul>
            )}
          </GlassCard>
        </div>
      </div>
    </ClientShell>
  );
}
