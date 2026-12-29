import express from "express";
import { errorHandler } from "./middleware/errorHandler.js";
import { createTasksRouter } from "./routes/tasks.routes.js";
import { createWebhooksRouter } from "./routes/webhooks.routes.js";
import { InMemoryTaskStore, type TaskStore } from "./store/taskStore.js";

export interface AppOptions {
  store?: TaskStore;
  checkReady?: () => Promise<void>;
  webhookSecret?: string;
}

export function createApp(options: AppOptions = {}) {
  const app = express();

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

  const store = options.store ?? new InMemoryTaskStore();
  app.use("/api/tasks", createTasksRouter(store));

  app.use((_req, res) => {
    res.status(404).json({
      error: { code: "route_not_found", message: "Endpoint not found" },
    });
  });

  app.use(errorHandler);
  return app;
}
