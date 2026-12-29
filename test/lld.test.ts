import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { SlidingWindowLimiter } from '../lld/rateLimiter.js';

describe('SlidingWindowLimiter (LLD)', () => {
  it('enforces constructor and key invariants fail-fast', () => {
    assert.throws(() => new SlidingWindowLimiter(0, 1000), RangeError);
    assert.throws(() => new SlidingWindowLimiter(-2, 1000), RangeError);
    assert.throws(() => new SlidingWindowLimiter(1.5, 1000), RangeError);
    assert.throws(() => new SlidingWindowLimiter(3, 0), RangeError);
    assert.throws(() => new SlidingWindowLimiter(3, -10), RangeError);

    const limiter = new SlidingWindowLimiter(2, 1000, () => 1000);
    assert.throws(() => limiter.check(''), TypeError);
  });

  it('allows up to maxRequests inside window, rejects next, and unblocks smoothly as window slides', () => {
    let clock = 10_000;
    const limiter = new SlidingWindowLimiter(3, 1_000, () => clock);

    assert.deepEqual(limiter.check('user-1'), { allowed: true, remaining: 2, retryAfterMs: 0 });
    clock = 10_200;
    assert.deepEqual(limiter.check('user-1'), { allowed: true, remaining: 1, retryAfterMs: 0 });
    clock = 10_600;
    assert.deepEqual(limiter.check('user-1'), { allowed: true, remaining: 0, retryAfterMs: 0 });

    // Blocked at 10_700; oldest hit was at 10_000 and expires at 11_000 -> retryAfterMs = 300
    clock = 10_700;
    assert.deepEqual(limiter.check('user-1'), { allowed: false, remaining: 0, retryAfterMs: 300 });

    // At 11_000, only the 10_000 hit fell out (hits remaining: 10_200, 10_600, plus this new 11_000)
    clock = 11_000;
    assert.deepEqual(limiter.check('user-1'), { allowed: true, remaining: 0, retryAfterMs: 0 });

    // Next request at 11_050 blocks until 10_200 expires at 11_200 -> retryAfterMs = 150
    clock = 11_050;
    assert.deepEqual(limiter.check('user-1'), { allowed: false, remaining: 0, retryAfterMs: 150 });
  });

  it('isolates quotas cleanly across keys', () => {
    let clock = 5_000;
    const limiter = new SlidingWindowLimiter(1, 500, () => clock);

    assert.equal(limiter.check('userA').allowed, true);
    assert.equal(limiter.check('userA').allowed, false);
    assert.equal(limiter.check('userB').allowed, true);

    clock = 5_500;
    assert.equal(limiter.check('userA').allowed, true);
  });
});
