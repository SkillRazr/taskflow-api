import { ValidationError } from "../errors/AppError.js";

export interface TaskCursor {
  createdAt: string;
  id: string;
}

export function encodeCursor(cursor: TaskCursor): string {
  return Buffer.from(JSON.stringify(cursor), "utf8").toString("base64url");
}

export function decodeCursor(raw: string): TaskCursor {
  try {
    const parsed = JSON.parse(
      Buffer.from(raw, "base64url").toString("utf8")
    ) as Partial<TaskCursor>;
    if (
      typeof parsed?.createdAt !== "string" ||
      Number.isNaN(Date.parse(parsed.createdAt)) ||
      typeof parsed?.id !== "string" ||
      parsed.id.length === 0
    ) {
      throw new Error("Invalid cursor fields");
    }
    return { createdAt: parsed.createdAt, id: parsed.id };
  } catch {
    throw new ValidationError("Invalid pagination cursor");
  }
}
