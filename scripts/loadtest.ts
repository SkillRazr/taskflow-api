import type { AddressInfo } from "node:net";
import { createApp } from "../src/app.js";
import { percentile } from "../src/metrics/collector.js";

const totalRequests = Number(process.env.LOAD_REQUESTS ?? 200);
const concurrency = Number(process.env.LOAD_CONCURRENCY ?? 20);

const app = createApp({ quietLogs: true });
const server = app.listen(0);
await new Promise<void>((resolve) => server.once("listening", resolve));
const { port } = server.address() as AddressInfo;
const baseUrl = `http://127.0.0.1:${port}`;

const latencies: number[] = [];
let errors = 0;
let nextIndex = 0;

async function worker() {
  while (nextIndex < totalRequests) {
    nextIndex += 1;
    const start = performance.now();
    const res = await fetch(`${baseUrl}/health`);
    const elapsed = performance.now() - start;
    latencies.push(elapsed);
    if (!res.ok) errors += 1;
  }
}

const wallStart = performance.now();
await Promise.all(Array.from({ length: concurrency }, () => worker()));
const wallMs = performance.now() - wallStart;

latencies.sort((a, b) => a - b);
console.log(
  JSON.stringify(
    {
      requests: totalRequests,
      concurrency,
      errors,
      rps: Math.round((totalRequests / wallMs) * 1000),
      p50Ms: percentile(latencies, 50),
      p95Ms: percentile(latencies, 95),
      p99Ms: percentile(latencies, 99),
    },
    null,
    2
  )
);

await new Promise<void>((resolve, reject) =>
  server.close((err) => (err ? reject(err) : resolve()))
);
