const STATUS_AND_CODE_LABELS: Record<string, string> = {
  // Execution plan & readiness prerequisite codes
  REQUIREMENTS_UNRESOLVED_OR_UNSUPPORTED: "Some requirements still need clarification or valid evidence.",
  OPEN_PROJECT_BLOCKERS: "Resolve the remaining project blockers.",
  CURRENT_TECHNICAL_PLAN_NOT_APPROVED: "Review and approve your technical plan.",
  TECHNICAL_PLAN_REQUIREMENTS_STALE: "Update your technical plan to reflect the latest requirements.",
  NO_APPROVED_REQUIREMENTS: "Approve at least one requirement before continuing.",
  AGREEMENT_NOT_READY: "Complete agreement readiness checks first.",
  EXECUTION_PLAN_STALE: "Regenerate your execution plan to match the latest scope.",
  // Status enums
  NOT_REQUIRED: "Not required",
  PROPOSED: "Awaiting review",
  PENDING: "Awaiting approval",
  PARTIALLY_APPROVED: "Partially approved",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  DECLINED: "Declined",
  DRAFT: "Draft",
  DRAFT_INCOMPLETE: "Draft (incomplete)",
  STALE: "Outdated — needs update",
  READY: "Ready",
  BLOCKED: "Blocked",
  INVALIDATED: "Invalidated by scope change",
  ACTIVE: "Active",
  COMPLETED: "Completed",
  OPEN: "Open",
  ANSWERED: "Answered",
  RESOLVED: "Resolved",
  SUCCEEDED: "Completed",
  FAILED: "Failed",
  RUNNING: "In progress",
};

export function humanizeCode(raw: string | null | undefined, fallback = "Unknown"): string {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  if (!trimmed) return fallback;
  const upper = trimmed.toUpperCase();
  if (STATUS_AND_CODE_LABELS[upper]) {
    return STATUS_AND_CODE_LABELS[upper]!;
  }
  if (/^[A-Z0-9_]+$/.test(trimmed)) {
    const words = trimmed.toLowerCase().split("_").filter(Boolean);
    if (words.length === 0) return fallback;
    return words[0]!.charAt(0).toUpperCase() + words[0]!.slice(1) + (words.length > 1 ? ` ${words.slice(1).join(" ")}` : "");
  }
  return trimmed;
}
