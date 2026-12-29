import { randomUUID } from "node:crypto";
import { ConflictError, NotFoundError } from "../errors/AppError.js";
import {
  decodeCursor,
  encodeCursor,
  type TaskCursor,
} from "../pagination/cursor.js";

export type TaskStatus = "todo" | "in_progress" | "done";
export type TaskPriority = "low" | "medium" | "high";

export interface Task {
  id: string;
  ownerId: string;
  title: string;
  status: TaskStatus;
  priority: TaskPriority;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface TaskPage {
  tasks: Task[];
  page: {
    nextCursor: string | null;
    hasMore: boolean;
  };
}

export interface ListTasksFilter {
  ownerId: string;
  status?: TaskStatus;
  q?: string;
  cursor?: string;
  limit: number;
}

export interface TaskPatch {
  title?: string;
  status?: TaskStatus;
  priority?: TaskPriority;
  expectedVersion?: number;
}

export interface TaskStore {
  list(filters: ListTasksFilter): Promise<TaskPage>;
  getById(id: string, ownerId: string): Promise<Task>;
  create(input: {
    ownerId: string;
    title: string;
    priority: TaskPriority;
  }): Promise<Task>;
  update(id: string, ownerId: string, patch: TaskPatch): Promise<Task>;
  remove(id: string, ownerId: string): Promise<void>;
}

const compareDesc = (a: Task, b: Task) => {
  if (a.createdAt !== b.createdAt) {
    return a.createdAt < b.createdAt ? 1 : -1;
  }
  return a.id < b.id ? 1 : a.id > b.id ? -1 : 0;
};

const isBeforeCursor = (task: Task, cursor: TaskCursor) =>
  task.createdAt < cursor.createdAt ||
  (task.createdAt === cursor.createdAt && task.id < cursor.id);

export class InMemoryTaskStore implements TaskStore {
  private readonly items = new Map<string, Task>();
  private tick = 0;

  async list(filters: ListTasksFilter): Promise<TaskPage> {
    const parsedCursor = filters.cursor
      ? decodeCursor(filters.cursor)
      : undefined;
    const search = filters.q?.trim().toLowerCase();

    const matched = Array.from(this.items.values())
      .sort(compareDesc)
      .filter((t) => t.ownerId === filters.ownerId)
      .filter((t) => (!filters.status ? true : t.status === filters.status))
      .filter((t) => (!search ? true : t.title.toLowerCase().includes(search)))
      .filter((t) => (!parsedCursor ? true : isBeforeCursor(t, parsedCursor)));

    const slice = matched.slice(0, filters.limit + 1);
    const hasMore = slice.length > filters.limit;
    const tasks = hasMore ? slice.slice(0, filters.limit) : slice;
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
    const task = this.items.get(id);
    if (!task || task.ownerId !== ownerId) throw new NotFoundError("Task", id);
    return task;
  }

  async create(input: {
    ownerId: string;
    title: string;
    priority: TaskPriority;
  }): Promise<Task> {
    const now = new Date(Date.now() + this.tick++).toISOString();
    const task: Task = {
      id: randomUUID(),
      ownerId: input.ownerId,
      title: input.title,
      status: "todo",
      priority: input.priority,
      version: 1,
      createdAt: now,
      updatedAt: now,
    };
    this.items.set(task.id, task);
    return task;
  }

  async update(id: string, ownerId: string, patch: TaskPatch): Promise<Task> {
    const existing = this.items.get(id);
    if (!existing || existing.ownerId !== ownerId) {
      throw new NotFoundError("Task", id);
    }
    if (
      patch.expectedVersion !== undefined &&
      existing.version !== patch.expectedVersion
    ) {
      throw new ConflictError("Task was modified by another request");
    }
    const { expectedVersion: _ev, ...fields } = patch;
    const updated: Task = {
      ...existing,
      ...fields,
      version: existing.version + 1,
      updatedAt: new Date(Date.now() + this.tick++).toISOString(),
    };
    this.items.set(id, updated);
    return updated;
  }

  async remove(id: string, ownerId: string): Promise<void> {
    const existing = this.items.get(id);
    if (!existing || existing.ownerId !== ownerId) {
      throw new NotFoundError("Task", id);
    }
    this.items.delete(id);
  }
}
