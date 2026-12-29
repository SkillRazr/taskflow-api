import { AsyncLocalStorage } from "node:async_hooks";

export interface LogContext {
  requestId: string;
  userId?: string;
}

export const logContext = new AsyncLocalStorage<LogContext>();

const SENSITIVE_KEYS = new Set([
  "password",
  "passwordhash",
  "authorization",
  "token",
  "secret",
  "database_url",
  "jwt_secret",
]);

export function redact(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redact);
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = SENSITIVE_KEYS.has(k.toLowerCase()) ? "[REDACTED]" : redact(v);
    }
    return out;
  }
  return value;
}

export function formatLogLine(
  level: "info" | "error",
  message: string,
  fields: Record<string, unknown> = {}
): string {
  const ctx = logContext.getStore();
  return JSON.stringify({
    level,
    time: new Date().toISOString(),
    ...(ctx ? { requestId: ctx.requestId, ...(ctx.userId ? { userId: ctx.userId } : {}) } : {}),
    message,
    ...(redact(fields) as Record<string, unknown>),
  });
}

export function logInfo(message: string, fields: Record<string, unknown> = {}) {
  console.log(formatLogLine("info", message, fields));
}

export function logError(message: string, fields: Record<string, unknown> = {}) {
  console.error(formatLogLine("error", message, fields));
}
