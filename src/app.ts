import express from "express";
import { MemoryCacheStore, type CacheStore } from "./cache/cacheStore.js";
import { metricsSnapshot, type PoolStats } from "./metrics/collector.js";
import { requireAuth, requireRole } from "./middleware/auth.js";
import { errorHandler } from "./middleware/errorHandler.js";
import {
  createRateLimiter,
  type RateLimitOptions,
} from "./middleware/rateLimit.js";
import { requestLogger } from "./middleware/requestLogger.js";
import { securityHeaders } from "./middleware/securityHeaders.js";
import { createAuthRouter } from "./routes/auth.routes.js";
import { createTasksRouter } from "./routes/tasks.routes.js";
import { createWebhooksRouter } from "./routes/webhooks.routes.js";
import { InMemoryTaskStore, type TaskStore } from "./store/taskStore.js";
import { InMemoryUserStore, type UserStore } from "./store/userStore.js";

export interface AppOptions {
  store?: TaskStore;
  userStore?: UserStore;
  cache?: CacheStore;
  checkReady?: () => Promise<void>;
  poolStats?: () => PoolStats;
  webhookSecret?: string;
  jwtSecret?: string;
  corsOrigins?: string[];
  authRateLimit?: RateLimitOptions;
  quietLogs?: boolean;
}

export function createApp(options: AppOptions = {}) {
  const app = express();
  app.set("trust proxy", 1);
  app.use(requestLogger({ quiet: options.quietLogs ?? process.env.NODE_ENV === "test" }));
  app.use(securityHeaders(options.corsOrigins ?? []));

  const jwtSecret = options.jwtSecret ?? "dev-jwt-secret-change-me";
  const userStore = options.userStore ?? new InMemoryUserStore();
  const store = options.store ?? new InMemoryTaskStore();
  const cache = options.cache ?? new MemoryCacheStore();

  app.get("/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  app.get("/ready", async (_req, res) => {
    try {
      if (options.checkReady) {
        await options.checkReady();
      }
      res.json({ status: "ready" });
    } catch {
      res.status(503).json({ status: "not_ready" });
    }
  });

  app.get("/metrics", (_req, res) => {
    res.json(metricsSnapshot(options.poolStats));
  });

  app.use(
    "/api/webhooks",
    createWebhooksRouter(options.webhookSecret ?? "dev-webhook-secret")
  );

  app.use(express.json({ limit: "100kb" }));

  const authLimiter = createRateLimiter(
    options.authRateLimit ?? { windowMs: 60_000, maxRequests: 60 }
  );
  app.use("/api/auth", authLimiter, createAuthRouter(userStore, jwtSecret));

  app.use(
    "/api/tasks",
    requireAuth(jwtSecret),
    createTasksRouter(store, cache)
  );
  app.get(
    "/api/admin/ping",
    requireAuth(jwtSecret),
    requireRole("admin"),
    (_req, res) => {
      res.json({ admin: true });
    }
  );

  app.use((_req, res) => {
    res.status(404).json({
      error: { code: "route_not_found", message: "Endpoint not found" },
    });
  });

  app.use(errorHandler);
  return app;
}
