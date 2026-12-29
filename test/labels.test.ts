import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { QueryResult } from "pg";
import { attachLabels } from "../src/store/labels.js";
import type { Queryable } from "../src/store/pgTaskStore.js";
import type { Task } from "../src/store/taskStore.js";

describe("Episode 4: batch label loading without N+1", () => {
  it("runs exactly 1 batch query regardless of task count, and 0 when empty", async () => {
    let queryCount = 0;
    const db: Queryable = {
      async query(_text, params) {
        queryCount += 1;
        assert.equal((params?.[0] as string[]).length, 25);
        return {
          rows: [
            { task_id: "id-0", name: "backend" },
            { task_id: "id-0", name: "urgent" },
            { task_id: "id-4", name: "sql" },
          ],
          rowCount: 3,
        } as unknown as QueryResult<any>;
      },
    };

    assert.deepEqual(await attachLabels(db, []), []);
    assert.equal(queryCount, 0);

    const tasks: Task[] = Array.from({ length: 25 }, (_, i) => ({
      id: `id-${i}`,
      title: `Task ${i}`,
      status: "todo",
      priority: "medium",
      createdAt: "2027-01-20T07:00:00.000Z",
      updatedAt: "2027-01-20T07:00:00.000Z",
    }));

    const enriched = await attachLabels(db, tasks);
    assert.equal(queryCount, 1);
    assert.deepEqual(enriched[0].labels, ["backend", "urgent"]);
    assert.deepEqual(enriched[4].labels, ["sql"]);
    assert.deepEqual(enriched[1].labels, []);
  });
});
