import type { AuthUser, ProjectSummary } from "@/lib/api/endpoints";
import type { ClientActionItem, ClientRequirement, ClientViewResponse } from "@/lib/api/client-portal";
import type { StoredIntakeSession } from "@/lib/client/intake-session-store";

export const DEMO_PROJECT_ID = "demo-urbanwear-project";
const FIXTURE_STATE_KEY = "clarivo_client_test_fixture_state_v1";
const now = "2026-12-01T10:00:00.000Z";

export const demoUser: AuthUser = { id: "demo-client-mann", email: "mann.soni@example.test" };
export const demoProject: ProjectSummary = {
  id: DEMO_PROJECT_ID,
  name: "UrbanWear E-commerce",
  createdAt: "2026-11-10T09:00:00.000Z",
  role: "CLIENT",
};

const names = [
  "Customer registration", "Customer login", "Password recovery", "Customer profile management",
  "Product catalog", "Product categories", "Product search", "Product filtering", "Product size variants",
  "Product color variants", "Shopping cart", "Checkout", "UPI payments", "Card payments",
  "Cash on delivery", "Order history", "Inventory management", "Responsive web design",
  "Shipping provider integration", "Return and refund policy", "Discount and coupon system",
  "Email and SMS notifications", "Product reviews and ratings", "Personalized product recommendations",
];
const categories = ["FUNCTIONAL", "FUNCTIONAL", "FUNCTIONAL", "FUNCTIONAL", "FUNCTIONAL", "FUNCTIONAL",
  "FUNCTIONAL", "FUNCTIONAL", "FUNCTIONAL", "FUNCTIONAL", "FUNCTIONAL", "FUNCTIONAL", "FUNCTIONAL",
  "FUNCTIONAL", "FUNCTIONAL", "FUNCTIONAL", "FUNCTIONAL", "NON_FUNCTIONAL", "FUNCTIONAL", "FUNCTIONAL",
  "FUNCTIONAL", "FUNCTIONAL", "FUNCTIONAL", "FUNCTIONAL"] as const;
const dependencies: Record<number, string[]> = {
  3: ["Customer login"], 6: ["Product catalog", "Product categories"], 7: ["Product catalog"],
  8: ["Product catalog"], 9: ["Product catalog"], 10: ["Product size variants", "Product color variants"],
  11: ["Shopping cart"], 12: ["Checkout"], 13: ["Checkout"], 14: ["Checkout"],
  15: ["Customer login"], 16: ["Product catalog", "Order management"], 18: ["Order management"],
  19: ["Order management"], 20: ["Checkout", "Product catalog"], 21: ["Order management"],
  22: ["Product catalog", "Customer login"],
};

export const demoRequirements: ClientRequirement[] = names.map((name, index) => ({
  id: `demo-req-${index + 1}`,
  projectId: DEMO_PROJECT_ID,
  description: name,
  category: categories[index] ?? "FUNCTIONAL",
  classification: index < 18 ? "CONFIRMED" : index < 22 ? "UNCLEAR" : "SUGGESTED",
  approvalStatus: index < 18 ? "APPROVED" : "PENDING",
  validationStatus: index < 18 ? "VALID" : "UNVALIDATED",
  clarificationStatus: index < 18 ? "RESOLVED" : "OPEN",
  version: 1,
  unresolvedDecisions: index === 18 ? ["Preferred shipping provider"] : [],
  dependencyCandidates: (dependencies[index] ?? []).map((description) => ({ description })),
  contradictionCandidates: index === 14 ? ["Cash on delivery orders need a cancellation and payment-collection policy."] : [],
  evidence: [{
    id: `demo-evidence-${index + 1}`,
    sourceMessageId: "demo-message-1",
    quotation: `UrbanWear needs ${name.toLowerCase()} for its online store.`,
    startOffset: 0,
    endOffset: 30,
    validationStatus: "VALID",
    semanticSupport: true,
    validationReason: null,
  }],
  createdAt: "2026-11-10T10:00:00.000Z",
  updatedAt: now,
}));

const actionRows: Array<[string, "HIGH" | "MEDIUM" | "LOW", string]> = [
  ["Confirm preferred shipping provider", "HIGH", "OVERDUE"],
  ["Review payment gateway requirements", "HIGH", "PENDING"],
  ["Approve product return policy", "MEDIUM", "PENDING"],
  ["Provide brand logo and product images", "MEDIUM", "PENDING"],
  ["Review the generated project brief", "LOW", "COMPLETED"],
  ["Confirm the estimated project budget", "HIGH", "COMPLETED"],
];

export const demoActions: ClientActionItem[] = actionRows.map(([description, type, status], index) => ({
  id: `demo-action-${index + 1}`,
  type: index === 0 ? "ANSWER_CLARIFICATION" : [1, 4, 5].includes(index) ? "REVIEW_AGREEMENT" : "CONTINUE_INTERVIEW",
  status,
  description: `${description} · Priority: ${type} · Due ${index < 2 ? "Dec 3, 2026" : "Dec 12, 2026"}`,
  sourceId: `demo-source-${index + 1}`,
}));

const messages = [
  ["CLIENT", "I want to build an online clothing store for my business."],
  ["ASSISTANT", "Great! Let's understand your business and define the features required for your online store."],
  ["CLIENT", "Customers should be able to browse clothes and purchase them online."],
  ["ASSISTANT", "Do you need different sizes and colors for each product?"],
  ["CLIENT", "Yes, definitely. We sell shirts, dresses, and accessories."],
  ["ASSISTANT", "I’ll include product categories and size and color variants. How should shoppers find items?"],
  ["CLIENT", "Search and filters for category, size, color, and price would be useful."],
  ["ASSISTANT", "Should customers create accounts, or can they check out as guests?"],
  ["CLIENT", "Accounts are important. They should see order history and track current orders."],
  ["ASSISTANT", "Which payment methods would you like to support?"],
  ["CLIENT", "UPI, debit cards, credit cards, and cash on delivery."],
  ["ASSISTANT", "How will your team keep product stock accurate?"],
  ["CLIENT", "We need an admin inventory dashboard and automatic stock updates after orders."],
  ["ASSISTANT", "What should happen when a customer wants to return an item?"],
  ["CLIENT", "We need a clear return window and refunds to the original payment method."],
  ["ASSISTANT", "Would order updates by email or SMS help customers?"],
  ["CLIENT", "Yes, send confirmation, shipping, and delivery notifications."],
  ["ASSISTANT", "The first release should increase online sales and reduce manual order work. I’ve captured that as a business objective."],
] as const;

export function createDemoIntake(): StoredIntakeSession {
  return {
    mode: "authenticated",
    sessionId: "demo-discovery-session",
    projectId: DEMO_PROJECT_ID,
    projectName: demoProject.name,
    session: {
      id: "demo-discovery-session",
      projectId: DEMO_PROJECT_ID,
      clientUserId: demoUser.id,
      status: "ACTIVE",
      stateVersion: 8,
      pausedReason: null,
      currentQuestion: {
        id: "demo-question-shipping",
        sessionId: "demo-discovery-session",
        requirementId: "demo-req-19",
        clarificationId: null,
        sequence: 9,
        question: "Which shipping provider would you like to use?",
        priority: "MEDIUM",
        status: "OPEN",
        skipReason: null,
      },
      remainingCriticalBlockers: 2,
    },
    requirements: demoRequirements,
    report: { id: "demo-report", status: "SUCCEEDED", attempts: 1, updatedAt: now },
    lastInterpretation: null,
    messages: messages.map(([role, content], index) => ({
      id: `demo-message-${index + 1}`,
      role,
      content,
      createdAt: new Date(Date.UTC(2026, 11, 1, 9, index * 2)).toISOString(),
    })),
    updatedAt: now,
  };
}

export function getDemoIntake(): StoredIntakeSession {
  if (typeof window === "undefined" || !isDemoModeActive()) return createDemoIntake();
  try {
    const saved = window.sessionStorage.getItem(FIXTURE_STATE_KEY);
    const parsed = saved ? (JSON.parse(saved) as { intake?: StoredIntakeSession }) : null;
    return parsed?.intake ?? createDemoIntake();
  } catch {
    return createDemoIntake();
  }
}

export function getDemoClientView(): ClientViewResponse {
  if (typeof window === "undefined" || !isDemoModeActive()) return createDemoClientView();
  try {
    const saved = window.sessionStorage.getItem(FIXTURE_STATE_KEY);
    const parsed = saved ? (JSON.parse(saved) as { clientView?: ClientViewResponse }) : null;
    return parsed?.clientView ?? createDemoClientView();
  } catch {
    return createDemoClientView();
  }
}

export function saveDemoState(update: { intake?: StoredIntakeSession; clientView?: ClientViewResponse }): void {
  if (typeof window === "undefined" || !isDemoModeActive()) return;
  try {
    const saved = window.sessionStorage.getItem(FIXTURE_STATE_KEY);
    const current = saved ? JSON.parse(saved) as Record<string, unknown> : {};
    window.sessionStorage.setItem(FIXTURE_STATE_KEY, JSON.stringify({ ...current, ...update }));
  } catch {
    // Storage is optional for the temporary preview; callers still update their local React state.
  }
}

export function createDemoClientView(): ClientViewResponse {
  return {
    project: { id: DEMO_PROJECT_ID, name: demoProject.name, createdAt: demoProject.createdAt, updatedAt: now },
    session: { id: "demo-discovery-session", status: "ACTIVE", stateVersion: 8, updatedAt: now },
    requirements: demoRequirements,
    clarifications: [
      { id: "demo-clarification-shipping", projectId: DEMO_PROJECT_ID, requirementId: "demo-req-19",
        question: "Which shipping provider should handle domestic deliveries?", priority: "HIGH",
        status: "OPEN", createdAt: now },
    ],
    brief: {
      id: "demo-brief", projectId: DEMO_PROJECT_ID,
      objective: "Build a mobile-friendly clothing store that helps UrbanWear grow online sales and simplify order operations.",
      objectives: [
        "Increase online clothing sales.",
        "Reduce manual order management.",
        "Improve the customer shopping experience.",
        "Centralize inventory management.",
        "Support secure digital payments.",
      ],
      projectType: "E-commerce Web Application",
      targetPlatforms: ["Desktop", "Tablet", "Mobile Web"],
      targetAudience: ["Online clothing shoppers", "Fashion-conscious customers", "Store administrators", "Inventory managers"],
      estimatedBudget: "INR 75,000",
      expectedTimeline: "8 weeks",
      technologyPreferences: ["Responsive web application", "Secure hosted payment gateway"],
      scope: ["Responsive storefront", "Customer accounts", "Catalog and variants", "Cart and checkout", "Admin inventory and orders"],
      deliverables: ["E-commerce web application", "Admin dashboard", "Source code", "Deployment handover"],
      nonFunctionalRequirements: ["Responsive across desktop, tablet, and mobile", "Secure payment integration", "Accessible customer flows"],
      clientResponsibilities: ["Provide brand assets", "Confirm shipping and return policies", "Review milestones promptly"],
      unresolvedDecisions: ["Shipping provider", "Final return window"],
      scopeAmbiguities: ["Native Android and iOS applications are out of scope.", "International shipping is excluded from the first release.", "A multi-vendor marketplace is out of scope."],
      updatedAt: now,
    },
    latestSharedSnapshot: {
      id: "demo-brief-snapshot-v2", projectId: DEMO_PROJECT_ID, version: 2,
      content: { objective: "UrbanWear E-commerce project brief", scope: ["Storefront", "Admin dashboard"] },
      contentHash: "demo-hash-v2", createdByUserId: "demo-developer-alex", createdAt: now,
    },
    agreement: {
      id: "demo-agreement", projectId: DEMO_PROJECT_ID, snapshotId: "demo-agreement-snapshot",
      status: "PARTIALLY_APPROVED", clientUserId: demoUser.id, developerUserId: "demo-developer-alex",
      decisions: [{ id: "demo-decision-dev", party: "DEVELOPER", decision: "APPROVED", snapshotVersion: 1, reason: null, actorId: "demo-developer-alex", createdAt: now }],
    },
    activity: [
      "PROJECT_CREATED", "DISCOVERY_STARTED", "REQUIREMENTS_CONFIRMED", "BRIEF_GENERATED",
      "CLIENT_FEEDBACK_RECEIVED", "AGREEMENT_APPROVED", "DESIGN_STARTED", "DESIGN_APPROVED",
      "FRONTEND_DEVELOPMENT_STARTED", "FRONTEND_DEVELOPMENT_COMPLETED", "BACKEND_INTEGRATION_STARTED", "TESTING_SCHEDULED",
    ].map((action, index) => ({
      id: `demo-event-${index + 1}`, projectId: DEMO_PROJECT_ID, action,
      actorId: index % 2 ? "demo-developer-alex" : demoUser.id,
      metadata: { demo: true }, createdAt: new Date(Date.UTC(2026, 10, 10 + index, 10)).toISOString(),
    })),
  };
}

export function isDemoModeActive(): boolean {
  return process.env.NODE_ENV === "development" && process.env.NEXT_PUBLIC_CLARIVO_TEST_FIXTURES === "true";
}
