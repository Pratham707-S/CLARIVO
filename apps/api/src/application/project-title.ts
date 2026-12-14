import type { AIProvider } from "../integrations/ai/provider.js";

const DOMAIN_TITLES: Array<[RegExp, string]> = [
  [/\b(tuition|tution|tutoring|coaching class|learning center)\b/i, "Tuition"],
  [/\b(gym|fitness|workout)\b/i, "Gym"],
  [/\b(bakery|cake shop|baking)\b/i, "Bakery"],
  [/\b(clothing|apparel|garment|fashion)\b/i, "Clothing"],
  [/\b(restaurant|cafe|food ordering)\b/i, "Restaurant"],
  [/\b(appointment|booking|salon)\b/i, "Appointment Booking"],
  [/\b(marketplace|multi-vendor)\b/i, "Marketplace"],
];

export function fallbackProjectTitle(idea: string): string {
  const domain = DOMAIN_TITLES.find(([pattern]) => pattern.test(idea))?.[1];
  if (!domain) return "Client Project";
  const product = /\b(app|application|mobile)\b/i.test(idea) ? "App" : "Website";
  return `${domain} ${product}`;
}

export async function titleFromClientEvidence(provider: AIProvider, idea: string): Promise<string> {
  const fallback = fallbackProjectTitle(idea);
  if (!provider.projectTitle || !idea.trim()) return fallback;
  try {
    const title = (await provider.projectTitle(idea))
      .replace(/[\r\n"']/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (!title || title.length > 64 || title.split(" ").length > 7) return fallback;
    const normalizedTitle = title.toLocaleLowerCase();
    const hasEvidenceOverlap = idea
      .toLocaleLowerCase()
      .split(/[^\p{L}\p{N}]+/u)
      .filter((word) => word.length > 3)
      .some((word) => normalizedTitle.includes(word));
    const fallbackDomain = fallback.split(" ").slice(0, -1).join(" ").toLocaleLowerCase();
    const usesKnownDomain = fallback !== "Client Project" && normalizedTitle.includes(fallbackDomain);
    if (!hasEvidenceOverlap && !usesKnownDomain) return fallback;
    return title;
  } catch {
    return fallback;
  }
}
