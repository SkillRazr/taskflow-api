# TaskFlow API

The companion repository you build in **[The Backend-Ready Fresher](https://skillrazr.com/backend-ready-fresher)**, SkillRazr's free weekly backend engineering series.

It starts as a typed Express + Zod service in memory and grows every Wednesday at 7 AM IST into a PostgreSQL-backed, authenticated, rate-limited, cached, tested and containerized REST API you can deploy and defend in fresher interviews.

**Each episode has one clean commit and branch of the same name.** Build it yourself as you read each episode, and use these branches to check your work or catch up if you get stuck.

| Episode | Branch | What the service can do after it |
| --- | --- | --- |
| [1. HTTP, TypeScript and your first structured REST API](https://skillrazr.com/backend-ready-fresher/1) | `episode-01` | Validated env config, Zod request validation, centralized `AppError` handler, CRUD routes for tasks, and graceful shutdown |
| [2. PostgreSQL schemas, parameterized SQL and your repository layer](https://skillrazr.com/backend-ready-fresher/2) | `episode-02` | Docker Postgres 16 setup, constrained SQL schema (`sql/001_init.sql`), `pg.Pool`, `PgTaskStore`, and SQLSTATE `23505`/`23503` handling |

To see what an episode added, compare branches—for example [episode-01...episode-02](https://github.com/SkillRazr/taskflow-api/compare/episode-01...episode-02).

To start from a given episode:

```bash
git clone https://github.com/SkillRazr/taskflow-api.git
cd taskflow-api
git checkout episode-02   # or episode-01
```

## Run it (Episode 2)

Requires Node.js 20 or later and Docker.

```bash
npm install
cp .env.example .env
npm run db          # starts PostgreSQL 16 in Docker
npm run migrate     # runs sql/001_init.sql
npm run dev
```

Run typechecking and tests:

```bash
npm run typecheck
npm test
```
