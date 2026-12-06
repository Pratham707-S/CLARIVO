"use client";

import { useState } from "react";
import { AlertTriangle, CheckCircle2, HelpCircle, Link2, Quote, Sparkles } from "lucide-react";
import { ClientShell } from "@/components/client/ClientShell";
import { GlassCard } from "@/components/dashboard/glass-primitives";
import { useClientPortalData } from "@/hooks/use-client-portal";
import type { RequirementClassification } from "@/lib/api/client-portal";
import { cn } from "@/lib/utils/cn";

type FilterType = "ALL" | RequirementClassification;

export default function ClientRequirementsPage() {
  const { projects, selectedProjectId, setSelectedProjectId, clientView, actions, intakeSession } =
    useClientPortalData();

  const [filter, setFilter] = useState<FilterType>("ALL");

  const activeProjectName = clientView?.project?.name ?? intakeSession?.projectName ?? "Your Project";
  const activeStatus = clientView?.session?.status ?? intakeSession?.session?.status ?? null;
  const requirements = clientView?.requirements ?? intakeSession?.requirements ?? [];

  const filtered = filter === "ALL" ? requirements : requirements.filter((r) => r.classification === filter);

  const tabs: { key: FilterType; label: string; count: number }[] = [
    { key: "ALL", label: "All", count: requirements.length },
    {
      key: "CONFIRMED",
      label: "Confirmed",
      count: requirements.filter((r) => r.classification === "CONFIRMED").length,
    },
    {
      key: "SUGGESTED",
      label: "AI Suggestions",
      count: requirements.filter((r) => r.classification === "SUGGESTED").length,
    },
    {
      key: "UNCLEAR",
      label: "Needs Clarification",
      count: requirements.filter((r) => r.classification === "UNCLEAR").length,
    },
    { key: "MISSING", label: "Missing Info", count: requirements.filter((r) => r.classification === "MISSING").length },
  ];

  return (
    <ClientShell
      title="My Requirements"
      subtitle="Evidence-backed requirements discovered from your conversation"
      projectName={activeProjectName}
      interviewStatus={activeStatus}
      actionCount={actions.length}
      projects={projects}
      selectedProjectId={selectedProjectId}
      onSelectProject={setSelectedProjectId}
    >
      <div className="mx-auto max-w-5xl space-y-5">
        <div className="flex flex-wrap gap-2">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setFilter(t.key)}
              className={cn(
                "cursor-pointer rounded-full border px-3.5 py-1.5 text-[12.5px] font-semibold transition",
                filter === t.key
                  ? "border-transparent bg-gradient-to-r from-[#2563EB] to-[#7047EB] text-white shadow-xs"
                  : "border-white/90 bg-white/75 text-[#475569] hover:bg-white",
              )}
            >
              {t.label} ({t.count})
            </button>
          ))}
        </div>

        {filtered.length === 0 ? (
          <GlassCard className="p-8 text-center text-[13.5px] text-[#64748b]">
            No requirements match this filter yet. Continue your AI Discovery conversation to populate requirements.
          </GlassCard>
        ) : (
          <div className="space-y-3">
            {filtered.map((req) => (
              <GlassCard key={req.id} className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5">
                    {req.classification === "CONFIRMED" ? (
                      <CheckCircle2 className="mt-0.5 h-4.5 w-4.5 shrink-0 text-emerald-600" />
                    ) : req.classification === "SUGGESTED" ? (
                      <Sparkles className="mt-0.5 h-4.5 w-4.5 shrink-0 text-[#7047EB]" />
                    ) : req.classification === "UNCLEAR" ? (
                      <HelpCircle className="mt-0.5 h-4.5 w-4.5 shrink-0 text-amber-600" />
                    ) : (
                      <AlertTriangle className="mt-0.5 h-4.5 w-4.5 shrink-0 text-rose-600" />
                    )}
                    <div>
                      <p className="text-[14.5px] font-semibold text-[#0f172a]">{req.description}</p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px]">
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 font-semibold text-slate-700">
                          {req.category}
                        </span>
                        <span className="rounded-full bg-[#f5f3ff] px-2 py-0.5 font-semibold text-[#5b3fd6]">
                          {req.classification}
                        </span>
                        <span className="text-[#64748b]">Approval: {req.approvalStatus}</span>
                      </div>
                    </div>
                  </div>
                </div>

                {req.evidence && req.evidence[0] ? (
                  <div className="mt-3 rounded-[10px] border border-slate-200/70 bg-white/75 p-3">
                    <p className="flex items-center gap-1.5 text-[11px] font-bold text-[#64748b] uppercase">
                      <Quote className="h-3 w-3" />
                      <span>Source Evidence</span>
                    </p>
                    <p className="mt-1 text-[12.5px] italic text-[#334155]">
                      &ldquo;{req.evidence[0].quotation}&rdquo;
                    </p>
                  </div>
                ) : null}

                {req.dependencyCandidates && req.dependencyCandidates.length > 0 ? (
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {req.dependencyCandidates.map((dep, idx) => (
                      <span
                        key={`${dep.description}-${idx}`}
                        className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-1 text-[11.5px] font-medium text-blue-800"
                      >
                        <Link2 className="h-3 w-3" />
                        <span>Dependency: {dep.description}</span>
                      </span>
                    ))}
                  </div>
                ) : null}
              </GlassCard>
            ))}
          </div>
        )}
      </div>
    </ClientShell>
  );
}
