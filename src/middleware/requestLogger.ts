import { randomUUID } from "node:crypto";
import type { RequestHandler } from "express";
import { logContext, logInfo } from "../logging/logger.js";

export function requestLogger({ quiet = false } = {}): RequestHandler {
  return (req, res, next) => {
    const incoming = req.header("x-request-id")?.trim();
    const requestId = incoming || randomUUID();
    res.setHeader("X-Request-Id", requestId);
    const start = process.hrtime.bigint();

    res.on("finish", () => {
      if (quiet) return;
      const durationMs =
        Math.round(Number(process.hrtime.bigint() - start) / 10_000) / 100;
      logInfo("http_request", {
        method: req.method,
        path: req.originalUrl,
        statusCode: res.statusCode,
        durationMs,
      });
    });

    logContext.run({ requestId }, () => next());
  };
}
