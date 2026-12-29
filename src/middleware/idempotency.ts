import { createHash } from "node:crypto";
import type { RequestHandler } from "express";
import type { JwtClaims } from "../auth/token.js";
import { AppError } from "../errors/AppError.js";

interface StoredResponse {
  bodyHash: string;
  statusCode: number;
  body: unknown;
}

export function createIdempotencyMiddleware(): RequestHandler {
  const seen = new Map<string, StoredResponse>();

  return (req, res, next) => {
    const key = req.header("idempotency-key")?.trim();
    if (!key) {
      next();
      return;
    }

    const user = res.locals.user as JwtClaims | undefined;
    const owner = user?.sub ?? req.ip ?? "anon";
    const storeKey = `${owner}:${req.method}:${req.baseUrl}${req.path}:${key}`;
    const bodyHash = createHash("sha256")
      .update(JSON.stringify(req.body ?? {}))
      .digest("hex");

    const existing = seen.get(storeKey);
    if (existing) {
      if (existing.bodyHash !== bodyHash) {
        next(
          new AppError(
            422,
            "idempotency_conflict",
            "Idempotency-Key reused with a different request payload"
          )
        );
        return;
      }
      res.setHeader("Idempotency-Replayed", "true");
      res.status(existing.statusCode).json(existing.body);
      return;
    }

    const originalJson = res.json.bind(res);
    res.json = ((payload: unknown) => {
      if (res.statusCode >= 200 && res.statusCode < 300) {
        seen.set(storeKey, {
          bodyHash,
          statusCode: res.statusCode,
          body: payload,
        });
      }
      return originalJson(payload);
    }) as typeof res.json;

    next();
  };
}
