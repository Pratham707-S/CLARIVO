export type StructuredProjectFacts = {
  budget: string | null;
  timeline: string | null;
  scale: string[];
  exclusions: string[];
  futureScope: string[];
};

const BUDGET_PATTERN =
  /(?:₹|rs\.?\b|inr\b|usd\b|\$|€)\s*\d+(?:,\d+)*(?:\.\d{1,2})?(?:\s*(?:k|lakh|lakhs|cr|crore|m|million)\b)?/gi;
const TIMELINE_PATTERN = /\b(\d+\s+(?:days?|weeks?|months?))\b/gi;
const SCALE_PATTERN =
  /\b(?:approximately\s+|roughly\s+|around\s+|about\s+|up\s+to\s+)?(?:\d[\d,]*|one|two|three|four|five|ten)\s+(?:existing\s+)?(?:gym\s+|bakery\s+|car\s+service\s+)?(?:branch|branches|outlet|outlets|workshop|workshops|restaurant|restaurants|location|locations|member|members|user|users|customer|customers|staff|trainer|trainers)\b/gi;

const EXCLUSION_TRIGGER =
  /\b(?:exclude|explicitly\s+exclude|do\s+not\s+want|don't\s+want|not\s+required|not\s+needed|out\s+of\s+scope|no\s+separate\s+native\s+mobile|no\s+whatsapp|no\s+scheduled\s+automatic)\b/i;
const FUTURE_TRIGGER = /\b(?:phase\s*2|future\s+release|later\s+phase|considered\s+later|post-launch)\b/i;

/**
 * Extracts deterministic structured project facts (latest budget, latest timeline,
 * scale, current-release exclusions, and future-phase scope) from immutable client source messages.
 */
export function extractStructuredProjectFacts(
  messages: Array<{ content: string }>,
): StructuredProjectFacts {
  let budget: string | null = null;
  let timeline: string | null = null;
  const scaleSet = new Set<string>();
  const exclusionSet = new Set<string>();
  const futureSet = new Set<string>();

  for (const message of messages) {
    const text = message.content;

    // Take the latest explicit budget/timeline mention in chronological order
    for (const match of text.matchAll(BUDGET_PATTERN)) {
      const value = match[0].trim();
      if (value) budget = value;
    }
    for (const match of text.matchAll(TIMELINE_PATTERN)) {
      const value = match[1]?.trim();
      if (value) timeline = value;
    }
    for (const match of text.matchAll(SCALE_PATTERN)) {
      const value = match[0].trim().replace(/\s+/g, " ");
      if (value) scaleSet.add(value);
    }

    const clauses = text
      .split(/(?<=[.!?])\s+|\n+/)
      .map((s) => s.trim())
      .filter(Boolean);
    for (const clause of clauses) {
      const clean = clause.replace(/\.$/, "").trim();
      if (!clean) continue;
      if (FUTURE_TRIGGER.test(clean)) {
        futureSet.add(clean);
      } else if (EXCLUSION_TRIGGER.test(clean) || /^no\s+[^.!?]+\b(?:required|needed|in\s+the\s+first\s+release)\b/i.test(clean)) {
        exclusionSet.add(clean);
      }
    }
  }

  return {
    budget,
    timeline,
    scale: Array.from(scaleSet),
    exclusions: Array.from(exclusionSet),
    futureScope: Array.from(futureSet),
  };
}
