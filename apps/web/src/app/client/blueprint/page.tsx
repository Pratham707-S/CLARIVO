"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import type { Edge, Node } from "@xyflow/react";
import {
  ArrowRight,
  Download,
  GitBranch,
  Layers,
  LayoutGrid,
  Maximize2,
  Minimize2,
  Monitor,
  Users,
  X,
} from "lucide-react";
import { ClientShell } from "@/components/client/ClientShell";
import { ClientStepGuide } from "@/components/client/ClientStepGuide";
import {
  ClientBlueprintCanvas,
  type ClientGraphNodeData,
} from "@/components/client/ClientBlueprintCanvas";
import { SystemDesignDiagram } from "@/components/blueprint/SystemDesignDiagram";
import { GlassCard } from "@/components/dashboard/glass-primitives";
import { useClientPortalData } from "@/hooks/use-client-portal";
import { computeClientOpenCounts } from "@/lib/client/clarification-counts";
import type { ClientRequirement } from "@/lib/api/client-portal";
import type { TechnicalPlanView } from "@/lib/api/endpoints";
import { cn } from "@/lib/utils/cn";

type BlueprintTab = "journey" | "architecture" | "modules" | "screens";

function isExcludedOrFuture(text: string): boolean {
  return /\b(exclude|excluded|out of scope|not needed now|future phase|phase 2|later phase)\b/i.test(text);
}

function detectRole(text: string): string {
  if (/\b(owner|admin|management)\b/i.test(text)) return "Owner / Admin";
  if (/\b(trainer|coach|instructor|doctor|dentist|stylist)\b/i.test(text)) return "Staff / Specialist";
  if (/\b(reception|receptionist|front desk|desk|staff)\b/i.test(text)) return "Reception / Ops";
  if (/\b(member|customer|client|patient|student|buyer|user)\b/i.test(text)) return "Customer / Member";
  return "Primary User";
}

function compactTitle(description: string): string {
  const clean = description.replace(/\s+/g, " ").trim();
  return clean.length > 64 ? `${clean.slice(0, 61)}...` : clean;
}

export default function ClientBlueprintPage() {
  const { loading, projects, selectedProjectId, setSelectedProjectId, clientView, actions, intakeSession } =
    useClientPortalData();

  const [tab, setTab] = useState<BlueprintTab>("journey");
  const [selectedRole, setSelectedRole] = useState<string>("ALL");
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
  const approvedPlan = clientView?.approvedTechnicalPlan ?? null;

  // Separate current-release requirements from excluded/future scope
  const activeRequirements = useMemo(
    () => requirements.filter((r) => !isExcludedOrFuture(r.description)),
    [requirements],
  );
  const excludedOrFuture = useMemo(
    () => requirements.filter((r) => isExcludedOrFuture(r.description)),
    [requirements],
  );

  // Dynamically derive roles present in the project's active requirements
  const availableRoles = useMemo(() => {
    const counts = new Map<string, number>();
    for (const req of activeRequirements) {
      const role = detectRole(req.description);
      counts.set(role, (counts.get(role) ?? 0) + 1);
    }
    return Array.from(counts.entries()).map(([role, count]) => ({ role, count }));
  }, [activeRequirements]);

  const { graphNodes, graphEdges, nodeDetailMap } = useMemo(() => {
    const details = new Map<string, { title: string; subtitle: string; req?: ClientRequirement; deps: string[] }>();

    if (tab === "journey") {
      const filtered = activeRequirements.filter(
        (r) => selectedRole === "ALL" || detectRole(r.description) === selectedRole,
      );
      // Group by role horizontally so unrelated roles are NEVER chained into one 17-node vertical column
      const roleGroups = new Map<string, ClientRequirement[]>();
      for (const req of filtered) {
        const r = detectRole(req.description);
        const list = roleGroups.get(r) ?? [];
        list.push(req);
        roleGroups.set(r, list);
      }

      const nodes: Node<ClientGraphNodeData>[] = [];
      const edges: Edge[] = [];
      const groupEntries = Array.from(roleGroups.entries());

      groupEntries.forEach(([roleName, items], colIdx) => {
        const capped = items.slice(0, 5);
        capped.forEach((req, rowIdx) => {
          const isValidatedDep = persistedDependencies.some(
            (d) => (d.fromRequirementId === req.id || d.toRequirementId === req.id) && d.status === "VALIDATED",
          );
          const tone: ClientGraphNodeData["tone"] =
            req.classification === "CONFIRMED"
              ? "emerald"
              : req.classification === "SUGGESTED"
                ? "purple"
                : "amber";

          nodes.push({
            id: req.id,
            type: "clientNode",
            position: { x: colIdx * 285, y: 20 + rowIdx * 128 },
            data: {
              title: compactTitle(req.description),
              roleLabel: roleName,
              badge: isValidatedDep ? "Validated" : req.classification === "CONFIRMED" ? "Proposed Flow" : req.classification,
              tone,
              isValidated: isValidatedDep,
            },
          });

          details.set(req.id, {
            title: req.description,
            subtitle: `${roleName} · ${req.classification} · ${req.approvalStatus}`,
            req,
            deps: persistedDependencies
              .filter((d) => d.fromRequirementId === req.id || d.toRequirementId === req.id)
              .map((d) => `${d.status}: ${d.description}`),
          });

          if (rowIdx > 0) {
            const prev = capped[rowIdx - 1]!;
            const validatedEdge = persistedDependencies.find(
              (d) =>
                ((d.fromRequirementId === prev.id && d.toRequirementId === req.id) ||
                  (d.fromRequirementId === req.id && d.toRequirementId === prev.id)) &&
                d.status === "VALIDATED",
            );
            edges.push({
              id: `e-${prev.id}-${req.id}`,
              source: prev.id,
              target: req.id,
              type: "smoothstep",
              style: {
                stroke: validatedEdge ? "#059669" : "#94A3B8",
                strokeDasharray: validatedEdge ? undefined : "5 4",
                strokeWidth: 1.6,
              },
            });
          }
        });
      });

      return { graphNodes: nodes, graphEdges: edges, nodeDetailMap: details };
    }

    if (tab === "modules") {
      const planModules = (
        approvedPlan?.recommendations?.modules as
          | Array<{ name?: string; description?: string; recommendation?: string }>
          | undefined
      )?.filter((m) => m.name);

      const moduleItems =
        planModules && planModules.length > 0
          ? planModules.map((m, idx) => ({
              id: `plan-mod-${idx}`,
              title: m.name!,
              roleLabel: approvedPlan ? "Approved Module" : "Proposed Module",
              subtitle: m.description ?? m.recommendation ?? "",
              badge: "Approved",
              tone: "emerald" as const,
              deps: m.recommendation ? [m.recommendation] : [],
            }))
          : [
              {
                id: "cat-functional",
                title: "Core Product Capabilities",
                roleLabel: "Requirement Group",
                subtitle: `${activeRequirements.filter((r) => r.category === "FUNCTIONAL").length} core features`,
                badge: "Proposed",
                tone: "blue" as const,
                deps: activeRequirements
                  .filter((r) => r.category === "FUNCTIONAL")
                  .slice(0, 6)
                  .map((r) => r.description),
              },
              {
                id: "cat-nonfunctional",
                title: "Quality, Security & Performance",
                roleLabel: "Requirement Group",
                subtitle: `${activeRequirements.filter((r) => r.category === "NON_FUNCTIONAL").length} constraints`,
                badge: "Proposed",
                tone: "emerald" as const,
                deps: activeRequirements
                  .filter((r) => r.category === "NON_FUNCTIONAL")
                  .slice(0, 6)
                  .map((r) => r.description),
              },
              {
                id: "cat-deliverables",
                title: "Expected Deliverables",
                roleLabel: "Requirement Group",
                subtitle: `${activeRequirements.filter((r) => r.category === "DELIVERABLE").length} deliverables`,
                badge: "Proposed",
                tone: "purple" as const,
                deps: activeRequirements
                  .filter((r) => r.category === "DELIVERABLE")
                  .slice(0, 6)
                  .map((r) => r.description),
              },
            ].filter((m) => m.deps.length > 0);

      const nodes: Node<ClientGraphNodeData>[] = moduleItems.map((mod, idx) => {
        details.set(mod.id, { title: mod.title, subtitle: mod.subtitle, deps: mod.deps });
        return {
          id: mod.id,
          type: "clientNode",
          position: { x: (idx % 3) * 285, y: 20 + Math.floor(idx / 3) * 140 },
          data: {
            title: mod.title,
            roleLabel: mod.roleLabel,
            badge: mod.badge,
            tone: mod.tone,
            isValidated: Boolean(planModules && planModules.length > 0),
          },
        };
      });

      return { graphNodes: nodes, graphEdges: [] as Edge[], nodeDetailMap: details };
    }

    if (tab === "screens") {
      const planModules = Array.isArray(approvedPlan?.recommendations.modules)
        ? (approvedPlan.recommendations.modules as Array<{ name: string; recommendation: string }>)
        : [];
      if (planModules.length > 0) {
        const nodes: Node<ClientGraphNodeData>[] = planModules.map((mod, idx) => {
          const keywords = mod.name
            .toLowerCase()
            .split(/[^a-z0-9]+/)
            .filter((word) => word.length >= 4);
          const linked = activeRequirements.filter((r) =>
            keywords.some((kw) => r.description.toLowerCase().includes(kw)),
          );
          const id = `scr-mod-${idx}`;
          details.set(id, {
            title: mod.name,
            subtitle: `Project Screen · ${mod.recommendation || "Approved module"}`,
            ...(linked[0] ? { req: linked[0] } : {}),
            deps: linked.length > 0 ? linked.slice(0, 6).map((r) => r.description) : [mod.recommendation],
          });
          return {
            id,
            type: "clientNode",
            position: { x: (idx % 2) * 300, y: 20 + Math.floor(idx / 2) * 140 },
            data: {
              title: mod.name,
              roleLabel: "Project Module",
              badge: "Approved",
              tone: "emerald",
              isValidated: true,
            },
          };
        });
        return { graphNodes: nodes, graphEdges: [] as Edge[], nodeDetailMap: details };
      }

      const groups = [
        {
          id: "scr-functional",
          role: "Core Experience",
          title: "Primary User Workflows",
          items: activeRequirements.filter((r) => r.category === "FUNCTIONAL"),
        },
        {
          id: "scr-rules",
          role: "Rules & Standards",
          title: "Policies, Access & Quality",
          items: activeRequirements.filter((r) => r.category === "NON_FUNCTIONAL"),
        },
        {
          id: "scr-deliverables",
          role: "Outputs & Handover",
          title: "Deliverables & Milestones",
          items: activeRequirements.filter((r) => r.category === "DELIVERABLE"),
        },
      ].filter((group) => group.items.length > 0);

      const nodes: Node<ClientGraphNodeData>[] = groups.map((scr, idx) => {
        details.set(scr.id, {
          title: scr.title,
          subtitle: `${scr.role} · Derived from ${scr.items.length} project requirements`,
          ...(scr.items[0] ? { req: scr.items[0] } : {}),
          deps: scr.items.slice(0, 6).map((r) => r.description),
        });
        return {
          id: scr.id,
          type: "clientNode",
          position: { x: (idx % 2) * 300, y: 20 + Math.floor(idx / 2) * 140 },
          data: {
            title: scr.title,
            roleLabel: scr.role,
            badge: "Proposed",
            tone: "purple",
          },
        };
      });
      return { graphNodes: nodes, graphEdges: [] as Edge[], nodeDetailMap: details };
    }

    return { graphNodes: [] as Node<ClientGraphNodeData>[], graphEdges: [] as Edge[], nodeDetailMap: details };
  }, [tab, activeRequirements, selectedRole, persistedDependencies, approvedPlan]);

  const inspectedDetail = selectedNodeId ? (nodeDetailMap.get(selectedNodeId) ?? null) : null;
  const qs = selectedProjectId ? `?projectId=${encodeURIComponent(selectedProjectId)}` : "";

  function handleExportBlueprint() {
    const blob = new Blob(
      [
        JSON.stringify(
          {
            project: activeProjectName,
            objective: brief?.objective ?? intakeSession?.lastInterpretation?.summary ?? null,
            nodes: graphNodes.map((n) => n.data),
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
      subtitle="Role-based journeys, modules, and architecture on a clear light canvas"
      projectName={activeProjectName}
      interviewStatus={activeStatus}
      actionCount={computeClientOpenCounts(clientView, actions, selectedProjectId).totalNextStepsCount}
      projects={projects}
      selectedProjectId={selectedProjectId}
      onSelectProject={setSelectedProjectId}
      headerRight={
        <button
          type="button"
          onClick={handleExportBlueprint}
          className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-[10px] border border-white/90 bg-white/85 px-3 text-[12px] font-semibold text-[#334155] shadow-2xs hover:bg-white"
        >
          <Download className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Export</span>
        </button>
      }
    >
      <div className={cn("space-y-4", fullscreen ? "fixed inset-0 z-50 overflow-y-auto bg-[#EEF2FF] p-5" : "")}>
        <ClientStepGuide
          pageTitle="Visual Blueprint"
          purpose="Turns your confirmed requirements into an easy-to-follow user journey, module map, and architecture preview."
          actionRequired="Switch tabs or filter by user role to verify the flow matches how your team and customers will use the product."
          reachesDeveloper="Your developer uses this same structure and approved technical plan to build your system."
          nextStep="If something in the journey looks incomplete, add details in AI Discovery or review the Project Brief."
          nextActor={actions.length > 0 ? "You (Client)" : "Your Developer"}
          primaryActionHref={`/client/brief${selectedProjectId ? `?projectId=${encodeURIComponent(selectedProjectId)}` : ""}`}
          primaryActionLabel="Open Project Brief"
        />
        {/* Tabs + Role Selector */}
        <GlassCard className="flex flex-wrap items-center justify-between gap-3 p-3">
          <div data-tour-target="client-blueprint-tabs" className="flex flex-wrap gap-1.5">
            {tabs.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    setTab(item.key);
                    setSelectedNodeId(null);
                  }}
                  className={cn(
                    "inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-[12.5px] font-semibold transition",
                    tab === item.key
                      ? "bg-[linear-gradient(135deg,#2563EB_0%,#7C3AED_100%)] text-white shadow-xs"
                      : "text-[#475569] hover:bg-white hover:text-[#0f172a]",
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {tab === "journey" && availableRoles.length > 1 ? (
              <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1 text-[12px] font-semibold text-[#0F172A]">
                <Users className="h-3.5 w-3.5 text-[#4F46E5]" />
                <select
                  aria-label="Filter journey by role"
                  value={selectedRole}
                  onChange={(e) => {
                    setSelectedRole(e.target.value);
                    setSelectedNodeId(null);
                  }}
                  className="bg-transparent outline-none"
                >
                  <option value="ALL">All Roles ({activeRequirements.length})</option>
                  {availableRoles.map((r) => (
                    <option key={r.role} value={r.role}>
                      {r.role} ({r.count})
                    </option>
                  ))}
                </select>
              </label>
            ) : null}

            <button
              type="button"
              onClick={() => setFullscreen((f) => !f)}
              aria-label={fullscreen ? "Exit fullscreen" : "Fullscreen blueprint"}
              className="rounded-xl border border-slate-200 bg-white p-2 text-[#475569] hover:text-[#0F172A]"
            >
              {fullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </button>
          </div>
        </GlassCard>

        {loading ? (
          <GlassCard className="h-[460px] animate-pulse p-6">
            <div />
          </GlassCard>
        ) : tab === "architecture" ? (
          approvedPlan ? (
            <GlassCard strong className="p-5">
              <SystemDesignDiagram
                technicalPlan={approvedPlan as unknown as TechnicalPlanView}
                readiness={null}
              />
            </GlassCard>
          ) : (
            <GlassCard strong className="p-8 text-center">
              <Layers className="mx-auto h-8 w-8 text-[#4F46E5]" />
              <h2 className="mt-3 text-[17px] font-bold text-[#0F172A]">
                Proposed System Architecture Pending Developer Plan
              </h2>
              <p className="mx-auto mt-1.5 max-w-lg text-[13px] text-[#64748B]">
                No developer-approved technical architecture has been published yet. Once your developer generates and
                approves the technical stack, the interactive system diagram will appear here.
              </p>
              <Link
                href={`/client/requirements${qs}`}
                className="mt-4 inline-flex items-center gap-1 rounded-xl bg-indigo-50 px-3.5 py-2 text-[12.5px] font-semibold text-[#4F46E5] hover:bg-indigo-100"
              >
                <span>Review Requirements</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </GlassCard>
          )
        ) : (
          <div
            className={cn(
              "grid items-start gap-4",
              inspectedDetail ? "xl:grid-cols-[minmax(0,1.6fr)_minmax(300px,0.75fr)]" : "",
            )}
          >
            <div className="h-[540px]">
              <ClientBlueprintCanvas
                nodes={graphNodes}
                edges={graphEdges}
                onSelectNode={(id) => setSelectedNodeId((prev) => (prev === id ? null : id))}
              />
            </div>

            {inspectedDetail ? (
              <GlassCard strong className="space-y-3 p-5">
                <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
                  <div>
                    <p className="text-[10.5px] font-bold tracking-wider text-[#4F46E5] uppercase">Node Details</p>
                    <h3 className="mt-0.5 text-[14.5px] font-bold text-[#0F172A]">{inspectedDetail.title}</h3>
                    <p className="mt-0.5 text-[11.5px] text-[#64748B]">{inspectedDetail.subtitle}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedNodeId(null)}
                    aria-label="Close blueprint inspector"
                    className="rounded-lg border border-slate-200 bg-white p-1 text-[#64748B] hover:text-[#0F172A]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                {inspectedDetail.req?.evidence?.[0]?.quotation ? (
                  <div className="rounded-xl border border-slate-100 bg-white/85 p-3">
                    <p className="text-[10.5px] font-bold text-[#64748B] uppercase">Client Evidence</p>
                    <p className="mt-1 text-[12px] italic text-[#334155]">
                      &ldquo;{inspectedDetail.req.evidence[0].quotation}&rdquo;
                    </p>
                  </div>
                ) : null}
                {inspectedDetail.deps.length > 0 ? (
                  <div>
                    <p className="text-[10.5px] font-bold text-[#64748B] uppercase">Included / Related Items</p>
                    <ul className="mt-1.5 space-y-1 text-[12px] text-[#334155]">
                      {inspectedDetail.deps.map((d, i) => (
                        <li key={i} className="rounded-lg bg-white/80 px-2.5 py-1.5">
                          {d}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </GlassCard>
            ) : null}
          </div>
        )}

        {excludedOrFuture.length > 0 ? (
          <GlassCard className="p-4">
            <p className="text-[12px] font-bold text-[#0F172A]">
              Excluded or Future Scope ({excludedOrFuture.length}) — kept separate from current workflow
            </p>
            <ul className="mt-1.5 flex flex-wrap gap-2">
              {excludedOrFuture.map((r) => (
                <li key={r.id} className="rounded-lg border border-slate-200 bg-white/80 px-2.5 py-1 text-[11.5px] text-[#64748B]">
                  {r.description}
                </li>
              ))}
            </ul>
          </GlassCard>
        ) : null}
      </div>
    </ClientShell>
  );
}
