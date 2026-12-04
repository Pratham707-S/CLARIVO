type Attempt = { count: number; resetAt: number };

const windowMs = 15 * 60 * 1000;
const maxFailures = 5;
const attempts = new Map<string, Attempt>();

export function assertLoginAllowed(key: string): void {
  const attempt = attempts.get(key);
  if (!attempt || attempt.resetAt <= Date.now()) {
    attempts.delete(key);
    return;
  }
  if (attempt.count >= maxFailures) throw new Error("LOGIN_RATE_LIMITED");
}

export function recordLoginFailure(key: string): void {
  const now = Date.now();
  const current = attempts.get(key);
  if (!current || current.resetAt <= now) attempts.set(key, { count: 1, resetAt: now + windowMs });
  else current.count += 1;
}

export function clearLoginFailures(key: string): void {
  attempts.delete(key);
}
