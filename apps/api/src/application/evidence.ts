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
  const quotationTokens = tokens(quotation);
  const descriptionTokens = tokens(description);
  if (descriptionTokens.size === 0) return false;
  const overlap = [...descriptionTokens].filter((token) => quotationTokens.has(token)).length;
  const requiredOverlap = Math.min(2, descriptionTokens.size);
  return overlap >= requiredOverlap && overlap / descriptionTokens.size >= 0.6;
}

function normalizeToken(token: string): string {
  if (token === "availability") return "available";
  if (token.length > 4 && token.endsWith("ies")) return `${token.slice(0, -3)}y`;
  if (token.length > 3 && token.endsWith("s") && !token.endsWith("ss")) return token.slice(0, -1);
  return token;
}
