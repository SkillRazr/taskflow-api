import { Router } from "express";
import { z } from "zod";
import type { JwtClaims } from "../auth/token.js";
import { ttlWithJitter, type CacheStore } from "../cache/cacheStore.js";
import { createIdempotencyMiddleware } from "../middleware/idempotency.js";
import { validate } from "../middleware/validate.js";
import type { TaskPage, TaskStore } from "../store/taskStore.js";

const CreateTaskSchema = z.object({
  body: z.object({
    title: z.string().trim().min(1).max(160),
    priority: z.enum(["low", "medium", "high"]).default("medium"),
  }),
  query: z.object({}),
  params: z.object({}),
});

const ListTasksSchema = z.object({
  body: z.undefined().optional(),
  params: z.object({}),
  query: z.object({
    status: z.enum(["todo", "in_progress", "done"]).optional(),
    q: z.string().trim().min(1).max(80).optional(),
    cursor: z.string().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  }),
});

const UpdateTaskSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  query: z.object({}),
  body: z
    .object({
      title: z.string().trim().min(1).max(160).optional(),
      status: z.enum(["todo", "in_progress", "done"]).optional(),
      priority: z.enum(["low", "medium", "high"]).optional(),
      expectedVersion: z.number().int().min(1).optional(),
    })
    .refine(
      (b) =>
        b.title !== undefined ||
        b.status !== undefined ||
        b.priority !== undefined,
      { message: "Provide at least one field to update" }
    ),
});

const IdParamSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  query: z.object({}),
  body: z.undefined().optional(),
});

export function createTasksRouter(store: TaskStore, cache?: CacheStore) {
  const router = Router();
  const idempotent = createIdempotencyMiddleware();

  router.get("/", validate(ListTasksSchema), async (_req, res) => {
    const user = res.locals.user as JwtClaims;
    const { query } = res.locals.input;
    const cacheKey = `tasks:${user.sub}:${query.status ?? ""}:${query.q ?? ""}:${query.cursor ?? ""}:${query.limit}`;

    if (cache) {
      const cached = await cache.get<TaskPage>(cacheKey);
      if (cached) {
        res.setHeader("X-Cache", "HIT");
        res.json(cached);
        return;
      }
    }

    const result = await store.list({ ...query, ownerId: user.sub });
    if (cache) {
      await cache.set(cacheKey, result, ttlWithJitter(30, 10));
      res.setHeader("X-Cache", "MISS");
    }
    res.json(result);
  });

  router.post("/", idempotent, validate(CreateTaskSchema), async (_req, res) => {
    const user = res.locals.user as JwtClaims;
    const { body } = res.locals.input;
    const task = await store.create({ ...body, ownerId: user.sub });
    await cache?.delByPrefix(`tasks:${user.sub}:`);
    res.status(201).json({ task });
  });

  router.get("/:id", validate(IdParamSchema), async (_req, res) => {
    const user = res.locals.user as JwtClaims;
    const { params } = res.locals.input;
    const task = await store.getById(params.id, user.sub);
    res.json({ task });
  });

  router.patch("/:id", validate(UpdateTaskSchema), async (_req, res) => {
    const user = res.locals.user as JwtClaims;
    const { params, body } = res.locals.input;
    const task = await store.update(params.id, user.sub, body);
    await cache?.delByPrefix(`tasks:${user.sub}:`);
    res.json({ task });
  });

  router.delete("/:id", validate(IdParamSchema), async (_req, res) => {
    const user = res.locals.user as JwtClaims;
    const { params } = res.locals.input;
    await store.remove(params.id, user.sub);
    await cache?.delByPrefix(`tasks:${user.sub}:`);
    res.status(204).end();
  });

  return router;
}
