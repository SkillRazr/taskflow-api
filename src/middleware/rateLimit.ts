import type { Request, RequestHandler } from "express";

export interface RateLimitOptions {
  windowMs: number;
  maxRequests: number;
  keyFor?: (req: Request) => string;
  now?: () => number;
}

export function createRateLimiter({
  windowMs,
  maxRequests,
  keyFor = (req) => req.ip || "unknown",
  now = Date.now,
}: RateLimitOptions): RequestHandler {
  const hits = new Map<string, number[]>();

  return (req, res, next) => {
    const current = now();
    const cutoff = current - windowMs;
    const key = keyFor(req);
    const recent = (hits.get(key) ?? []).filter((ts) => ts > cutoff);

    if (recent.length >= maxRequests) {
      hits.set(key, recent);
      const retryAfterSec = Math.max(
        1,
        Math.ceil((recent[0] + windowMs - current) / 1000)
      );
      res.setHeader("Retry-After", String(retryAfterSec));
      res.status(429).json({
        error: {
          code: "rate_limited",
          message: `Too many requests. Retry in ${retryAfterSec}s.`,
        },
      });
      return;
    }

    recent.push(current);
    hits.set(key, recent);
    res.setHeader(
      "X-RateLimit-Remaining",
      String(maxRequests - recent.length)
    );
    next();
  };
}
