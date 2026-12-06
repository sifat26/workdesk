# M1.3 - Approved P4 identity/device metadata

**Local date:** 2026-12-06 (UTC+06:00)  
**Outcome:** **COMPLETE.** Implementation, all six required validation commands and final documentation/preservation readback pass. **Overall M1 remains incomplete; P5/M1.4 remains unapproved and unstarted.**

## Authorization and verified baseline

The user accepted [revised M1.2](2026-12-06-m1-2-sql-migration-tooling.md) and explicitly approved only the exact two-table P4 metadata schema. This authorizes one reviewed SQL migration, real product acceptance through the existing owned harness, and related documentation. It does not authorize M1.4/M2, new dependencies, compiler/CI changes, persistent/user databases, authentication, CRUD, RLS, encryption, synchronization, OpenAPI or hosting.

Read [AGENTS.md](../../AGENTS.md) and mandatory project context, [the plan](../../docs/M1_IMPLEMENTATION_PLAN.md), ADR-014 in [the decision log](../../docs/DECISIONS.md), accepted M1.2/M1.2a evidence, actual manifests/configurations, runner/pool/harness and existing tests before editing. The pre-implementation summary described scope, preservation, isolated product testing, risks and required validation. No renewed approval was requested for this already authorized work.

Git was checked first: unborn `main`, no HEAD/commits/remotes and an empty staging index. Existing project files were untracked and preserved. An independent session-only snapshot captured **87 original project files**, **298 installed dependency-metadata hashes** and **755 dependency-link targets**. Restoration can target only this task's files without relying on HEAD. Baseline files were not recaptured or overwritten.

Unchanged pins/settings: Node **24.16.0**, pnpm **11.7.0**, Turbo **2.11.13**, TypeScript **6.0.3**, Node types **24.19.4**, pg/types **8.23.1**, node-pg-migrate **9.0.1**. ES2023/NodeNext, every strict compiler option, **skipLibCheck: false**, **noEmitOnError: true**, strict engines/peers, automatic peers disabled and scripts-disabled policy are preserved. No package installation or dependency investigation was needed or repeated.

## Reviewed product migration

The complete [1796544000000_identity_metadata.sql](../../apps/api/migrations/1796544000000_identity_metadata.sql) was read/reviewed against the approval before any database execution. Its unique timestamp/name satisfies existing preflight. It creates only:

| Object | Exact approved implementation |
| --- | --- |
| `identity` | PostgreSQL schema, no extension/custom function/trigger |
| `identity.users` | `id uuid PRIMARY KEY`, supplied by application/test code, **no database default**; `created_at timestamptz NOT NULL DEFAULT now()`; nullable `deleted_at timestamptz` |
| `users_deleted_at_check` | `deleted_at IS NULL OR deleted_at >= created_at` |
| `identity.devices` | Supplied `id uuid PRIMARY KEY` with **no default**; `user_id uuid NOT NULL`; same creation/deletion timestamps |
| `devices_deleted_at_check` | Same chronology expression, equality allowed |
| `devices_user_id_fkey` | References `identity.users(id)`, **ON DELETE RESTRICT / ON UPDATE RESTRICT**, validated/nondeferrable |
| `devices_user_id_idx` | Explicit **nonunique B-tree** on `user_id` |

The approved SQL was not changed after application. Synthetic IDs use Node `crypto.randomUUID()`; no database UUID extension or custom UUID algorithm. Catalogs additionally confirm no identity/generated ID/default expression, extra product relation/column/index, custom trigger/function or RLS.

`deleted_at` reserves a marker only. No automatic deletion, purge, cascade, revival, retention or synchronization behavior is implemented. IDs/creation timestamps are intended immutable at a future application boundary; no such boundary/triggers are implemented. A FK proves referenced-row existence, not authorization, active ownership, device trust, enrollment or revocation. UUIDs, relationships and timestamps remain server-visible metadata. No identity/device HTTP or other product endpoint is added.

## Unchanged execution and resource boundaries

The accepted up-only [entry](../../apps/api/src/database/migrate.ts) and [runner](../../apps/api/src/database/migrations.ts) are reused without edits. They resolve the fixed [migration directory](../../apps/api/migrations/README.md) from emitted module location, not cwd. History stays **public.workdesk_migrations**, pending-batch transaction and order checking remain enabled, and advisory key **7241865325823964** uses fail-fast locking. No startup/import migration, alternate runner, down/reset/fake/prune/repair/generation or applied-history rewrite.

A short-lived command-owned client still requires independently validated `MIGRATION_DATABASE_URL` and exact disposable ownership before connection. No runtime/test URL, dotenv, inherited `PG*`, URL/directory-argument fallback or API-startup requirement. Connection/SQL-lock limits are **2s**, query/statement/idle-transaction **5s**, work **10s**, closure **3s**. Deadline destroys the owned socket and waits for actual settlement/closure; cleanup failure fails explicitly. Upstream logging/raw errors remain discarded in favor of fixed sanitized categories. The Nest-owned pool, HTTP bodies and health lifecycle are unchanged.

Tests use the existing accepted Windows Desktop locality/image/ownership checks. Selected endpoint remains `desktop-linux` at `npipe:////./pipe/dockerDesktopLinuxEngine`; no context/settings change. Only generated synthetic credentials, exact labels/new storage/network and inspected dynamic `127.0.0.1` publication are used. Credentials/raw driver diagnostics are not printed or retained. This is a shared workstation; no unrelated process/resource is stopped or removed.

Official image remains `postgres:18.7-bookworm`, Linux amd64:

- Index: `sha256:e742a2668255221388004f3a42b6150a2103f5054ab3a4a93ae9e4f01e551c35`.
- Child: `sha256:e7213419f07ddec4185ba84d357ab644cf19c52e7ef95ac59ff37cb6c8e1c763`.
- Config: `sha256:b13c09fd6715320d084ad6f6f91373d07129f4678d3776b63291f1354a838be3`.

Actual server: **18.7 (Debian 18.7-1.pgdg12+5)**, numeric **180007**. The image is cached; no persistent development database remains.

## Isolation and real acceptance

All **20 existing regression cases** remain present. The synthetic case formerly invoking the product command against synthetic history now tests synthetic history only; emitted product command coverage moves into the actual product suite, including unrelated cwd. No accepted regression or cleanup mode is dropped.

The harness explicitly runs two success entries **serially in separate fresh owned projects**: 20 pg/synthetic cases, then 8 product cases. There is no dependency on independently discovered file order and no synthetic history in the product database. Ordinary unit/configuration tests continue without database resources. Database compilation, tests and harness execution are uncached.

| Product case | Actual evidence |
| --- | --- |
| Fresh emitted application | Initial identity schema/history absent; actual emitted `up` succeeds with `Migrations applied: 1`; one exact history name, empty product tables, no migration backend remains |
| Exact relation/column catalogs | Only two tables, two PK indexes and nonunique user index; exact 7 column names/types/nullability/defaults; no UUID default/generated identity, extra extension or custom trigger/function |
| Exact constraints/index catalogs | PKs/check expressions; validated nondeferrable restrictive FK and action codes; valid/ready one-column B-tree indexes, no predicate, nonunique user index |
| Valid synthetic data | Node randomUUID fixtures, required FK, transaction-consistent `now()` defaults, null markers and equal creation/deletion timestamps |
| Invalid writes | Duplicate IDs, required nulls, orphan device, invalid chronology on insert/update rejected with real SQLSTATE/constraint checks |
| Restrictive parent behavior | Referenced-user DELETE and ID UPDATE rejected; exact prior rows/history retained |
| Marker-only lifecycle | Updating user marker retains both tables and leaves device markers unchanged; device marker update retains rows; tombstoned parent still cannot be deleted |
| Reapplication | Emitted command from unrelated cwd reports `Migrations applied: 0`; exact history IDs/names/times plus all existing row JSON remain equal; no migration backend remains |

The 20 regressions additionally rerun actual server/query/HTTP/liveness/readiness, acquisition/query timeouts/contention, transactional rollback/reuse/drain, synthetic fresh/reapply/history/data, failed pending-batch rollback preserving prior state, corrected retry, competing-run fail/retry, connection/query/lock/work deadlines, sanitized failures and actual backend/socket/process closure. These catalog/behavior checks are scoped acceptance, **not full drift detection or authorization**.

## Failures, correction and final validation

First `pnpm test:db:local`: **exit 1**, all **20 regressions pass**, **6/8 product cases pass**. Two product cases incorrectly expected SQLSTATE `23503` for RESTRICT parent DELETE/UPDATE. Both started projects were exactly cleaned to **0 containers / 0 networks / 0 volumes** despite failure.

[Official PostgreSQL 18 release notes](https://www.postgresql.org/docs/18/release-18.html) document `restrict_violation` (`23001`) for foreign-key RESTRICT. Corrected three test assertions in those two cases; orphan-device INSERT correctly still expects `foreign_key_violation` (`23503`). **No applied SQL, runner, dependency or checking setting was changed.** Affected format/lint/typecheck checks were repeated successfully, followed by final real database and forced ordinary tests.

Commands ran from `G:\WorkDesk_Project` in PowerShell using the existing pinned Node/pnpm (PATH set to `C:\nvm4w\nodejs`; pnpm invoked through its installed `pnpm.cjs`). No install/clean-install claim is made.

| Command/check | Actual final result and cache scope |
| --- | --- |
| `pnpm format:check` | **PASS, exit 0** after assertion correction. Configured code/JSON/YAML; Markdown is excluded and separately read/link-checked. |
| `pnpm lint` | **PASS, exit 0**, zero warnings. |
| `pnpm typecheck` | **PASS, exit 0**. Root tooling/API execute; two shared cache hits among three workspace tasks. Strict source/test/harness/declaration settings remain enabled. |
| `pnpm build` | **PASS, exit 0**. Shared prerequisite cached, API executes; final database prerequisite also passes. Final forced test command independently rebuilds shared/API without cache. |
| `pnpm exec turbo run test --force` | **PASS, exit 0**: **4/4 configuration + 22/22 API**, zero failures/skips/cancellations; **4/4 tasks execute, 0 cached**. |
| Final `pnpm test:db:local` | **PASS, exit 0**: **20/20 existing + 8/8 product = 28/28**; **4/4 cleanup modes / 5/5 projects**. Compilation/tests/harness uncached; shared prerequisite build cached, API executes. |
| VS Code problems: changed TypeScript files | No errors found in harness, regression entry or product tests. |

Final readiness **2808ms**, below the approved **3000ms** total including acquisition. Observed migration connection/query/SQL-lock/work failures **2005 / 5038 / 2035 / 10010ms**, including measurement/settlement overhead around the configured 2s/5s/2s/10s limits. Existing acceptance assertions verify bounds and actual session/process closure, rather than only an early timeout result.

Final owned resources (identifiers contain no credentials):

| Mode/project | Publication or intended failure | Final cleanup |
| --- | --- | --- |
| Success/regression: `workdesk-m1-test-fb5513e5b7bb07462a792256` | `127.0.0.1:32770`; 20/20 | 0 containers / 0 networks / 0 volumes; child closed |
| Success/product: `workdesk-m1-test-1751ec274fd8a5c03cf98c67` | `127.0.0.1:32771`; 8/8 | 0/0/0; child closed |
| Failed test: `workdesk-m1-test-12534752561dfdda12bb8163` | `127.0.0.1:32772`; deliberate child exit 23 after query/pool close | 0/0/0; child closed |
| Failed migration: `workdesk-m1-test-bdf087223ef0f4aee2e1eed5` | `127.0.0.1:32773`; deliberate child exit 24 after rollback/session/client close | 0/0/0; child closed |
| Partial startup: `workdesk-m1-test-ad73c87fb1e2e2d7d649f279` | Created but not started | 0/0/0; no active test child |

Thus all four modes are retained, with two independent success projects. Exact task-owned fixture/environment paths are removed; the pinned image cache and session evidence remain. No broad cleanup, prune, persistent database, Docker/WSL/security setting or production resource is touched.

## Complete project file inventory

**Created (3):**

- [apps/api/migrations/1796544000000_identity_metadata.sql](../../apps/api/migrations/1796544000000_identity_metadata.sql) - sole reviewed product migration.
- [apps/api/test/integration/identity.test.ts](../../apps/api/test/integration/identity.test.ts) - eight real product acceptance cases.
- [This dated report](2026-12-06-m1-3-identity-metadata.md) - scope/evidence/inventory/handoff.

**Modified (14):**

- [apps/api/scripts/postgres-test.ts](../../apps/api/scripts/postgres-test.ts) - explicit isolated regression/product entries and exact expected counts; four modes/five projects.
- [apps/api/test/integration/database.test.ts](../../apps/api/test/integration/database.test.ts) - preserve all 20 cases and isolate synthetic history; actual product-command coverage now in the product suite.
- [README.md](../../README.md) - current M1.3 state, commands and evidence.
- [apps/api/README.md](../../apps/api/README.md) - actual SQL/operating/test boundaries and counts.
- [apps/api/migrations/README.md](../../apps/api/migrations/README.md) - reviewed file/lifecycle/immutability contract.
- [docs/API_SPECIFICATION.md](../../docs/API_SPECIFICATION.md) - unchanged health/no new route and current evidence.
- [docs/ARCHITECTURE.md](../../docs/ARCHITECTURE.md) - approved metadata implementation and deferred boundaries.
- [docs/CURRENT_STATUS.md](../../docs/CURRENT_STATUS.md) - verified progress/results and next gate.
- [docs/DATABASE_SCHEMA.md](../../docs/DATABASE_SCHEMA.md) - exact implemented tables, separate future model and operating limits.
- [docs/DECISIONS.md](../../docs/DECISIONS.md) - append ADR-015 only, preserving original bytes.
- [docs/ERD.md](../../docs/ERD.md) - implemented two-table diagram, separate future conceptual diagram.
- [docs/IMPLEMENTATION_ROADMAP.md](../../docs/IMPLEMENTATION_ROADMAP.md) - evidence-supported M1.3 checkbox; M1 incomplete.
- [docs/M1_IMPLEMENTATION_PLAN.md](../../docs/M1_IMPLEMENTATION_PLAN.md) - exact approved schema/acceptance and historical/current reconciliation.
- [reports/latest-session.md](../latest-session.md) - current handoff.

**Deleted:** none. Ignored build/test outputs and normal caches are generated by validation, not source/configuration changes. Session-only baseline/snapshot/verifier/evidence are outside the project inventory. All pre-existing historical reports/proposal and earlier decision text are preserved. No manifest, lockfile, installed dependency, compiler/CI/Compose, API pool/health/runner or secret file is edited.

## Final readback and preservation

Final documentation readback and session-only snapshot verification pass, **exit 0**:

- **73 unchanged originals / 14 intended modifications / 3 additions / 0 deletions**, matching the complete inventory above. All pre-existing untracked work is preserved outside the approved edits.
- All **298 installed metadata hashes / 755 dependency-link targets** match the original snapshot. Manifests, lockfile, compiler/CI/Compose, pool/health/runner and historical reports are unchanged.
- The original **21,237 decision-log bytes** remain an exact prefix; only ADR-015 is appended.
- All **155 local links across 13 changed Markdown documents** resolve, with zero broken targets. Readback distinguishes implemented P4 metadata from the preserved future conceptual model and historical evidence.
- Git remains unborn `main`, with an empty staging index and no remotes. No file is staged, committed or pushed.

Actual verifier command:

```powershell
& 'C:\nvm4w\nodejs\node.exe' 'C:\Users\sifat\.copilot\session-state\50dd26c7-5f28-4fb3-a565-f2a5bdb6d674\files\m1-3-preservation.mjs' verify
```

Its first invocation exited 1 because a session-only assertion compared Git's newline-terminated `main` output to an untrimmed literal. Corrected that assertion, then reran successfully; no application/test/configuration change was required. Verification is repeated after these final report edits. No code/database checks are repeated solely for Markdown changes.

The verifier compares all original files plus installed metadata/link targets against the task baseline, permits only the inventory above, rejects deletions/unexpected additions, verifies the old decision bytes as an exact prefix, resolves local links in changed Markdown, and requires unborn `main`, empty staging and no remotes. It does not use HEAD for restoration or remove any resource.

## Limitations, NOT RUN and next decision

No known remaining defect in the approved M1.3 scope. Existing history has no content checksums/unique-name constraint/full drift detection; applied SQL remains immutable and corrections append. A failed pending batch may leave empty history metadata/sequence gaps. Migration tooling does not supply ORM query typing/runtime decoding. Harness portability remains Windows Desktop-specific; production roles/TLS/hosting/client-loss behavior elsewhere remain unverified. Future application immutability, authorization and account/device lifecycle are not implemented.

**NOT RUN in M1.3:** dependency installation, clean-install verification, hosted/Linux CI, persistent/user/production database migration, future Drizzle runtime/history conversion, OpenAPI, authentication, encryption or M2. No database extension, unrelated driver, dependency patch/stub, disabled check, startup migration, down/reset/fake/prune, staged file, commit, push, VPS/deployment or system-setting change.

**Next recommended approval/task:** review P5/M1.4's exact development-only opt-in local OpenAPI UI/JSON contract plus Linux database-harness/CI acceptance in [the plan](../../docs/M1_IMPLEMENTATION_PLAN.md). M1.3 does not authorize that implementation. Overall M1 remains incomplete until M1.4 acceptance; stop here after handoff.
