import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { loadEnv } from "../src/config/env.js";
import { startServer } from "./helpers.js";

let stop: (() => Promise<void>) | undefined;
afterEach(async () => {
  if (stop) {
    await stop();
    stop = undefined;
  }
});

describe("Episode 11: production config and readiness probe", () => {
  it("requires explicit JWT_SECRET in production", () => {
    assert.throws(
      () =>
        loadEnv({
          NODE_ENV: "production",
          DATABASE_URL: "postgresql://u:p@localhost:5432/db",
        }),
      /JWT_SECRET/
    );
    const ok = loadEnv({
      NODE_ENV: "production",
      DATABASE_URL: "postgresql://u:p@localhost:5432/db",
      JWT_SECRET: "a-real-production-secret-32-chars",
    });
    assert.equal(ok.NODE_ENV, "production");
  });

  it("returns 503 on /ready when database check fails", async () => {
    const srv = await startServer({
      checkReady: async () => {
        throw new Error("db unreachable");
      },
    });
    stop = srv.close;

    assert.equal((await fetch(`${srv.baseUrl}/health`)).status, 200);
    assert.equal((await fetch(`${srv.baseUrl}/ready`)).status, 503);
  });
});
