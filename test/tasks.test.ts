import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { afterEach, describe, it } from "node:test";
import type { QueryResult } from "pg";
import { createApp } from "../src/app.js";
import { PgTaskStore, type Queryable } from "../src/store/pgTaskStore.js";
import { signWebhookPayload } from "../src/webhooks/verifySignature.js";

let activeServer: ReturnType<ReturnType<typeof createApp>["listen"]> | undefined;

async function startTestServer(webhookSecret = "whsec_test") {
  const app = createApp({ webhookSecret });
  activeServer = app.listen(0);
  await new Promise<void>((resolve) => activeServer!.once("listening", resolve));
  const { port } = activeServer.address() as AddressInfo;
  return `http://127.0.0.1:${port}`;
}

afterEach(async () => {
  if (!activeServer) return;
  const server = activeServer;
  activeServer = undefined;
  await new Promise<void>((resolve, reject) =>
    server.close((err) => (err ? reject(err) : resolve()))
  );
});

describe("Episode 3: cursor pagination & webhooks", () => {
  it("paginates tasks cleanly with cursors and rejects bad cursors", async () => {
    const base = await startTestServer();
    for (const title of ["Task 1", "Task 2", "Task 3"]) {
      await fetch(`${base}/api/tasks`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ title }),
      });
    }

    const page1 = (await (
      await fetch(`${base}/api/tasks?limit=2`)
    ).json()) as {
      tasks: Array<{ title: string }>;
      page: { hasMore: boolean; nextCursor: string | null };
    };
    assert.equal(page1.tasks.length, 2);
    assert.equal(page1.page.hasMore, true);
    assert.ok(page1.page.nextCursor);

    const page2 = (await (
      await fetch(`${base}/api/tasks?limit=2&cursor=${page1.page.nextCursor}`)
    ).json()) as {
      tasks: Array<{ title: string }>;
      page: { hasMore: boolean; nextCursor: string | null };
    };
    assert.equal(page2.tasks.length, 1);
    assert.equal(page2.page.hasMore, false);
    assert.equal(page2.page.nextCursor, null);

    const bad = await fetch(`${base}/api/tasks?cursor=not-base64`);
    assert.equal(bad.status, 422);
  });

  it("verifies HMAC-SHA256 webhook signatures on raw payloads", async () => {
    const base = await startTestServer("whsec_live");
    const raw = JSON.stringify({ event: "task.synced" });
    const sig = signWebhookPayload(raw, "whsec_live");

    const ok = await fetch(`${base}/api/webhooks/tasks`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-hub-signature-256": sig,
      },
      body: raw,
    });
    assert.equal(ok.status, 200);

    const bad = await fetch(`${base}/api/webhooks/tasks`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-hub-signature-256": "sha256=deadbeef",
      },
      body: raw,
    });
    assert.equal(bad.status, 401);
  });

  it("computes PgTaskStore nextCursor using limit + 1", async () => {
    const now = new Date("2027-01-13T07:00:00Z");
    const db: Queryable = {
      async query(_text, params) {
        assert.equal(params?.[4], 3);
        return {
          rows: [1, 2, 3].map((i) => ({
            id: `00000000-0000-4000-8000-00000000000${i}`,
            title: `Row ${i}`,
            status: "todo",
            priority: "medium",
            created_at: now,
            updated_at: now,
          })),
          rowCount: 3,
        } as unknown as QueryResult<any>;
      },
    };
    const res = await new PgTaskStore(db).list({ limit: 2 });
    assert.equal(res.tasks.length, 2);
    assert.equal(res.page.hasMore, true);
    assert.ok(res.page.nextCursor);
  });
});
