import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { assertSafePublicUrl } from "../src/http/safeFetch.js";
import { startServer } from "./helpers.js";

let stop: (() => Promise<void>) | undefined;
afterEach(async () => {
  if (stop) {
    await stop();
    stop = undefined;
  }
});

describe("Episode 8: rate limiting, CORS and SSRF defense", () => {
  it("rate limits repeated auth attempts with 429 and Retry-After", async () => {
    const srv = await startServer({
      authRateLimit: { windowMs: 60_000, maxRequests: 2 },
    });
    stop = srv.close;

    const hit = () =>
      fetch(`${srv.baseUrl}/api/auth/login`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: "x@y.com", password: "nope" }),
      });

    assert.equal((await hit()).status, 401);
    assert.equal((await hit()).status, 401);

    const limited = await hit();
    assert.equal(limited.status, 429);
    assert.ok(Number(limited.headers.get("retry-after")) >= 1);
  });

  it("sets security headers and enforces CORS origin allowlist", async () => {
    const srv = await startServer({
      corsOrigins: ["https://skillrazr.com"],
    });
    stop = srv.close;

    const trusted = await fetch(`${srv.baseUrl}/health`, {
      headers: { origin: "https://skillrazr.com" },
    });
    assert.equal(
      trusted.headers.get("access-control-allow-origin"),
      "https://skillrazr.com"
    );
    assert.equal(trusted.headers.get("x-frame-options"), "DENY");

    const untrusted = await fetch(`${srv.baseUrl}/health`, {
      headers: { origin: "https://evil.example" },
    });
    assert.equal(untrusted.headers.get("access-control-allow-origin"), null);
  });

  it("blocks loopback, private network and metadata URLs for SSRF", () => {
    for (const bad of [
      "http://127.0.0.1:5432",
      "http://localhost:8080",
      "http://169.254.169.254/latest/meta-data/",
      "http://10.0.0.12/admin",
      "http://192.168.1.1",
      "file:///etc/passwd",
    ]) {
      assert.throws(() => assertSafePublicUrl(bad));
    }
    assert.equal(
      assertSafePublicUrl("https://api.github.com/events").hostname,
      "api.github.com"
    );
  });
});
