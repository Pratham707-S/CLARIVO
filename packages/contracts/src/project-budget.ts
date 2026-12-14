/** Returns the last amount explicitly identified as a budget in this source. */
export function findExplicitProjectBudget(text: string): string | null {
  const matches = text.matchAll(
    /\bbudget\b\s*(?:(?:has\s+(?:increased|decreased)\s+to|is(?:\s+now)?|of|to|at|should\s+be|will\s+be)\s*|[:=]\s*)?((?:₹|\$|€|£|\b(?:INR|USD|EUR|Rs\.?))\s*\d+(?:,\d+)*(?:\.\d{1,2})?(?:\s*(?:k|lakhs?|crores?|cr|million)\b)?)/gi,
  );
  return Array.from(matches).at(-1)?.[1]?.trim() ?? null;
}
