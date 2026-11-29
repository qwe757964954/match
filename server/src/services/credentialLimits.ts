const WINDOW_MS = 60_000;
const MAX_FAILURES = 15;
const attempts = new Map<string, { count: number; resetAt: number }>();

setInterval(() => {
  for (const [key, value] of attempts) if (value.resetAt <= Date.now()) attempts.delete(key);
}, WINDOW_MS).unref();

/** Reserve a slot before hashing so concurrent attempts also count toward the limit. */
export function reserveCredentials(ip: string, username?: string) {
  const now = Date.now();
  const keys = [`ip:${ip}`, ...(username ? [`user:${username.toLowerCase()}`] : [])];
  const buckets = keys.map(key => {
    const existing = attempts.get(key);
    if (existing && existing.resetAt > now) return existing;
    return { count: 0, resetAt: now + WINDOW_MS };
  });
  const retryAfter = Math.max(0, ...buckets
    .filter(bucket => bucket.count >= MAX_FAILURES)
    .map(bucket => Math.ceil((bucket.resetAt - now) / 1000)));
  if (retryAfter) return { retryAfter } as const;
  for (const [index, bucket] of buckets.entries()) {
    bucket.count++;
    attempts.set(keys[index], bucket);
  }
  return {
    accepted: () => { for (const bucket of buckets) bucket.count--; },
  } as const;
}
