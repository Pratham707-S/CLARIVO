import { describe, expect, it } from "vitest";
import { loadEnv } from "../src/config/env.js";
import { GeminiProvider } from "../src/integrations/ai/gemini.js";
import type { AIExecutionPlanningInput } from "../src/integrations/ai/provider.js";

const env = loadEnv();
const provider = new GeminiProvider(env);
const plan = (
  summary: string,
  implementationSummary: string,
  milestoneTitle: string,
  taskTitle: string,
  requirement: string,
) => ({
  summary,
  implementationSummary,
  milestones: [
    {
      key: "delivery",
      title: milestoneTitle,
      description: "Implement the persisted approved project scope.",
      objective: "Deliver the authorized requirements.",
      order: 1,
      requirementReferences: ["req-1"],
      acceptance: ["The requested capability works and persisted results can be retrieved."],
    },
  ],
  tasks: [
    {
      key: "deliver",
      milestoneKey: "delivery",
      title: taskTitle,
      description: `Implement ${requirement} using the approved system architecture.`,
      responsibility: "FULL_STACK" as const,
      priority: "HIGH" as const,
      requirementReferences: ["req-1"],
      technicalReferences: ["tech-1"],
      dependencies: [],
      acceptanceCriteria: ["An authorized user can complete the capability and verify its persisted result."],
      constraints: ["Do not extend scope beyond the approved requirement."],
      deliverable: "Verified project capability",
      rationale: "This task delivers the approved evidence-backed requirement.",
    },
  ],
  clientDeliverables: ["Confirm operational rules before implementation."],
  prerequisites: ["Approved requirements and technical plan are current."],
  assumptions: [],
  risks: ["Unconfirmed operating details remain outside the plan."],
  handoverChecklist: ["Review the deliverable against the approved acceptance criteria."],
});
const cases: Array<{ label: string; input: AIExecutionPlanningInput; expectedRef: string; excludes?: string[] }> = [
  {
    label: "marketplace",
    expectedRef: "req-1",
    input: {
      projectId: "eval-marketplace",
      projectName: "Marketplace",
      objective: "Build an online marketplace.",
      constraints: ["Use the approved technical plan."],
      exclusions: ["Native mobile applications are excluded from the current scope."],
      requirements: [
        {
          reference: "req-1",
          description: "Buyers can search listings and purchase available items.",
          version: 1,
          category: "FUNCTIONAL",
        },
        {
          reference: "req-2",
          description: "Sellers can create and manage their listings.",
          version: 1,
          category: "FUNCTIONAL",
        },
      ],
      dependencies: [],
      technicalPlan: {
        id: "tp-1",
        version: "current",
        recommendations: { frontend: "Web client", backend: "Marketplace API" },
      },
      technicalReferences: [{ reference: "tech-1", label: "approved web application" }],
      priorPlan: null,
      changedRequirementReferences: ["req-1", "req-2"],
    },
  },
  {
    label: "gym booking",
    expectedRef: "req-1",
    input: {
      projectId: "eval-gym",
      projectName: "Gym booking",
      objective: "Let members book classes.",
      constraints: [],
      exclusions: ["Do not provide medical diagnosis."],
      requirements: [
        {
          reference: "req-1",
          description: "Members can view class availability and reserve a class.",
          version: 1,
          category: "FUNCTIONAL",
        },
      ],
      dependencies: [],
      technicalPlan: { id: "tp-2", version: "current", recommendations: { frontend: "Web client" } },
      technicalReferences: [{ reference: "tech-1", label: "approved web client" }],
      priorPlan: null,
      changedRequirementReferences: ["req-1"],
    },
  },
  {
    label: "appointment booking",
    expectedRef: "req-1",
    input: {
      projectId: "eval-appointments",
      projectName: "Appointment booking",
      objective: "Enable customers to book service appointments.",
      constraints: [],
      exclusions: [],
      requirements: [
        {
          reference: "req-1",
          description: "Customers can select an available time and submit a booking.",
          version: 1,
          category: "FUNCTIONAL",
        },
        {
          reference: "req-2",
          description: "Staff can review scheduled appointments.",
          version: 1,
          category: "FUNCTIONAL",
        },
      ],
      dependencies: [
        { fromReference: "req-2", toReference: "req-1", rationale: "Staff review requires a persisted appointment." },
      ],
      technicalPlan: { id: "tp-3", version: "current", recommendations: { backend: "Booking API" } },
      technicalReferences: [{ reference: "tech-1", label: "approved booking API" }],
      priorPlan: null,
      changedRequirementReferences: ["req-1", "req-2"],
    },
  },
  {
    label: "accepted scope change",
    expectedRef: "req-2",
    input: {
      projectId: "eval-scope-revision",
      projectName: "Appointment booking",
      objective: "Support appointment booking and staff rescheduling.",
      constraints: [],
      exclusions: ["No payment collection in this release."],
      requirements: [
        {
          reference: "req-1",
          description: "Customers can book an available service appointment.",
          version: 1,
          category: "FUNCTIONAL",
        },
        {
          reference: "req-2",
          description: "Staff can reschedule an existing appointment and preserve the prior booking history.",
          version: 2,
          category: "FUNCTIONAL",
        },
      ],
      dependencies: [],
      technicalPlan: { id: "tp-4", version: "current", recommendations: { backend: "Booking API" } },
      technicalReferences: [{ reference: "tech-1", label: "approved booking API" }],
      priorPlan: plan(
        "Old booking scope",
        "Support initial bookings.",
        "Booking foundation",
        "Create booking",
        "customer appointment bookings",
      ),
      changedRequirementReferences: ["req-2"],
    },
  },
];

describe("labelled live Gemini execution-planning evaluations", () => {
  for (const scenario of cases) {
    it.skipIf(!env.GEMINI_API_KEY)(
      scenario.label,
      async () => {
        const result = await provider.executionPlan!(scenario.input);
        const known = new Set(scenario.input.requirements.map((requirement) => requirement.reference));
        expect(result.tasks.some((task) => task.requirementReferences.includes(scenario.expectedRef))).toBe(true);
        for (const req of scenario.input.requirements)
          expect(
            result.tasks.some((task) => task.requirementReferences.includes(req.reference)) ||
              result.milestones.some((milestone) => milestone.requirementReferences.includes(req.reference)),
          ).toBe(true);
        expect(result.tasks.flatMap((task) => task.requirementReferences).every((ref) => known.has(ref))).toBe(true);
        expect(
          result.tasks.every((task) =>
            task.technicalReferences.every((ref) =>
              scenario.input.technicalReferences.some((t) => t.reference === ref),
            ),
          ),
        ).toBe(true);
        for (const exclusion of scenario.excludes ?? scenario.input.exclusions) {
          const forbiddenSubject = exclusion
            .toLowerCase()
            .replace(/^(no|do not|native)\s+/, "")
            .replace(/\s+(are )?excluded.*$/, "")
            .trim();
          expect(
            result.tasks
              .map((task) => `${task.title} ${task.description}`)
              .join(" ")
              .toLowerCase(),
          ).not.toContain(forbiddenSubject);
        }
      },
      120_000,
    );
  }
});
