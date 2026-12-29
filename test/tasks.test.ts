import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { afterEach, describe, it } from "node:test";
import { createApp } from "../src/app.js";
import { loadEnv } from "../src/config/env.js";

let activeServer: ReturnType<ReturnType<typeof createApp>["listen"]> | undefined;

async function startTestServer() {
  const app = createApp();
  activeServer = app.listen(0);
  await new Promise<void>((resolve) => activeServer!.once("listening", resolve));
  const { port } = activeServer.address() as AddressInfo;
  return `http://127.0.0.1:${port}`;
}

afterEach(async () => {
  if (!activeServer) return;
  const server = activeServer;
  activeServer = undefined;
  await new Promise<void>((resolve, reject) =>
    server.close((err) => (err ? reject(err) : resolve()))
  );
});

describe("loadEnv", () => {
  it("parses defaults and rejects invalid PORT", () => {
    const parsed = loadEnv({ PORT: "4000" });
    assert.equal(parsed.PORT, 4000);
    assert.equal(parsed.NODE_ENV, "development");

    assert.throws(
      () => loadEnv({ PORT: "not-a-number" }),
      /Invalid environment configuration/
    );
  });
});

describe("TaskFlow API (Episode 1)", () => {
  it("returns ok from GET /health", async () => {
    const base = await startTestServer();
    const res = await fetch(`${base}/health`);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { status: "ok" });
  });

  it("creates, lists, fetches, updates and deletes tasks cleanly", async () => {
    const base = await startTestServer();

    const createdRes = await fetch(`${base}/api/tasks`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title: "Ship Episode 1", priority: "high" }),
    });
    assert.equal(createdRes.status, 201);
    const created = (await createdRes.json()) as {
      task: { id: string; title: string; status: string; priority: string };
    };
    assert.equal(created.task.title, "Ship Episode 1");
    assert.equal(created.task.status, "todo");
    assert.equal(created.task.priority, "high");

    const listRes = await fetch(`${base}/api/tasks?status=todo&limit=10`);
    assert.equal(listRes.status, 200);
    const listed = (await listRes.json()) as { task?: never; tasks: unknown[] };
    assert.equal(listed.tasks.length, 1);

    const getRes = await fetch(`${base}/api/tasks/${created.task.id}`);
    assert.equal(getRes.status, 200);

    const patchRes = await fetch(`${base}/api/tasks/${created.task.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ status: "done" }),
    });
    assert.equal(patchRes.status, 200);
    const patched = (await patchRes.json()) as { task: { status: string } };
    assert.equal(patched.task.status, "done");

    const delRes = await fetch(`${base}/api/tasks/${created.task.id}`, {
      method: "DELETE",
    });
    assert.equal(delRes.status, 204);

    const missingRes = await fetch(`${base}/api/tasks/${created.task.id}`);
    assert.equal(missingRes.status, 404);
  });

  it("returns 400 on malformed JSON and 422 on invalid input", async () => {
    const base = await startTestServer();

    const badJson = await fetch(`${base}/api/tasks`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: '{"title": "broken"',
    });
    assert.equal(badJson.status, 400);
    assert.equal(((await badJson.json()) as { error: { code: string } }).error.code, "invalid_json");

    const badFields = await fetch(`${base}/api/tasks`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title: "", priority: "urgent" }),
    });
    assert.equal(badFields.status, 422);
    assert.equal(((await badFields.json()) as { error: { code: string } }).error.code, "validation_error");

    const badUuid = await fetch(`${base}/api/tasks/not-a-uuid`);
    assert.equal(badUuid.status, 422);

    const unknownRoute = await fetch(`${base}/does-not-exist`);
    assert.equal(unknownRoute.status, 404);
  });
});
