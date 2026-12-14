"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertOctagon, ArrowRight, ChevronDown, History, Loader2, RefreshCw } from "lucide-react";
import type { ProjectConflictItem, ProjectSourceMessage } from "@/lib/api/endpoints";
import type { RequirementChangeItem } from "@/components/dashboard/RequirementsAndActivityRow";
import { GlassCard } from "@/components/dashboard/glass-primitives";

export interface ExpandableGovernanceSectionsProps {
  projectId: string;
  conflicts: ProjectConflictItem[];
  messages: ProjectSourceMessage[];
  requirementChanges: RequirementChangeItem[];
  onDetectConflicts: () => Promise<void>;
  onAskClientConflict: () => Promise<void>;
}

export function ExpandableGovernanceSections({
  projectId,
  conflicts,
  messages,
  requirementChanges,
  onDetectConflicts,
  onAskClientConflict,
}: ExpandableGovernanceSectionsProps) {
  const [conflictsOpen, setConflictsOpen] = useState(false);
  const [changesOpen, setChangesOpen] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);

  async function handleScanConflicts() {
    setScanning(true);
    setScanError(null);
    try {
      await onDetectConflicts();
      setConflictsOpen(true);
    } catch (err) {
      setScanError(err instanceof Error ? err.message : "Could not check conflicts right now.");
    } finally {
      setScanning(false);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {/* Compact Expandable Contradictions Section */}
      <GlassCard className="p-4">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setConflictsOpen((prev) => !prev)}
            aria-expanded={conflictsOpen}
            className="flex flex-1 cursor-pointer items-center gap-2.5 text-left"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/90 bg-rose-50/90 text-rose-600">
              <AlertOctagon className="h-4 w-4" />
            </span>
            <div>
              <h3 className="text-[13.5px] font-bold text-[#10152E]">Contradictions ({conflicts.length})</h3>
              <p className="text-[11px] text-[#526080]">Conflicting client statements requiring scope clarity</p>
            </div>
            <ChevronDown
              className={`ml-auto h-4 w-4 text-[#526080] transition-transform ${conflictsOpen ? "rotate-180" : ""}`}
            />
          </button>

          <button
            type="button"
            onClick={handleScanConflicts}
            disabled={scanning}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-white/90 bg-white/80 px-2.5 py-1.5 text-[11px] font-semibold text-[#10152E] hover:bg-white hover:text-[#2563EB] disabled:opacity-60"
          >
            {scanning ? <Loader2 className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />}
            <span>Check</span>
          </button>
        </div>

        {scanError ? <p className="mt-2 text-[11.5px] text-rose-600">{scanError}</p> : null}

        {conflictsOpen ? (
          <div className="mt-3 space-y-2.5 border-t border-white/75 pt-3">
            {conflicts.length === 0 ? (
              <p className="text-[12px] text-[#526080]">No contradictions detected across current project messages.</p>
            ) : (
              conflicts.map((conflict) => {
                const firstMsg = messages.find((m) => m.id === conflict.firstMessageId);
                const secondMsg = messages.find((m) => m.id === conflict.secondMessageId);
                return (
                  <div key={conflict.id} className="rounded-xl border border-rose-200/80 bg-white/75 p-3 text-[12px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#10152E]">{conflict.description}</span>
                      <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[10.5px] font-semibold text-amber-800">
                        {conflict.status}
                      </span>
                    </div>
                    {firstMsg ? (
                      <p className="mt-1.5 text-[11.5px] text-[#526080]">
                        <strong className="text-[#10152E]">
                          Earlier ({new Date(firstMsg.createdAt).toLocaleDateString()}):
                        </strong>{" "}
                        &ldquo;{firstMsg.content.slice(0, 140)}&rdquo;
                      </p>
                    ) : null}
                    {secondMsg ? (
                      <p className="mt-1 text-[11.5px] text-[#526080]">
                        <strong className="text-[#10152E]">
                          Later ({new Date(secondMsg.createdAt).toLocaleDateString()}):
                        </strong>{" "}
                        &ldquo;{secondMsg.content.slice(0, 140)}&rdquo;
                      </p>
                    ) : null}
                    <div className="mt-2 flex justify-end">
                      <button
                        type="button"
                        onClick={() => void onAskClientConflict()}
                        className="inline-flex cursor-pointer items-center gap-1 text-[11.5px] font-semibold text-[#2563EB] hover:underline"
                      >
                        <span>Clarify via Client Interview</span>
                        <ArrowRight className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        ) : null}
      </GlassCard>

      {/* Compact Expandable Recent Requirement Changes Section */}
      <GlassCard className="p-4">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setChangesOpen((prev) => !prev)}
            aria-expanded={changesOpen}
            className="flex flex-1 cursor-pointer items-center gap-2.5 text-left"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/90 bg-indigo-50/90 text-[#2563EB]">
              <History className="h-4 w-4" />
            </span>
            <div>
              <h3 className="text-[13.5px] font-bold text-[#10152E]">
                Recent Requirement Changes ({requirementChanges.length})
              </h3>
              <p className="text-[11px] text-[#526080]">Versioned requirement updates preserving history</p>
            </div>
            <ChevronDown
              className={`ml-auto h-4 w-4 text-[#526080] transition-transform ${changesOpen ? "rotate-180" : ""}`}
            />
          </button>

          <Link
            href={`/dashboard/version-history?projectId=${encodeURIComponent(projectId)}`}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-white/90 bg-white/80 px-2.5 py-1.5 text-[11px] font-semibold text-[#2563EB] hover:bg-white"
          >
            <span>View Version History</span>
            <ArrowRight className="h-3 w-3" />
          </Link>
        </div>

        {changesOpen ? (
          <div className="mt-3 space-y-2.5 border-t border-white/75 pt-3">
            {requirementChanges.length === 0 ? (
              <p className="text-[12px] text-[#526080]">No requirement revisions recorded yet for this project.</p>
            ) : (
              requirementChanges.map((change) => (
                <div key={change.id} className="rounded-xl border border-amber-200/80 bg-white/75 p-3 text-[12px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#10152E]">{change.projectName}</span>
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10.5px] font-semibold text-amber-800">
                      {change.approvalStatus}
                    </span>
                  </div>
                  {change.previousDescription ? (
                    <p className="mt-1 text-[11.5px] text-[#526080]">
                      <strong>Previous:</strong> {change.previousDescription}
                    </p>
                  ) : null}
                  <p className="mt-0.5 text-[11.5px] font-medium text-[#10152E]">
                    <strong>Current:</strong> {change.newDescription}
                  </p>
                  {change.evidenceQuote ? (
                    <p className="mt-0.5 text-[11px] italic text-[#526080]">
                      Evidence: &ldquo;{change.evidenceQuote}&rdquo;
                    </p>
                  ) : null}
                  <p className="mt-0.5 text-[10.5px] text-[#526080]">
                    Updated {new Date(change.updatedAt).toLocaleString()}
                  </p>
                </div>
              ))
            )}
          </div>
        ) : null}
      </GlassCard>
    </div>
  );
}
