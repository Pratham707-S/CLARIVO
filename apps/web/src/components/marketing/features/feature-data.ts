import type { LucideIcon } from "lucide-react";
import {
  Bot,
  BrainCircuit,
  ClipboardList,
  FilePenLine,
  Inbox,
  ListFilter,
  MessageCircleQuestion,
  ScanSearch,
  Target,
  Workflow,
} from "lucide-react";

export type FeaturePreviewId =
  | "analysis"
  | "classification"
  | "evidence"
  | "clarification"
  | "conversation"
  | "intake"
  | "scope"
  | "deliverables"
  | "blueprint"
  | "brief";

export interface ClarivoFeature {
  id: FeaturePreviewId;
  title: string;
  tag: string;
  summary: string;
  explanation: string;
  icon: LucideIcon;
  accentGradient: string;
  accentColor: string;
}

export const CLARIVO_FEATURES: readonly ClarivoFeature[] = [
  {
    id: "analysis",
    title: "AI Requirement Analysis",
    tag: "Requirement Engine",
    summary: "Parse raw client notes into structured product requirements.",
    explanation:
      "Turns unstructured client messages, calls, and notes into organized functional and technical requirements without manual sorting.",
    icon: BrainCircuit,
    accentGradient: "linear-gradient(135deg, #182332 0%, #34465B 100%)",
    accentColor: "#527FA8",
  },
  {
    id: "classification",
    title: "Requirement Classification",
    tag: "Readiness Triage",
    summary: "Separate confirmed facts from unclear or missing decisions.",
    explanation:
      "Automatically classifies every requirement as Confirmed, Unclear, or Missing so your team knows what is ready to build and what still needs answers.",
    icon: ListFilter,
    accentGradient: "linear-gradient(135deg, #182332 0%, #34465B 100%)",
    accentColor: "#059669",
  },
  {
    id: "evidence",
    title: "Evidence Lens",
    tag: "Source Traceability",
    summary: "Trace every requirement back to exact client wording.",
    explanation:
      "Links each extracted requirement directly to the original quote and timestamp so scope decisions stay grounded in real client evidence.",
    icon: ScanSearch,
    accentGradient: "linear-gradient(135deg, #182332 0%, #34465B 100%)",
    accentColor: "#527FA8",
  },
  {
    id: "clarification",
    title: "Smart Clarification",
    tag: "Adaptive Follow-Ups",
    summary: "Generate targeted questions for every ambiguity.",
    explanation:
      "Surfaces high-impact follow-up questions prioritized by delivery risk, helping you resolve blockers before writing a single line of code.",
    icon: MessageCircleQuestion,
    accentGradient: "linear-gradient(135deg, #182332 0%, #34465B 100%)",
    accentColor: "#D97706",
  },
  {
    id: "conversation",
    title: "Client Conversation Agent",
    tag: "Guided Discovery",
    summary: "Run structured discovery interviews automatically.",
    explanation:
      "Guides clients through adaptive discovery questions in plain language and converts their replies into updated project specifications.",
    icon: Bot,
    accentGradient: "linear-gradient(135deg, #182332 0%, #34465B 100%)",
    accentColor: "#527FA8",
  },
  {
    id: "intake",
    title: "Multi-channel Request Intake",
    tag: "Website + Telegram",
    summary: "Capture client requests from Website and Telegram.",
    explanation:
      "Brings Website submissions and Telegram client threads into one unified discovery stream, keeping every message linked to its project.",
    icon: Inbox,
    accentGradient: "linear-gradient(135deg, #182332 0%, #34465B 100%)",
    accentColor: "#527FA8",
  },
  {
    id: "scope",
    title: "Intelligent Scope Definition",
    tag: "Boundary Control",
    summary: "Lock in-scope features and call out exclusions early.",
    explanation:
      "Defines clear project boundaries, assumptions, and out-of-scope items so estimates stay accurate and scope creep stays visible.",
    icon: Target,
    accentGradient: "linear-gradient(135deg, #182332 0%, #34465B 100%)",
    accentColor: "#527FA8",
  },
  {
    id: "deliverables",
    title: "Deliverables Checklist",
    tag: "Interactive Readiness",
    summary: "Track milestone readiness with actionable checklists.",
    explanation:
      "Converts approved scope into concrete deliverables and sign-off items your team and client can verify before kickoff.",
    icon: ClipboardList,
    accentGradient: "linear-gradient(135deg, #182332 0%, #34465B 100%)",
    accentColor: "#059669",
  },
  {
    id: "blueprint",
    title: "Project Blueprint",
    tag: "System Architecture",
    summary: "Visualize modules, roles, and data flows at a glance.",
    explanation:
      "Generates a living visual blueprint connecting user roles, core modules, and integrations so stakeholders align on the same architecture.",
    icon: Workflow,
    accentGradient: "linear-gradient(135deg, #182332 0%, #34465B 100%)",
    accentColor: "#527FA8",
  },
  {
    id: "brief",
    title: "Editable Project Brief",
    tag: "Shareable Output",
    summary: "Export a clean, client-ready project brief in seconds.",
    explanation:
      "Produces a structured, editable brief with objectives, scope, milestones, and open risks ready to share or copy into your workflow.",
    icon: FilePenLine,
    accentGradient: "linear-gradient(135deg, #182332 0%, #34465B 100%)",
    accentColor: "#527FA8",
  },
];
