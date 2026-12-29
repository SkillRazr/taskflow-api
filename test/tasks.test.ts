import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { afterEach, describe, it } from "node:test";
import type { QueryResult } from "pg";
import { createApp } from "../src/app.js";
import { loadEnv } from "../src/config/env.js";
import { ConflictError, NotFoundError } from "../src/errors/AppError.js";
import { PgTaskStore, type Queryable } from "../src/store/pgTaskStore.js";

let activeServer: ReturnType<ReturnType<typeof createApp>["listen"]> | undefined;

async function startTestServer() {
  const app = createApp();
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

describe("loadEnv", () => {
  it("requires valid DATABASE_URL and PORT", () => {
    const parsed = loadEnv({
      PORT: "4000",
      DATABASE_URL: "postgresql://taskflow:taskflow@localhost:5432/taskflow",
    });
    assert.equal(parsed.PORT, 4000);

    assert.throws(
      () => loadEnv({ PORT: "4000" }),
      /DATABASE_URL/
    );
  });
});

describe("TaskFlow API routes", () => {
  it("supports health, readiness and task CRUD", async () => {
    const base = await startTestServer();
    assert.equal((await fetch(`${base}/health`)).status, 200);
    assert.equal((await fetch(`${base}/ready`)).status, 200);

    const createdRes = await fetch(`${base}/api/tasks`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title: "Wire PostgreSQL", priority: "high" }),
    });
    assert.equal(createdRes.status, 201);
    const { task } = (await createdRes.json()) as {
      task: { id: string; status: string };
    };

    const patchRes = await fetch(`${base}/api/tasks/${task.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ status: "done" }),
    });
    assert.equal(patchRes.status, 200);

    const delRes = await fetch(`${base}/api/tasks/${task.id}`, {
      method: "DELETE",
    });
    assert.equal(delRes.status, 204);
  });
});

describe("PgTaskStore", () => {
  it("uses parameterized queries and maps rows cleanly", async () => {
    const calls: Array<{ text: string; params: unknown[] | undefined }> = [];
    const now = new Date("2027-01-03T06:00:00Z");
    const db: Queryable = {
      async query(text, params) {
        calls.push({ text, params });
        return {
          rows: [
            {
              id: "11111111-1111-4111-8111-111111111111",
              title: "Learn indexes",
              status: "todo",
              priority: "medium",
              created_at: now,
              updated_at: now,
            },
          ],
          rowCount: 1,
        } as unknown as QueryResult<any>;
      },
    };
    const store = new PgTaskStore(db);
    const tasks = await store.list({ status: "todo", limit: 10 });
    assert.equal(tasks.length, 1);
    assert.equal(tasks[0].createdAt, now.toISOString());
    assert.deepEqual(calls[0].params, ["todo", 10]);
    assert.match(calls[0].text, /\$1::text IS NULL OR status = \$1/);
  });

  it("maps SQLSTATE 23505 to ConflictError and missing deletes to NotFoundError", async () => {
    const duplicateDb: Queryable = {
      async query() {
        const err = new Error("duplicate") as Error & { code: string };
        err.code = "23505";
        throw err;
      },
    };
    await assert.rejects(
      () => new PgTaskStore(duplicateDb).create({ title: "Dup", priority: "low" }),
      ConflictError
    );

    const emptyDb: Queryable = {
      async query() {
        return { rows: [], rowCount: 0 } as unknown as QueryResult<any>;
      },
    };
    await assert.rejects(
      () => new PgTaskStore(emptyDb).remove("11111111-1111-4111-8111-111111111111"),
      NotFoundError
    );
  });
});
