# M2.1b v55 interrupted replacement

The [worker](../../apps/api/test/fixtures/authority-worker.ts) updated exactly one synthetic ownership row, then changed its transaction-local application name. The [integration test](../../apps/api/test/integration/database.test.ts) waited for that name, an assigned transaction ID and an idle open transaction in PostgreSQL. A separate connection still saw the original row. The test stopped the replacement process before commit and verified backend closure.

A fresh read-only worker confirmed the original owner at generation and revision 1. An exact retry inserted zero rows. The original values and xmin were unchanged. A later replacement committed successfully. Fresh recovery then reported the successor's hold at generation and revision 2 with one row remaining.

## Windows validation

- `pnpm test:db:local` built 3/3 workspace tasks and compiled the tests and [harness](../../apps/api/scripts/postgres-test.ts). All 28 regression cases including eight controller experiments and all eight identity tests passed uncached. Both success projects and the failed-test, failed-migration and partial-start projects closed their children with zero owned containers, networks or volumes. The API README records the new totals.
- `pnpm --filter @workdesk/api test` passed 41 with three Linux skips. `pnpm --filter @workdesk/api typecheck`, targeted `pnpm exec eslint` with zero warnings allowed and `pnpm exec prettier --check` passed after formatting.

M2.1b remains PARTIAL. PostgreSQL stayed online. Restore, failover and production authority remain unresolved. Hosted Linux and browser tests were NOT RUN. Prior external charges carry forward because historical storage cannot be fully measured.

Next, verify fresh recovery when replacement commits but its acknowledgement is lost.
