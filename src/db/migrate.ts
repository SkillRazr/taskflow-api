import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import type { Queryable } from "../store/pgTaskStore.js";
import { withTransaction, type ConnectablePool } from "./transaction.js";

export type MigratablePool = Queryable & ConnectablePool;

export async function runMigrations(
  pool: MigratablePool,
  migrationsDir: string
): Promise<string[]> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  const files = (await readdir(migrationsDir))
    .filter((f) => f.endsWith(".sql"))
    .sort();

  const { rows } = await pool.query<{ filename: string }>(
    `SELECT filename FROM schema_migrations`
  );
  const applied = new Set(rows.map((r) => r.filename));
  const ran: string[] = [];

  for (const filename of files) {
    if (applied.has(filename)) continue;
    const sql = await readFile(path.join(migrationsDir, filename), "utf8");
    await withTransaction(pool, async (client) => {
      await client.query(sql);
      await client.query(
        `INSERT INTO schema_migrations (filename) VALUES ($1)`,
        [filename]
      );
    });
    ran.push(filename);
  }

  return ran;
}
