# Production Runbook

## 1. 5xx Error Spike After Deploy

1. Check `/health` and `/ready` (`503` indicates database connectivity or startup failure).
2. Query Cloud Logging for `level="error"` and group by `requestId` / `message`.
3. If an immediate code regression caused the spike, shift traffic back to the previous healthy Cloud Run revision:
   ```bash
   gcloud run services update-traffic taskflow-api --region asia-southeast1 --to-revisions <PREVIOUS_REVISION>=100
   ```

## 2. Database Connection Pool Saturation (`pool.waitingCount > 0`)

1. Inspect `/metrics` to confirm `pool.waitingCount` and `pool.totalCount`.
2. Check PostgreSQL active & blocked queries (`SELECT pid, now() - query_start AS duration, state, query FROM pg_stat_activity WHERE state <> 'idle';`).
3. Verify slow queries with `EXPLAIN (ANALYZE, BUFFERS)` and check recent transactions for missing `client.release()`.

## 3. Webhook / Auth Brute-Force Spike (`429` Surge)

1. Confirm `trust proxy` is enabled so limits key per real `X-Forwarded-For` IP rather than the load balancer.
2. Inspect `rate_limited` events and adjust `RATE_LIMIT_MAX` or block abusive IPs at Cloud Armor.
