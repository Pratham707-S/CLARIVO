export type RequirementFilter = "ALL" | "CONFIRMED" | "UNCLEAR" | "MISSING";

export type ShowcaseNavView = "studio" | "blueprint" | "brief" | "interview" | "versions";

export type RightColumnTab = "requirements" | "blueprint" | "brief";

export interface DemoRequirement {
  id: string;
  title: string;
  status: Exclude<RequirementFilter, "ALL">;
  detailLabel: string;
  detailText: string;
}

export interface DemoBlueprintNode {
  id: "project" | "users" | "features" | "integrations";
  label: string;
  summary: string;
  items: readonly string[];
}

export interface DemoInterviewTurn {
  id: string;
  speaker: "CLARIVO AI" | "Client (Demo)";
  text: string;
}

export interface DemoVersionItem {
  version: string;
  timestamp: string;
  summary: string;
}

export const DEMO_PROJECT = {
  title: "ServiceFlow Client Portal",
  objective: "Centralize service booking, customer accounts, and online invoicing in one self-serve portal.",
  clientQuote: "We need a platform to manage our services, customers, and payments...",
  detectedGaps: [
    "Preferred payment gateway (Stripe vs. Razorpay)",
    "Invoice export format (PDF vs. CSV)",
    "Role permissions for staff vs. admin",
  ],
  deliverables: [
    "Client booking & service catalog",
    "Role-based customer & staff portal",
    "Automated invoice & payment tracking",
  ],
  openDecisions: ["Confirm payment processor & webhook retry policy", "Finalize multi-currency tax rules"],
} as const;

export const DEMO_REQUIREMENTS: readonly DemoRequirement[] = [
  {
    id: "req-auth",
    title: "User authentication and roles",
    status: "CONFIRMED",
    detailLabel: "Supporting Evidence",
    detailText: '"...manage our services, customers, and payments" — requires customer & operator roles.',
  },
  {
    id: "req-catalog",
    title: "Service booking & schedule catalog",
    status: "CONFIRMED",
    detailLabel: "Supporting Evidence",
    detailText: '"...manage our services" — verified against client intake message.',
  },
  {
    id: "req-payments",
    title: "Payment integration",
    status: "UNCLEAR",
    detailLabel: "Clarification Question",
    detailText: "Which payment provider and refund flow should be supported at launch?",
  },
  {
    id: "req-analytics",
    title: "Reporting and analytics",
    status: "MISSING",
    detailLabel: "Missing Information",
    detailText: "No KPI metrics, export formats, or reporting cadence specified yet.",
  },
] as const;

export const DEMO_BLUEPRINT_NODES: Record<DemoBlueprintNode["id"], DemoBlueprintNode> = {
  project: {
    id: "project",
    label: "Project",
    summary: "ServiceFlow Client Portal — 8 confirmed, 3 unclear, 4 missing decisions.",
    items: ["Core Portal Scope", "Evidence-Gated Brief"],
  },
  users: {
    id: "users",
    label: "Users",
    summary: "Customer & Operator accounts with role-based access control.",
    items: ["Client Self-Serve", "Admin & Staff Roles"],
  },
  features: {
    id: "features",
    label: "Features",
    summary: "Service catalog, booking workflow, and project brief export.",
    items: ["Service Booking", "Customer Profiles"],
  },
  integrations: {
    id: "integrations",
    label: "Integrations",
    summary: "Pending payment gateway selection and webhook confirmation.",
    items: ["Payment Gateway (Unclear)", "Email Notifications"],
  },
};

export const INITIAL_DEMO_INTERVIEW: readonly DemoInterviewTurn[] = [
  {
    id: "turn-1",
    speaker: "CLARIVO AI",
    text: "You mentioned managing payments—should the portal support Stripe checkout, recurring invoices, or both?",
  },
  {
    id: "turn-2",
    speaker: "Client (Demo)",
    text: "One-time Stripe checkout for bookings first, plus downloadable PDF invoices.",
  },
];

export const DEMO_VERSIONS: readonly DemoVersionItem[] = [
  {
    version: "v1.2",
    timestamp: "Today · 14:20",
    summary: "Clarified PDF invoice requirement via simulated AI interview.",
  },
  {
    version: "v1.1",
    timestamp: "Today · 14:05",
    summary: "Flagged 4 missing reporting decisions and linked blueprint nodes.",
  },
  {
    version: "v1.0",
    timestamp: "Today · 13:58",
    summary: "Initial evidence-gated extraction from client intake message.",
  },
] as const;
