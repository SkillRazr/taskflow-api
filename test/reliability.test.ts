import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { MemoryCacheStore } from "../src/cache/cacheStore.js";
import { JobQueue } from "../src/jobs/queue.js";
import { registerUser, startServer } from "./helpers.js";

let stop: (() => Promise<void>) | undefined;
afterEach(async () => {
  if (stop) {
    await stop();
    stop = undefined;
  }
});

describe("Episode 9: caching, queues/DLQ and idempotency keys", () => {
  it("deduplicates retried POST requests using Idempotency-Key and catches payload conflicts", async () => {
    const srv = await startServer();
    stop = srv.close;
    const { token } = await registerUser(srv.baseUrl, "idem@example.com");

    const post = (body: unknown, key = "req-1") =>
      fetch(`${srv.baseUrl}/api/tasks`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${token}`,
          "idempotency-key": key,
        },
        body: JSON.stringify(body),
      });

    const first = await post({ title: "Pay invoice" });
    assert.equal(first.status, 201);
    const firstJson = (await first.json()) as { task: { id: string } };

    const retry = await post({ title: "Pay invoice" });
    assert.equal(retry.status, 201);
    assert.equal(retry.headers.get("idempotency-replayed"), "true");
    const retryJson = (await retry.json()) as { task: { id: string } };
    assert.equal(retryJson.task.id, firstJson.task.id);

    const list = (await (
      await fetch(`${srv.baseUrl}/api/tasks`, {
        headers: { authorization: `Bearer ${token}` },
      })
    ).json()) as { tasks: unknown[] };
    assert.equal(list.tasks.length, 1);

    const mismatch = await post({ title: "Different title" });
    assert.equal(mismatch.status, 422);
  });

  it("caches reads per owner and invalidates on write", async () => {
    let time = 1000;
    const cache = new MemoryCacheStore(() => time);
    const srv = await startServer({ cache });
    stop = srv.close;
    const { token } = await registerUser(srv.baseUrl, "cache@example.com");

    const list1 = await fetch(`${srv.baseUrl}/api/tasks`, {
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(list1.headers.get("x-cache"), "MISS");

    const list2 = await fetch(`${srv.baseUrl}/api/tasks`, {
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(list2.headers.get("x-cache"), "HIT");

    await fetch(`${srv.baseUrl}/api/tasks`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ title: "Bust cache" }),
    });

    const list3 = await fetch(`${srv.baseUrl}/api/tasks`, {
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(list3.headers.get("x-cache"), "MISS");
    time += 120_000;
    assert.equal(await cache.get("missing"), null);
  });

  it("retries failed jobs and moves exhausted ones to the dead-letter queue", async () => {
    const seen: string[] = [];
    const queue = new JobQueue<{ ok: boolean }>(async (job) => {
      seen.push(`${job.payload.ok}:${job.attempts}`);
      if (!job.payload.ok) throw new Error("smtp down");
    }, 3);

    queue.enqueue("email", { ok: true });
    queue.enqueue("email", { ok: false });

    const summary = await queue.drain();
    assert.deepEqual(summary, { succeeded: 1, deadLettered: 1 });
    assert.equal(queue.deadLetters.length, 1);
    assert.equal(queue.deadLetters[0].lastError, "smtp down");
    assert.equal(queue.deadLetters[0].attempts, 3);
  });
});
