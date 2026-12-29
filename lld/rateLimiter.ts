export interface LimitResult {
  /** Whether this request is permitted under the quota. */
  allowed: boolean;
  /** Remaining requests allowed inside the active sliding window. */
  remaining: number;
  /** Milliseconds until the oldest in-window request expires when blocked; 0 when allowed. */
  retryAfterMs: number;
}

/**
 * Per-key sliding-window log rate limiter with injectable clock for deterministic unit tests.
 */
export class SlidingWindowLimiter {
  private readonly hits = new Map<string, number[]>();

  constructor(
    private readonly maxRequests: number,
    private readonly windowMs: number,
    private readonly now: () => number = () => Date.now(),
  ) {
    if (!Number.isInteger(maxRequests) || maxRequests <= 0) {
      throw new RangeError('maxRequests must be a positive integer');
    }
    if (!Number.isFinite(windowMs) || windowMs <= 0) {
      throw new RangeError('windowMs must be a positive finite number');
    }
  }

  /**
   * Evaluate and record one request for `key` at the current timestamp.
   */
  check(key: string): LimitResult {
    if (typeof key !== 'string' || key.length === 0) {
      throw new TypeError('key must be a non-empty string');
    }

    const current = this.now();
    const cutoff = current - this.windowMs;
    const active = (this.hits.get(key) ?? []).filter((ts) => ts > cutoff);

    if (active.length >= this.maxRequests) {
      this.hits.set(key, active);
      const oldest = active[0]!;
      return {
        allowed: false,
        remaining: 0,
        retryAfterMs: Math.max(1, oldest + this.windowMs - current),
      };
    }

    active.push(current);
    this.hits.set(key, active);

    return {
      allowed: true,
      remaining: this.maxRequests - active.length,
      retryAfterMs: 0,
    };
  }
}
