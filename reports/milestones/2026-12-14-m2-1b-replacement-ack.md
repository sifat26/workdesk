# M2.1b v56 replacement acknowledgement loss

The [worker](../../apps/api/test/fixtures/authority-worker.ts) paused reads before committing replacement. The [test](../../apps/api/test/integration/database.test.ts) observed the successor on hold at generation and revision 2 before stopping the writer. Fresh processes recovered the exact held request before and after retries. Repeating the replacement, reclaiming, releasing and retrying issuance affected zero rows. The sole row and its xmin were unchanged.

## Windows validation

- `pnpm --filter @workdesk/api test` passed 41 with three Linux skips. `pnpm --filter @workdesk/api typecheck`, targeted `pnpm exec eslint` with zero warnings allowed and `pnpm exec prettier --check` passed after formatting.
- The first `pnpm test:db:local` passed 29 regression cases and closed that project. The [harness](../../apps/api/scripts/postgres-test.ts) reported an identity project cleanup failure at volume ownership discovery. The underlying cause remains unknown.
- After checking the Desktop endpoint, run and project labels, image, mount, network and matching process absence, the operator used Docker container stop and removal, network removal and volume removal for that exact disposable project. The empty fixture and directory were removed. Label queries returned no resources and the directory was absent.
- A full rerun built 3/3 tasks, compiled tests and harness and passed 29 regression cases including nine controller experiments and eight identity cases uncached. All five projects across four modes closed automatically with zero owned resources left. The API README reflects the rerun.

M2.1b remains PARTIAL. The fixture tests one synthetic successor on a running database. Restore, failover and production authority remain unresolved. Hosted Linux and browser tests were NOT RUN. Historical external usage remains carried forward. Next, investigate the cleanup failure while preserving ownership checks and redaction.
