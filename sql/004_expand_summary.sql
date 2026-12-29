-- Expand phase: additive column safe during rolling deploys alongside `title`.
ALTER TABLE tasks
  ADD COLUMN IF NOT EXISTS summary TEXT;
