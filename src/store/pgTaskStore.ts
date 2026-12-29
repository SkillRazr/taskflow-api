import { randomUUID } from "node:crypto";
import type { QueryResult, QueryResultRow } from "pg";
import { ConflictError, NotFoundError } from "../errors/AppError.js";
import { decodeCursor, encodeCursor } from "../pagination/cursor.js";
import type {
  ListTasksFilter,
  Task,
  TaskPage,
  TaskPatch,
  TaskPriority,
  TaskStatus,
  TaskStore,
} from "./taskStore.js";

export interface Queryable {
  query<R extends QueryResultRow = QueryResultRow>(
    text: string,
    params?: unknown[]
  ): Promise<QueryResult<R>>;
}

interface TaskRow {
  id: string;
  owner_id: string | number;
  title: string;
  status: TaskStatus;
  priority: TaskPriority;
  version: number;
  created_at: Date;
  updated_at: Date;
}

const mapRow = (row: TaskRow): Task => ({
  id: row.id,
  ownerId: String(row.owner_id ?? ""),
  title: row.title,
  status: row.status,
  priority: row.priority,
  version: row.version ?? 1,
  createdAt: row.created_at.toISOString(),
  updatedAt: row.updated_at.toISOString(),
});

function rethrowConstraint(err: unknown): never {
  const code = (err as { code?: string })?.code;
  if (code === "23505") {
    throw new ConflictError("Resource already exists");
  }
  if (code === "23503") {
    throw new NotFoundError("Referenced record", "unknown");
  }
  throw err;
}

export class PgTaskStore implements TaskStore {
  constructor(private readonly db: Queryable) {}

  async list(filters: ListTasksFilter): Promise<TaskPage> {
    const cursor = filters.cursor ? decodeCursor(filters.cursor) : null;
    const { rows } = await this.db.query<TaskRow>(
      `SELECT id, user_id AS owner_id, title, status, priority, version, created_at, updated_at
       FROM tasks
       WHERE user_id = $1
         AND ($2::text IS NULL OR status = $2)
         AND ($3::text IS NULL OR title ILIKE '%' || $3 || '%')
         AND (
           $4::timestamptz IS NULL
           OR (created_at, id) < ($4::timestamptz, $5::uuid)
         )
       ORDER BY created_at DESC, id DESC
       LIMIT $6`,
      [
        filters.ownerId,
        filters.status ?? null,
        filters.q ?? null,
        cursor?.createdAt ?? null,
        cursor?.id ?? null,
        filters.limit + 1,
      ]
    );
    const hasMore = rows.length > filters.limit;
    const tasks = (hasMore ? rows.slice(0, filters.limit) : rows).map(mapRow);
    const last = tasks[tasks.length - 1];
    return {
      tasks,
      page: {
        hasMore,
        nextCursor:
          hasMore && last
            ? encodeCursor({ createdAt: last.createdAt, id: last.id })
            : null,
      },
    };
  }

  async getById(id: string, ownerId: string): Promise<Task> {
    const { rows } = await this.db.query<TaskRow>(
      `SELECT id, user_id AS owner_id, title, status, priority, version, created_at, updated_at
       FROM tasks
       WHERE id = $1 AND user_id = $2`,
      [id, ownerId]
    );
    if (rows.length === 0) throw new NotFoundError("Task", id);
    return mapRow(rows[0]);
  }

  async create(input: {
    ownerId: string;
    title: string;
    priority: TaskPriority;
  }): Promise<Task> {
    const id = randomUUID();
    try {
      const { rows } = await this.db.query<TaskRow>(
        `INSERT INTO tasks (id, user_id, title, priority)
         VALUES ($1, $2, $3, $4)
         RETURNING id, user_id AS owner_id, title, status, priority, version, created_at, updated_at`,
        [id, input.ownerId, input.title, input.priority]
      );
      return mapRow(rows[0]);
    } catch (err) {
      rethrowConstraint(err);
    }
  }

  async update(id: string, ownerId: string, patch: TaskPatch): Promise<Task> {
    const { rows } = await this.db.query<TaskRow>(
      `UPDATE tasks
       SET title = COALESCE($3, title),
           status = COALESCE($4, status),
           priority = COALESCE($5, priority),
           version = version + 1,
           updated_at = NOW()
       WHERE id = $1 AND user_id = $2
         AND ($6::int IS NULL OR version = $6)
       RETURNING id, user_id AS owner_id, title, status, priority, version, created_at, updated_at`,
      [
        id,
        ownerId,
        patch.title ?? null,
        patch.status ?? null,
        patch.priority ?? null,
        patch.expectedVersion ?? null,
      ]
    );
    if (rows.length === 0) {
      if (patch.expectedVersion !== undefined) {
        await this.getById(id, ownerId);
        throw new ConflictError("Task was modified by another request");
      }
      throw new NotFoundError("Task", id);
    }
    return mapRow(rows[0]);
  }

  async remove(id: string, ownerId: string): Promise<void> {
    const result = await this.db.query(
      `DELETE FROM tasks WHERE id = $1 AND user_id = $2`,
      [id, ownerId]
    );
    if (result.rowCount === 0) throw new NotFoundError("Task", id);
  }
}
