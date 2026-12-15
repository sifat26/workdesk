# M2.1b v59 cleanup checks

One regression in `apps/api/test/unit/harness.test.ts` covers three outcomes for each container, network and volume. A simulated inspection rejection prevented stop or removal of the affected resource even when the final lookup was empty. A failed lookup and a remaining resource produced distinct redacted errors. All nine scenarios checked every resource again and rejected cleanup. Updated the API README, status and handoff. Runtime code stayed unchanged.

On Windows, `pnpm --filter @workdesk/api test` passed 44 with three Linux skips. `pnpm --filter @workdesk/api typecheck`, targeted `pnpm exec eslint` with zero warnings and `pnpm exec prettier --check` after formatting passed. `pnpm test:db:local` built 3/3 tasks, compiled the harness and tests, passed 29 regression and eight identity tests and closed five projects with zero owned resources.

The simulation injects inspection errors. Next, test the ownership validator with synthetic Docker metadata. The v56 cause remains unknown. Linux and browser acceptance were not run. External storage remains unverified.
