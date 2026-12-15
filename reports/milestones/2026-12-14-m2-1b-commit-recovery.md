# M2.1b v53 commit recovery

The Windows [integration test](../../apps/api/test/integration/database.test.ts) paused the [writer](../../apps/api/test/fixtures/authority-worker.ts) response stream before COMMIT. A separate connection observed the committed request before the test stopped the writer and verified backend closure.

Each lookup ran in a fresh process using BEGIN READ ONLY. The worker returned status 40 for the exact issued request, 41 for a changed approval or attempt and 42 for an unknown request. An exact insert retry affected zero rows and returned 43. A final lookup returned 40. The sole row retained its values and PostgreSQL xmin. These codes describe synthetic outcomes. No real execution permit was created.

## Validation

- `docker desktop start --timeout 100` reported already running. `pnpm test:db:local` built 3/3 tasks and compiled tests and harness. The [harness](../../apps/api/scripts/postgres-test.ts) passed 26 regression cases including six controller experiments and eight separate identity cases, uncached. Success, failed-test, failed-migration and partial-start checks closed all five projects with no owned containers, networks or volumes left.
- `pnpm --filter @workdesk/api test` passed 41 with three Linux skips. `pnpm --filter @workdesk/api typecheck`, targeted `pnpm exec eslint` with zero warnings allowed and `pnpm exec prettier --check` passed for the TypeScript changes after formatting. The API README reflects the new counts.

M2.1b remains PARTIAL. The database stayed online. Restored history, failover and production authorization remain unresolved. Hosted Linux and browser tests were NOT RUN. No product code or migration changed. Evidence accounting carries forward historical external usage because full measurement remains unavailable.

Next, check how recovery handles a replacement owner and a held attempt after acknowledgement loss.
