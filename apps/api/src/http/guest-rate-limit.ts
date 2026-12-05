import { AppError } from "./errors.js";

type Bucket = { count: number; resetAt: number; active: number };
const windowMs = 10 * 60 * 1000;
const maxRequests = 10;
const maxConcurrent = 2;
const buckets = new Map<string, Bucket>();

export function enterGuestAnalysis(key: string): () => void {
  const now = Date.now();
  const bucket = buckets.get(key);
  const current = !bucket || bucket.resetAt <= now ? { count: 0, resetAt: now + windowMs, active: 0 } : bucket;
  if (current.count >= maxRequests)
    throw new AppError("GUEST_RATE_LIMITED", "Guest analysis is temporarily rate limited. Try again later.", 429);
  if (current.active >= maxConcurrent)
    throw new AppError("GUEST_ANALYSIS_BUSY", "Guest analysis is busy. Try again shortly.", 429);
  current.count += 1;
  current.active += 1;
  buckets.set(key, current);
  return () => {
    const latest = buckets.get(key);
    if (latest) latest.active = Math.max(0, latest.active - 1);
  };
}
