"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowDown,
  ArrowRight,
  CheckCircle2,
  Download,
  GitBranch,
  Layers,
  LayoutGrid,
  Link2,
  Maximize2,
  Minimize2,
  Minus,
  Monitor,
  Plus,
  RotateCcw,
  Sparkles,
  X,
} from "lucide-react";
import { ClientShell } from "@/components/client/ClientShell";
import { GlassCard, GradientButton } from "@/components/dashboard/glass-primitives";
import { useClientPortalData } from "@/hooks/use-client-portal";
import type { ClientRequirement } from "@/lib/api/client-portal";
import { cn } from "@/lib/utils/cn";

type BlueprintTab = "journey" | "architecture" | "modules" | "screens";

interface BlueprintNode {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  tone: "purple" | "blue" | "emerald" | "amber";
  requirement?: ClientRequirement;
  dependencies: string[];
}

export default function ClientBlueprintPage() {
  const prefersReducedMotion = useReducedMotion();
  const { loading, projects, selectedProjectId, setSelectedProjectId, clientView, actions, intakeSession } =
    useClientPortalData();

  const [tab, setTab] = useState<BlueprintTab>("journey");
  const [zoom, setZoom] = useState(100);
  const [fullscreen, setFullscreen] = useState(false);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);

  const activeProjectName = clientView?.project?.name ?? intakeSession?.projectName ?? "Your Project";
  const activeStatus = clientView?.session?.status ?? intakeSession?.session?.status ?? null;
  const requirements = useMemo(
    () => clientView?.requirements ?? intakeSession?.requirements ?? [],
    [clientView?.requirements, intakeSession?.requirements],
  );
  const brief = clientView?.brief ?? null;
  const persistedDependencies = clientView?.dependencies ?? [];

  const functional = requirements.filter((r) => r.category === "FUNCTIONAL");
  const nonFunctional = requirements.filter((r) => r.category === "NON_FUNCTIONAL");
  const deliverables = requirements.filter((r) => r.category === "DELIVERABLE");
  const totalDependencies = persistedDependencies.length;

  const nodes: BlueprintNode[] = useMemo(() => {
    if (tab === "architecture") {
      const approvedPlan = clientView?.approvedTechnicalPlan;
      const archNodes: BlueprintNode[] = [];
      if (approvedPlan) {
        const layers = [
          ["Architecture Pattern", "architecture"],
          ["Frontend Layer", "frontend"],
          ["Backend API", "backend"],
          ["Database & Storage", "database"],
        ] as const;
        for (const [label, key] of layers) {
          const entry = approvedPlan.recommendations?.[key] as
            | { recommendation?: string; reasoning?: string }
            | undefined;
          if (!entry?.recommendation) continue;
          archNodes.push({
            id: `arch-${key}`,
            title: `${label}: ${entry.recommendation}`,
            subtitle: "Developer Approved",
            badge: "APPROVED",
            tone: "emerald",
            dependencies: entry.reasoning ? [entry.reasoning] : [],
          });
        }
      }
      const sysReqs = [...nonFunctional, ...deliverables].slice(0, 6).map((req) => ({
        id: req.id,
        title: req.description,
        subtitle: `${req.category.replace(/_/g, " ")} · ${req.classification}`,
        badge: req.classification,
        tone: (req.classification === "CONFIRMED" ? "blue" : "amber") as BlueprintNode["tone"],
        requirement: req,
        dependencies: persistedDependencies
          .filter((d) => d.fromRequirementId === req.id || d.toRequirementId === req.id)
          .map((d) => `${d.status}: ${d.description}`),
      }));
      return [...archNodes, ...sysReqs];
    }

    if (tab === "modules") {
      const planModules = (
        clientView?.approvedTechnicalPlan?.recommendations?.modules as
          | Array<{ name?: string; description?: string; recommendation?: string }>
          | undefined
      )?.filter((m) => m.name);
      if (planModules && planModules.length > 0) {
        return planModules.map((mod, index) => ({
          id: `approved-mod-${index}`,
          title: mod.name!,
          subtitle: mod.description ?? "Developer-approved module",
          badge: "DEVELOPER APPROVED",
          tone: "emerald" as const,
          dependencies: mod.recommendation ? [mod.recommendation] : [],
        }));
      }
      const groups: Array<{ key: string; label: string; items: typeof requirements; tone: BlueprintNode["tone"] }> = [
        { key: "FUNCTIONAL", label: "Core Functional Capabilities", items: functional, tone: "blue" },
        { key: "NON_FUNCTIONAL", label: "Quality, Security & Performance", items: nonFunctional, tone: "emerald" },
        { key: "DELIVERABLE", label: "Project Deliverables", items: deliverables, tone: "purple" },
      ];
      return groups
        .filter((g) => g.items.length > 0)
        .map((g) => ({
          id: `module-${g.key.toLowerCase()}`,
          title: `${g.label} (${g.items.length})`,
          subtitle: g.items
            .slice(0, 2)
            .map((r) => r.description)
            .join(" · "),
          badge: g.items.every((r) => r.approvalStatus === "APPROVED")
            ? "APPROVED"
            : g.items.every((r) => r.classification === "CONFIRMED")
              ? "CONFIRMED"
              : "NEEDS REVIEW",
          tone: g.tone,
          ...(g.items[0] ? { requirement: g.items[0] } : {}),
          dependencies: g.items.map((r) => `${r.classification}: ${r.description}`),
        }));
    }

    if (tab === "screens") {
      const screenBuckets = [
        { id: "screen-landing", label: "Discovery & Catalog Screen", match: /browse|search|home|catalog|plan|landing/i },
        { id: "screen-config", label: "Customization & Booking Screen", match: /custom|book|slot|select|pick|size|material|fabric/i },
        { id: "screen-checkout", label: "Checkout & Payment Screen", match: /pay|upi|card|discount|order|price|checkout/i },
        { id: "screen-tracking", label: "Status, Tracking & Receipts Screen", match: /track|deliver|sms|receipt|pdf|cancel|resched/i },
        { id: "screen-admin", label: "Admin & Operations Console", match: /admin|reception|manager|approv|export|csv|schedule/i },
      ];
      const mapped = screenBuckets
        .map((bucket) => {
          const matched = requirements.filter((r) => bucket.match.test(r.description));
          if (matched.length === 0) return null;
          return {
            id: bucket.id,
            title: `${bucket.label} (${matched.length})`,
            subtitle: matched[0]!.description,
            badge: matched.every((r) => r.classification === "CONFIRMED") ? "CONFIRMED" : "IN PROGRESS",
            tone: "purple" as const,
            ...(matched[0] ? { requirement: matched[0] } : {}),
            dependencies: matched.map((r) => r.description),
          };
        })
        .filter((node): node is NonNullable<typeof node> => node !== null);
      if (mapped.length > 0) return mapped;
    }

    // Default: "journey" — customer workflow first, then staff, then owner/admin
    const journeyOrder = (text: string) => {
      const isStaffOrOwner = /\b(staff|admin|owner|manager|receptionist|export|approve damage)\b/i.test(text);
      if (isStaffOrOwner) {
        if (/\b(owner|admin)\b/i.test(text)) return 8;
        return 7;
      }
      if (/browse|search|available|home|catalog|view/i.test(text)) return 1;
      if (/custom|select|pick|choose|slot|book|upload/i.test(text)) return 2;
      if (/discount|price|pay|deposit|order|checkout/i.test(text)) return 3;
      if (/cancel|resched|modify|track|deliver|sms|receipt|pdf/i.test(text)) return 4;
      return 5;
    };
    const source = [...(functional.length > 0 ? functional : requirements)].sort(
      (a, b) => journeyOrder(a.description) - journeyOrder(b.description),
    );
    return source.map((req) => {
      const rolePrefix = /\b(owner|admin)\b/i.test(req.description)
        ? "Owner"
        : /\b(staff|receptionist|manager)\b/i.test(req.description)
          ? "Staff"
          : "Customer";
      return {
        id: req.id,
        title: req.description,
        subtitle: `${rolePrefix} Flow · ${req.classification} · ${req.approvalStatus}`,
        badge: req.classification,
        tone:
          req.classification === "CONFIRMED"
            ? "emerald"
            : req.classification === "SUGGESTED"
              ? "purple"
              : req.classification === "UNCLEAR"
                ? "amber"
                : "blue",
        requirement: req,
        dependencies: persistedDependencies
          .filter((d) => d.fromRequirementId === req.id || d.toRequirementId === req.id)
          .map((d) => `${d.status}: ${d.description}`),
      };
    });
  }, [tab, functional, nonFunctional, deliverables, requirements, clientView?.approvedTechnicalPlan, persistedDependencies]);

  const selectedNode = nodes.find((n) => n.id === selectedNodeId) ?? nodes[0] ?? null;

  function handleExportBlueprint() {
    const blob = new Blob(
      [
        JSON.stringify(
          {
            project: activeProjectName,
            objective: brief?.objective ?? intakeSession?.lastInterpretation?.summary ?? null,
            nodes: nodes.map((n) => ({
              id: n.id,
              title: n.title,
              category: n.requirement?.category,
              classification: n.requirement?.classification,
              dependencies: n.dependencies,
            })),
          },
          null,
          2,
        ),
      ],
      { type: "application/json" },
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${activeProjectName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-blueprint.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const tabs: Array<{ key: BlueprintTab; label: string; icon: typeof GitBranch }> = [
    { key: "journey", label: "User Journey", icon: GitBranch },
    { key: "architecture", label: "System Architecture", icon: Layers },
    { key: "modules", label: "Modules", icon: LayoutGrid },
    { key: "screens", label: "Screen Flow", icon: Monitor },
  ];

  return (
    <ClientShell
      title="Visual Blueprint"
      subtitle="Visualize how your project comes together."
      projectName={activeProjectName}
      interviewStatus={activeStatus}
      actionCount={actions.length}
      projects={projects}
      selectedProjectId={selectedProjectId}
      onSelectProject={setSelectedProjectId}
      headerRight={
        requirements.length > 0 ? (
          <button
            type="button"
            onClick={handleExportBlueprint}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-[10px] border border-white/90 bg-white/85 px-3 py-1.5 text-[12.5px] font-semibold text-[#334155] shadow-xs transition hover:bg-white"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Export</span>
          </button>
        ) : null
      }
    >
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Blueprint Summary Banner */}
        <motion.section
          initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
          className="flex flex-col justify-between gap-5 rounded-[22px] border border-white/95 bg-[linear-gradient(135deg,rgba(245,243,255,0.94)_0%,rgba(238,242,255,0.88)_55%,rgba(221,214,254,0.72)_100%)] p-6 shadow-[0_20px_50px_-20px_rgba(91,33,182,0.22),inset_0_1px_0_rgba(255,255,255,0.95)] lg:flex-row lg:items-center"
        >
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[linear-gradient(135deg,#2563EB_0%,#7C3AED_100%)] text-white shadow-[0_10px_24px_-8px_rgba(124,58,237,0.5)]">
              <Layers className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-[19px] font-extrabold text-[#0f172a]">Project Blueprint</h2>
              <p className="mt-1 max-w-xl text-[13.5px] leading-relaxed text-[#475569]">
                {brief?.objective ||
                  intakeSession?.lastInterpretation?.summary ||
                  "Live visual structure generated strictly from your discovered requirements, dependencies, and deliverables."}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-2xl border border-white/90 bg-white/80 px-4 py-2.5 text-center">
              <p className="text-[18px] font-extrabold text-[#0f172a]">{requirements.length}</p>
              <p className="text-[11px] font-semibold text-[#64748b]">Requirements</p>
            </div>
            <div className="rounded-2xl border border-white/90 bg-white/80 px-4 py-2.5 text-center">
              <p className="text-[18px] font-extrabold text-[#2563EB]">{totalDependencies}</p>
              <p className="text-[11px] font-semibold text-[#64748b]">Dependencies</p>
            </div>
            <div className="rounded-2xl border border-white/90 bg-white/80 px-4 py-2.5 text-center">
              <p className="text-[18px] font-extrabold text-[#7C3AED]">
                {deliverables.length + (brief?.deliverables?.length ?? 0)}
              </p>
              <p className="text-[11px] font-semibold text-[#64748b]">Deliverables</p>
            </div>
          </div>
        </motion.section>

        {/* Visualization Type Tabs */}
        <div className="flex flex-wrap gap-2">
          {tabs.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className={cn(
                  "inline-flex cursor-pointer items-center gap-2 rounded-full border px-4 py-2 text-[12.5px] font-semibold transition",
                  tab === item.key
                    ? "border-transparent bg-[linear-gradient(135deg,#2563EB_0%,#7C3AED_100%)] text-white shadow-[0_8px_18px_-6px_rgba(124,58,237,0.45)]"
                    : "border-white/95 bg-white/80 text-[#475569] hover:bg-white hover:text-[#0f172a]",
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Main Interactive Canvas + Node Inspector */}
        {loading ? (
          <GlassCard className="h-80 animate-pulse p-6">
            <div className="h-5 w-40 rounded bg-slate-200/75" />
            <div className="mt-4 h-48 w-full rounded-xl bg-slate-200/60" />
          </GlassCard>
        ) : nodes.length === 0 ? (
          <GlassCard strong className="p-8 text-center">
            <Layers className="mx-auto h-9 w-9 text-[#7C3AED]" />
            <h3 className="mt-3 text-[18px] font-bold text-[#0f172a]">No Blueprint Nodes Yet</h3>
            <p className="mx-auto mt-1.5 max-w-md text-[13.5px] text-[#475569]">
              Your Visual Blueprint builds automatically as CLARIVO discovers requirements and dependencies during AI
              Discovery.
            </p>
            <Link href="/client/interview" className="mt-5 inline-block">
              <GradientButton>
                <Sparkles className="h-4 w-4" />
                <span>Continue AI Discovery</span>
                <ArrowRight className="h-4 w-4" />
              </GradientButton>
            </Link>
          </GlassCard>
        ) : (
          <div
            className={cn(
              "grid gap-5",
              fullscreen
                ? "fixed inset-4 z-50 grid-cols-1 lg:grid-cols-[1fr_340px]"
                : "grid-cols-1 lg:grid-cols-[1fr_320px]",
            )}
          >
            {/* Interactive Diagram Canvas */}
            <GlassCard strong className="relative flex min-h-[460px] flex-col overflow-hidden p-5">
              <div className="flex items-center justify-between gap-2 pb-3">
                <div className="flex items-center gap-2">
                  <GitBranch className="h-4 w-4 text-[#7C3AED]" />
                  <span className="text-[14px] font-bold text-[#0f172a]">{tabs.find((t) => t.key === tab)?.label}</span>
                </div>
                <span className="rounded-full border border-[#ddd6fe] bg-[#f5f3ff] px-3 py-0.5 text-[11px] font-semibold text-[#5b21b6]">
                  {nodes.length} Nodes
                </span>
              </div>

              {/* Dotted Canvas */}
              <div
                className="relative flex-1 overflow-auto rounded-[16px] border border-slate-200/75 bg-white/85 p-6"
                style={{
                  backgroundImage: "radial-gradient(rgba(124,58,237,0.16) 1px, transparent 1px)",
                  backgroundSize: "18px 18px",
                }}
              >
                {/* Zoom Controls */}
                <div className="sticky top-0 z-10 float-right flex items-center gap-1 rounded-xl border border-slate-200/80 bg-white/95 p-1 shadow-xs">
                  <button
                    type="button"
                    aria-label="Zoom out"
                    onClick={() => setZoom((z) => Math.max(70, z - 10))}
                    className="cursor-pointer rounded-lg p-1.5 text-[#475569] hover:bg-slate-100"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="px-2 font-mono text-[11px] font-semibold text-[#0f172a]">{zoom}%</span>
                  <button
                    type="button"
                    aria-label="Zoom in"
                    onClick={() => setZoom((z) => Math.min(130, z + 10))}
                    className="cursor-pointer rounded-lg p-1.5 text-[#475569] hover:bg-slate-100"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Reset zoom"
                    onClick={() => setZoom(100)}
                    className="cursor-pointer rounded-lg p-1.5 text-[#475569] hover:bg-slate-100"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label={fullscreen ? "Exit fullscreen" : "Fullscreen"}
                    onClick={() => setFullscreen((f) => !f)}
                    className="cursor-pointer rounded-lg p-1.5 text-[#475569] hover:bg-slate-100"
                  >
                    {fullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                  </button>
                </div>

                {/* Flow Nodes */}
                <div
                  className="mx-auto flex max-w-md flex-col items-center gap-2 py-4 transition-transform origin-top"
                  style={{ transform: `scale(${zoom / 100})` }}
                >
                  <div className="rounded-full border border-[#ddd6fe] bg-[linear-gradient(135deg,#EEF2FF_0%,#F3E8FF_100%)] px-5 py-2 text-[13px] font-bold text-[#5b21b6] shadow-xs">
                    {activeProjectName}
                  </div>

                  {nodes.map((node, idx) => {
                    const isSelected = selectedNode?.id === node.id;
                    return (
                      <div key={node.id} className="flex w-full flex-col items-center">
                        <ArrowDown className="my-1 h-4 w-4 text-[#7C3AED]/60" />
                        <button
                          type="button"
                          onClick={() => setSelectedNodeId(node.id)}
                          className={cn(
                            "w-full cursor-pointer rounded-2xl border px-4 py-3 text-left transition",
                            isSelected
                              ? "border-[#7C3AED] bg-[#f5f3ff] shadow-[0_10px_24px_-12px_rgba(124,58,237,0.4)]"
                              : node.tone === "emerald"
                                ? "border-emerald-200 bg-emerald-50/70 hover:border-emerald-300"
                                : "border-slate-200/90 bg-white hover:border-[#7C3AED]/45",
                          )}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-bold text-[#64748b]">
                              {idx + 1}. {node.subtitle}
                            </span>
                            {node.tone === "emerald" ? (
                              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#16A34A]" />
                            ) : (
                              <Sparkles className="h-4 w-4 shrink-0 text-[#7C3AED]" />
                            )}
                          </div>
                          <p className="mt-1 text-[13.5px] font-semibold text-[#0f172a]">{node.title}</p>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </GlassCard>

            {/* Selected Node Details Panel */}
            <GlassCard strong className="flex flex-col justify-between p-5">
              {selectedNode ? (
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#f3efff] text-[#7C3AED]">
                        <Layers className="h-4.5 w-4.5" />
                      </div>
                      <div>
                        <span className="text-[11px] font-bold tracking-wide text-[#5b21b6] uppercase">
                          Node Details
                        </span>
                        <h3 className="text-[15px] font-bold text-[#0f172a]">{selectedNode.badge}</h3>
                      </div>
                    </div>
                    {fullscreen ? (
                      <button
                        type="button"
                        aria-label="Close fullscreen"
                        onClick={() => setFullscreen(false)}
                        className="cursor-pointer rounded-lg p-1 text-[#64748b] hover:bg-white"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    ) : null}
                  </div>

                  <p className="text-[13.5px] leading-relaxed text-[#334155]">{selectedNode.title}</p>

                  <div className="space-y-2.5 border-t border-white/80 pt-3 text-[12.5px]">
                    <div className="flex items-center justify-between">
                      <span className="text-[#64748b]">Category</span>
                      <span className="rounded-full bg-[#f5f3ff] px-2.5 py-0.5 font-semibold text-[#5b21b6]">
                        {selectedNode.requirement?.category.replace(/_/g, " ") ?? "Scope"}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[#64748b]">Approval</span>
                      <span className="font-semibold text-[#0f172a]">
                        {selectedNode.requirement?.approvalStatus ?? "PENDING"}
                      </span>
                    </div>
                  </div>

                  <div className="border-t border-white/80 pt-3">
                    <p className="flex items-center gap-1.5 text-[11.5px] font-bold text-[#64748b] uppercase">
                      <Link2 className="h-3.5 w-3.5" />
                      <span>Dependencies ({selectedNode.dependencies.length})</span>
                    </p>
                    {selectedNode.dependencies.length === 0 ? (
                      <p className="mt-1.5 text-[12px] text-[#64748b]">No dependencies recorded for this node.</p>
                    ) : (
                      <ul className="mt-2 space-y-1.5">
                        {selectedNode.dependencies.map((dep) => (
                          <li key={dep} className="rounded-lg bg-white/85 px-2.5 py-1.5 text-[12px] text-[#334155]">
                            {dep}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              ) : null}

              <Link href="/client/requirements" className="mt-5 block">
                <GradientButton size="sm" className="w-full">
                  <span>Inspect in Requirements</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </GradientButton>
              </Link>
            </GlassCard>
          </div>
        )}

        {clientView?.approvedTechnicalPlan ? (
          <GlassCard className="p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[15px] font-bold text-[#0f172a]">Developer-Approved Technical Plan</h2>
                <p className="text-[12.5px] text-[#64748b]">
                  Confirmed architecture and stack reviewed by your developer.
                </p>
              </div>
              <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-0.5 text-[11px] font-bold text-emerald-700">
                Developer Approved
              </span>
            </div>
            <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-4">
              {(
                [
                  ["Architecture", "architecture"],
                  ["Frontend", "frontend"],
                  ["Backend", "backend"],
                  ["Database", "database"],
                ] as const
              ).map(([label, key]) => {
                const entry = clientView.approvedTechnicalPlan?.recommendations?.[key] as
                  | { recommendation?: string; reasoning?: string }
                  | undefined;
                if (!entry?.recommendation) return null;
                return (
                  <div key={key} className="rounded-xl border border-white/90 bg-white/80 p-3.5">
                    <p className="text-[11px] font-bold text-[#64748b] uppercase">{label}</p>
                    <p className="mt-1 text-[13.5px] font-bold text-[#0f172a]">{entry.recommendation}</p>
                    {entry.reasoning ? (
                      <p className="mt-1 text-[12px] leading-relaxed text-[#475569]">{entry.reasoning}</p>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </GlassCard>
        ) : null}
      </div>
    </ClientShell>
  );
}
