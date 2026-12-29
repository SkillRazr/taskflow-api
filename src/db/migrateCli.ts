import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadEnv } from "../config/env.js";
import { createPool } from "./pool.js";
import { runMigrations } from "./migrate.js";

const env = loadEnv();
const pool = createPool(env.DATABASE_URL);
const here = path.dirname(fileURLToPath(import.meta.url));
const sqlDir = path.resolve(here, "../../sql");

try {
  const applied = await runMigrations(pool, sqlDir);
  console.log(
    applied.length ? `Applied: ${applied.join(", ")}` : "Schema up to date."
  );
} finally {
  await pool.end();
}
