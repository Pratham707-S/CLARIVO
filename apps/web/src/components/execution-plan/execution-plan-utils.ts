import type { ExecutionPlanEditInput, ExecutionPlanView } from "@/lib/api/endpoints";

export interface BaselineRequirementRef {
  reference: string;
  requirementId: string;
  version: number;
  description: string;
  category: string;
}

export interface ParsedScopeImpact {
  changedRequirementIds: string[];
  newRequirementIds: string[];
  newApprovedRequirementIds: string[];
  newlyAcceptedScopeChangeIds: string[];
  affectedTaskIds: string[];
  affectedTaskKeys: string[];
  affectedModules: string[];
  proposedModules: Array<{ name: string; description: string; status: string }>;
  proposedIntegrations: Array<{ name: string; description: string; status: string }>;
  affectedTechnicalAreas: string[];
  technicalPlanChanged: boolean;
  briefChanged: boolean;
  agreementChanged: boolean;
  action: string | null;
}

export interface UncoveredRequirementItem {
  id: string;
  version?: number;
  description: string;
}

export function parseBaselineRequirements(plan: ExecutionPlanView): BaselineRequirementRef[] {
  const raw = plan.sourceBaseline;
  if (!raw || typeof raw !== "object" || !("requirements" in raw)) return [];
  const reqs = (raw as { requirements?: unknown }).requirements;
  if (!Array.isArray(reqs)) return [];

  const preReferenced = reqs.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const obj = item as Record<string, unknown>;
    if (typeof obj.reference !== "string" || typeof obj.requirementId !== "string") return [];
    return [
      {
        reference: obj.reference,
        requirementId: obj.requirementId,
        version: typeof obj.version === "number" ? obj.version : 1,
        description: typeof obj.description === "string" ? obj.description : "",
        category: typeof obj.category === "string" ? obj.category : "FUNCTIONAL",
      },
    ];
  });
  if (preReferenced.length > 0) return preReferenced;

  const objects = reqs.filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"));
  const valid = objects.filter((obj) => {
    const cls = obj.classification;
    const app = obj.approvalStatus;
    const val = obj.validationStatus;
    if (cls !== undefined && cls !== "CONFIRMED") return false;
    if (app !== undefined && app !== "APPROVED") return false;
    if (val !== undefined && val !== "VALID") return false;
    return typeof obj.id === "string";
  });

  return valid.map((obj, index) => ({
    reference: `req-${index + 1}`,
    requirementId: String(obj.id),
    version: typeof obj.version === "number" ? obj.version : 1,
    description: typeof obj.description === "string" ? obj.description : "",
    category: typeof obj.category === "string" ? obj.category : "FUNCTIONAL",
  }));
}

export function parseUncoveredRequirements(plan: ExecutionPlanView): UncoveredRequirementItem[] {
  if (!Array.isArray(plan.uncoveredRequirements)) return [];
  return plan.uncoveredRequirements.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const obj = item as Record<string, unknown>;
    const id = typeof obj.id === "string" ? obj.id : typeof obj.requirementId === "string" ? obj.requirementId : "";
    const description = typeof obj.description === "string" ? obj.description : "";
    if (!id && !description) return [];
    return [{ id: id || description, ...(typeof obj.version === "number" ? { version: obj.version } : {}), description }];
  });
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
}

export function parseScopeImpact(plan: ExecutionPlanView): ParsedScopeImpact | null {
  const raw = plan.scopeImpact;
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const hasSignals =
    "action" in obj ||
    "changedRequirementIds" in obj ||
    "newApprovedRequirementIds" in obj ||
    "newlyAcceptedScopeChangeIds" in obj ||
    "affectedTaskIds" in obj ||
    "technicalPlanChanged" in obj;
  if (!hasSignals) return null;

  const mapProposed = (val: unknown) =>
    Array.isArray(val)
      ? val.flatMap((item) => {
          if (!item || typeof item !== "object") return [];
          const rec = item as Record<string, unknown>;
          if (typeof rec.name !== "string") return [];
          return [
            {
              name: rec.name,
              description: typeof rec.description === "string" ? rec.description : "",
              status: typeof rec.status === "string" ? rec.status : "PROPOSED",
            },
          ];
        })
      : [];

  return {
    changedRequirementIds: asStringArray(obj.changedRequirementIds),
    newRequirementIds: asStringArray(obj.newRequirementIds),
    newApprovedRequirementIds: asStringArray(obj.newApprovedRequirementIds),
    newlyAcceptedScopeChangeIds: asStringArray(obj.newlyAcceptedScopeChangeIds),
    affectedTaskIds: asStringArray(obj.affectedTaskIds),
    affectedTaskKeys: asStringArray(obj.affectedTaskKeys),
    affectedModules: asStringArray(obj.affectedModules),
    proposedModules: mapProposed(obj.proposedModules),
    proposedIntegrations: mapProposed(obj.proposedIntegrations),
    affectedTechnicalAreas: asStringArray(obj.affectedTechnicalAreas),
    technicalPlanChanged: Boolean(obj.technicalPlanChanged),
    briefChanged: Boolean(obj.briefChanged),
    agreementChanged: Boolean(obj.agreementChanged),
    action: typeof obj.action === "string" ? obj.action : null,
  };
}

export function buildEditPayloadFromPlan(plan: ExecutionPlanView): ExecutionPlanEditInput {
  const baselineReqs = parseBaselineRequirements(plan);
  const refByReqId = new Map(baselineReqs.map((r) => [r.requirementId, r.reference]));
  const fallbackRef = baselineReqs[0]?.reference ?? "req-1";

  const mapReqRefs = (reqs: Array<{ id: string }>): string[] => {
    const refs = reqs.map((r) => refByReqId.get(r.id)).filter((ref): ref is string => Boolean(ref));
    return [...new Set(refs)];
  };

  return {
    expectedRevision: plan.revision,
    summary: plan.summary,
    implementationSummary: plan.implementationSummary,
    clientDeliverables: [...plan.clientDeliverables],
    prerequisites: [...plan.prerequisites],
    assumptions: [...plan.assumptions],
    risks: [...plan.risks],
    handoverChecklist: [...plan.handoverChecklist],
    milestones: plan.milestones.map((m) => ({
      key: m.key,
      title: m.title,
      description: m.description,
      objective: m.objective,
      order: m.order,
      requirementReferences: mapReqRefs(m.requirements),
      acceptance: m.acceptance.length > 0 ? [...m.acceptance] : ["Milestone deliverables reviewed."],
    })),
    tasks: plan.milestones.flatMap((m) =>
      m.tasks.map((t) => {
        const refs = mapReqRefs(t.requirements);
        return {
          key: t.key,
          milestoneKey: m.key,
          title: t.title,
          description: t.description,
          responsibility: (
            ["FRONTEND", "BACKEND", "FULL_STACK", "QA", "CLIENT", "DEVOPS"].includes(t.responsibility)
              ? t.responsibility
              : "FULL_STACK"
          ) as ExecutionPlanEditInput["tasks"][number]["responsibility"],
          priority: (
            ["HIGH", "MEDIUM", "LOW"].includes(t.priority) ? t.priority : "MEDIUM"
          ) as ExecutionPlanEditInput["tasks"][number]["priority"],
          requirementReferences: refs.length > 0 ? refs : [fallbackRef],
          technicalReferences: [...new Set(t.technicalReferences)],
          dependencies: t.dependencies.map((d) => ({
            taskKey: d.taskKey,
            rationale: d.rationale.length >= 8 ? d.rationale : `Requires ${d.taskKey} first.`,
          })),
          acceptanceCriteria:
            t.acceptanceCriteria.length > 0 ? [...t.acceptanceCriteria] : ["Implementation verified against requirements."],
          constraints: [...t.constraints],
          deliverable: t.deliverable,
          rationale: t.rationale.length >= 8 ? t.rationale : "Supports approved project scope.",
        };
      }),
    ),
  };
}

export function statusBadgeMeta(status: ExecutionPlanView["status"], current: boolean): {
  label: string;
  classes: string;
} {
  if (status === "APPROVED" && current) {
    return { label: "Approved · Final Handover", classes: "border-emerald-200 bg-emerald-50 text-emerald-800" };
  }
  if (status === "APPROVED" && !current) {
    return { label: "Approved · Historical", classes: "border-slate-200 bg-slate-100 text-slate-700" };
  }
  switch (status) {
    case "DRAFT":
      return { label: "Draft · Needs Review", classes: "border-indigo-200 bg-indigo-50 text-indigo-800" };
    case "DRAFT_INCOMPLETE":
      return { label: "Draft · Incomplete Coverage", classes: "border-amber-200 bg-amber-50 text-amber-900" };
    case "STALE":
      return { label: "Stale · Revision Required", classes: "border-amber-300 bg-amber-50 text-amber-900" };
    case "REJECTED":
      return { label: "Rejected", classes: "border-rose-200 bg-rose-50 text-rose-800" };
    default:
      return { label: status, classes: "border-slate-200 bg-slate-100 text-slate-700" };
  }
}

export function wouldCreateTaskCycle(
  tasks: Array<{ key: string; dependencies: Array<{ taskKey: string }> }>,
  taskKey: string,
  candidateDepKey: string,
): boolean {
  if (taskKey === candidateDepKey) return true;
  const graph = new Map(tasks.map((t) => [t.key, t.dependencies.map((d) => d.taskKey)]));
  const visited = new Set<string>();
  const stack = [candidateDepKey];
  while (stack.length > 0) {
    const cur = stack.pop()!;
    if (cur === taskKey) return true;
    if (visited.has(cur)) continue;
    visited.add(cur);
    for (const next of graph.get(cur) ?? []) {
      stack.push(next);
    }
  }
  return false;
}
