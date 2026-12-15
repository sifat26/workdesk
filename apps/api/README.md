# WorkDesk API - local foundation and M1.4b execution boundary

Private ESM Nest 12.6.3/Express uses unchanged strict NodeNext settings, API-scoped decorator metadata and actual constructor DI. Application construction is separate from listening; `reflect-metadata` loads first. Accepted M1.2a provides pg lifecycle/readiness. Revised M1.2 adds exact node-pg-migrate 9.0.1 and a safe up-only command. M1.3 implements the explicitly approved P4 identity/device metadata SQL and passes real catalog/constraint/reapplication acceptance. Accepted M1.4a adds local opt-in OpenAPI through exact Swagger 12.1.3. Approved M1.4b implements portable harness/CI configuration and passes Windows regression validation; actual Linux/hosted execution is NOT RUN. M1.4b acceptance and overall M1 remain incomplete. Drizzle/Kit require separate future approval.

## Implemented health contracts

| Route                      | Exact JSON response                                                                                    |
| -------------------------- | ------------------------------------------------------------------------------------------------------ |
| `GET /api/v1/health/live`  | HTTP 200 `{"status":"ok"}`; does not query the database.                                               |
| `GET /api/v1/health/ready` | HTTP 200 `{"status":"ready"}` after a real bounded query, otherwise HTTP 503 `{"status":"not_ready"}`. |

Both have JSON content type, no extra fields, and are anonymous **loopback-only** exceptions, not product access. Shared types/response schemas are in [the health contract](../../packages/shared-schemas/src/health.ts). No URLs, database names/versions, SQL errors or stack traces appear in responses. Product routes remain absent; approved local documentation is conditional as described below.

## Development-only OpenAPI

Set `NODE_ENV=development` and `DOCS_ENABLED=true` in the process environment or an explicitly selected local env file before launching the built entry. Defaults keep docs disabled; the example file does not opt in. A true flag outside development exits before listening with `Invalid configuration keys: DOCS_ENABLED`, never the supplied values. Existing loopback binding, CORS and proxy-trust settings are unchanged.

- UI: `http://127.0.0.1:3001/api/v1/docs` for the default port, with locally served assets.
- JSON: `http://127.0.0.1:3001/api/v1/openapi.json`, the UI's explicit same-origin source.
- Only the existing health GET routes and their exact 200/503 schemas are in OpenAPI 3.0.0; `/api/v1` occurs exactly once. No identity CRUD or authentication operation is generated.
- Raw YAML, unversioned docs/JSON and default `docs-json`/`docs-yaml` aliases return 404 even when enabled. With docs disabled, UI, assets and raw paths all return 404 because registration is skipped entirely.
- No CDN, external specification, online validator, analytics, query-string spec override or persisted authorization. Imports, document generation and docs requests do not connect to the database or run migrations. Clicking readiness's Execute still performs that existing route's bounded query.

The public [document/setup module](src/openapi.ts) and explicit shared-contract response decorators require no Swagger compiler plugin or additional test framework. A setup failure closes the constructed app/pool; emitted startup output is generic and sanitized. See [the exposure contract](../../docs/API_SPECIFICATION.md) and [M1.4a evidence](../../reports/milestones/2026-12-06-m1-4a-local-openapi.md).

## Install, build and run

Use pinned Node **24.16.0** and pnpm **11.7.0**. From the repository root:

```powershell
pnpm install --frozen-lockfile --ignore-scripts
pnpm build
node --env-file=.env.example apps\api\dist\main.js
```

The last command explicitly selects [the placeholder example](../../.env.example); it **does not create a database**. With its valid but unavailable synthetic target, liveness can serve and readiness returns 503. Browse `http://127.0.0.1:3001/api/v1/health/live` when process overrides do not change the binding. Stop with Ctrl+C; Nest shutdown closes the pool.

No code searches for real `.env` files. For an explicitly chosen local target, create an ignored `.env.local` yourself and select it with `node --env-file=.env.local apps\api\dist\main.js`, or supply required process configuration before `pnpm --filter @workdesk/api start`. Never put real secrets in tracked files, command arguments, logs or diagnostics. No developer credential file was read during implementation.

## Environment and target validation

Precedence: existing process environment, then explicitly selected Node env file, then defaults for undefined optional keys. Nest uses `ignoreEnvFile: true` and `skipProcessEnv: true` after validation, preventing an implicit second loader/fallback. Synthetic-file tests verify precedence.

| Key            | Accepted value                                                                                                               | Default     |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------- | ----------- |
| `NODE_ENV`     | Exact `development`, `test` or `production`; required.                                                                       | None        |
| `HOST`         | Numeric IPv4 in `127/8` or exact IPv6 `::1`; no hostname, wildcard or brackets. IPv6 binding also requires OS support.       | `127.0.0.1` |
| `PORT`         | Decimal digit string normalizing to integer 1-65535; no sign, whitespace, zero or suffix.                                    | `3001`      |
| `DOCS_ENABLED` | Literal `true`/`false`; docs register only for development plus true. True is rejected outside development before listening. | `false`     |
| `DATABASE_URL` | Required `postgres:`/`postgresql:` URL with explicit numeric loopback host, port, user, password and database.               | None        |

Database validation rejects remote/DNS targets, query/hash overrides, whitespace, malformed encoding, missing fields and invalid port/identifier values before connecting. User/database identifiers are 1-63 identifier-like characters; passwords are nonempty, at most 1024 characters and contain no ASCII controls/space. Only numeric IPv4 `127/8` or exact `::1` is accepted. Parsed fields and explicit driver options prevent inherited `PG*` settings from changing the target. TLS is disabled only for this approved local-only connection; this is not remote/production guidance.

Empty values do not request defaults. Unknown keys are not normalized. Invalid configuration exits 1 before listening and reports key names only; other startup errors are generic. Valid unavailable database configuration does not block startup or liveness and does not retry indefinitely. No CORS/proxy trust is enabled, even in production mode. `TEST_DATABASE_URL` is explicit/test-only with no runtime fallback. `MIGRATION_DATABASE_URL` is separately validated for the command below, never an API startup requirement.

## Pool lifecycle and limits

[DatabaseService](src/database/database.service.ts) owns one lazy `pg.Pool` per Nest application/process, maximum **5** connections, available for later Drizzle reuse. No generic repository/query framework is added. Exact pg/types pins are **8.23.1**; no native driver or ORM is installed.

- Acquisition, client query, server statement and idle-in-transaction limits: **2000ms** each; idle pool connections: **10000ms**.
- Readiness internal total deadline: **2800ms**, including acquisition, to meet the approved **3000ms HTTP limit**. Original M1.2a measured **2813ms**; M1.3/M1.4a **2808ms**; current Windows M1.4b regression **2815ms**.
- Checked-out clients release in `finally`; failed operations discard unsafe connections. Failed SQL transactions roll back on the same client, permitting verified reuse after successful rollback.
- Nest shutdown drains `pool.end()` with a **3000ms** bound; over-budget checked-out connections are destroyed and shutdown fails explicitly. Idle-connection errors use a sanitized message, never raw driver errors.

## Reviewed SQL command - owned disposable targets only

The sole added direct development dependency is exact **node-pg-migrate 9.0.1**. [The wrapper](src/database/migrations.ts) uses its public typed runner with a separate short-lived connected pg.Client; the Nest pool/health implementation remains unchanged. Imports do not connect and API startup never migrates. Build before exercising the emitted command through harness-owned tests:

```powershell
pnpm --filter @workdesk/api db:migrate
```

This maps to `node dist/database/migrate.js up` and accepts exactly `up`. The harness supplies **MIGRATION_DATABASE_URL** in child environment, independently of runtime/test URLs. The parser and shared disposable assertion require `WORKDESK_DISPOSABLE_TEST=true`, a 24-lowercase-hex `WORKDESK_TEST_RUN`, matching `wd_<run>` role/database, generated 64-lowercase-hex password, exact `127.0.0.1` and explicit matching `WORKDESK_TEST_PORT`. Do not construct these for a persistent/user database. Missing/malformed/non-owned targets or any inherited `PG*` key fail before connection. There is no runtime/test URL fallback, dotenv discovery, URL/directory flag or general local-database authorization.

The product [migration directory](migrations/README.md) resolves from emitted module location, never cwd. It contains the reviewed [1796544000000_identity_metadata.sql](migrations/1796544000000_identity_metadata.sql), creating only `identity.users` and `identity.devices` with the approved UUID/timestamp/check/FK/index contract. IDs are supplied by application/test code without a database default; synthetic fixtures use Node `crypto.randomUUID()`. `deleted_at` reserves a marker only: no automatic deletion, cascade, purge, revival or retention. IDs/creation timestamps have no implemented application immutability boundary or custom triggers. The FK proves existence, not authorization, active ownership, enrollment or device trust; metadata remains server-visible. See [the exact schema](../../docs/DATABASE_SCHEMA.md).

Reviewed files use unique `<13-digit-timestamp>_<lowercase_name>.sql`, at most 255 characters. Preflight rejects nonregular/symlink/unexpected/executable files and duplicate versions before connection. Only trusted reviewed transactional SQL is permitted; no custom parser, embedded transaction control or nontransactional operation. Synthetic tool fixtures remain under [test infrastructure](test/fixtures/migrations).

Fixed runner settings: up, `public.workdesk_migrations`, single pending-batch transaction, order checking, schema creation disabled and default session advisory lock **7241865325823964** in fail mode. Competing compliant runners fail promptly; manual retry after closure is tested. History stores serial ID, name and application timestamp, with **no checksum or unique-name constraint**. Metadata creation precedes the batch: failure can leave an empty history table/sequence and ID gaps. Applied SQL is immutable; append corrections. Order checking is not full drift verification, including when the product directory is empty. No down/fake/reset/repair/prune/dry-run/generation is exposed.

Command-owned limits are **2s connection / 2s SQL lock / 5s query, statement and idle transaction / 10s total work / 3s closure**. Timeout destroys only its own public socket and awaits client/socket/work settlement; cleanup failure fails the command. Session-only `client_connection_check_interval=100ms` ensures the approved Linux PostgreSQL server detects client loss during running SQL; portability elsewhere is not established. Upstream info is discarded; warn/error payloads are discarded and fail the operation. Output is only `Migrations applied: N`, a fixed failure category, or fixed invalid-argument usage, never raw SQL/URL/credentials/stack/cause. No automatic retry.

This tooling supplies SQL execution/history, not ORM schema/query types, automatic diffs or runtime result decoding. pg generic row types still require real decoding/tests for future product queries. Drizzle/history reconciliation and production role/TLS/deployment workflows need separate review.

## Ordinary checks - no live database required

From the root:

```powershell
pnpm format:check
pnpm lint
pnpm typecheck
pnpm build
pnpm exec turbo run test --force
```

Root typechecking covers tooling, shared contracts, API source/tests and the TypeScript harness without weakening shared strictness/library checking. Dependency builds precede API checks. API source emits to `dist`, tests to ignored `build/test`, harness to ignored `build/harness`. Only exact owned generated output directories are cleaned. The existing module-only decorated-class lint accommodation remains unchanged.

The 32 ordinary API cases and 16 harness cases register 48 tests. Windows passes 45 and skips three Linux-only cases. Linux execution remains pending. These checks require no PostgreSQL. API test timeout is 30 seconds. HTTP requests have a 4-second bound to observe the 3-second readiness requirement. Entry startup has a 10-second wait and 15-second lifetime. The fault-injected docs child has a 10-second bound and 16KiB output cap. Migration children have 14 seconds. Teardown awaits owned exit before exact temporary-directory removal. Actual final counts and cache use are in [the session report](../../reports/latest-session.md).

Combined cleanup errors retain the initial failure stage and classify up to seven cleanup issues within 1,024 characters. The summary excludes arbitrary exception text, child output and temporary paths. Unverified closure still blocks removal.

## Real disposable PostgreSQL acceptance

With the approved installed local Docker prerequisites available, run from the root:

```powershell
pnpm test:db:local
```

The command builds required workspaces, strictly compiles tests/harness and invokes [the harness](scripts/postgres-test.ts) directly. Database execution is uncached (`test:db` also has Turbo `cache: false`); prerequisite builds may be cached. Missing Docker/database prerequisites or cleanup failure fails, never skips. The lower-level `pnpm --filter @workdesk/api test:db` requires independently validated synthetic test/migration URLs and disposable ownership; neither falls back to `DATABASE_URL`. It is not a general database runner.

The [platform helper](scripts/harness-platform.ts) uses actual host platform/architecture, with these exact contracts:

| Host                                      | Selected context | Exact endpoint                              | Execution evidence                               |
| ----------------------------------------- | ---------------- | ------------------------------------------- | ------------------------------------------------ |
| Windows                                   | `desktop-linux`  | `npipe:////./pipe/dockerDesktopLinuxEngine` | PASS on this workstation.                        |
| Linux x64, approved target `ubuntu-24.04` | `default`        | `unix:///var/run/docker.sock`               | Authored; actual Linux/hosted execution NOT RUN. |

Before daemon contact, reject relevant Docker overrides even when empty or differently cased, inspect selected context/endpoint metadata offline, and reject TLS bypass, remote/TCP/SSH/alternate or malformed endpoints. Windows retains Process/User/Machine checks and its installed per-user Docker Desktop CLI. Linux requires an executable installed Docker CLI in `/usr/bin` or `/bin` (resolved canonically), an accessible socket at the exact path (no final symlink/non-socket), and then a Linux amd64/x86_64 server. Missing CLI/Compose/socket/image capabilities fail; no context switch, software install, permission change or system-setting workaround occurs.

Restricted child environments omit inherited database/`PG*`, Docker override, loader, proxy and token variables. Windows retains the required system/home/temp variables and Docker/Node/System32/PowerShell PATH. Linux retains HOME/TMPDIR, requires an absolute home, and restricts PATH to resolved Docker/Node locations plus `/usr/bin` and `/bin`. Generated database credentials are added only for their owned child commands. No real env-file discovery occurs.

Before each pull, official registry content hashes must confirm [the Compose pin](../../infrastructure/docker/compose.postgres.yml): `postgres:18.7-bookworm@sha256:e742a2668255221388004f3a42b6150a2103f5054ab3a4a93ae9e4f01e551c35`, `linux/amd64`. Mismatches fail without substitution. The harness creates unique `workdesk-m1-test-<24hex>` projects, generated role/database/password, a new labeled volume/network and only inspected dynamically allocated `127.0.0.1` publication. PostgreSQL uses SCRAM, not trust auth; no host data mount/networking, existing database or user data is allowed. Credentials remain child-environment-only, never arguments/logs/rendered Compose; do not run `docker compose config` for a credential-populated run.

Pull is bounded to 240 seconds, startup health wait 90 seconds (110-second CLI bound), test process 120 seconds and each integration test 15 seconds. Image inspection supports verified config/platform IDs in classic/modern stores without changing the approved index/platform; actual Linux CLI/store compatibility is unexecuted. Ownership-discovery children settle before errors propagate. Teardown verifies exact names, labels, image/storage/network ownership and actual process closure before removal. Cleanup runs in `finally`, including partial startup; failure reports owned identifiers and fails. No global prune or broad process/resource deletion occurs.

The [owned-process helper](scripts/owned-process.ts) caps combined output (normally 1MiB), tracks exit and pipe `close` separately, and withholds raw upstream diagnostics. Windows preserves bounded direct-child termination and PowerShell/CIM descendant checks, revalidating parent/creation identity before exact-PID termination and verifying disappearance. Verifier failure blocks resource and temporary-path teardown.

Linux handling creates detached sessions/groups, observes `/proc` PID/start-time/session/group identity and requires continuity from the created leader before each group signal. Graceful waits are 1 second each, forced termination gets 2 seconds, and actual group absence plus pipe closure is required. Group identity loss/uncertain closure fails and refuses resource removal; only a bounded direct-child fallback remains. Zombies count as present. This code is **NOT RUN on Linux**. Very short-lived leaders, identity continuity, zombie reaping and escaped detached descendants remain acceptance risks; arbitrary daemonized-process containment is not claimed. A focused Linux case requires cleanup refusal when an escaped child retains inherited pipes. Synthetic fixtures self-expire and their cleanup only observes PID disappearance, avoiding an unauthenticated emergency kill in a shared environment.

**28 real tests** preserve all 20 accepted regressions: 12 pg server/query/HTTP/readiness/liveness/timeout/contention/rollback/drain cases and 8 synthetic migration cases for fresh apply/reapply/object/data/history, failed pending-batch rollback/corrected retry, concurrent-run fail/retry, deadlines and sanitized emitted failures. Backend/session/process closure remains asserted. A separate fresh owned project runs 8 product cases: emitted application of the checked-in SQL, exact catalogs, valid fixtures, rejected duplicate/null/orphan/chronology writes, restrictive parent delete/update, retained tombstones and exact history/data preservation on reapplication. Product command tests run from an unrelated cwd; synthetic history and initial-empty assertions remain isolated. PostgreSQL 18 reports RESTRICT violations as SQLSTATE `23001`; orphan inserts remain `23503`.

**4 cleanup modes across 5 projects** pass: success in both regression/product projects, intentional test exit 23 after query/pool close, failed migration exit 24 after real rollback/session/client closure, and created-but-unstarted partial startup. Each verifies child closure and **0 containers / 0 networks / 0 volumes**. Actual server is **18.7 (Debian 18.7-1.pgdg12+5)** / **180007**. Product SQL is applied only inside its owned disposable database. The immutable image remains cached; no persistent development database is provisioned.

`pnpm test:db:local` requires **31 regression and 8 identity tests** to pass. The latest Windows run passed all 31 with 11 authority experiments and closed all five projects with zero owned resources remaining. The disposable `authority_probe` table stays isolated from product migrations and identity tests.

The original Windows M1.4b run passed 28 tests. The [authority experiment](../../reports/milestones/2026-12-14-m2-1b-postgres.md) adds four cases covering duplicate issuance, competing ownership changes, disconnect before commit and loss of the PostgreSQL commit acknowledgement. Four more cases cover [independent processes](../../reports/milestones/2026-12-14-m2-1b-processes.md), [read-only recovery](../../reports/milestones/2026-12-14-m2-1b-commit-recovery.md), [recovery holds](../../reports/milestones/2026-12-14-m2-1b-recovery-hold.md) and [rollback of interrupted replacement](../../reports/milestones/2026-12-14-m2-1b-replacement-rollback.md). Three further cases cover [lost replacement acknowledgement](../../reports/milestones/2026-12-14-m2-1b-replacement-ack.md), [competing replacements](../../reports/milestones/2026-12-15-m2-1b-replacement-contention.md) and [stale restore re-admission](../../reports/milestones/2026-12-15-m2-1b-stale-restore.md).

## Database CI and execution boundary

[Workflow CI](../../.github/workflows/ci.yml) retains the quality job unchanged and adds `database`, dependent on `quality`, on `ubuntu-24.04` with a 20-minute limit. It repeats the same pinned checkout/Node/pnpm/frozen scripts-disabled installation, runs forced ordinary tests on that exact runner, then `pnpm test:db:local`. Read-only permissions/action SHA pins/disabled persisted credentials remain; no service container, remote database, fixed password, new framework, socket mount or deployment is added. Local structure/command wiring passes. **Actual Linux and hosted acceptance are NOT RUN.**

See [M1.4b evidence and publication/hosted-execution handoff](../../reports/milestones/2026-12-06-m1-4b-portable-harness-ci.md), [accepted M1.4a](../../reports/milestones/2026-12-06-m1-4a-local-openapi.md), [M1.3 evidence](../../reports/milestones/2026-12-06-m1-3-identity-metadata.md), [M1 plan](../../docs/M1_IMPLEMENTATION_PLAN.md) and [current status](../../docs/CURRENT_STATUS.md). Installation used the existing workspace, not a clean copy. Persistent databases and future Drizzle runtime remain NOT RUN. No staging/commit/remote/push/workflow launch is authorized in this task. Stop at that separate approval; M1.4b acceptance, overall M1 and M2 do not advance automatically.
