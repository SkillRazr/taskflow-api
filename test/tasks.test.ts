import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import type { QueryResult } from "pg";
import { PgTaskStore, type Queryable } from "../src/store/pgTaskStore.js";
import { signWebhookPayload } from "../src/webhooks/verifySignature.js";
import { registerUser, startServer } from "./helpers.js";

let stop: (() => Promise<void>) | undefined;
afterEach(async () => {
  if (stop) {
    await stop();
    stop = undefined;
  }
});

describe("Episode 3 & 7: authenticated cursor pagination & webhooks", () => {
  it("paginates owner tasks cleanly with cursors and rejects bad cursors", async () => {
    const srv = await startServer();
    stop = srv.close;
    const { token } = await registerUser(srv.baseUrl, "pat@example.com");

    for (const title of ["Task 1", "Task 2", "Task 3"]) {
      await fetch(`${srv.baseUrl}/api/tasks`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ title }),
      });
    }

    const page1 = (await (
      await fetch(`${srv.baseUrl}/api/tasks?limit=2`, {
        headers: { authorization: `Bearer ${token}` },
      })
    ).json()) as {
      tasks: Array<{ title: string }>;
      page: { hasMore: boolean; nextCursor: string | null };
    };
    assert.equal(page1.tasks.length, 2);
    assert.equal(page1.page.hasMore, true);

    const page2 = (await (
      await fetch(
        `${srv.baseUrl}/api/tasks?limit=2&cursor=${page1.page.nextCursor}`,
        { headers: { authorization: `Bearer ${token}` } }
      )
    ).json()) as {
      tasks: Array<{ title: string }>;
      page: { hasMore: boolean; nextCursor: string | null };
    };
    assert.equal(page2.tasks.length, 1);
    assert.equal(page2.page.hasMore, false);

    const bad = await fetch(`${srv.baseUrl}/api/tasks?cursor=not-base64`, {
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(bad.status, 422);
  });

  it("verifies HMAC-SHA256 webhook signatures on raw payloads", async () => {
    const srv = await startServer({ webhookSecret: "whsec_live" });
    stop = srv.close;
    const raw = JSON.stringify({ event: "task.synced" });
    const sig = signWebhookPayload(raw, "whsec_live");

    const ok = await fetch(`${srv.baseUrl}/api/webhooks/tasks`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-hub-signature-256": sig,
      },
      body: raw,
    });
    assert.equal(ok.status, 200);
  });

  it("computes PgTaskStore nextCursor using limit + 1", async () => {
    const now = new Date("2027-01-13T07:00:00Z");
    const db: Queryable = {
      async query(_text, params) {
        assert.equal(params?.[5], 3);
        return {
          rows: [1, 2, 3].map((i) => ({
            id: `00000000-0000-4000-8000-00000000000${i}`,
            owner_id: "u1",
            title: `Row ${i}`,
            status: "todo",
            priority: "medium",
            version: 1,
            created_at: now,
            updated_at: now,
          })),
          rowCount: 3,
        } as unknown as QueryResult<any>;
      },
    };
    const res = await new PgTaskStore(db).list({ ownerId: "u1", limit: 2 });
    assert.equal(res.tasks.length, 2);
    assert.equal(res.page.hasMore, true);
  });
});
