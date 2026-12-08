export interface ExtractedProjectFacts {
  objective: string | null;
  budget: string | null;
  timeline: string | null;
  targetAudience: string[];
  platform: string | null;
  scale: string | null;
}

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
  const budgetMatches = Array.from(
    corpus.matchAll(
      /(?:(?:₹|\$|£|€)\s*\d[\d,]*(?:\.\d+)?|\b(?:Rs\.?|INR|USD|EUR)\s+\d[\d,]*(?:\.\d+)?)(?:\s?(?:k|K|lakhs?|crore)\b)?/gi,
    ),
  );
  const budget = structuredBudget ?? budgetMatches.at(-1)?.[0]?.trim() ?? null;

  const structuredTimeline = asString(factsObj.timeline) ?? asString(content.timeline) ?? asString(content.expectedTimeline);
  const timelineMatches = Array.from(corpus.matchAll(/\b\d+\s+(?:days?|weeks?|months?|years?)\b/gi));
  const timeline = structuredTimeline ?? timelineMatches.at(-1)?.[0]?.trim() ?? null;

  const structuredAudience = [
    ...asStringArray(content.targetAudience),
    ...asStringArray(content.targetUsers),
  ];
  const audienceSet = new Set(structuredAudience);
  if (audienceSet.size === 0) {
    const roleMatches = corpus.match(/\b(members?|trainers?|reception(?:\s+staff)?|gym\s+owners?|admins?|clients?|customers?|students?|patients?|doctors?)\b/gi);
    if (roleMatches) {
      for (const match of roleMatches.slice(0, 4)) {
        const normalized = match.charAt(0).toUpperCase() + match.slice(1).toLowerCase();
        audienceSet.add(normalized);
      }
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
    platform,
    scale,
  };
}
