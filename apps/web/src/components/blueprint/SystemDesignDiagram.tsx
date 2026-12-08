"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Background,
  BackgroundVariant,
  Controls,
  Handle,
  Position,
  ReactFlow,
  type Edge,
  type Node,
  type NodeProps,
  type ReactFlowInstance,
} from "@xyflow/react";
import { ChevronDown, Cpu, Layers3, Plug, Server, Users } from "lucide-react";
import type { ProjectReadiness, TechnicalPlanView } from "@/lib/api/endpoints";
import { TechStackBrandIcon } from "./TechStackBrandIcon";

interface ArchNodeData {
  [key: string]: unknown;
  tier: string;
  title: string;
  subtitle: string;
  details: string;
  alternatives?: string[];
  kind: "roles" | "frontend" | "backend" | "module" | "database" | "integration";
}

function ArchNode({ data, selected }: NodeProps<Node<ArchNodeData>>) {
  const palette: Record<ArchNodeData["kind"], string> = {
    roles: "border-sky-200 bg-white",
    frontend: "border-blue-200 bg-white",
    backend: "border-indigo-200 bg-white",
    module: "border-violet-200 bg-violet-50/70",
    database: "border-emerald-200 bg-white",
    integration: "border-amber-200 bg-white",
  };

  const renderIcon = () => {
    if (data.kind === "roles") return <Users className="h-4 w-4 text-sky-600" />;
    if (data.kind === "module") return <Layers3 className="h-4 w-4 text-violet-600" />;
    if (data.kind === "integration") return <Plug className="h-4 w-4 text-amber-600" />;
    if (data.kind === "database") return <TechStackBrandIcon name={data.title} layer="database" className="h-4 w-4" />;
    if (data.kind === "backend") return <TechStackBrandIcon name={data.title} layer="backend" className="h-4 w-4" />;
    return <TechStackBrandIcon name={data.title} layer="frontend" className="h-4 w-4" />;
  };

  return (
    <div
      className={`w-[220px] rounded-2xl border p-3 shadow-sm transition ${palette[data.kind]} ${
        selected ? "ring-2 ring-[#4F46E5]" : ""
      }`}
    >
      <Handle type="target" position={Position.Top} className="!border-2 !border-[#4F46E5] !bg-white" />
      <div className="flex items-start gap-2.5">
        <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-slate-100 bg-slate-50">
          {renderIcon()}
        </span>
        <div className="min-w-0">
          <p className="text-[10px] font-bold tracking-wider text-[#64748B] uppercase">{data.tier}</p>
          <p className="line-clamp-1 text-[12.5px] font-bold text-[#0F172A]">{data.title}</p>
          <p className="line-clamp-1 text-[11px] text-[#64748B]">{data.subtitle}</p>
        </div>
      </div>
      <Handle type="source" position={Position.Bottom} className="!border-2 !border-[#4F46E5] !bg-white" />
    </div>
  );
}

const archNodeTypes = { arch: ArchNode };

export function SystemDesignDiagram({
  technicalPlan,
  readiness,
}: {
  technicalPlan: TechnicalPlanView;
  readiness: ProjectReadiness | null;
}) {
  const [selectedNodeId, setSelectedNodeId] = useState<string>("arch-frontend");
  const [decisionsExpanded, setDecisionsExpanded] = useState(false);
  const [rfInstance, setRfInstance] = useState<ReactFlowInstance<Node<ArchNodeData>, Edge> | null>(null);

  const { nodes, edges } = useMemo(() => {
    const rec = technicalPlan.recommendations;
    const mods = rec.modules.slice(0, 4);
    const hasIntegrations = rec.integrations.length > 0;

    const builtNodes: Node<ArchNodeData>[] = [
      {
        id: "arch-roles",
        type: "arch",
        position: { x: 260, y: 20 },
        data: {
          tier: "User Roles",
          title: "Client & Operator Roles",
          subtitle: "Authenticated workspace access",
          details: "Users interact with the system through role-scoped client and developer workflows.",
          kind: "roles",
        },
      },
      {
        id: "arch-frontend",
        type: "arch",
        position: { x: 260, y: 135 },
        data: {
          tier: "Frontend Layer",
          title: rec.frontend.recommendation,
          subtitle: "Proposed UI stack",
          details: rec.frontend.reasoning,
          alternatives: rec.frontend.alternatives,
          kind: "frontend",
        },
      },
      {
        id: "arch-backend",
        type: "arch",
        position: { x: 260, y: 250 },
        data: {
          tier: "API / Backend Layer",
          title: rec.backend.recommendation,
          subtitle: rec.architecture.recommendation,
          details: `${rec.backend.reasoning} Architecture: ${rec.architecture.reasoning}`,
          alternatives: rec.backend.alternatives,
          kind: "backend",
        },
      },
    ];

    const builtEdges: Edge[] = [
      { id: "e-roles-fe", source: "arch-roles", target: "arch-frontend", type: "smoothstep", style: { stroke: "#4F46E5", strokeWidth: 1.8 } },
      { id: "e-fe-be", source: "arch-frontend", target: "arch-backend", type: "smoothstep", style: { stroke: "#4F46E5", strokeWidth: 1.8 } },
    ];

    const moduleStartX = mods.length > 1 ? 260 - ((mods.length - 1) * 250) / 2 : 260;
    const moduleY = 375;

    mods.forEach((mod, idx) => {
      const id = `arch-mod-${idx}`;
      builtNodes.push({
        id,
        type: "arch",
        position: { x: moduleStartX + idx * 250, y: moduleY },
        data: {
          tier: "Proposed Module",
          title: mod.name,
          subtitle: mod.recommendation,
          details: mod.description,
          kind: "module",
        },
      });
      builtEdges.push({
        id: `e-be-${id}`,
        source: "arch-backend",
        target: id,
        type: "smoothstep",
        style: { stroke: "#7C3AED", strokeDasharray: "5 3", strokeWidth: 1.6 },
      });
    });

    const dataY = mods.length > 0 ? 500 : 375;
    builtNodes.push({
      id: "arch-db",
      type: "arch",
      position: { x: hasIntegrations ? 130 : 260, y: dataY },
      data: {
        tier: "Database Layer",
        title: rec.database.recommendation,
        subtitle: "Primary persistence",
        details: rec.database.reasoning,
        alternatives: rec.database.alternatives,
        kind: "database",
      },
    });

    if (mods.length > 0) {
      mods.forEach((_, idx) => {
        builtEdges.push({
          id: `e-mod-${idx}-db`,
          source: `arch-mod-${idx}`,
          target: "arch-db",
          type: "smoothstep",
          style: { stroke: "#059669", strokeWidth: 1.5 },
        });
      });
    } else {
      builtEdges.push({
        id: "e-be-db",
        source: "arch-backend",
        target: "arch-db",
        type: "smoothstep",
        style: { stroke: "#059669", strokeWidth: 1.8 },
      });
    }

    if (hasIntegrations) {
      builtNodes.push({
        id: "arch-integrations",
        type: "arch",
        position: { x: 400, y: dataY },
        data: {
          tier: "External Integrations",
          title: rec.integrations.map((i) => i.name).join(", "),
          subtitle: `${rec.integrations.length} proposed service${rec.integrations.length === 1 ? "" : "s"}`,
          details: rec.integrations.map((i) => `${i.name} (${i.recommendation}): ${i.reasoning}`).join(" • "),
          kind: "integration",
        },
      });
      builtEdges.push({
        id: "e-be-int",
        source: "arch-backend",
        target: "arch-integrations",
        type: "smoothstep",
        style: { stroke: "#D97706", strokeDasharray: "5 3", strokeWidth: 1.6 },
      });
    }

    return { nodes: builtNodes, edges: builtEdges };
  }, [technicalPlan]);

  useEffect(() => {
    if (!rfInstance) return;
    const id = window.setTimeout(() => {
      void rfInstance.fitView({ padding: 0.18 });
    }, 60);
    return () => window.clearTimeout(id);
  }, [nodes, rfInstance]);

  const selectedNode = nodes.find((n) => n.id === selectedNodeId) ?? nodes[1] ?? nodes[0];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11.5px] font-bold ${
            technicalPlan.status === "APPROVED"
              ? "bg-emerald-50 text-emerald-700"
              : "bg-violet-50 text-violet-700"
          }`}
        >
          <Cpu className="h-3.5 w-3.5" />
          {technicalPlan.status === "APPROVED"
            ? "Developer-Approved Architecture"
            : "Proposed Architecture (Pending Developer Approval)"}
        </span>
        {readiness ? (
          <span className="rounded-full bg-indigo-50 px-3 py-1 text-[11.5px] font-semibold text-[#4F46E5]">
            Backend Readiness: {readiness.status}
          </span>
        ) : null}
      </div>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.55fr)_minmax(300px,0.75fr)]">
        <div className="h-[520px] overflow-hidden rounded-2xl border border-indigo-100 bg-[#F4F8FF]">
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={archNodeTypes}
            onInit={(inst) => {
              setRfInstance(inst);
              void inst.fitView({ padding: 0.18 });
            }}
            onNodeClick={(_, node) => setSelectedNodeId(node.id)}
            minZoom={0.4}
            maxZoom={1.5}
            proOptions={{ hideAttribution: true }}
            style={{ backgroundColor: "#F4F8FF" }}
          >
            <Background variant={BackgroundVariant.Dots} color="#93C5FD" bgColor="#F4F8FF" gap={20} size={1.5} />
            <Controls position="bottom-left" />
          </ReactFlow>
        </div>

        <div className="space-y-3 rounded-2xl border border-white/95 bg-white/85 p-4 shadow-2xs">
          {selectedNode ? (
            <>
              <p className="text-[10.5px] font-bold tracking-wider text-[#4F46E5] uppercase">
                {selectedNode.data.tier}
              </p>
              <h3 className="text-[15px] font-bold text-[#0F172A]">{selectedNode.data.title}</h3>
              <p className="text-[12.5px] leading-relaxed text-[#475569]">{selectedNode.data.details}</p>
              {selectedNode.data.alternatives?.length ? (
                <p className="text-[11.5px] font-medium text-[#4F46E5]">
                  Alternatives: {selectedNode.data.alternatives.join(", ")}
                </p>
              ) : null}
            </>
          ) : null}

          <div className="border-t border-slate-100 pt-3">
            <p className="flex items-center gap-1.5 text-[11px] font-bold text-[#0F172A] uppercase">
              <Server className="h-3.5 w-3.5 text-[#4F46E5]" /> Architecture Rationale
            </p>
            <p className="mt-1 text-[12px] leading-relaxed text-[#64748B]">
              {technicalPlan.recommendations.architecture.reasoning}
            </p>
          </div>

          {technicalPlan.recommendations.unresolvedTechnicalDecisions.length > 0 ? (
            <div className="border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => setDecisionsExpanded((prev) => !prev)}
                className="flex w-full cursor-pointer items-center justify-between text-left text-[12px] font-bold text-amber-800"
              >
                <span>
                  Unresolved Technical Decisions ({technicalPlan.recommendations.unresolvedTechnicalDecisions.length})
                </span>
                <ChevronDown className={`h-4 w-4 transition ${decisionsExpanded ? "rotate-180" : ""}`} />
              </button>
              {decisionsExpanded ? (
                <ul className="mt-2 list-disc space-y-1 pl-4 text-[11.5px] text-amber-900">
                  {technicalPlan.recommendations.unresolvedTechnicalDecisions.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
