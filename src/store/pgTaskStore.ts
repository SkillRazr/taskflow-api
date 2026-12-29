import { randomUUID } from "node:crypto";
import type { QueryResult, QueryResultRow } from "pg";
import { ConflictError, NotFoundError } from "../errors/AppError.js";
import type {
  Task,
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
  title: string;
  status: TaskStatus;
  priority: TaskPriority;
  created_at: Date;
  updated_at: Date;
}

const mapRow = (row: TaskRow): Task => ({
  id: row.id,
  title: row.title,
  status: row.status,
  priority: row.priority,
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

  async list(filters: { status?: TaskStatus; limit: number }): Promise<Task[]> {
    const { rows } = await this.db.query<TaskRow>(
      `SELECT id, title, status, priority, created_at, updated_at
       FROM tasks
       WHERE ($1::text IS NULL OR status = $1)
       ORDER BY created_at DESC, id DESC
       LIMIT $2`,
      [filters.status ?? null, filters.limit]
    );
    return rows.map(mapRow);
  }

  async getById(id: string): Promise<Task> {
    const { rows } = await this.db.query<TaskRow>(
      `SELECT id, title, status, priority, created_at, updated_at
       FROM tasks
       WHERE id = $1`,
      [id]
    );
    if (rows.length === 0) throw new NotFoundError("Task", id);
    return mapRow(rows[0]);
  }

  async create(input: {
    title: string;
    priority: TaskPriority;
  }): Promise<Task> {
    const id = randomUUID();
    try {
      const { rows } = await this.db.query<TaskRow>(
        `INSERT INTO tasks (id, title, priority)
         VALUES ($1, $2, $3)
         RETURNING id, title, status, priority, created_at, updated_at`,
        [id, input.title, input.priority]
      );
      return mapRow(rows[0]);
    } catch (err) {
      rethrowConstraint(err);
    }
  }

  async update(
    id: string,
    patch: { title?: string; status?: TaskStatus; priority?: TaskPriority }
  ): Promise<Task> {
    const { rows } = await this.db.query<TaskRow>(
      `UPDATE tasks
       SET title = COALESCE($2, title),
           status = COALESCE($3, status),
           priority = COALESCE($4, priority),
           updated_at = NOW()
       WHERE id = $1
       RETURNING id, title, status, priority, created_at, updated_at`,
      [id, patch.title ?? null, patch.status ?? null, patch.priority ?? null]
    );
    if (rows.length === 0) throw new NotFoundError("Task", id);
    return mapRow(rows[0]);
  }

  async remove(id: string): Promise<void> {
    const result = await this.db.query(`DELETE FROM tasks WHERE id = $1`, [
      id,
    ]);
    if (result.rowCount === 0) throw new NotFoundError("Task", id);
  }
}
