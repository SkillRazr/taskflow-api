import type { AddressInfo } from "node:net";
import { createApp, type AppOptions } from "../src/app.js";

export async function startServer(options: AppOptions = {}) {
  const app = createApp({ quietLogs: true, ...options });
  const server = app.listen(0);
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const { port } = server.address() as AddressInfo;
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    async close() {
      await new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve()))
      );
    },
  };
}

export async function registerUser(
  baseUrl: string,
  email: string,
  name = "Learner"
): Promise<{ token: string; userId: string }> {
  const res = await fetch(`${baseUrl}/api/auth/register`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, name, password: "strong-password-123" }),
  });
  const body = (await res.json()) as {
    token: string;
    user: { id: string };
  };
  return { token: body.token, userId: body.user.id };
}
