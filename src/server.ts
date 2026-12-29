import { createApp } from "./app.js";
import { loadEnv } from "./config/env.js";
import { createPool } from "./db/pool.js";
import { PgTaskStore } from "./store/pgTaskStore.js";

const env = loadEnv();
const pool = createPool(env.DATABASE_URL);
const store = new PgTaskStore(pool);
const corsOrigins = env.CORS_ORIGINS.split(",")
  .map((o) => o.trim())
  .filter(Boolean);

const app = createApp({
  store,
  jwtSecret: env.JWT_SECRET,
  webhookSecret: env.WEBHOOK_SECRET,
  corsOrigins,
  checkReady: async () => {
    await pool.query("SELECT 1");
  },
  poolStats: () => ({
    totalCount: pool.totalCount,
    idleCount: pool.idleCount,
    waitingCount: pool.waitingCount,
  }),
});

const server = app.listen(env.PORT, () => {
  console.log(`${env.APP_NAME} listening on http://localhost:${env.PORT}`);
});

function shutdown(signal: string) {
  console.log(`Received ${signal}, closing HTTP server...`);
  server.close(async () => {
    await pool.end();
    console.log("Server and Postgres pool closed cleanly.");
    process.exit(0);
  });
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
