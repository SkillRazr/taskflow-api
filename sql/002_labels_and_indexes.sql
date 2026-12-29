CREATE TABLE IF NOT EXISTS labels (
  id BIGSERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE CHECK (char_length(trim(name)) BETWEEN 1 AND 40)
);

CREATE TABLE IF NOT EXISTS task_labels (
  task_id UUID NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  label_id BIGINT NOT NULL REFERENCES labels(id) ON DELETE CASCADE,
  PRIMARY KEY (task_id, label_id)
);

CREATE INDEX IF NOT EXISTS idx_tasks_active_priority
  ON tasks (priority, created_at DESC)
  WHERE status <> 'done';

CREATE INDEX IF NOT EXISTS idx_task_labels_task_id
  ON task_labels (task_id);
