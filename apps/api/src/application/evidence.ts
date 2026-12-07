import { createHash } from "node:crypto";
import type { EvidenceCandidate } from "@clarivo/contracts";
import type { AnalysisSourceMessage } from "../integrations/ai/provider.js";

export type EvidenceValidation = {
  status: "VALID" | "INVALID";
  semanticSupport: boolean;
  sourceContentHash: string;
  reason?: string;
};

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
  ]);
  const tokens = (text: string) =>
    new Set(
      (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter((token) => token.length > 2 && !stopWords.has(token)),
    );
  const descriptionTokens = tokens(description);
  return [...tokens(quotation)].some((token) => descriptionTokens.has(token));
}
