import { findExplicitProjectBudget } from "@clarivo/contracts";

export interface ExtractedProjectFacts {
  objective: string | null;
  budget: string | null;
  timeline: string | null;
  targetAudience: string[];
  exclusions: string[];
  futureScope: string[];
  platform: string | null;
  scale: string | null;
}

const BUDGET_PATTERN =
  /(?:₹|\$|£|€|\b(?:rs\.?|inr|usd|eur)\b)\s*\d+(?:,\d+)*(?:\.\d{1,2})?(?:\s*(?:k|K|lakhs?|crore)\b)?/gi;
const TIMELINE_PATTERN = /\b(\d+\s+(?:days?|weeks?|months?|years?))\b/gi;
const EXPLICIT_BUDGET_CONTEXT = /\b(?:total\s+)?(?:project\s+)?budget\b|\bestimated\s+(?:budget|cost)\b/i;
const INCIDENTAL_MONEY_CONTEXT =
  /\b(?:cod|cash\s+on\s+delivery|up\s+to|above|below|per\s+order|minimum|maximum|membership\s+fee|monthly\s+fee|plan\s+price)\b/i;
const EXPLICIT_TIMELINE_CONTEXT =
  /\b(?:project\s+)?(?:deadline|timeline|deliver(?:y|ed)?|launch|go\s+live|release|complete|within)\b/i;
const INCIDENTAL_TIME_CONTEXT =
  /\b(?:reminder|reminders|before\s+(?:membership\s+)?expiry|after\s+expiry|prior\s+to|notice|notification|notifications|grace|trial|billing|renewal|subscription|membership\s+duration|every\s+\d+\s+days?)\b/i;
const EXCLUSION_TRIGGER =
  /\b(?:exclude|excluded|explicitly\s+exclude|do\s+not\s+want|don't\s+want|do\s+not\s+need|don't\s+need|do\s+not\s+support|not\s+required|not\s+needed|out\s+of\s+scope|without\b|no\s+(?:separate\s+)?(?:native\s+mobile|mobile\s+app|sms|whatsapp|debit|credit|scheduled\s+automatic))\b/i;
const FUTURE_TRIGGER =
  /\b(?:phase\s*(?:2|two)|future\s+(?:release|phase|scope)|later\s+phase|deferred|considered\s+later|post-launch)\b/i;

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

function asString(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : null;
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
}

/**
 * Reconciles structured project facts from canonical brief content, requirements,
 * and recorded client messages without inventing missing values.
 */
export function extractRecordedProjectFacts(params: {
  briefContent?: Record<string, unknown> | null;
  requirements?: Array<{ description: string }>;
  messages?: Array<{ content: string }>;
}): ExtractedProjectFacts {
  const content = params.briefContent ?? {};
  const corpus = [
    asString(content.objective),
    asString(content.projectObjective),
    asString(content.summary),
    asString(content.projectSummary),
    ...(params.messages ?? []).map((m) => m.content),
    ...(params.requirements ?? []).map((r) => r.description),
  ]
    .filter((item): item is string => Boolean(item))
    .join(" ");

  const objective =
    asString(content.objective) ??
    asString(content.projectObjective) ??
    asString(content.projectSummary) ??
    asString(content.summary) ??
    null;

  const factsObj =
    content.structuredFacts && typeof content.structuredFacts === "object" && !Array.isArray(content.structuredFacts)
      ? (content.structuredFacts as Record<string, unknown>)
      : {};

  const structuredBudget = asString(factsObj.budget) ?? asString(content.budget) ?? asString(content.estimatedBudget);
  const structuredTimeline =
    asString(factsObj.timeline) ?? asString(content.timeline) ?? asString(content.expectedTimeline);

  let explicitBudget: string | null = null;
  let fallbackBudget: string | null = null;
  let explicitTimeline: string | null = null;
  let fallbackTimeline: string | null = null;
  const exclusionSet = new Set<string>([
    ...asStringArray(factsObj.exclusions),
    ...asStringArray(content.exclusions),
    ...asStringArray(content.outOfScope),
  ]);
  const futureSet = new Set<string>([
    ...asStringArray(factsObj.futureScope),
    ...asStringArray(content.futureScope),
  ]);

  const messageSources =
    (params.messages ?? []).length > 0
      ? (params.messages ?? []).map((m) => m.content)
      : [corpus];

  for (const source of messageSources) {
    const clauses = source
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

      if ((params.messages ?? []).length > 0) {
        if (FUTURE_TRIGGER.test(clean)) {
          futureSet.add(clean);
        } else if (
          EXCLUSION_TRIGGER.test(clean) ||
          /^no\s+[^.!?]+\b(?:required|needed|in\s+the\s+first\s+release|supported|allowed)\b/i.test(clean)
        ) {
          exclusionSet.add(clean);
        }
      }
    }
  }

  const latestExplicitClientBudget = (params.messages ?? []).reduce<string | null>(
    (acc, message) => findExplicitProjectBudget(message.content) ?? acc,
    null,
  );
  const explicitScopeBudget = (params.requirements ?? []).reduce<string | null>(
    (acc, requirement) => findExplicitProjectBudget(requirement.description) ?? acc,
    null,
  );
  const budget =
    latestExplicitClientBudget ??
    structuredBudget ??
    explicitScopeBudget ??
    findExplicitProjectBudget(objective ?? "") ??
    explicitBudget ??
    fallbackBudget;
  const timeline = structuredTimeline ?? explicitTimeline ?? fallbackTimeline;

  const audienceSet = new Set<string>([
    ...asStringArray(factsObj.targetUsers),
    ...asStringArray(content.targetAudience),
    ...asStringArray(content.targetUsers),
  ]);
  for (const { pattern, label } of ROLE_PATTERNS) {
    if (pattern.test(corpus)) {
      if (label === "Members" && /\bgym\s+members?\b/i.test(corpus)) continue;
      audienceSet.add(label);
    }
  }

  const structuredPlatform = asString(content.platform) ?? asString(content.targetPlatform);
  const platformHits: string[] = [];
  if (/\bweb(?:\s+app|\s+portal|\s+application)?\b/i.test(corpus)) platformHits.push("Web Application");
  if (/\bmobile(?:\s+app)?|ios|android\b/i.test(corpus)) platformHits.push("Mobile");
  if (/\bdesktop\b/i.test(corpus)) platformHits.push("Desktop");
  const platform = structuredPlatform ?? (platformHits.length > 0 ? Array.from(new Set(platformHits)).join(" + ") : null);

  const branchMatch = corpus.match(/\b\d+\s+(?:branches|locations|centers|gyms|stores|clinics)\b/i);
  const usersMatch = corpus.match(/\b\d[\d,]*\+?\s+(?:users|members|customers|clients|staff|students)\b/i);
  const scaleParts = [branchMatch?.[0], usersMatch?.[0]].filter((v): v is string => Boolean(v));
  const scale = scaleParts.length > 0 ? scaleParts.join(" · ") : null;

  return {
    objective,
    budget,
    timeline,
    targetAudience: Array.from(audienceSet),
    exclusions: Array.from(exclusionSet),
    futureScope: Array.from(futureSet),
    platform,
    scale,
  };
}
