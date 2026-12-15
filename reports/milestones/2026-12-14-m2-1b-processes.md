# M2.1b v52 independent controller processes

On 2026-12-14 the Windows disposable PostgreSQL experiment passed. M2.1b remains PARTIAL.

The [integration test](../../apps/api/test/integration/database.test.ts) observed an uncommitted insert and confirmed the competing issuer was waiting on that backend through `pg_blocking_pids`. It terminated only the first test worker. The surviving issuer committed the sole approval with its own attempt and request. A fresh process replaced the owner and advanced generation and revision to 2. Another process using the old preconditions updated zero rows. The observer compared the complete row after each transition and checked for remaining worker sessions.

The [worker](../../apps/api/test/fixtures/authority-worker.ts) validates the disposable target. The parent passes only selected environment entries, ignores child output, checks exit status and bounds worker lifetime. The [harness](../../apps/api/scripts/postgres-test.ts) requires 25 regression and 8 identity passes. The API README records the counts.

## Validation

- `docker desktop start --timeout 100` reported already running. `docker context show` returned `desktop-linux`.
- `pnpm --filter @workdesk/api typecheck` passed. Targeted `pnpm exec eslint` with `--max-warnings 0` and `pnpm exec prettier --check` passed for the three TypeScript files after formatting.
- `pnpm --filter @workdesk/api test` passed 41 with three Linux skips and zero failures.
- `pnpm test:db:local` built 3/3 workspace tasks, compiled tests and harness, and passed 12 pg, 8 migration, 5 controller and 8 identity cases uncached. Both success projects and the failed-test, failed-migration and partial-start projects closed their test children with zero owned containers, networks or volumes remaining.

The database stayed online. Restoration, failover and production ownership remain unresolved. Hosted Linux and browser execution were NOT RUN. Browser acceptance remains 0/84 normal and 0/9 failure. No product schema or API changes. Historical external storage totals remain unverified. The receipt carries prior charges forward and adds measured repository evidence growth.

Next, combine the [v51 lost acknowledgement](2026-12-14-m2-1b-postgres.md) with a fresh process recovering the exact committed request without issuing another permit.
