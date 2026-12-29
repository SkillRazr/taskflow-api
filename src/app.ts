import express from "express";
import { requireAuth, requireRole } from "./middleware/auth.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { createAuthRouter } from "./routes/auth.routes.js";
import { createTasksRouter } from "./routes/tasks.routes.js";
import { createWebhooksRouter } from "./routes/webhooks.routes.js";
import { InMemoryTaskStore, type TaskStore } from "./store/taskStore.js";
import { InMemoryUserStore, type UserStore } from "./store/userStore.js";

export interface AppOptions {
  store?: TaskStore;
  userStore?: UserStore;
  checkReady?: () => Promise<void>;
  webhookSecret?: string;
  jwtSecret?: string;
}

export function createApp(options: AppOptions = {}) {
  const app = express();
  const jwtSecret = options.jwtSecret ?? "dev-jwt-secret-change-me";
  const userStore = options.userStore ?? new InMemoryUserStore();
  const store = options.store ?? new InMemoryTaskStore();

  app.get("/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  app.get("/ready", async (_req, res) => {
    if (options.checkReady) {
      await options.checkReady();
    }
    res.json({ status: "ready" });
  });

  app.use(
    "/api/webhooks",
    createWebhooksRouter(options.webhookSecret ?? "dev-webhook-secret")
  );

  app.use(express.json({ limit: "100kb" }));

  app.use("/api/auth", createAuthRouter(userStore, jwtSecret));
  app.use("/api/tasks", requireAuth(jwtSecret), createTasksRouter(store));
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
