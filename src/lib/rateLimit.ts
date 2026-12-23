/**
 * Best-effort in-memory rate limiter.
 *
 * NOTE: Serverless instances don't share memory, so this is a per-instance guard
 * — it raises the bar against trivial abuse and runaway LLM cost, but is not a
 * strict global limit. For that, back it with a shared store (e.g. Upstash Redis).
 */

type Entry = { count: number; resetAt: number };

const buckets = new Map<string, Entry>();
const MAX_BUCKETS = 10_000;

export function getClientIp(request: Request): string {
  const xff = request.headers.get('x-forwarded-for');
  if (xff) return xff.split(',')[0].trim();
  return request.headers.get('x-real-ip') || 'unknown';
}

export type RateLimitResult = { ok: boolean; retryAfter: number };

/**
 * Fixed-window limiter. `key` is typically `${route}:${ip}`.
 * Returns { ok:false, retryAfter } (seconds) when the window limit is exceeded.
 */
export function rateLimit(key: string, limit: number, windowMs: number): RateLimitResult {
  const now = Date.now();
  const entry = buckets.get(key);

  if (!entry || now > entry.resetAt) {
    if (buckets.size > MAX_BUCKETS) prune(now);
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true, retryAfter: 0 };
  }

  if (entry.count >= limit) {
    return { ok: false, retryAfter: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)) };
  }

  entry.count++;
  return { ok: true, retryAfter: 0 };
}

/** JSON 429 response with a Retry-After header. */
export function tooManyRequests(retryAfter: number): Response {
  return Response.json(
    { error: 'Too many requests. Please slow down and try again shortly.' },
    { status: 429, headers: { 'Retry-After': String(retryAfter) } }
  );
}

function prune(now: number) {
  for (const [k, v] of buckets) {
    if (now > v.resetAt) buckets.delete(k);
  }
}
