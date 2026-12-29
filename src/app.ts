import express from "express";
import { errorHandler } from "./middleware/errorHandler.js";
import { createTasksRouter } from "./routes/tasks.routes.js";
import { InMemoryTaskStore, type TaskStore } from "./store/taskStore.js";

export function createApp(store: TaskStore = new InMemoryTaskStore()) {
  const app = express();
  app.use(express.json({ limit: "100kb" }));

  app.get("/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  app.use("/api/tasks", createTasksRouter(store));

  app.use((_req, res) => {
    res.status(404).json({
      error: { code: "route_not_found", message: "Endpoint not found" },
    });
  });

  app.use(errorHandler);
  return app;
}
