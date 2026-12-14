import { describe, expect, it } from "vitest";
import { ExecutionPlanGeneratedSchema } from "@clarivo/contracts";
import { validateExecutionPlanOutput } from "../src/application/execution-planning.js";

const validPlan = () => ({
  summary: "Deliver the approved booking workflow.",
  implementationSummary: "Build the agreed booking capabilities with traceable acceptance checks.",
  milestones: [
    {
      key: "foundation",
      title: "Project foundation",
      description: "Set up the verified project foundation.",
      objective: "Prepare the platform for approved booking work.",
      order: 1,
      requirementReferences: ["req-1", "req-2"],
      acceptance: ["The application starts and the approved foundation checks pass."],
    },
  ],
  tasks: [
    {
      key: "booking",
      milestoneKey: "foundation",
      title: "Implement booking",
      description: "Implement the booking flow described by the approved requirement.",
      responsibility: "FULL_STACK",
      priority: "HIGH",
      requirementReferences: ["req-1"],
      technicalReferences: ["tech-1"],
      dependencies: [],
      acceptanceCriteria: ["An authorized user can complete the booking flow and the saved booking can be retrieved."],
      constraints: ["Use the currently approved architecture."],
      deliverable: "Booking flow",
      rationale: "This delivers the approved booking requirement.",
    },
  ],
  clientDeliverables: ["Provide the approved booking rules."],
  prerequisites: ["Current technical plan is approved."],
  assumptions: [],
  risks: [],
  handoverChecklist: ["Review the booking acceptance checks."],
});
const refs: Parameters<typeof validateExecutionPlanOutput>[1] = {
  requirements: [
    {
      reference: "req-1",
      requirementId: "requirement-db-id",
      version: 2,
      description: "Users can book an appointment.",
    },
    {
      reference: "req-2",
      requirementId: "payment-requirement-db-id",
      version: 1,
      description: "Staff can review payment records.",
    },
  ],
  technicalRefs: [{ reference: "tech-1", label: "backend: approved API" }],
  dependencies: [],
};

describe("execution handover validation", () => {
  it("accepts a fully traceable plan with acceptance criteria", () => {
    expect(ExecutionPlanGeneratedSchema.safeParse(validPlan()).success).toBe(true);
    expect(validateExecutionPlanOutput(ExecutionPlanGeneratedSchema.parse(validPlan()), refs, [])).toEqual([]);
  });
  it("rejects self-dependencies, cycles, missing criteria and invalid responsibility", () => {
    const self = validPlan();
    self.tasks[0]!.dependencies = [{ taskKey: "booking", rationale: "This prerequisite is stated clearly." }];
    expect(ExecutionPlanGeneratedSchema.safeParse(self).success).toBe(false);
    const cycle = validPlan();
    cycle.tasks.push({
      ...cycle.tasks[0]!,
      key: "payment",
      dependencies: [{ taskKey: "booking", rationale: "The booking must exist before payment." }],
    });
    cycle.tasks[0]!.dependencies = [{ taskKey: "payment", rationale: "Payment setup is a prerequisite to booking." }];
    expect(ExecutionPlanGeneratedSchema.safeParse(cycle).success).toBe(false);
    const noCriteria = validPlan();
    noCriteria.tasks[0]!.acceptanceCriteria = [];
    expect(ExecutionPlanGeneratedSchema.safeParse(noCriteria).success).toBe(false);
    const badOwner = validPlan();
    (badOwner.tasks[0] as { responsibility: string }).responsibility = "CEO";
    expect(ExecutionPlanGeneratedSchema.safeParse(badOwner).success).toBe(false);
  });
  it("rejects unknown source references, catches explicit exclusion conflicts and reports uncovered approved scope", () => {
    const unknown = validPlan();
    unknown.tasks[0]!.requirementReferences = ["req-99"];
    expect(() => validateExecutionPlanOutput(ExecutionPlanGeneratedSchema.parse(unknown), refs, [])).toThrow(
      /unavailable approved scope/,
    );
    const exclusion = validPlan();
    exclusion.tasks[0]!.description = "Implement the mobile app for the project.";
    expect(() =>
      validateExecutionPlanOutput(ExecutionPlanGeneratedSchema.parse(exclusion), refs, ["mobile app"]),
    ).toThrow(/explicit project exclusion/);
    const compliant = validPlan();
    compliant.tasks[0]!.constraints = [
      "Do not implement the mobile app; it remains explicitly outside the approved release.",
    ];
    expect(() =>
      validateExecutionPlanOutput(ExecutionPlanGeneratedSchema.parse(compliant), refs, [
        "No mobile app in this release.",
      ]),
    ).not.toThrow();
    const uncovered = validPlan();
    uncovered.milestones[0]!.requirementReferences = ["req-1"];
    expect(validateExecutionPlanOutput(ExecutionPlanGeneratedSchema.parse(uncovered), refs, [])).toHaveLength(1);
  });

  it.each([
    ["Do not include native mobile apps.", "Implement native mobile apps for the project."],
    ["No online payments.", "Build online payments for the project."],
    ["Exclude delivery functionality.", "Implement delivery functionality for the project."],
    ["We only support pickup.", "Implement delivery functionality for the project."],
    ["Mobile applications are out of scope.", "Develop mobile applications for the project."],
  ])("rejects execution tasks that implement explicit exclusion: %s", (exclusion, description) => {
    const plan = validPlan();
    plan.tasks[0]!.description = description;
    expect(() => validateExecutionPlanOutput(ExecutionPlanGeneratedSchema.parse(plan), refs, [exclusion])).toThrow(
      /explicit project exclusion/,
    );
  });
});
