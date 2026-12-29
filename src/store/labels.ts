import type { Queryable } from "./pgTaskStore.js";
import type { Task } from "./taskStore.js";

export interface TaskWithLabels extends Task {
  labels: string[];
}

export async function attachLabels(
  db: Queryable,
  tasks: Task[]
): Promise<TaskWithLabels[]> {
  if (tasks.length === 0) return [];
  const taskIds = tasks.map((t) => t.id);

  const { rows } = await db.query<{ task_id: string; name: string }>(
    `SELECT tl.task_id, l.name
     FROM task_labels tl
     JOIN labels l ON l.id = tl.label_id
     WHERE tl.task_id = ANY($1::uuid[])
     ORDER BY l.name ASC`,
    [taskIds]
  );

  const byTask = new Map<string, string[]>();
  for (const row of rows) {
    const list = byTask.get(row.task_id) ?? [];
    list.push(row.name);
    byTask.set(row.task_id, list);
  }

  return tasks.map((task) => ({
    ...task,
    labels: byTask.get(task.id) ?? [],
  }));
}
