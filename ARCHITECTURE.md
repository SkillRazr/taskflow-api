# Architecture

## Request Pipeline

```text
Client
  └─▶ Cloud Run Proxy (TLS)
        └─▶ requestLogger (X-Request-Id + AsyncLocalStorage + redacted JSON logs)
              └─▶ securityHeaders + CORS allowlist
                    ├─▶ /health, /ready, /metrics
                    ├─▶ /api/webhooks/tasks (raw bytes + HMAC-SHA256 timingSafeEqual)
                    ├─▶ /api/auth/* (rate limited + scrypt + HS256 JWT)
                    └─▶ /api/tasks/* (requireAuth + Zod validate + CacheStore + Store)
                          └─▶ errorHandler (AppError JSON / safe 500)
```

## Key Engineering Choices

- **Validation at the boundary:** `loadEnv()` fails fast at boot; `validate(schema)` parses `body`, `query`, and `params` before domain logic executes.
- **PostgreSQL integrity:** constraints (`NOT NULL`, `CHECK`, `UNIQUE`, `FOREIGN KEY`), composite indexes (`status, created_at DESC, id DESC`), and forward-only migrations (`schema_migrations`).
- **Concurrency & reliability:** optimistic `version` locking (`409 Conflict`), cursor keyset pagination (`(created_at, id) < ($1, $2)`), `Idempotency-Key` deduplication on `POST`, and DLQ retries for background jobs.
- **Security:** `scrypt` per-user salted password hashes, `owner_id`-scoped queries blocking IDOR, SSRF private-IP filtering (`assertSafePublicUrl`), and non-root multi-stage Docker runtime (`USER node`).
