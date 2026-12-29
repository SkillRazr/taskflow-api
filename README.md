# TaskFlow API

Companion production-style TypeScript + Node.js + PostgreSQL repository for **[The Backend-Ready Fresher](https://skillrazr.com/backend-ready-fresher)** series on SkillRazr.

Every episode adds one clean, tested backend capability on its own branch, starting from typed `http` server + graceful shutdown in Episode 1 up to full observability, Docker packaging, load testing, and LLD/interview prep.

## Release Cadence

Episodes unlock **every Wednesday at 7:00 AM IST**, starting **Wednesday, December 30, 2026**.

## Episodes & Branches

| Episode | Topic | Branch | Guide |
| --- | --- | --- | --- |
| 1 | HTTP internals, routing & graceful shutdown | [`episode-01`](https://github.com/SkillRazr/taskflow-api/tree/episode-01) | [Episode 1](https://skillrazr.com/backend-ready-fresher/1) |
| 2 | REST design, Zod-free boundary validation & error contracts | [`episode-02`](https://github.com/SkillRazr/taskflow-api/tree/episode-02) | [Episode 2](https://skillrazr.com/backend-ready-fresher/2) |
| 3 | Cursor pagination & HMAC-verified webhooks | [`episode-03`](https://github.com/SkillRazr/taskflow-api/tree/episode-03) | [Episode 3](https://skillrazr.com/backend-ready-fresher/3) |
| 4 | PostgreSQL indexing & fixing N+1 queries | [`episode-04`](https://github.com/SkillRazr/taskflow-api/tree/episode-04) | [Episode 4](https://skillrazr.com/backend-ready-fresher/4) |
| 5 | ACID transactions, locks & optimistic concurrency (`409`) | [`episode-05`](https://github.com/SkillRazr/taskflow-api/tree/episode-05) | [Episode 5](https://skillrazr.com/backend-ready-fresher/5) |
| 6 | Zero-downtime forward-only schema migrations | [`episode-06`](https://github.com/SkillRazr/taskflow-api/tree/episode-06) | [Episode 6](https://skillrazr.com/backend-ready-fresher/6) |
| 7 | Password hashing (`scrypt`), HS256 JWTs, RBAC & IDOR protection | [`episode-07`](https://github.com/SkillRazr/taskflow-api/tree/episode-07) | [Episode 7](https://skillrazr.com/backend-ready-fresher/7) |
| 8 | Rate limiting, security headers & SSRF-safe outbound HTTP | [`episode-08`](https://github.com/SkillRazr/taskflow-api/tree/episode-08) | [Episode 8](https://skillrazr.com/backend-ready-fresher/8) |
| 9 | Cache patterns, idempotency keys & retries + DLQ job queue | [`episode-09`](https://github.com/SkillRazr/taskflow-api/tree/episode-09) | [Episode 9](https://skillrazr.com/backend-ready-fresher/9) |
| 10 | Structured redacted JSON logs & `X-Request-Id` tracing | [`episode-10`](https://github.com/SkillRazr/taskflow-api/tree/episode-10) | [Episode 10](https://skillrazr.com/backend-ready-fresher/10) |
| 11 | Multi-stage Docker, non-root runtime, CI & `/ready` probes | [`episode-11`](https://github.com/SkillRazr/taskflow-api/tree/episode-11) | [Episode 11](https://skillrazr.com/backend-ready-fresher/11) |
| 12 | Metrics, load testing, `ARCHITECTURE.md` & `RUNBOOK.md` | [`episode-12`](https://github.com/SkillRazr/taskflow-api/tree/episode-12) | [Episode 12](https://skillrazr.com/backend-ready-fresher/12) |
| 13 (Bonus) | Low-level design (`SlidingWindowLimiter`) & interview portfolio | [`bonus`](https://github.com/SkillRazr/taskflow-api/tree/bonus) | [Episode 13](https://skillrazr.com/backend-ready-fresher/13) |

Compare any two episodes on GitHub, e.g. [Episode 11 vs Episode 12](https://github.com/SkillRazr/taskflow-api/compare/episode-11...episode-12).

## Run Locally

```bash
npm install
npm test                  # runs full unit + integration suite (in-memory store)
npm run typecheck         # strict TypeScript check
npm run build             # compiles src/ to dist/
npm run dev               # starts API on http://localhost:3000
```

### With PostgreSQL (Optional)

```bash
npm run db                # starts Postgres container via docker compose
npm run migrate           # applies forward-only SQL migrations
DATABASE_URL=postgres://taskflow:taskflow@localhost:5432/taskflow npm run dev
```

### Load Test

```bash
LOAD_REQUESTS=100 LOAD_CONCURRENCY=10 npm run loadtest
```
