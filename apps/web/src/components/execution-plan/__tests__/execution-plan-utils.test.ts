import { describe, expect, it } from "vitest";
import type { ExecutionPlanView } from "@/lib/api/endpoints";
import {
  buildEditPayloadFromPlan,
  parseScopeImpact,
  parseUncoveredRequirements,
  statusBadgeMeta,
  wouldCreateTaskCycle,
} from "../execution-plan-utils";

const samplePlan: ExecutionPlanView = {
  id: "plan-1",
  projectId: "proj-1",
  version: 1,
  revision: 2,
  status: "DRAFT_INCOMPLETE",
  summary: "Deliver core e-commerce platform.",
  implementationSummary: "Build customer catalog, cart, and Stripe checkout.",
  current: true,
  inputFingerprint: "fp-123",
  sourceBaseline: {
    requirements: [
      { reference: "req-1", requirementId: "r-1", version: 1, description: "Catalog", category: "FUNCTIONAL" },
      { reference: "req-2", requirementId: "r-2", version: 1, description: "Checkout", category: "FUNCTIONAL" },
    ],
  },
  scopeImpact: null,
  uncoveredRequirements: [{ id: "r-2", description: "Checkout" }],
  clientDeliverables: ["Storefront web app"],
  prerequisites: ["Stripe test keys"],
  assumptions: ["Single currency"],
  risks: ["Gateway delay"],
  handoverChecklist: ["Verify webhook signing"],
  requirements: [
    {
      id: "r-1",
      version: 1,
      description: "Catalog",
      evidence: [{ sourceMessageId: "m-1", channel: "WEB", quotation: "Browse catalog", createdAt: "2026-12-13T00:00:00Z" }],
    },
  ],
  milestones: [
    {
      id: "m-1",
      key: "m-core",
      title: "Core Storefront",
      description: "Build catalog and browsing",
      objective: "Customers can browse products",
      order: 1,
      acceptance: ["Catalog loads"],
      requirements: [
        {
          id: "r-1",
          version: 1,
          description: "Catalog",
          evidence: [],
        },
      ],
      tasks: [
        {
          id: "t-1",
          key: "task-catalog",
          title: "Implement product catalog",
          description: "Create catalog API and UI.",
          responsibility: "FULL_STACK",
          priority: "HIGH",
          acceptanceCriteria: ["Products list renders"],
          technicalReferences: ["tech-1"],
          constraints: ["No native app"],
          deliverable: "Catalog page",
          rationale: "Core browsing experience.",
          requirements: [{ id: "r-1", version: 1, description: "Catalog", evidence: [] }],
          dependencies: [],
        },
        {
          id: "t-2",
          key: "task-cart",
          title: "Implement shopping cart",
          description: "Add cart persistence.",
          responsibility: "FRONTEND",
          priority: "MEDIUM",
          acceptanceCriteria: ["Items persist in cart"],
          technicalReferences: [],
          constraints: [],
          deliverable: "Cart drawer",
          rationale: "Required before checkout.",
          requirements: [{ id: "r-1", version: 1, description: "Catalog", evidence: [] }],
          dependencies: [{ taskKey: "task-catalog", title: "Implement product catalog", rationale: "Needs product IDs." }],
        },
      ],
    },
  ],
  reviews: [],
  createdAt: "2026-12-13T00:00:00Z",
  updatedAt: "2026-12-13T00:00:00Z",
  approvedAt: null,
};

describe("execution-plan-utils", () => {
  it("builds valid edit payloads mapping requirement IDs back to baseline references", () => {
    const edit = buildEditPayloadFromPlan(samplePlan);
    expect(edit.expectedRevision).toBe(2);
    expect(edit.tasks[0]?.requirementReferences).toEqual(["req-1"]);
    expect(edit.tasks[1]?.dependencies[0]?.taskKey).toBe("task-catalog");
  });

  it("maps backend sourceBaseline.requirements without pre-computed reference fields", () => {
    const backendBaselinePlan: ExecutionPlanView = {
      ...samplePlan,
      sourceBaseline: {
        requirements: [
          {
            id: "r-1",
            version: 1,
            description: "Catalog",
            classification: "CONFIRMED",
            approvalStatus: "APPROVED",
            validationStatus: "VALID",
          },
          {
            id: "r-2",
            version: 1,
            description: "Checkout",
            classification: "CONFIRMED",
            approvalStatus: "APPROVED",
            validationStatus: "VALID",
          },
        ],
      },
      milestones: [
        {
          ...samplePlan.milestones[0]!,
          tasks: [
            {
              ...samplePlan.milestones[0]!.tasks[0]!,
              requirements: [{ id: "r-2", version: 1, description: "Checkout", evidence: [] }],
            },
          ],
        },
      ],
    };
    const edit = buildEditPayloadFromPlan(backendBaselinePlan);
    expect(edit.tasks[0]?.requirementReferences).toEqual(["req-2"]);
  });

  it("detects uncovered requirements and task dependency cycles", () => {
    expect(parseUncoveredRequirements(samplePlan)).toEqual([{ id: "r-2", description: "Checkout" }]);
    const tasks = buildEditPayloadFromPlan(samplePlan).tasks;
    expect(wouldCreateTaskCycle(tasks, "task-catalog", "task-cart")).toBe(true);
    expect(wouldCreateTaskCycle(tasks, "task-cart", "task-catalog")).toBe(false);
  });

  it("parses scopeImpact and status badges accurately", () => {
    const stalePlan: ExecutionPlanView = {
      ...samplePlan,
      status: "STALE",
      current: false,
      scopeImpact: {
        changedRequirementIds: ["r-1"],
        newApprovedRequirementIds: ["r-2"],
        newlyAcceptedScopeChangeIds: ["sc-1"],
        affectedTaskIds: ["t-2"],
        affectedTaskKeys: ["task-cart"],
        affectedModules: ["Cart"],
        affectedTechnicalAreas: ["frontend"],
        technicalPlanChanged: true,
        briefChanged: false,
        agreementChanged: false,
        action: "REVIEW_AND_GENERATE_REVISION",
      },
    };
    const impact = parseScopeImpact(stalePlan);
    expect(impact?.affectedTaskKeys).toEqual(["task-cart"]);
    expect(impact?.technicalPlanChanged).toBe(true);
    expect(statusBadgeMeta("APPROVED", true).label).toContain("Approved");
    expect(statusBadgeMeta("STALE", false).label).toContain("Stale");
  });
});
