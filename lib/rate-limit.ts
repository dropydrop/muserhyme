export interface RateLimitOptions {
  windowMs?: number;
  maxRequests?: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: number;
}

export const RATE_LIMITS = {
  "/api/analyze": { maxRequests: 30, windowMs: 60_000 },
  "/api/suggest": { maxRequests: 60, windowMs: 60_000 },
  "/api/freestyle/next": { maxRequests: 60, windowMs: 60_000 },
  "/api/blitz/word": { maxRequests: 60, windowMs: 60_000 },
  "/api/blitz/validate": { maxRequests: 120, windowMs: 60_000 },
} as const;

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const DEFAULT_WINDOW_MS = 60_000;
const DEFAULT_MAX_REQUESTS = 120;
const CLEANUP_THRESHOLD = 1000;
const buckets = new Map<string, RateLimitEntry>();

function cleanupExpiredEntries(now: number): void {
  if (buckets.size <= CLEANUP_THRESHOLD) return;
  for (const [key, entry] of buckets) {
    if (entry.resetAt <= now) {
      buckets.delete(key);
    }
  }
}

function resolveOptions(
  route: string,
  options: RateLimitOptions,
): { windowMs: number; maxRequests: number } {
  const configured = Object.prototype.hasOwnProperty.call(RATE_LIMITS, route)
    ? RATE_LIMITS[route as keyof typeof RATE_LIMITS]
    : undefined;
  return {
    windowMs: options.windowMs ?? configured?.windowMs ?? DEFAULT_WINDOW_MS,
    maxRequests:
      options.maxRequests ?? configured?.maxRequests ?? DEFAULT_MAX_REQUESTS,
  };
}

export function checkRateLimit(
  identifier: string,
  route: string,
  options: RateLimitOptions = {},
): RateLimitResult {
  const now = Date.now();
  cleanupExpiredEntries(now);
  const { windowMs, maxRequests } = resolveOptions(route, options);
  const key = `${route}:${identifier}`;
  const entry = buckets.get(key);

  if (!entry || entry.resetAt <= now) {
    const resetAt = now + windowMs;
    buckets.set(key, { count: 1, resetAt });
    return {
      allowed: true,
      remaining: Math.max(0, maxRequests - 1),
      resetAt,
    };
  }

  if (entry.count < maxRequests) {
    entry.count += 1;
    return {
      allowed: true,
      remaining: Math.max(0, maxRequests - entry.count),
      resetAt: entry.resetAt,
    };
  }

  return { allowed: false, remaining: 0, resetAt: entry.resetAt };
}

export function getClientIdentifier(request: Request): string {
  const forwarded = request.headers
    .get("x-forwarded-for")
    ?.split(",")[0]
    ?.trim();
  if (forwarded) return forwarded;
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "unknown";
}

export function createRateLimitResponse(result: RateLimitResult): Response {
  const retryAfter = Math.max(
    1,
    Math.ceil((result.resetAt - Date.now()) / 1000),
  );
  return Response.json(
    {
      error: `Trop de requêtes. Réessayez dans ${retryAfter} secondes.`,
      retryAfter,
    },
    {
      status: 429,
      headers: { "Retry-After": retryAfter.toString() },
    },
  );
}

export function resetRateLimit(): void {
  buckets.clear();
}
