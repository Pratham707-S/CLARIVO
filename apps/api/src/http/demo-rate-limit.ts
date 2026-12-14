import { AppError } from "./errors.js";

type Bucket = { count: number; resetAt: number; active: number };
const windowMs = 10 * 60 * 1000;
const maxRequests = 5;
const maxConcurrent = 2;
const buckets = new Map<string, Bucket>();

export function enterDemoProvisioning(key: string): () => void {
  const now = Date.now();
  const existing = buckets.get(key);
  const bucket = !existing || existing.resetAt <= now ? { count: 0, resetAt: now + windowMs, active: 0 } : existing;
  if (bucket.count >= maxRequests)
    throw new AppError("DEMO_RATE_LIMITED", "Demo access is temporarily rate limited. Try again later.", 429);
  if (bucket.active >= maxConcurrent) throw new AppError("DEMO_BUSY", "Demo access is busy. Try again shortly.", 429);
  bucket.count += 1;
  bucket.active += 1;
  buckets.set(key, bucket);
  return () => {
    const current = buckets.get(key);
    if (current) current.active = Math.max(0, current.active - 1);
  };
}
