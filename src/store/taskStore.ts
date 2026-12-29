import { randomUUID } from "node:crypto";
import { NotFoundError } from "../errors/AppError.js";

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

export interface TaskStore {
  list(filters: { status?: TaskStatus; limit: number }): Promise<Task[]>;
  getById(id: string): Promise<Task>;
  create(input: { title: string; priority: TaskPriority }): Promise<Task>;
  update(
    id: string,
    patch: { title?: string; status?: TaskStatus; priority?: TaskPriority }
  ): Promise<Task>;
  remove(id: string): Promise<void>;
}

export class InMemoryTaskStore implements TaskStore {
  private readonly items = new Map<string, Task>();

  async list(filters: { status?: TaskStatus; limit: number }): Promise<Task[]> {
    const all = Array.from(this.items.values());
    const matched = filters.status
      ? all.filter((t) => t.status === filters.status)
      : all;
    return matched.slice(0, filters.limit);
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
    const now = new Date().toISOString();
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
      updatedAt: new Date().toISOString(),
    };
    this.items.set(id, updated);
    return updated;
  }

  async remove(id: string): Promise<void> {
    if (!this.items.delete(id)) throw new NotFoundError("Task", id);
  }
}
