import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { afterEach, describe, it } from "node:test";
import type { QueryResult } from "pg";
import { createApp } from "../src/app.js";
import {
  withTransaction,
  type ConnectablePool,
  type TxClient,
} from "../src/db/transaction.js";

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

describe("Episode 5: transactions and optimistic locking", () => {
  it("rolls back and releases client when transaction throws", async () => {
    const log: string[] = [];
    const pool: ConnectablePool = {
      async connect(): Promise<TxClient> {
        return {
          async query(text) {
            log.push(text);
            return { rows: [], rowCount: 0 } as unknown as QueryResult<any>;
          },
          release() {
            log.push("RELEASE");
          },
        };
      },
    };

    await assert.rejects(
      () =>
        withTransaction(pool, async () => {
          throw new Error("boom");
        }),
      /boom/
    );
    assert.deepEqual(log, ["BEGIN", "ROLLBACK", "RELEASE"]);
  });

  it("rejects stale expectedVersion updates with 409 Conflict", async () => {
    const base = await startTestServer();
    const created = (await (
      await fetch(`${base}/api/tasks`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ title: "Locking test" }),
      })
    ).json()) as { task: { id: string; version: number } };
    assert.equal(created.task.version, 1);

    const v2 = await fetch(`${base}/api/tasks/${created.task.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ status: "in_progress", expectedVersion: 1 }),
    });
    assert.equal(v2.status, 200);
    assert.equal(((await v2.json()) as { task: { version: number } }).task.version, 2);

    const stale = await fetch(`${base}/api/tasks/${created.task.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ status: "done", expectedVersion: 1 }),
    });
    assert.equal(stale.status, 409);
  });
});
