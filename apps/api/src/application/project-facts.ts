export type StructuredProjectFacts = {
  budget: string | null;
  timeline: string | null;
  scale: string[];
  exclusions: string[];
};

const BUDGET_PATTERN = /(?:₹|rs\.?|inr|usd|\$|€)\s*\d+(?:,\d+)*(?:\.\d{1,2})?(?:\s*(?:k|lakh|lakhs|cr|crore|m|million))?/i;
const TIMELINE_PATTERN =
  /(?:within|in|launch\s+within|deadline\s+of|ready\s+in)\s+(\d+\s+(?:days?|weeks?|months?))/i;
const SCALE_PATTERN =
  /\b(?:approximately\s+|around\s+|up\s+to\s+)?(?:\d+|one|two|three|four|five|ten)\s+(?:gym\s+)?(?:branch|branches|location|locations|member|members|user|users|customer|customers|staff|trainer|trainers)\b/gi;
const EXCLUSION_SENTENCE_PATTERN =
  /(?:^|[.!?]\s+)([^.!?]*(?:\bno\s+[^.!?]+\b(?:required|needed)\b|\bnot\s+required\b|\bphase\s*2\b|\bfuture\s+release\b|\bout\s+of\s+scope\b)[^.!?]*)/gi;

/**
 * Extracts deterministic structured project facts (budget, timeline, scale, exclusions)
 * from immutable client source messages without inventing unsupported values.
 */
export function extractStructuredProjectFacts(
  messages: Array<{ content: string }>,
): StructuredProjectFacts {
  let budget: string | null = null;
  let timeline: string | null = null;
  const scaleSet = new Set<string>();
  const exclusionSet = new Set<string>();

  for (const message of messages) {
    const text = message.content;
    if (!budget) {
      const budgetMatch = text.match(BUDGET_PATTERN);
      if (budgetMatch) budget = budgetMatch[0].trim();
    }
    if (!timeline) {
      const timelineMatch = text.match(TIMELINE_PATTERN);
      if (timelineMatch?.[1]) timeline = timelineMatch[1].trim();
    }
    for (const match of text.matchAll(SCALE_PATTERN)) {
      const value = match[0].trim().replace(/\s+/g, " ");
      if (value) scaleSet.add(value);
    }
    for (const match of text.matchAll(EXCLUSION_SENTENCE_PATTERN)) {
      const sentence = match[1]?.trim();
      if (sentence) exclusionSet.add(sentence.replace(/\.$/, ""));
    }
  }

  return {
    budget,
    timeline,
    scale: Array.from(scaleSet),
    exclusions: Array.from(exclusionSet),
  };
}
