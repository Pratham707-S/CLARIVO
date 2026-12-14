import { findExplicitProjectBudget } from "@clarivo/contracts";

export type StructuredProjectFacts = {
  budget: string | null;
  timeline: string | null;
  scale: string[];
  targetUsers: string[];
  exclusions: string[];
  futureScope: string[];
};

export function objectiveFromClientEvidence(messages: Array<{ content: string }>): string | null {
  const source = messages.find((message) => {
    const value = message.content.trim();
    return value.length >= 20 && !/^(?:yes|no|okay|ok|sure|thanks|thank you)[.!\s]*$/i.test(value);
  });
  if (!source) return null;
  const firstSentence = source.content
    .trim()
    .split(/(?<=[.!?])\s+|\n+/)[0]
    ?.trim();
  const objective = firstSentence || source.content.trim();
  return objective.length > 320 ? `${objective.slice(0, 317).trimEnd()}...` : objective;
}

export function isGenericProjectObjective(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^deliver\s+.+\s+according to the\s+\d+\s+captured project requirements?\.?$/i.test(value.trim())
  );
}

export function objectiveGroundedInEvidence(candidate: unknown, messages: Array<{ content: string }>): string | null {
  const candidateText = typeof candidate === "string" ? candidate.trim() : "";
  const evidenceObjective = objectiveFromClientEvidence(messages);
  if (!evidenceObjective) return null;
  if (
    candidateText &&
    !isGenericProjectObjective(candidateText) &&
    messages.some((message) => message.content.includes(candidateText))
  )
    return candidateText;
  return evidenceObjective;
}

const BUDGET_PATTERN =
  /(?:₹|\$|€|\b(?:rs\.?|inr|usd|eur)\b)\s*\d+(?:,\d+)*(?:\.\d{1,2})?(?:\s*(?:k|lakh|lakhs|cr|crore|m|million)\b)?/gi;
const TIMELINE_PATTERN = /\b(\d+\s+(?:days?|weeks?|months?))\b/gi;
const SCALE_PATTERN =
  /\b(?:approximately\s+|roughly\s+|around\s+|about\s+|up\s+to\s+)?(?:\d[\d,]*|one|two|three|four|five|ten)\s+(?:existing\s+)?(?:gym\s+|bakery\s+|car\s+service\s+)?(?:branch|branches|outlet|outlets|workshop|workshops|restaurant|restaurants|location|locations|member|members|user|users|customer|customers|staff|trainer|trainers)\b/gi;

const EXPLICIT_BUDGET_CONTEXT = /\b(?:total\s+)?(?:project\s+)?budget\b|\bestimated\s+(?:budget|cost)\b/i;
const INCIDENTAL_MONEY_CONTEXT =
  /\b(?:cod|cash\s+on\s+delivery|up\s+to|above|below|per\s+order|minimum|maximum|membership\s+fee|monthly\s+fee|plan\s+price)\b/i;

const EXPLICIT_TIMELINE_CONTEXT =
  /\b(?:project\s+)?(?:deadline|timeline|deliver(?:y|ed)?|launch|go\s+live|release|complete|within)\b/i;
const INCIDENTAL_TIME_CONTEXT =
  /\b(?:reminder|reminders|before\s+(?:membership\s+)?expiry|after\s+expiry|prior\s+to|notice|notification|notifications|grace|trial|billing|renewal|subscription|every\s+\d+\s+days?)\b/i;

const EXCLUSION_TRIGGER =
  /\b(?:exclude|excluded|explicitly\s+exclude|do\s+not\s+(?:include|want|need|support|provide|offer|implement|build)|don't\s+(?:include|want|need|support|provide|offer|implement|build)|not\s+required|not\s+needed|out\s+of\s+scope|without\b|no\s+(?:separate\s+)?[\p{L}\p{N}][\p{L}\p{N}\s-]{1,80})\b/iu;
const FUTURE_TRIGGER =
  /\b(?:phase\s*(?:2|two)|future\s+(?:release|phase|scope)|later\s+phase|deferred|considered\s+later|post-launch)\b/i;
const EXCLUSION_ONLY_SCOPE = /\b(?:we|the\s+system)\s+only\s+(?:support|offer|provide|allow)\s+pickup\b/i;

const ROLE_PATTERNS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /\bgym\s+members?\b/i, label: "Gym Members" },
  { pattern: /\bmembers?\b/i, label: "Members" },
  { pattern: /\breception\s+staff\b/i, label: "Reception Staff" },
  { pattern: /\bstaff\b/i, label: "Staff" },
  { pattern: /\btrainers?\b/i, label: "Trainers" },
  { pattern: /\badministrators?\b|\badmins?\b/i, label: "Administrators" },
  { pattern: /\bgym\s+owners?\b|\bworkshop\s+owners?\b|\bowners?\b/i, label: "Owners" },
  { pattern: /\bcustomers?\b/i, label: "Customers" },
  { pattern: /\bmechanics?\b/i, label: "Mechanics" },
  { pattern: /\bclients?\b/i, label: "Clients" },
  { pattern: /\bpatients?\b/i, label: "Patients" },
  { pattern: /\bdoctors?\b/i, label: "Doctors" },
  { pattern: /\bstudents?\b/i, label: "Students" },
];

/**
 * Extracts deterministic structured project facts (latest explicit budget, latest explicit deadline,
 * scale, target users, current-release exclusions, and future-phase scope) from immutable client source messages.
 */
export function extractStructuredProjectFacts(messages: Array<{ content: string }>): StructuredProjectFacts {
  let explicitBudget: string | null = null;
  let fallbackBudget: string | null = null;
  let explicitTimeline: string | null = null;
  let fallbackTimeline: string | null = null;
  const scaleSet = new Set<string>();
  const targetUserSet = new Set<string>();
  const exclusionSet = new Set<string>();
  const futureSet = new Set<string>();

  for (const message of messages) {
    const text = message.content;
    const explicitInMessage = findExplicitProjectBudget(text);
    if (explicitInMessage) {
      explicitBudget = explicitInMessage;
    }

    for (const match of text.matchAll(SCALE_PATTERN)) {
      const value = match[0].trim().replace(/\s+/g, " ");
      if (value) scaleSet.add(value);
    }

    for (const { pattern, label } of ROLE_PATTERNS) {
      if (pattern.test(text)) {
        // Avoid redundant "Members" if "Gym Members" already matched in same text, or keep canonical roles cleanly
        if (label === "Members" && /\bgym\s+members?\b/i.test(text)) continue;
        targetUserSet.add(label);
      }
    }

    const clauses = text
      .split(/(?<=[.!?])\s+|\n+/)
      .map((s) => s.trim())
      .filter(Boolean);

    for (const clause of clauses) {
      const clean = clause.replace(/\.$/, "").trim();
      if (!clean) continue;

      const isExplicitBudgetClause = EXPLICIT_BUDGET_CONTEXT.test(clean);
      const isIncidentalMoney = INCIDENTAL_MONEY_CONTEXT.test(clean) && !isExplicitBudgetClause;
      for (const match of clean.matchAll(BUDGET_PATTERN)) {
        const value = match[0].trim();
        if (!value) continue;
        if (isExplicitBudgetClause) explicitBudget = value;
        else if (!isIncidentalMoney) fallbackBudget = value;
      }

      const isIncidentalTime = INCIDENTAL_TIME_CONTEXT.test(clean);
      const isExplicitTimeClause = EXPLICIT_TIMELINE_CONTEXT.test(clean) && !isIncidentalTime;
      if (!isIncidentalTime || isExplicitTimeClause) {
        for (const match of clean.matchAll(TIMELINE_PATTERN)) {
          const value = match[1]?.trim();
          if (!value) continue;
          if (isExplicitTimeClause) explicitTimeline = value;
          else if (!isIncidentalTime) fallbackTimeline = value;
        }
      }

      if (FUTURE_TRIGGER.test(clean)) {
        futureSet.add(clean);
      } else if (EXCLUSION_ONLY_SCOPE.test(clean)) {
        // "Pickup only" explicitly excludes delivery while preserving the
        // client's positive scope boundary for downstream plan validation.
        exclusionSet.add("Delivery functionality (pickup only)");
      } else if (EXCLUSION_TRIGGER.test(clean)) {
        const subject = exclusionSubject(clean);
        if (subject) exclusionSet.add(subject);
      }
    }
  }

  return {
    budget: explicitBudget ?? fallbackBudget,
    timeline: explicitTimeline ?? fallbackTimeline,
    scale: Array.from(scaleSet),
    targetUsers: Array.from(targetUserSet),
    exclusions: Array.from(exclusionSet),
    futureScope: Array.from(futureSet),
  };
}

export function exclusionSubjectForValidation(value: string): string {
  const normalized = value
    .replace(/\s*\([^)]*\)\s*$/, "")
    .replace(/\s+(?:is|are)\s+(?:explicitly\s+)?(?:out\s+of\s+scope|excluded).*$/i, "")
    .replace(/[.!?]+$/, "")
    .trim();
  if (EXCLUSION_ONLY_SCOPE.test(normalized)) return "delivery functionality";
  return exclusionSubject(normalized);
}

export function isExplicitExclusionEvidence(quote: string): boolean {
  return extractStructuredProjectFacts([{ content: quote }]).exclusions.length > 0;
}

function exclusionSubject(clause: string): string {
  const normalized = clause.replace(/[.!?]+$/, "").trim();
  const patterns = [
    /^(?:please\s+)?(?:do\s+not|don't|never)\s+(?:include|want|need|support|provide|offer|implement|build)\s+(?:any\s+)?(.+)$/i,
    /^(?:please\s+)?(?:exclude|excluded|explicitly\s+exclude)\s+(.+)$/i,
    /^no\s+(.+)$/i,
    /^(.+?)\s+(?:is|are)\s+(?:explicitly\s+)?out\s+of\s+scope$/i,
    /^(.+?)\s+(?:is|are)\s+not\s+(?:required|needed|supported|included)$/i,
    /^without\s+(.+)$/i,
  ];
  for (const pattern of patterns) {
    const match = normalized.match(pattern);
    const subject = match?.[1]?.trim().replace(/^(?:any|a|an)\s+/i, "");
    if (subject && subject.length > 1) return subject;
  }
  return normalized;
}
