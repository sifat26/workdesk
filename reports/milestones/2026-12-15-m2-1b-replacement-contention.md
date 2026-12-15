# M2.1b v61 replacement contention

Added `contend-replace` to `authority-worker.ts`: it pauses after its conditional UPDATE, before COMMIT, matching the established interrupted-replacement pattern. In `database.test.ts` the new case starts that contender, confirms a second replacement blocks through `pg_blocking_pids`, kills the contender and lets the second replacement commit. Assertions verify one surviving spend, an unchanged `xmin`, recovery hold, denied retry, reclaim and release, and final row identity.

The first run failed 1/30: the contender renames its session after the update, so the blocking-pid query used the wrong `application_name`. Fixed to match `authority-replaced-uncommitted` while waiting for `authority-replace` to block; the second run passed 30/30 including pg 12/12, migrations 8/8 and authority experiment 10/10.

Windows validation passed `pnpm --filter @workdesk/api typecheck`, targeted `pnpm exec eslint` with `--max-warnings 0` after fixing one unused-variable error, and `pnpm exec prettier --write/check`. Ordinary tests were not run this turn; database acceptance ran via `pnpm test:db:local` with 3/3 builds, 30 database tests and 8 identity tests, 5/5 cleanup modes, zero owned containers/networks/volumes and closed children.

This is one disposable experiment, not a durable authority implementation. Recovery after a database restore still requires the open continuity decision. Linux and browser acceptance were not run. External storage remains unverified; the v56 trigger remains unknown.
