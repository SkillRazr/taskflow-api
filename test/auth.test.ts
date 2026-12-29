import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { hashPassword, verifyPassword } from "../src/auth/password.js";
import { signJwt, verifyJwt } from "../src/auth/token.js";
import { registerUser, startServer } from "./helpers.js";

let stop: (() => Promise<void>) | undefined;
afterEach(async () => {
  if (stop) {
    await stop();
    stop = undefined;
  }
});

describe("Episode 7: auth, JWT and IDOR defense", () => {
  it("hashes passwords with per-user salts using scrypt", async () => {
    const h1 = await hashPassword("secret-123");
    const h2 = await hashPassword("secret-123");
    assert.notEqual(h1, h2);
    assert.equal(await verifyPassword("secret-123", h1), true);
    assert.equal(await verifyPassword("wrong", h1), false);
  });

  it("rejects expired or tampered JWT tokens", () => {
    const token = signJwt(
      { sub: "u1", email: "a@b.com", role: "member" },
      "sec",
      60,
      1000
    );
    assert.equal(verifyJwt(token, "sec", 1030).sub, "u1");
    assert.throws(() => verifyJwt(token, "sec", 1060));
    assert.throws(() => verifyJwt(token, "wrong-secret", 1030));
  });

  it("blocks unauthenticated requests, RBAC violations and IDOR across users", async () => {
    const srv = await startServer({ jwtSecret: "sec" });
    stop = srv.close;

    assert.equal((await fetch(`${srv.baseUrl}/api/tasks`)).status, 401);

    const alice = await registerUser(srv.baseUrl, "alice@example.com", "Alice");
    const bob = await registerUser(srv.baseUrl, "bob@example.com", "Bob");

    const createRes = await fetch(`${srv.baseUrl}/api/tasks`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${alice.token}`,
      },
      body: JSON.stringify({ title: "Alice private task" }),
    });
    const { task } = (await createRes.json()) as { task: { id: string } };

    // Bob cannot read or delete Alice's task (IDOR blocked).
    const bobGet = await fetch(`${srv.baseUrl}/api/tasks/${task.id}`, {
      headers: { authorization: `Bearer ${bob.token}` },
    });
    assert.equal(bobGet.status, 404);

    const bobDel = await fetch(`${srv.baseUrl}/api/tasks/${task.id}`, {
      method: "DELETE",
      headers: { authorization: `Bearer ${bob.token}` },
    });
    assert.equal(bobDel.status, 404);

    // Members cannot access admin routes.
    const adminPing = await fetch(`${srv.baseUrl}/api/admin/ping`, {
      headers: { authorization: `Bearer ${alice.token}` },
    });
    assert.equal(adminPing.status, 403);
  });
});
