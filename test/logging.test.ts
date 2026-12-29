import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { formatLogLine, logContext, redact } from "../src/logging/logger.js";
import { startServer } from "./helpers.js";

let stop: (() => Promise<void>) | undefined;
afterEach(async () => {
  if (stop) {
    await stop();
    stop = undefined;
  }
});

describe("Episode 10: structured logging, redaction and request IDs", () => {
  it("redacts passwords, tokens and connection strings recursively", () => {
    const cleaned = redact({
      email: "a@b.com",
      password: "secret",
      nested: { authorization: "Bearer abc", DATABASE_URL: "postgres://..." },
    }) as Record<string, any>;

    assert.equal(cleaned.email, "a@b.com");
    assert.equal(cleaned.password, "[REDACTED]");
    assert.equal(cleaned.nested.authorization, "[REDACTED]");
    assert.equal(cleaned.nested.DATABASE_URL, "[REDACTED]");
  });

  it("isolates requestId across concurrent AsyncLocalStorage runs", async () => {
    const results = await Promise.all([
      logContext.run({ requestId: "req-A" }, async () => {
        await new Promise((r) => setTimeout(r, 15));
        return JSON.parse(formatLogLine("info", "done")) as { requestId: string };
      }),
      logContext.run({ requestId: "req-B" }, async () => {
        await new Promise((r) => setTimeout(r, 5));
        return JSON.parse(formatLogLine("info", "done")) as { requestId: string };
      }),
    ]);

    assert.equal(results[0].requestId, "req-A");
    assert.equal(results[1].requestId, "req-B");
  });

  it("echoes or generates X-Request-Id headers on HTTP responses", async () => {
    const srv = await startServer({ quietLogs: true });
    stop = srv.close;

    const generated = await fetch(`${srv.baseUrl}/health`);
    assert.ok(generated.headers.get("x-request-id"));

    const echoed = await fetch(`${srv.baseUrl}/health`, {
      headers: { "x-request-id": "client-trace-42" },
    });
    assert.equal(echoed.headers.get("x-request-id"), "client-trace-42");
  });
});
