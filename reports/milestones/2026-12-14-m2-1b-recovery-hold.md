# M2.1b v54 recovery hold

On Windows, the [integration test](../../apps/api/test/integration/database.test.ts) observed the committed issuance while the writer's response stream was paused. It stopped that writer, verified session closure and started a replacement. The replacement kept the approval, request and attempt, changed owner and placed the row on hold at generation and revision 2.

The [fixture](../../apps/api/test/fixtures/authority-worker.ts) reported the exact held binding as 44 and a different attempt as 41. Separate workers using the original owner, generation and revision updated zero rows on reclaim and release. Exact retry inserted zero rows. A final lookup returned 44. The single row and its PostgreSQL xmin stayed unchanged.

## Validation

- `docker desktop start --timeout 100` reported already running. `pnpm test:db:local` built 3/3 workspace tasks and compiled tests and harness. The [harness](../../apps/api/scripts/postgres-test.ts) passed 27 regression cases including seven controller experiments and eight identity cases uncached. All five projects across four cleanup modes closed their test children with zero owned containers, networks or volumes. The API README reflects these counts.
- `pnpm --filter @workdesk/api test` passed 41 with three Linux skips. `pnpm --filter @workdesk/api typecheck`, targeted `pnpm exec eslint` with zero warnings allowed and `pnpm exec prettier --check` passed after formatting.

The fixture models one replacement with fixed synthetic identities. PostgreSQL stayed online. Production authorization, restore and failover remain unresolved. Hosted Linux and browser tests were NOT RUN. M2.1b remains PARTIAL. The receipt carries prior external charges forward because full historical storage measurement remains unavailable.

Next, interrupt replacement before commit and verify which owner a fresh observer sees.
