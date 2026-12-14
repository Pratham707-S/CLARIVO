import { createHash } from "node:crypto";
import type { EvidenceCandidate } from "@clarivo/contracts";
import type { AnalysisSourceMessage } from "../integrations/ai/provider.js";

export type EvidenceValidation = {
  status: "VALID" | "INVALID";
  semanticSupport: boolean;
  sourceContentHash: string;
  reason?: string;
};

export function hasSufficientEvidence(
  validations: Array<Pick<EvidenceValidation, "status" | "semanticSupport">>,
): boolean {
  return (
    validations.length > 0 &&
    validations.every((validation) => validation.status === "VALID" && validation.semanticSupport)
  );
}

export function evidenceAdjustedClassification<T extends string>(
  classification: T,
  validations: Array<Pick<EvidenceValidation, "status" | "semanticSupport">>,
): T | "UNCLEAR" {
  return classification === "CONFIRMED" && !hasSufficientEvidence(validations) ? "UNCLEAR" : classification;
}

/** Resolve only a unique exact quotation; ambiguous or missing quotes stay invalid. */
export function resolveEvidenceOffsets(candidate: EvidenceCandidate, message: AnalysisSourceMessage | undefined) {
  if (!message) return candidate;
  const characters = Array.from(message.content);
  const quotationCharacters = Array.from(candidate.quotation);
  const matches: number[] = [];
  for (let index = 0; index <= characters.length - quotationCharacters.length; index += 1)
    if (quotationCharacters.every((character, offset) => characters[index + offset] === character)) matches.push(index);
  if (matches.length !== 1) return candidate;
  const startOffset = matches[0]!;
  const endOffset = startOffset + quotationCharacters.length;
  const current = characters.slice(candidate.startOffset, candidate.endOffset).join("");
  return current === candidate.quotation ? candidate : { ...candidate, startOffset, endOffset };
}

export function validateEvidence(
  candidate: EvidenceCandidate,
  message: AnalysisSourceMessage | undefined,
  description: string,
): EvidenceValidation {
  if (!message) return invalid("Source message does not belong to this project.");
  const sourceContentHash = hashContent(message.content);
  const characters = Array.from(message.content);
  if (
    candidate.startOffset < 0 ||
    candidate.endOffset <= candidate.startOffset ||
    candidate.endOffset > characters.length
  )
    return invalid("Unicode offsets are outside the source message.", sourceContentHash);
  const extracted = characters.slice(candidate.startOffset, candidate.endOffset).join("");
  if (extracted !== candidate.quotation)
    return invalid("The quotation does not match the supplied Unicode offsets.", sourceContentHash);
  if (!meaningfulTokenOverlap(candidate.quotation, description))
    return invalid("The quotation does not lexically support the requirement interpretation.", sourceContentHash);
  return { status: "VALID", semanticSupport: true, sourceContentHash };
}

export function hashContent(content: string): string {
  return createHash("sha256").update(content).digest("hex");
}

function invalid(reason: string, sourceContentHash = ""): EvidenceValidation {
  return { status: "INVALID", semanticSupport: false, sourceContentHash, reason };
}

function meaningfulTokenOverlap(quotation: string, description: string): boolean {
  const stopWords = new Set([
    "the",
    "and",
    "for",
    "with",
    "that",
    "this",
    "from",
    "must",
    "should",
    "will",
    "allow",
    "have",
    "into",
    "are",
    "is",
    "to",
    "of",
    "a",
    "an",
    "can",
    "could",
    "may",
    "might",
    "able",
    "let",
    "support",
    "provide",
    "enable",
    "include",
    "includes",
    "including",
    "website",
    "web",
    "application",
    "app",
    "service",
    "services",
    "users",
    "user",
    "customers",
    "customer",
    "system",
    "platform",
  ]);
  const tokens = (text: string) =>
    new Set(
      (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])
        .map(normalizeToken)
        .filter((token) => token.length > 2 && !stopWords.has(token)),
    );
  const descriptionTokens = tokens(description);
  if (descriptionTokens.size === 0) return false;

  const quotationTokens = tokens(quotation);
  const overlap = [...descriptionTokens].filter((token) => quotationTokens.has(token)).length;
  const requiredOverlap = Math.min(2, descriptionTokens.size);
  if (overlap < requiredOverlap || overlap / descriptionTokens.size < 0.6) return false;

  // A quote and a compound requirement may each contain several facts (for
  // example, “online payments only; cash on delivery is not supported”). Match
  // each assertion independently so one positive clause cannot validate its
  // negative sibling or vice versa.
  const sourceClauses = splitEvidenceClauses(quotation);
  const descriptionClauses = splitRequirementClauses(description);
  for (const descriptionClause of descriptionClauses) {
    const clauseTokens = tokens(descriptionClause);
    if (clauseTokens.size === 0) continue;
    const descriptionPolarity = polarityOf(descriptionClause);
    if (descriptionPolarity === "AMBIGUOUS") return false;
    const supported = sourceClauses.some((sourceClause) => {
      const sourceTokens = tokens(sourceClause);
      const matching = [...clauseTokens].filter((token) => sourceTokens.has(token)).length;
      const minimum = Math.min(2, clauseTokens.size);
      if (matching < minimum || matching / clauseTokens.size < 0.5) return false;
      const sourcePolarity = polarityOf(sourceClause);
      return sourcePolarity === descriptionPolarity;
    });
    if (!supported) return false;
  }
  return descriptionClauses.length > 0;
}

type Polarity = "POSITIVE" | "NEGATIVE" | "CONDITIONAL" | "AMBIGUOUS";

function splitEvidenceClauses(text: string): string[] {
  const normalized = text.normalize("NFKC").replace(/\bnot\s+only\b([\s\S]*?)\bbut\s+also\b/giu, "$1 and");
  return normalized
    .split(/[.!?;\n]+|\b(?:but|however|whereas|while)\b/iu)
    .map((clause) => clause.trim())
    .filter(Boolean);
}

function splitRequirementClauses(text: string): string[] {
  const clauses: string[] = [];
  for (const clause of splitEvidenceClauses(text)) {
    const parts = clause.split(/\s+(?:and|but also|aur|और|तथा)\s+/iu);
    if (parts.length === 1) {
      clauses.push(clause);
      continue;
    }
    // Split a conjunction when it joins a positive assertion to an explicit
    // exclusion; preserve ordinary lists and ranges such as “9 AM and 7 PM”.
    const polarities = parts.map((part) => polarityOf(part));
    if (new Set(polarities).size > 1) clauses.push(...parts);
    else clauses.push(clause);
  }
  return clauses;
}

function polarityOf(text: string): Polarity {
  const normalized = text.normalize("NFKC").toLocaleLowerCase();
  const compact = normalized.replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  if (!compact) return "AMBIGUOUS";

  // Conditions are intentionally conservative: a feature that depends on a
  // future event or decision cannot serve as unconditional confirmation.
  if (/\b(?:maybe|perhaps|might|possibly|not sure|unsure)\b/u.test(compact)) return "AMBIGUOUS";
  if (
    /\b(?:if|when)\b.{0,48}\b(?:budget|resources|needed|required|available|possible)\b/u.test(compact) ||
    /\b(?:budget|resources)\b.{0,48}\b(?:if|when|allow|permit)\b/u.test(compact)
  )
    return "AMBIGUOUS";
  if (
    /\b(?:if|unless|depending|subject to|only when|in case|when)\b/u.test(compact) ||
    /\bwithin\s+\d+\s*(?:hours?|days?|weeks?|months?|h|d)\b/u.test(compact) ||
    ["जब", "अगर", "यदि", "जब तक"].some((marker) => compact.includes(marker))
  )
    return "CONDITIONAL";

  // Treat common English/Hinglish/Hindi negation as scoped polarity. Repeated
  // negation is ambiguous unless it is the idiomatic “not only … but also”.
  const positiveIdioms = /\bnot only\b[\s\S]*\bbut also\b/u.test(normalized);
  if (/\bnot\s+(?:impossible|incompatible|unavailable|uncommon|unlikely|unnecessary|without)\b/u.test(normalized))
    return "AMBIGUOUS";
  const contractionNegation =
    /\b(?:don['’]t|doesn['’]t|didn['’]t|can['’]t|couldn['’]t|won['’]t|wouldn['’]t|shouldn['’]t|isn['’]t|aren['’]t|wasn['’]t|weren['’]t|haven['’]t|hasn['’]t|hadn['’]t)\b/u.test(
      normalized,
    );
  const negativePatterns = [
    /\b(?:no|not|never|without|exclude|excluded|excluding|omit|omitted|remove|removed|avoid|disallow|unsupported|out of scope)\b/u,
    /\b(?:do|does|did|can|could|will|would|should|must|is|are|was|were|have|has|had|wo|wouldn|shouldn|couldn|can)\s+n['’]?t\b/u,
    /\b(?:nahi|nahin|mat|na)\b/u,
    /(?:नहीं|नही|मत|बिना)/u,
  ];
  const lexicalNegations = (
    compact.match(
      /\b(?:no|not|never|without|exclude|excluded|excluding|omit|omitted|remove|removed|avoid|disallow|unsupported|nahi|nahin|mat|na)\b/gu,
    ) ?? []
  ).length;
  const scriptNegations = (compact.match(/(?:नहीं|नही|मत|बिना)/gu) ?? []).length;
  const contractedNegations = contractionNegation ? 1 : 0;
  const negativeHits = lexicalNegations + scriptNegations + contractedNegations;
  if (positiveIdioms) return "POSITIVE";
  if (negativeHits > 1) return "AMBIGUOUS";
  if (negativeHits === 1 || negativePatterns.some((pattern) => pattern.test(compact))) return "NEGATIVE";

  // Weak language does not establish a firm implementation fact.
  if (/\b(maybe|perhaps|might|could|possibly|not sure|unsure|शायद|हो सकता)\b/u.test(compact)) return "AMBIGUOUS";
  return "POSITIVE";
}

function normalizeToken(token: string): string {
  if (token === "availability") return "available";
  if (token.length > 4 && token.endsWith("ies")) return `${token.slice(0, -3)}y`;
  if (token.length > 3 && token.endsWith("s") && !token.endsWith("ss")) return token.slice(0, -1);
  return token;
}
