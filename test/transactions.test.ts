import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import type { QueryResult } from "pg";
import {
  withTransaction,
  type ConnectablePool,
  type TxClient,
} from "../src/db/transaction.js";
import { registerUser, startServer } from "./helpers.js";

let stop: (() => Promise<void>) | undefined;
afterEach(async () => {
  if (stop) {
    await stop();
    stop = undefined;
  }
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
    const srv = await startServer();
    stop = srv.close;
    const { token } = await registerUser(srv.baseUrl, "lock@example.com");

    const created = (await (
      await fetch(`${srv.baseUrl}/api/tasks`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ title: "Locking test" }),
      })
    ).json()) as { task: { id: string; version: number } };
    assert.equal(created.task.version, 1);

    const v2 = await fetch(`${srv.baseUrl}/api/tasks/${created.task.id}`, {
      method: "PATCH",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ status: "in_progress", expectedVersion: 1 }),
    });
    assert.equal(v2.status, 200);
    assert.equal(((await v2.json()) as { task: { version: number } }).task.version, 2);

    const stale = await fetch(`${srv.baseUrl}/api/tasks/${created.task.id}`, {
      method: "PATCH",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ status: "done", expectedVersion: 1 }),
    });
    assert.equal(stale.status, 409);
  });
});
