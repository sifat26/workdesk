# Revised M1.2 - pg and reviewed SQL migration tooling

**Local date:** 2026-12-06 (UTC+06:00)  
**Outcome:** Implementation and required compatibility/application/database gates **PASS**. Revised M1.2 is complete under the user's explicit approval of [the bounded proposal](2026-12-06-m1-dependency-unblocking-proposal.md). Final documentation/preservation verification is recorded below. Accepted [M1.2a](2026-12-06-m1-2a-driver-readiness.md) is preserved. **Overall M1 remains incomplete; P4/P5 remain unapproved and M1.3 has not started.**

## Scope and baseline

Git was checked before editing; mandatory context, the proposal, actual source/tests and package/compiler settings were inspected, and the required pre-implementation summary was provided. The repository has no initial commit: unborn `main`, empty index, no remotes. Existing untracked work was preserved using a task-specific restorable snapshot of **78 project files**, plus **261 installed metadata hashes / 641 dependency-link targets**. Rollback does not depend on HEAD.

The approved adjustment keeps pg/types **8.23.1** and the one Nest-owned pool/health behavior. It adds only exact **node-pg-migrate 9.0.1** as a direct API development dependency, a small up-only command and synthetic migration acceptance. Drizzle/Kit now require separately approved future integration; their historical failed stable/RC probes were not repeated. No product SQL, identity/device schema, authentication, encryption, OpenAPI, CI, hosting or M2 work was performed.

## Exact dependency gate

- Official [9.0.1 metadata](https://registry.npmjs.org/node-pg-migrate/9.0.1), [release](https://github.com/salsita/node-pg-migrate/releases/tag/v9.0.1) and [repository](https://github.com/salsita/node-pg-migrate) identify MIT-licensed stable 9.0.1. Tag **v9.0.1** resolves to **4f737a07d02a6003bd88a8d867eb9ae24afdb26c**. The implementation follows tagged [public API](https://github.com/salsita/node-pg-migrate/blob/v9.0.1/src/index.ts), [runner](https://github.com/salsita/node-pg-migrate/blob/v9.0.1/src/runner.ts), [SQL loading](https://github.com/salsita/node-pg-migrate/blob/v9.0.1/docs/src/migration-loading-strategies.md) and [API documentation](https://github.com/salsita/node-pg-migrate/blob/v9.0.1/docs/src/api.md), not current alpha documentation.
- Independently downloaded [the exact tarball](https://registry.npmjs.org/node-pg-migrate/-/node-pg-migrate-9.0.1.tgz), **120912 bytes**. SHA-1 **814e6a8b2d8eaae2ee8c3917bc5af513a1fecc02** and SHA-512 below match official metadata; the lockfile records the same integrity.
- Engine `>=20.11.0`, pg peer `>=4.3.0 <9.0.0` and optional types peer `>=6.0.0 <9.0.0` admit the retained pins. Required glob/jiti/yargs resolve to **14.0.7 / 2.7.0 / 18.0.0**. All **19** added lock packages admit Node **24.16.0**; none has an install hook. Published development prepare scripts were not executed. Strict engines/peers, `autoInstallPeers: false` and scripts-disabled installation remain in force.
- Public named `runner` and `RunnerOption` compile in the actual API project. A forced shared/API build/typecheck gate executes **4/4 tasks, zero cached**. Emitted migration wrapper/entry and application imports load with **zero Socket.connect contacts**. This establishes actual consumer compatibility, not merely metadata compatibility.
- Retained Node **24.16.0**, pnpm **11.7.0**, TypeScript **6.0.3**, Node types **24.19.4**, ES2023 target/lib and NodeNext module/resolution. Effective **strict: true, skipLibCheck: false, noEmitOnError: true**, and every other existing compiler option remain intact. No declaration patch/stub, broad cast, unrelated driver or compiler/check suppression was added.
- Both installations used the **existing workspace/node_modules**; they are not clean-install evidence. The original **231 lock package records** remain byte-identical. New jiti satisfies ESLint's existing optional peer, so generated peer contexts/link targets changed without upgrading the old packages.

```text
sha512-vxkqkHrvqXmXxlr5eBWXQ4jySodclXN1cHURezMF41NZeRuGxjSb2axg1pJ0aqSguZm+nvfOqoWP/29nGscu/g==
```

## Implemented operating contract

[The typed wrapper](../../apps/api/src/database/migrations.ts) supplies a separate connected, short-lived pg.Client to the public runner. [The entry](../../apps/api/src/database/migrate.ts) accepts exactly `up`; `pnpm --filter @workdesk/api db:migrate` maps to `node dist/database/migrate.js up`. Imports do not connect, and API startup never migrates or requires migration configuration. The Nest pool and both HTTP contracts are unchanged.

Before connecting, independently validate `MIGRATION_DATABASE_URL` through the existing parser and shared disposable assertion: explicit flag, 24-lowercase-hex run, exact matching generated role/database/password/port and `127.0.0.1`. Reject missing, malformed, non-owned targets and inherited `PG*` keys. No runtime/test URL, dotenv, directory flag or upstream CLI discovery fallback exists. This command is exercised only through approved harness-owned tests, not a general persistent local database.

Resolve [the fixed product directory](../../apps/api/migrations/README.md) from emitted module location, not cwd. It contains **README only**. Preflight permits uniquely versioned `<13-digit-timestamp>_<lowercase_name>.sql` and README, rejecting symlinks, nonregular/executable/unexpected files and duplicate versions before connection. Synthetic SQL stays exclusively in [test fixtures](../../apps/api/test/fixtures/migrations). No custom loader/parser/framework was created.

Use up, **public.workdesk_migrations**, single pending-batch transaction, order checking, no schema creation and default session advisory key **7241865325823964** in fail mode. Competing compliant runners fail promptly and may be retried explicitly after closure. No down/fake/reset/repair/prune/dry-run/generation or automatic retry is exposed. Raw upstream info is discarded; warn/error payloads are discarded and fail the operation. Output uses fixed safe usage/success/failure categories, never raw credentials, URLs, SQL, paths, database errors, stack or cause.

Limits are **2s connection / 2s SQL lock / 5s query, statement and idle transaction / 10s work / 3s closure**. Deadline handling destroys only the owned socket and awaits client/socket/work settlement. Cleanup failure overrides success and exits nonzero. Session-only `client_connection_check_interval=100ms` makes the approved Linux PostgreSQL server detect a disconnected client during executing SQL; see [PostgreSQL 18 documentation](https://www.postgresql.org/docs/18/runtime-config-connection.html#GUC-CLIENT-CONNECTION-CHECK-INTERVAL). No global server, pool, Docker/WSL or security setting was changed.

## Actual validation and commands

Commands ran from `G:\WorkDesk_Project` using the retained Node/pnpm installation. PASS rows below are actual executed checks. Database fixture commands run as owned children with synthetic environment, never with a database URL argument.

| Command / check | Exit | Actual result |
| --- | --- | --- |
| `pnpm install --ignore-scripts --strict-peer-dependencies` | 0 | Exact approved dependency installed; strict peers/engines pass. Existing workspace; 8.2s, +28/-9 installed links/packages reported. |
| `pnpm install --frozen-lockfile --ignore-scripts` | 0 | Existing workspace up to date; 692ms, frozen resolution succeeds. |
| Forced shared/API compatibility build/typecheck | 0 | Four actual tasks execute, zero cached; typed public API and emitted output pass unchanged checking. |
| Session artifact verifier `m1-sql-artifact.mjs` | 0 | Downloaded SHA-512/SHA-1 and exact package metadata agree. |
| Final session no-contact verifier `m1-sql-esm-gate.mjs` | 0 | Emitted wrapper/entry/application ESM loads, zero socket contacts; effective strict flags checked. |
| `pnpm format:check` | 0 | Configured code/JSON/YAML formatting passes. Markdown is excluded by the retained glob. |
| `pnpm lint` | 0 | Zero warnings; existing lint conventions retained. |
| `pnpm typecheck` | 0 | Root tooling and API source/tests/harness execute; three workspace tasks, two shared cache hits. |
| `pnpm build` | 0 | Actual shared/API outputs available. Fresh uncached emission is additionally proven by forced compatibility/tests. |
| `pnpm exec turbo run test --force` | 0 | **4 configuration + 22 API**, zero failed/skipped/cancelled; **4/4 tasks executed, zero cached**, fresh shared/API builds. |
| First `pnpm test:db:local` | 1 | **17/20**; all 12 accepted pg regressions pass. Scoped deadline/test-fixture defects corrected below; owned teardown still passes. |
| Final `pnpm test:db:local` | 0 | **20/20**, zero failed/skipped/cancelled, plus **4/4 cleanup modes**. Real test/harness compilation/execution uncached; prerequisite shared build cached, API build executes. |
| Emitted `node dist/database/migrate.js up`, via owned acceptance children | Expected 0/1 | Valid empty product directory succeeds from unrelated cwd; invalid/unavailable/auth failure cases exit nonzero, sanitized, with process/session closure. Synthetic fixture runners prove SQL behavior. |
| Editor problems check on eight touched TypeScript files | N/A | No reported problems. |
| Task preservation/local-link verifier `m1-sql-final-verify.mjs --final` | 0 | **60 unchanged / 18 modified / 9 added / 0 deleted**; **12 changed Markdown documents / 141 local links** checked. No application rerun is required for Markdown-only handoff edits. |

Separate final status: **Tests PASS; formatting PASS; lint PASS; typecheck PASS; build PASS.** Earlier editing/evidence-helper errors were corrected before acceptance: an accidentally nested function caused a compiler failure; the helper needed UTF-16 effective-config decoding and the correct emitted application path/public exports. These were not upstream dependency incompatibilities or suppressed errors.

### Real PostgreSQL evidence

The existing approved endpoint/image/ownership gates were retained. Official `postgres:18.7-bookworm` index **sha256:e742a2668255221388004f3a42b6150a2103f5054ab3a4a93ae9e4f01e551c35**, linux/amd64 child **sha256:e7213419f07ddec4185ba84d357ab644cf19c52e7ef95ac59ff37cb6c8e1c763**, is checked before pulling. Actual server **18.7 (Debian 18.7-1.pgdg12+5) / 180007**. No persistent/user database was used.

[The serial suite](../../apps/api/test/integration/database.test.ts) preserves the initial empty-public-database assertion and all **12 pg regressions**, then adds **8 migration cases**:

1. Apply two synthetic migrations; verify real object/data and exactly two history entries. Reapply zero pending files with unchanged history IDs/timestamps/data. Exercise the emitted SQL-free product command from another cwd.
2. Failed pending batch rolls back its SQL/history while preserving applied state; corrected retry succeeds.
3. Concurrent compliant runner fails promptly, then retry succeeds after the first succeeds/fails; no duplicate history or abandoned session.
4. Stalled handshake fails in **2012ms**, with actual fake-socket closure.
5. Real slow query fails in **5041ms**, with rollback/backend closure and successful retry.
6. Real SQL lock wait fails in **2033ms**, with rollback/session closure.
7. Pending multi-file batch reaches the work deadline in **10007ms**, closes its backend, rolls back effects/history, and corrected retry applies four files.
8. Emitted refused/authentication failures are sanitized and child processes close.

The original exact live/ready HTTP bodies, independent liveness, pool timeout/release/rollback/drain and readiness acquisition/query regressions pass. Current combined readiness is **2809ms**, below the approved **3000ms** bound.

The first real run exposed three coupled fixture/session issues: the stalled TCP fixture needed to consume startup bytes without replying; the observer transaction needed a test-only 6s idle-transaction timeout; a running PostgreSQL statement needed session-only 100ms client-loss checks to detect the deadline-destroyed socket. Those scoped fixes, including a synthetic assertion of actual session settings, produced the final **20/20** pass. No accepted pool limits or global settings changed.

[The harness](../../apps/api/scripts/postgres-test.ts) passes **4/4** cleanup modes: success, deliberate failed test **exit 23**, deliberate failed migration **exit 24**, and created-but-unstarted partial startup. Each verifies child/session/client closure before exact ownership-checked removal and ends with **0 containers / 0 networks / 0 volumes**. Deliberate child failures are expected acceptance fixtures; final harness exit is **0**. Task-owned temporary fixture/environment directories are removed. The pinned image cache and retained session evidence are not deleted; no broad cleanup or unrelated process/resource action occurred.

### Revised acceptance mapping

All eight criteria from [the approved proposal](2026-12-06-m1-dependency-unblocking-proposal.md) are now verified: preserved regressions; exact strict/ESM compatibility; independent preflight/sanitized bounded failures; real apply/reapply/history/data; rollback/corrected retry; concurrency/deadlines/actual closure; four uncached cleanup modes; and final quality checks/accepted documentation. [The M1 plan](../../docs/M1_IMPLEMENTATION_PLAN.md) marks revised M1.2 complete based on these executions, not a documentation change alone.

## Project file inventory

**18 original files modified, 9 created, 0 deleted.** Existing untracked files remain existing work.

| Modified implementation file | Reason |
| --- | --- |
| [apps/api/package.json](../../apps/api/package.json) | Exact development dependency and emitted up-only command. |
| [pnpm-lock.yaml](../../pnpm-lock.yaml) | Approved dependency tree and generated optional-peer contexts. |
| [database-target.ts](../../apps/api/src/database/database-target.ts) | Share existing disposable assertion without changing parser behavior. |
| [test/helpers/database.ts](../../apps/api/test/helpers/database.ts) | Reuse that shared ownership assertion. |
| [test/helpers/process.ts](../../apps/api/test/helpers/process.ts) | Bounded emitted migration child. |
| [test/integration/database.test.ts](../../apps/api/test/integration/database.test.ts) | Eight real migration cases after existing 12 pg cases. |
| [scripts/postgres-test.ts](../../apps/api/scripts/postgres-test.ts) | Explicit owned migration target, safe TAP output and fourth cleanup mode. |

| Modified documentation/example | Reason |
| --- | --- |
| [.env.example](../../.env.example) | Migration-specific ownership/fallback comments, no credential value. |
| [README.md](../../README.md) | Accepted status, commands/counts and operating limits. |
| [apps/api/README.md](../../apps/api/README.md) | Migration contract, actual tests/cleanup and limitations. |
| [API_SPECIFICATION.md](../../docs/API_SPECIFICATION.md) | Current evidence with unchanged HTTP contracts. |
| [ARCHITECTURE.md](../../docs/ARCHITECTURE.md) | Accepted pg/SQL direction and separate future Drizzle gate. |
| [CURRENT_STATUS.md](../../docs/CURRENT_STATUS.md) | Verified revised M1.2 closure and remaining approvals. |
| [DATABASE_SCHEMA.md](../../docs/DATABASE_SCHEMA.md) | Tool/history/fixture boundary; conceptual product model preserved. |
| [DECISIONS.md](../../docs/DECISIONS.md) | Append accepted ADR-014, preserving original decision bytes. |
| [IMPLEMENTATION_ROADMAP.md](../../docs/IMPLEMENTATION_ROADMAP.md) | Evidence-backed revised M1.2 checkbox. |
| [M1_IMPLEMENTATION_PLAN.md](../../docs/M1_IMPLEMENTATION_PLAN.md) | Revised acceptance and prospective reviewed-SQL M1.3/P4 work. |
| [latest-session.md](../latest-session.md) | Current completed-task handoff. |

| Created file | Purpose |
| --- | --- |
| [migrations.ts](../../apps/api/src/database/migrations.ts) | Small typed safe runner. |
| [migrate.ts](../../apps/api/src/database/migrate.ts) | Thin up-only emitted command. |
| [migrations/README.md](../../apps/api/migrations/README.md) | SQL-free product directory contract. |
| [unit/migrations.test.ts](../../apps/api/test/unit/migrations.test.ts) | Five offline safety/cleanup/entry/import cases. |
| [failing-migration.ts](../../apps/api/test/fixtures/failing-migration.ts) | Real deliberate-failure cleanup child. |
| [1796500000000_probe.sql](../../apps/api/test/fixtures/migrations/1796500000000_probe.sql) | Synthetic object fixture. |
| [1796500000001_seed.sql](../../apps/api/test/fixtures/migrations/1796500000001_seed.sql) | Synthetic seed/session-setting fixture. |
| [1796500000002_fail.sql](../../apps/api/test/fixtures/migrations/1796500000002_fail.sql) | Synthetic rollback fixture. |
| [This dated report](2026-12-06-m1-2-sql-migration-tooling.md) | Durable commands/results/file inventory and handoff. |

## Preservation and documentation verification

Changed documentation was read back. The final preservation/local-link verifier exited **0**: **60** of the original **78** files unchanged, **18** authorized originals modified, **9** authorized additions, **0** deletions; **12 changed Markdown documents / 141 local links** checked. It verifies the exact inventory above, preserved historical reports/proposal, original **16489-byte** decision-log prefix, all **231** original lock package records, installed dependency metadata/engines/hooks, README-only product migration directory, unborn `main`, empty Git index and no remotes. Session-only snapshot, artifact, effective compiler, no-contact and final preservation evidence remain outside the project.

Installed metadata is intentionally not claimed wholly unchanged: the final check found **261 -> 298** metadata paths, **258** original paths byte-identical, three installer metadata files changed, no originals removed and **37** added. Link targets were **641 -> 755**, with **9** changed, **4** removed and **118** added. No old installed package manifest changed.

## Limits, rollback and stop point

- History contains serial ID/name/run timestamp, **no content checksum or unique-name constraint**, and no complete drift detection. Metadata creation precedes the batch, so empty history metadata and sequence gaps can survive failure. Applied SQL must remain immutable/append-only; review excludes transaction control and nontransactional SQL. Empty product-directory success is not schema/history reconciliation.
- This tool supplies execution/history, not generated schema/query types, automatic diffs or runtime row decoding. Future product SQL must be parameterized and results decoded/tested. Future Drizzle integration needs fresh strict/ESM/real PostgreSQL acceptance, Nest pool reuse and reviewed history preservation/reconciliation.
- The current harness deliberately supports the approved Windows Desktop endpoint with Linux PostgreSQL only. Other server/platform client-loss behavior, production roles/TLS, providers and deployment are not certified.
- **NOT RUN:** clean installation for this adjustment; hosted/Linux CI; product/persistent-database migrations; future Drizzle runtime/history conversion; OpenAPI, authentication, encryption and M2. Ordinary tests use synthetic configuration; no personal data or real credential file was read.
- No known remaining defect in the accepted scope. For abandonment, restore only exact task-owned manifest/lock/source/test edits from the 78-file pre-edit snapshot, remove only exact added files, restore the original frozen dependencies with scripts disabled as necessary and rerun preserved pg acceptance. Record a superseding decision/outcome; never reset to HEAD, rewrite historical decisions or run down migrations against user data.

**Next recommended task:** review and explicitly approve P4's exact identity/device fields, constraints, deletion semantics and reviewed product SQL scope before M1.3. P5/OpenAPI/database CI remains later. No next-task implementation, staging, commit, push, VPS access or deployment was started.
