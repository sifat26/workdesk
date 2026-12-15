# M2.1b v58 combined failures

Moved project cleanup from `postgres-test.ts` into `harness-diagnostics.ts`. The real harness supplies its existing ownership checks and Docker operations. `harness.test.ts` simulates a database timeout with refused, failed and successful cleanup. Assertions cover operation order, blocked removals, all seven issues, redaction, and original error identity and stage after clean teardown. Updated the API README, status and handoff.

Windows passed `pnpm --filter @workdesk/api test` with 43 passes and three Linux skips, `pnpm --filter @workdesk/api typecheck`, targeted `pnpm exec eslint` with zero warnings and `pnpm exec prettier --check` after formatting. `pnpm test:db:local` built 3/3 tasks, compiled tests and harness, passed 29 regression and eight identity tests and verified five projects with closed children and zero owned resources.

Paired failures used simulated operations. The v56 cause remains unknown. Linux and browser acceptance were not run. M2.1b remains partial. External storage remains unverified. Next, test ownership inspection refusal and failed residual checks.
