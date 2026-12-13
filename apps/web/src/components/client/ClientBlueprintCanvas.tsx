"use client";

import { useEffect, useState } from "react";
import {
  Background,
  BackgroundVariant,
  Controls,
  Handle,
  MiniMap,
  Position,
  ReactFlow,
  type Edge,
  type Node,
  type NodeProps,
  type ReactFlowInstance,
} from "@xyflow/react";
import "@/styles/dashboard.css";
import { CheckCircle2, CircleHelp, GitBranch, Layers, Sparkles } from "lucide-react";

export interface ClientGraphNodeData {
  [key: string]: unknown;
  title: string;
  roleLabel: string;
  badge: string;
  tone: "emerald" | "purple" | "amber" | "blue";
  isValidated?: boolean;
}

function ClientFlowNode({ data, selected }: NodeProps<Node<ClientGraphNodeData>>) {
  const toneStyles: Record<ClientGraphNodeData["tone"], string> = {
    emerald: "border-emerald-200 bg-white",
    purple: "border-violet-200 bg-violet-50/85",
    amber: "border-amber-200 bg-amber-50/85",
    blue: "border-blue-200 bg-white",
  };
  const badgeStyles: Record<ClientGraphNodeData["tone"], string> = {
    emerald: "bg-emerald-100 text-emerald-800",
    purple: "bg-violet-100 text-violet-800",
    amber: "bg-amber-100 text-amber-800",
    blue: "bg-blue-100 text-blue-800",
  };

  return (
    <div
      className={`w-[240px] rounded-2xl border p-3 shadow-sm transition ${toneStyles[data.tone]} ${
        selected ? "ring-2 ring-[#4F46E5]" : ""
      }`}
    >
      <Handle type="target" position={Position.Top} className="!border-2 !border-[#4F46E5] !bg-white" />
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[10px] font-bold tracking-wider text-[#64748B] uppercase">{data.roleLabel}</p>
          <p className="mt-0.5 line-clamp-2 text-[12.5px] font-bold leading-snug text-[#0F172A]">{data.title}</p>
        </div>
        <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[9.5px] font-bold ${badgeStyles[data.tone]}`}>
          {data.tone === "emerald" ? (
            <CheckCircle2 className="h-3 w-3" />
          ) : data.tone === "purple" ? (
            <Sparkles className="h-3 w-3" />
          ) : data.tone === "amber" ? (
            <CircleHelp className="h-3 w-3" />
          ) : (
            <Layers className="h-3 w-3" />
          )}
          <span>{data.badge}</span>
        </span>
      </div>
      <Handle type="source" position={Position.Bottom} className="!border-2 !border-[#4F46E5] !bg-white" />
    </div>
  );
}

const nodeTypes = { clientNode: ClientFlowNode };

export function ClientBlueprintCanvas({
  nodes,
  edges,
  onSelectNode,
}: {
  nodes: Node<ClientGraphNodeData>[];
  edges: Edge[];
  onSelectNode: (id: string) => void;
}) {
  const [rfInstance, setRfInstance] = useState<ReactFlowInstance<Node<ClientGraphNodeData>, Edge> | null>(null);

  useEffect(() => {
    if (!rfInstance) return;
    const t = window.setTimeout(() => {
      void rfInstance.fitView({ padding: 0.2 });
    }, 80);
    return () => window.clearTimeout(t);
  }, [nodes, edges, rfInstance]);

  if (nodes.length === 0) {
    return (
      <div className="flex h-full min-h-[420px] flex-col items-center justify-center rounded-2xl border border-dashed border-indigo-200 bg-[#F4F8FF] p-8 text-center">
        <GitBranch className="h-8 w-8 text-[#4F46E5]" />
        <p className="mt-3 text-[15px] font-bold text-[#0F172A]">No workflow steps recorded yet</p>
        <p className="mt-1 max-w-md text-[12.5px] text-[#64748B]">
          Continue your AI Discovery conversation so CLARIVO can map out role-based steps and modules.
        </p>
      </div>
    );
  }

  return (
    <div className="clarivo-dashboard-scope h-full w-full overflow-hidden rounded-2xl border border-indigo-100 bg-[#F4F8FF]">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        onInit={(inst) => {
          setRfInstance(inst);
          void inst.fitView({ padding: 0.2 });
        }}
        onNodeClick={(_, node) => onSelectNode(node.id)}
        minZoom={0.35}
        maxZoom={1.5}
        proOptions={{ hideAttribution: true }}
        style={{ backgroundColor: "#F4F8FF" }}
      >
        <Background variant={BackgroundVariant.Dots} color="#93C5FD" bgColor="#F4F8FF" gap={20} size={1.5} />
        <Controls position="bottom-left" />
        <MiniMap
          bgColor="#FFFFFF"
          maskColor="rgba(219, 234, 254, 0.55)"
          nodeColor={(n) => (n.data?.isValidated ? "#059669" : "#4F46E5")}
          position="bottom-right"
        />
      </ReactFlow>
    </div>
  );
}
