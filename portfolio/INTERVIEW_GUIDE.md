# TaskFlow API — Backend Interview & Portfolio Guide

Use this guide alongside [Episode 13 (Bonus)](https://skillrazr.com/backend-ready-fresher/13) to turn your hands-on work in `SkillRazr/taskflow-api` into crisp resume bullets, system walkthroughs, and STAR engineering stories.

---

## 1. Resume Bullets (Adapt With Your Real Local Numbers)

- Built **TaskFlow API**, a production-style Node.js + TypeScript + PostgreSQL task service with cursor pagination, HMAC webhook verification, optimistic concurrency control (`409 Conflict`), and `scrypt` + JWT RBAC authentication.
- Eliminated N+1 label queries (`1 + N` -> `2` round-trips using batched `ANY($1::uuid[])` lookups and partial/composite PostgreSQL indexes) and prevented lost updates via `SELECT ... FOR UPDATE` transactions and integer `version` CAS checks.
- Implemented idempotency keys (`Idempotency-Key`), bounded-retry background job queue with a Dead Letter Queue (DLQ), `AsyncLocalStorage` redacted JSON logging (`X-Request-Id`), SSRF-safe outbound HTTP (`safeFetch`), Prometheus `/metrics`, and a multi-stage non-root Docker + CI pipeline.

---

## 2. Four-Minute Whiteboard Architecture Walkthrough

1. **Request entry (`0:00-0:45`):** Request hits HTTP server -> `requestLogger` attaches/echoes `X-Request-Id` inside `AsyncLocalStorage` -> `securityHeaders` + IP/user `createRateLimiter` enforce edge protections -> `/healthz` (liveness) vs `/ready` (DB readiness `503` on failure).
2. **Auth & validation (`0:45-1:30`):** Route middleware validates HS256 JWT (`requireAuth`) and role (`requireRole`), parses & rejects unknown fields cleanly into typed `400` validation errors, and scopes task reads/writes strictly by `owner_id`.
3. **Reads & writes (`1:30-2:45`):** List queries use keyset cursor pagination (`(created_at, id)` composite index) instead of slow `OFFSET`, plus batched `attachLabels`. Mutations run inside `withTransaction` (`BEGIN` / `COMMIT` / `ROLLBACK`), enforcing `version` optimistic locking (`409 Conflict`) and `Idempotency-Key` replay safety.
4. **Async, webhooks & observability (`2:45-4:00`):** Incoming webhooks verify HMAC-SHA256 signatures with `timingSafeEqual`. Outbound notifications go through `safeFetch` (SSRF IP blocking + timeout/jittered retry) or `JobQueue` (bounded attempts + DLQ). Every request updates `/metrics` counters and duration histograms and emits structured logs with secrets redacted.

---

## 3. Ready-Made STAR Engineering Stories

### Story A — Eliminating Lost Updates & Double-Spending
- **Situation:** Concurrent `PATCH` requests or retried credit transfers could read stale state and overwrite each other (`last-write-wins` corruption).
- **Task:** Guarantee atomic balance transfers and conflict-free concurrent task edits without sacrificing throughput.
- **Action:** Wrapped transfers in PostgreSQL transactions with row locks (`withTransaction`) and added a `version` column (`UPDATE ... WHERE id = $1 AND version = $2`) on task updates, paired with `Idempotency-Key` storage on retried `POST` requests.
- **Result:** Concurrent conflicting updates deterministically return `409 Conflict` instead of silently clobbering data, verified under `test/transactions.test.ts` and `test/reliability.test.ts`.

### Story B — Fixing N+1 Queries & Slow Deep Pagination
- **Situation:** Attaching labels inside a loop triggered `1 + N` database queries per page, while `OFFSET` pagination degraded linearly on deep pages.
- **Task:** Keep list latency flat as task volume grows.
- **Action:** Replaced per-task queries with a single batched `ANY($1::uuid[])` lookup (`src/store/labels.ts`) and switched pagination to opaque `(created_at, id)` keyset cursors (`src/pagination/cursor.ts`) backed by matching composite indexes (`sql/002_labels_and_indexes.sql`).
- **Result:** Constant `2` queries per page regardless of page size or cursor depth.

### Story C — Fail-Closed Webhooks, Auth & SSRF Hardening
- **Situation:** Standard internet-facing APIs fail on subtle security bugs: timing leaks on signature comparison, plain equality checks on user IDs (IDOR), or attacker-supplied webhook URLs probing `169.254.169.254`.
- **Task:** Enforce defense-in-depth across inbound webhooks, authentication, and outbound HTTP calls.
- **Action:** Used `crypto.scrypt` + timing-safe comparison for passwords/HMAC webhooks, enforced `owner_id` scoping in the store layer, required strong `JWT_SECRET` in production config (`src/config/env.ts`), and built `safeFetch` (`src/http/safeFetch.ts`) to resolve DNS and reject private/link-local IP ranges before connecting.
- **Result:** Automated negative tests (`test/auth.test.ts`, `test/security.test.ts`) verify `401`/`403`/`404` isolation and blocked private-IP requests.
