import { randomUUID } from "node:crypto";
import { NotFoundError } from "../errors/AppError.js";
import {
  decodeCursor,
  encodeCursor,
  type TaskCursor,
} from "../pagination/cursor.js";

export type TaskStatus = "todo" | "in_progress" | "done";
export type TaskPriority = "low" | "medium" | "high";

export interface Task {
  id: string;
  title: string;
  status: TaskStatus;
  priority: TaskPriority;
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
  status?: TaskStatus;
  q?: string;
  cursor?: string;
  limit: number;
}

export interface TaskStore {
  list(filters: ListTasksFilter): Promise<TaskPage>;
  getById(id: string): Promise<Task>;
  create(input: { title: string; priority: TaskPriority }): Promise<Task>;
  update(
    id: string,
    patch: { title?: string; status?: TaskStatus; priority?: TaskPriority }
  ): Promise<Task>;
  remove(id: string): Promise<void>;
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

  async getById(id: string): Promise<Task> {
    const task = this.items.get(id);
    if (!task) throw new NotFoundError("Task", id);
    return task;
  }

  async create(input: {
    title: string;
    priority: TaskPriority;
  }): Promise<Task> {
    const now = new Date(Date.now() + this.tick++).toISOString();
    const task: Task = {
      id: randomUUID(),
      title: input.title,
      status: "todo",
      priority: input.priority,
      createdAt: now,
      updatedAt: now,
    };
    this.items.set(task.id, task);
    return task;
  }

  async update(
    id: string,
    patch: { title?: string; status?: TaskStatus; priority?: TaskPriority }
  ): Promise<Task> {
    const existing = this.items.get(id);
    if (!existing) throw new NotFoundError("Task", id);
    const updated: Task = {
      ...existing,
      ...patch,
      updatedAt: new Date(Date.now() + this.tick++).toISOString(),
    };
    this.items.set(id, updated);
    return updated;
  }

  async remove(id: string): Promise<void> {
    if (!this.items.delete(id)) throw new NotFoundError("Task", id);
  }
}
