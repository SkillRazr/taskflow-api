import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { percentile } from "../src/metrics/collector.js";
import { startServer } from "./helpers.js";

let stop: (() => Promise<void>) | undefined;
afterEach(async () => {
  if (stop) {
    await stop();
    stop = undefined;
  }
});

describe("Episode 12: percentiles and sanitized metrics", () => {
  it("computes p50, p95 and p99 percentiles accurately", () => {
    const sample = Array.from({ length: 100 }, (_, i) => i + 1);
    assert.equal(percentile(sample, 50), 50);
    assert.equal(percentile(sample, 95), 95);
    assert.equal(percentile(sample, 99), 99);
    assert.equal(percentile([], 99), 0);
  });

  it("exposes sanitized memory, uptime and pool counts on GET /metrics", async () => {
    const srv = await startServer({
      poolStats: () => ({ totalCount: 10, idleCount: 8, waitingCount: 0 }),
    });
    stop = srv.close;

    const res = await fetch(`${srv.baseUrl}/metrics`);
    assert.equal(res.status, 200);
    const body = (await res.json()) as Record<string, unknown>;
    assert.equal(typeof body.uptimeSeconds, "number");
    assert.equal(typeof body.memoryRssMb, "number");
    assert.deepEqual(body.pool, { totalCount: 10, idleCount: 8, waitingCount: 0 });
  });
});
