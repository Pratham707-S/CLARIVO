export type BillingCycle = "monthly" | "yearly";

export type FeatureAvailability = "available" | "planned";

export interface PricingFeatureItem {
  label: string;
  availability: FeatureAvailability;
}

export interface PricingPlan {
  id: "free" | "freelancer" | "agency";
  name: string;
  tagline: string;
  badge?: string;
  highlighted?: boolean;
  monthlyPriceUsd: number;
  yearlyPricePerMonthUsd: number;
  billingNote: string;
  ctaLabel: string;
  ctaHref: string;
  features: readonly PricingFeatureItem[];
}

export type ComparisonCellValue = boolean | string;

export interface PricingComparisonRow {
  feature: string;
  description: string;
  availability: FeatureAvailability;
  free: ComparisonCellValue;
  freelancer: ComparisonCellValue;
  agency: ComparisonCellValue;
}

export interface PricingComparisonGroup {
  category: string;
  rows: readonly PricingComparisonRow[];
}

export interface PricingFaqItem {
  id: string;
  question: string;
  answer: string;
}

export const PRICING_CONFIG = {
  currencySymbol: "$",
  annualDiscountLabel: "Save 20%",
  previewNoticeTitle: "Proposed Pricing Preview",
  previewNoticeDescription:
    "All displayed commercial prices are proposals, not approved charges. Production billing is disabled; any configured local Razorpay sandbox checkout is test-only and never charges these displayed prices.",
} as const;

export const PRICING_PLANS: readonly PricingPlan[] = [
  {
    id: "free",
    name: "Free",
    tagline: "For solo builders validating CLARIVO's structured discovery flow.",
    monthlyPriceUsd: 0,
    yearlyPricePerMonthUsd: 0,
    billingNote: "Free forever for personal evaluation",
    ctaLabel: "Start Free Workspace",
    ctaHref: "/get-started?plan=free",
    features: [
      { label: "AI requirement extraction & evidence tags", availability: "available" },
      { label: "Adaptive client clarification interview", availability: "available" },
      { label: "Guided non-technical Client Portal", availability: "available" },
      { label: "Project Brief & Agreement preview", availability: "available" },
      { label: "Up to 2 active workspaces (proposed limit)", availability: "planned" },
    ],
  },
  {
    id: "freelancer",
    name: "Freelancer",
    tagline: "For independent developers and consultants scoping client builds.",
    badge: "Most Popular",
    highlighted: true,
    monthlyPriceUsd: 19,
    yearlyPricePerMonthUsd: 15,
    billingNote: "Proposed per-seat rate · Billed annually at $180",
    ctaLabel: "Explore via Get Started",
    ctaHref: "/get-started?plan=freelancer",
    features: [
      { label: "Everything in Free, plus full Developer Portal", availability: "available" },
      { label: "Scope readiness & conflict detection", availability: "available" },
      { label: "Telegram client intake & live updates", availability: "available" },
      { label: "Interactive Blueprint Studio & version history", availability: "available" },
      { label: "Unlimited active client projects (proposed)", availability: "planned" },
      { label: "Custom branded PDF brief exports", availability: "planned" },
    ],
  },
  {
    id: "agency",
    name: "Agency / Team",
    tagline: "For software studios and multi-developer delivery teams.",
    badge: "Team Scale",
    monthlyPriceUsd: 49,
    yearlyPricePerMonthUsd: 39,
    billingNote: "Proposed per-workspace rate · Includes 5 seats",
    ctaLabel: "Try Team Workflow",
    ctaHref: "/get-started?plan=agency",
    features: [
      { label: "Full Developer & Client Portal suite", availability: "available" },
      { label: "AI Analyst & multi-interview tracking", availability: "available" },
      { label: "Agreement sign-off & milestone tracking", availability: "available" },
      { label: "Shared team workspace & role approvals", availability: "planned" },
      { label: "Reusable agency discovery templates", availability: "planned" },
      { label: "Audit log exports & priority AI routing", availability: "planned" },
    ],
  },
];

export const PRICING_COMPARISON_GROUPS: readonly PricingComparisonGroup[] = [
  {
    category: "Discovery & Requirement Intelligence",
    rows: [
      {
        feature: "AI Requirement Extraction",
        description: "Turn messy client notes into structured, evidence-linked requirements.",
        availability: "available",
        free: true,
        freelancer: true,
        agency: true,
      },
      {
        feature: "Adaptive Client Interviews",
        description: "Targeted follow-up questions that resolve ambiguity before coding.",
        availability: "available",
        free: true,
        freelancer: true,
        agency: true,
      },
      {
        feature: "Scope Readiness & Conflict Checks",
        description: "Detect missing decisions, contradictions, and approval blockers.",
        availability: "available",
        free: "Basic",
        freelancer: "Full suite",
        agency: "Full suite",
      },
      {
        feature: "Interactive Blueprint & Briefs",
        description: "Visual architecture nodes paired with client-friendly project briefs.",
        availability: "available",
        free: true,
        freelancer: true,
        agency: true,
      },
    ],
  },
  {
    category: "Client Collaboration & Delivery",
    rows: [
      {
        feature: "Non-Technical Client Portal",
        description: "Clean, jargon-free portal for clients to review briefs and sign off.",
        availability: "available",
        free: true,
        freelancer: true,
        agency: true,
      },
      {
        feature: "Telegram Intake & Updates",
        description: "Capture client messages and send progress updates via Telegram.",
        availability: "available",
        free: false,
        freelancer: true,
        agency: true,
      },
      {
        feature: "Agreement Sign-Off Workflow",
        description: "Review final scope terms and capture structured client approval.",
        availability: "available",
        free: true,
        freelancer: true,
        agency: true,
      },
    ],
  },
  {
    category: "Workspace Scale & Governance",
    rows: [
      {
        feature: "Active Project Quotas",
        description: "Tiered project limits enforced when billing launches.",
        availability: "planned",
        free: "Up to 2",
        freelancer: "Unlimited",
        agency: "Unlimited",
      },
      {
        feature: "Multi-Developer Team Seats",
        description: "Invite analysts, architects, and PMs into shared workspaces.",
        availability: "planned",
        free: "1 seat",
        freelancer: "1 seat",
        agency: "5+ seats",
      },
      {
        feature: "Custom Branded Brief Exports",
        description: "White-label PDF and markdown deliverables for client handoff.",
        availability: "planned",
        free: false,
        freelancer: true,
        agency: true,
      },
      {
        feature: "Team Role Approvals & Audit Exports",
        description: "Granular permission policies and compliance-ready change logs.",
        availability: "planned",
        free: false,
        freelancer: false,
        agency: true,
      },
    ],
  },
];

export const PRICING_FAQS: readonly PricingFaqItem[] = [
  {
    id: "billing-active",
    question: "Is payment or billing active right now?",
    answer:
      "Production billing is not active. The prices and tiers are proposals only. A local Razorpay sandbox checkout may be enabled for registered Developers with separately configured test prices and test credentials; it never charges the proposed prices. Client accounts and Judge Demo remain free.",
  },
  {
    id: "available-vs-planned",
    question: "How do I know which features are live today versus planned?",
    answer:
      "Every feature item and comparison row is explicitly labeled with an 'Available' or 'Planned' badge. Core AI discovery, adaptive interviews, requirements, blueprints, agreements, Telegram integration, and both portals are live today, while seat quotas, white-label exports, and team governance are marked as Planned.",
  },
  {
    id: "client-portal-access",
    question: "Do my clients need a paid plan to use the Client Portal?",
    answer:
      "No. Clients join through an invite link or client access flow and get a simplified, non-technical portal to answer clarification questions, review their project brief, and approve agreements at no cost.",
  },
  {
    id: "yearly-toggle",
    question: "How does the monthly vs. yearly pricing toggle work?",
    answer:
      "Switching to Yearly previews a 20% discount on the proposed Freelancer and Agency/Team plans. All pricing figures are stored in a single configuration module so they can be adjusted without touching page components.",
  },
  {
    id: "upgrade-later",
    question: "Can solo freelancers start on Free and move to Team workflows later?",
    answer:
      "Yes. Projects, requirements, and briefs follow the same data model across Free, Freelancer, and Agency/Team tiers, so upgrading in the future will not require migrating your discovery history.",
  },
];
