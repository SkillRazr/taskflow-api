import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import type { QueryResult } from "pg";
import { runMigrations, type MigratablePool } from "../src/db/migrate.js";
import type { TxClient } from "../src/db/transaction.js";

describe("Episode 6: forward-only migration runner", () => {
  it("applies only pending .sql files in sorted order", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "taskflow-mig-"));
    try {
      await writeFile(path.join(dir, "002_second.sql"), "CREATE TABLE b();");
      await writeFile(path.join(dir, "001_first.sql"), "CREATE TABLE a();");
      await writeFile(path.join(dir, "notes.txt"), "ignore me");

      const applied = new Set(["001_first.sql"]);
      const executed: string[] = [];

      const pool: MigratablePool = {
        async query(text) {
          if (text.includes("SELECT filename")) {
            return {
              rows: Array.from(applied).map((filename) => ({ filename })),
              rowCount: applied.size,
            } as unknown as QueryResult<any>;
          }
          return { rows: [], rowCount: 0 } as unknown as QueryResult<any>;
        },
        async connect(): Promise<TxClient> {
          return {
            async query(text, params) {
              executed.push(text);
              if (text.includes("INSERT INTO schema_migrations") && params?.[0]) {
                applied.add(String(params[0]));
              }
              return { rows: [], rowCount: 0 } as unknown as QueryResult<any>;
            },
            release() {},
          };
        },
      };

      const ran1 = await runMigrations(pool, dir);
      assert.deepEqual(ran1, ["002_second.sql"]);
      assert.ok(executed.some((s) => s.includes("CREATE TABLE b()")));

      const ran2 = await runMigrations(pool, dir);
      assert.deepEqual(ran2, []);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
