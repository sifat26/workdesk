# Latest Session - M1.4b portable harness and database CI

**Local date:** 2026-12-06 (UTC+06:00)  
**Outcome:** **PARTIAL for M1.4b acceptance.** Approved repository implementation and Windows regression validation pass. Actual Linux-specific execution and hosted Actions are **NOT RUN**; M1.4b acceptance and overall M1 remain incomplete. See [the dated report](milestones/2026-12-06-m1-4b-portable-harness-ci.md) for the complete change/publication inventories, commands, cleanup, limitations and separate publication/execution approval.

The user accepted M1.4a and authorized portable harness/CI configuration plus existing Windows validation. [ADR-017](../docs/DECISIONS.md) appends this approval without rewriting historical decisions. No staging, commit, remote creation, push or hosted workflow launch occurs. The workstation may be shared; process/resource operations remain limited to this run's validated ownership.

## Changes and inventory

- Added [platform/endpoint/environment validation](../apps/api/scripts/harness-platform.ts), [bounded owned-process handling](../apps/api/scripts/owned-process.ts) and [12 focused cases](../apps/api/test/unit/harness.test.ts). Windows retains its exact Desktop context/pipe, offline Process/User/Machine checks and CIM descendant identity verification. The authored Linux contract requires ubuntu-24.04 x64, selected default context and exact local Unix socket, with no prerequisite substitution or system changes.
- Integrated these helpers into [the existing harness](../apps/api/scripts/postgres-test.ts), preserving all 28 PostgreSQL assertions/four cleanup modes/five projects. Discovery children settle before failure; unverified child/group/pipe closure refuses resource/temp teardown. Linux detached groups use authenticated `/proc` identity continuity and bounded signals; actual Linux execution remains pending. Synthetic cleanup fixtures self-expire and only observe disappearance instead of signaling an unauthenticated PID.
- Appended [the database CI job](../.github/workflows/ci.yml), dependent on unchanged quality, using ubuntu-24.04/20 minutes, existing pinned setup/frozen scripts-disabled install, forced ordinary tests on that runner, then the actual harness. No service database, fixed password, new framework/dependency or socket mount. Local workflow structure/wiring passes; hosted acceptance is NOT RUN.
- Updated current operating/architecture/API/status/plan/roadmap documentation and appended ADR-017. Verified final scope is **11 modified / 4 created / 0 deleted**, enumerated in the dated report; **82 originals remain unchanged**. Readback/snapshot/local-link verification passes. All dependency/lock/toolchain/compiler/Compose/SQL/accepted application and database-test files are preserved.

## Commands and actual results

| Category/command | Actual result |
| --- | --- |
| `pnpm install --frozen-lockfile --ignore-scripts` | **PASS, exit 0**; existing workspace already up to date, not a clean install. |
| Formatting: `pnpm format:check` | **PASS, exit 0**, after final source edit. Markdown excluded; separately read/link-checked. |
| Lint: `pnpm lint` | **PASS, exit 0**, zero warnings after fixing initial cause-preservation diagnostic. |
| Typecheck: `pnpm typecheck` | **PASS, exit 0**, all strict settings retained; 2/3 workspace tasks cached in final check. |
| Build: `pnpm build` | **PASS, exit 0**, 2 tasks/1 cached. Final forced tests also rebuild shared/API with zero cache hits. |
| Ordinary tests: `pnpm exec turbo run test --force` | **PASS, exit 0**; configuration **4/4**, API **44 registered / 41 pass / 3 Linux-only skips / 0 failures or cancellations**. Four tasks/zero cached; all 32 accepted API cases retained. |
| PostgreSQL: `pnpm test:db:local` | **PASS, exit 0**; **28/28 = 12 pg + 8 synthetic migration + 8 product**; no failures/skips/cancellations. Acceptance compilation/tests/harness uncached; prerequisite builds 2/2 cached. |
| Cleanup | **PASS**, **4/4 modes / 5/5 projects**, actual child/backend/socket closure and final **0 containers / 0 networks / 0 volumes** owned by these runs. |
| Local workflow verifier | **PASS, exit 0**; original quality bytes/semantics, pins, permissions, six-step bounded database job and actual harness wiring. No actionlint installed or hosted run. |
| VS Code problems | No errors in all four affected TypeScript files. |
| Actual Linux/hosted execution | **NOT RUN**; Windows branch selection tests/container PostgreSQL do not establish it. |
| Documentation/preservation | **PASS, exit 0**; readback complete, **82 unchanged / 11 modified / 4 added / 0 deleted**; **172 local links / 10 Markdown documents** resolve. Exact **97-file** proposed publication set and linked handoff heading verified. |

Initial focused tests: **8 pass / 1 fail / 3 skips**, exit 1; explicitly detaching the synthetic surviving Windows descendant fixes the fixture, then **9 pass / 3 skips**, exit 0. Initial lint exited 1 for missing cause preservation; the internal cause is now retained without printing raw diagnostics. Final fixture cleanup was hardened to self-expire/observe only; final format/lint/typecheck/forced tests all exit 0. No remaining Windows regression failure.

Actual host **win32/x64**, Node **v24.16.0**, approved Desktop pipe/context, Docker server **linux x86_64 29.10.1**, PostgreSQL **18.7 / 180007**. Readiness **2815ms**; migration connection/query/lock/work observations **2020/5041/2034/10018ms**, including settlement overhead. Immutable index/platform/config and actual socket/backend/process closure/retry checks pass. All five projects and exact temporary paths are removed; the image remains cached, not a running database.

## Preservation, limitations and next task

The independent pre-edit baseline covers **93 project files / 306 installed metadata records / 778 dependency links**, without relying on unborn HEAD. Final comparison passes: every unrelated original, all dependency records/links and historical dated reports are preserved; the original **29,041 decision-log bytes** remain an exact prefix. The separate workflow verifier preserves the original quality bytes/settings/wiring. Git remains unborn main, empty index/no remotes; no publication or hosted execution occurs.

Linux socket/CLI/image-store compatibility, fast leader exit, conservative group continuity, zombie reaping and escaped detached descendants need actual execution on the approved target. Arbitrary daemonized-descendant containment is not claimed; uncertain closure fails and refuses teardown. **NOT RUN:** Linux/hosted acceptance, clean-copy install, persistent/user/production database work, Drizzle runtime, M2. No Linux install, Docker internal WSL use, socket exposure/permission/context/system-setting change or broad cleanup occurs. A diagnostic limitation remains: a cleanup-stage prefix can replace the original failing stage while the sanitized error itself still fails the command.

**Next recommended task:** separately approve the exact [97-file publication/hosted-execution handoff](milestones/2026-12-06-m1-4b-portable-harness-ci.md#hosted-execution-handoff-and-requested-next-approval), identifying GitHub owner/private repository, authenticated route and Git author identity. The requested scope is initial staging/commit, empty private repository/remote, one main push and its CI execution/evidence review. None is performed here. Real Linux acceptance must pass before M1.4b/overall M1 closure; stop before M2.
