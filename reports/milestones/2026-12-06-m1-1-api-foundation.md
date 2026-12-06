# M1.1 - API Bootstrap and Application Validation

**Date:** 2026-12-06 (workstation UTC+06:00)  
**Status:** COMPLETE for the approved local API/application-tooling scope. M1 overall is incomplete.  
**Approval:** User approved P1/P2 for M1.1 only, including local installation and bounded loopback tests. P3/P4/P5 remain unapproved.

## Verified starting state and scope

AGENTS, project overview/status/decisions/roadmap, M1 plan, relevant PRD/architecture/security/database/API specifications, M0/planning reports, manifests/configs/tests, and CI were inspected before implementation. M0 had been accepted complete for local tooling. No API or shared-health package existed; root typechecking covered tooling only, and four configuration tests existed. Node 24.16.0, pnpm 11.7.0, the existing strict NodeNext/TypeScript 6.0.3 setup, and other pinned tooling were retained.

Git was unborn `main`: no HEAD/commits/remotes, empty index, and existing untracked content. No staging, commit, push, reset, remote setup, or overwrite of unrelated work occurred.

Implemented only private ESM Nest/Express bootstrap, environment validation, local liveness, shared contract, meaningful API tests, application checking/build, and quality CI. Database/drivers/ORM, readiness, Swagger/OpenAPI routes, authentication, encryption, worker, web/extension/prototype integration, product routes, M2, VPS/cloud/provisioning/deployment remain absent. No real secret file or value was inspected.

## Implementation and compatibility evidence

Exact package engines/peers were rechecked before installation using official documentation and public npm metadata; [the M1 plan](../../docs/M1_IMPLEMENTATION_PLAN.md) preserves the sources and proposal boundaries.

| Dependency | Exact direct version / purpose |
| --- | --- |
| `@nestjs/common`, `@nestjs/core`, `@nestjs/platform-express` | 12.6.3; matching ESM Nest/Express runtime. Adapter resolves Express 5.3.0 without a competing direct Express version. |
| `@nestjs/config` | 12.1.1; validated known configuration supplied to actual ConfigService DI. |
| `rxjs`, `reflect-metadata` | 7.8.2 / 0.2.2; explicit required Nest peers. |
| `@nestjs/testing` | 12.6.3; development-only Nest module/application testing. |
| `@types/express` | 5.0.6; development-only public adapter declaration dependency, added after a real strict compile exposed its absence. |
| TypeScript / Node types | Existing 6.0.3 / 24.19.4, explicitly declared where needed. |
| Workspace packages | Explicit `workspace:*` config/shared-schema references; private ESM manifests. |

Current Node satisfies the declared runtime engines and matching peers. Installation actually succeeded with `autoInstallPeers: false`, strict peer/engine checks, and lifecycle scripts disabled. No forced peers, alternative compiler/test framework, global strictness relaxation, `skipLibCheck`, or unreviewed dependency version change was used. The Express declarations were investigated and metadata-verified before addition.

The API extends the unchanged shared strict configuration. Only API configs enable decorator/metadata emission. Relative imports use `.js`; `reflect-metadata` loads before decorated modules. `createApplication` constructs without listening; `main.ts` reads injected validated config and binds loopback only. An actual ConfigService constructor injection is exercised by tests. The root tooling check remains separate and is included in expanded root checking.

The only route is `GET /api/v1/health/live`: 200, JSON content type, exactly `{"status":"ok"}`. The shared package exports its response type/JSON Schema-compatible definition and emits JS/declarations without a Nest dependency. No permissive CORS or proxy trust is enabled.

Environment input is explicit process configuration, optionally populated by a selected Node `--env-file`; Nest ignores env-file discovery and process fallback after validation. Required exact `NODE_ENV`, loopback `HOST`, decimal port 1-65535, and literal `true`/`false` docs flag are validated. Optional defaults are `127.0.0.1`, `3001`, and `false`; empty values do not request defaults. Docs opt-in outside development fails; no docs route is registered even in enabled development. Invalid startup exits 1 before listening with invalid key names, never raw values. See [the API guide](../../apps/api/README.md).

Turbo typechecking builds dependency declarations first. Test tasks depend on their actual build, so compiled-entry tests cannot rely on a missing/stale app entry. API cleanup targets only exact `dist` and `build/test` output paths. Original config tests and shared strict configuration were preserved.

## Commands actually executed and results

| Command / inspection | Actual result |
| --- | --- |
| File reads/searches and inventory | Inspected actual repository, current/proposed decisions, tooling, specs, and existing tests/CI before edits. |
| `Get-Date -Format o`, toolchain version checks | Confirmed local 2026-12-06 (+06:00), Node 24.16.0 and pnpm 11.7.0. |
| Public npm metadata requests and official documentation retrieval | Rechecked exact M1.1 package engines/peers/versions before install; additionally verified Express types after the compiler failure. No credentials read. |
| `pnpm install --ignore-scripts` | PASS after intentional manifest changes (+99 packages), then PASS after adding verified Express types (+9 packages). These are incremental installation counts, not test counts or clean-install claims. |
| `pnpm install --frozen-lockfile --ignore-scripts` | PASS, existing workspace up to date; lock hash unchanged. |
| Targeted `pnpm exec prettier --write` | PASS, task-owned TypeScript/JSON/root configuration/workflow files formatted. |
| `pnpm format:check` | PASS, including final code; all configured code/JSON/YAML files formatted. Markdown is outside the configured glob and reviewed separately. |
| `pnpm lint` | Final PASS, zero warnings. Earlier decorated-class and cleanup `prefer-const` errors were corrected within scope. |
| `pnpm typecheck` | Final PASS. Root tooling and API source/tests actually executed; shared typecheck/build cache hits followed an earlier actual successful shared execution. |
| `pnpm build` | PASS, 2 successful tasks: API compiled, shared build cache hit. Actual entry and shared JS/declarations verified. Final forced tests freshly re-executed both builds. |
| Initial `pnpm exec turbo run test --force` | 4 configuration tests passed; 12 API tests passed, 1 failed in Windows teardown. Four tasks uncached; API task failed as reported, not accepted as success. |
| `pnpm --filter @workdesk/api test` | PASS, all 13 API tests after cleanup-order correction. |
| Final `pnpm exec turbo run test --force` | PASS, 4/4 configuration tests and 13/13 API tests; zero failed/cancelled/skipped. Four successful Turbo tasks, zero cached; remote caching disabled. |
| Selected VS Code problems check | No diagnostics in inspected changed files; final CLI validation is the acceptance evidence. |
| `Get-FileHash -Algorithm SHA256`, `Test-Path` | Preserved selected historical/configuration evidence and verified actual API/shared build outputs. |
| `Get-Process -Id <recorded-test-PID>` and exact-entry-path CIM check | All 11 recorded owned PIDs absent at the earlier check; no Node process referencing the exact emitted API entry remained. No name-based process termination. |
| Final historical-PID guard and targeted ownership inspection | The guard initially exited 1 when numeric PID 22440 existed again. Read-only name/creation inspection confirmed a newly created unrelated non-Node Windows service. No action was taken against it; exact API-entry checks passed. |
| Exact failed-run temp-path inspection/removal | Removed only the known synthetic test directory after the child had exited. Successful final-run directories were removed by test `finally` blocks. |
| Git status/branch/staged-index/remote/HEAD inspection | `main`, empty index, no remotes, no commits. `git rev-parse --verify HEAD` produced expected exit 128 (`Needed a single revision`), confirming an unborn branch. |

Frozen-install lock SHA-256 (unchanged through final inspection): `326FBD133421D0ADEC44822AE514C29C886D7E24707F9D1E1656B8666812E7C1`.

### Bounded failures investigated and fixed

1. Initial application typechecking failed on missing Express declarations and a widened-string assertion against the shared literal contract. Added verified exact Express 5 types and compared the observed response to the schema literal directly. Full library checking remained enabled.
2. Shared lint's `no-extraneous-class` rejected Nest's decorated empty module. Added only `allowWithDecorator: true` for `apps/api/src/**/*.module.ts` in root ESLint config, preserving the shared rule/configuration elsewhere.
3. First runtime run found Windows `EBUSY` when removing a synthetic working directory before its child exited. Exposed an idempotent owned-child `stop`, awaited it before directory removal using `try/finally`, and kept teardown cleanup registered. A 15-second child lifetime bound uses a forceful timeout signal. An intermediate `prefer-const` cleanup lint error was then fixed without suppressing lint. Final format/lint/typecheck and forced tests pass.

No material scope/architecture incompatibility required broader changes. Earlier failed checks are retained here alongside final success.

## Test evidence, timeouts, and cleanup

Final actual runner output:

| Suite | Tests | Passed | Failed / skipped | Cache |
| --- | --- | --- | --- | --- |
| Existing configuration | 4 | 4 | 0 / 0 | Bypassed with `--force` |
| API environment | 6 | 6 | 0 / 0 | Bypassed with `--force` |
| API Nest DI / real HTTP | 3 | 3 | 0 / 0 | Bypassed with `--force` |
| API startup / emitted entry | 4 | 4 | 0 / 0 | Bypassed with `--force` |
| **Total** | **17** | **17** | **0 / 0** | **0 cached Turbo tasks** |

API total is **13**, distinct from the 4 tooling tests. API tests cover normalized known values/defaults/modes/boundaries, invalid mode/port/host/boolean forms, sanitized key-name-only failures, actual Nest constructor DI, real liveness HTTP/status/exact body/content type, missing CORS, unknown/unversioned/POST/readiness/docs/product routes returning 404, emitted `dist/main.js` smoke, invalid nonzero startup before listening, no implicit `.env` loading, and explicit synthetic env-file/process precedence. Development docs-enabled and production docs-disabled both expose no documentation routes.

Node tests compile with the same decorator options, using a quoted test glob and 30-second test bound. HTTP requests have 2-second timeouts, child readiness 10 seconds, child lifetime 15 seconds, and bounded output capture. In-process apps close through teardown. Children inherit only explicitly synthetic test values and required Windows `SystemRoot`, not developer secrets or `NODE_OPTIONS`. Cleanup awaits owned child closure before removing its exact temporary cwd, including on assertion failure.

Observed closed child PIDs were 19116, 21316, 22880, 3732, 11284, 22440, 23128, 15204, 23492, 8244, and 12448. All were absent at the earlier read-only verification. During final read-back, numeric PID 22440 had been reused by an unrelated non-Node Windows service; read-only ownership/creation inspection confirmed this, and it was left untouched. The final exact-entry-path process scan found no API child, including the first failed teardown's otherwise unrecorded child. No server was left running. Historical numeric PID reuse is not evidence that a closed owned child survived. No shared workstation process was terminated by name.

## Separate acceptance categories

| Category | Status |
| --- | --- |
| Incremental dependency installation | PASS; scripts disabled, strict peers/engines retained. |
| Existing-workspace frozen install | PASS; lock unchanged. **Not a clean install.** |
| M1.1 isolated fresh installation | NOT RUN. M0's clean-install evidence is historical only. |
| Formatting | PASS. |
| Lint | PASS. |
| Tooling typecheck | PASS, actually executed in final root check. |
| Application source/test typecheck | PASS, actually executed in final root check and test compilation. |
| Shared package typecheck | PASS from earlier actual execution; final root invocation used its cache. |
| Application/shared build | PASS, runnable API JS and shared JS/declarations; both rebuilt uncached in final forced test run. |
| Configuration tests | PASS, 4/4 uncached. |
| API tests | PASS, 13/13 uncached. |
| Compiled-entry HTTP smoke | PASS through the API harness, not an independent manually left-running server. |
| PostgreSQL / schema migrations / DB integration | NOT RUN - not approved/implemented. |
| Hosted GitHub Actions | NOT RUN - no authorized remote/push or observed hosted run. |

Quality CI now includes the actual build, expanded typecheck, and `pnpm exec turbo run test --force`. Existing checkout/setup-node/pnpm full-SHA pins, read-only permissions, disabled persisted checkout credentials, and frozen scripts-disabled installation remain intact. No database/deployment job or credentials were added. Local success and workflow inspection do not establish hosted/Linux success.

## Files created, modified, and deleted

Created (22 files):

- [Root non-sensitive environment example](../../.env.example).
- [API manifest](../../apps/api/package.json), [typecheck config](../../apps/api/tsconfig.json), [build config](../../apps/api/tsconfig.build.json), [test config](../../apps/api/tsconfig.test.json), and [API setup guide](../../apps/api/README.md).
- [App module](../../apps/api/src/app.module.ts), [construction/configuration](../../apps/api/src/create-app.ts), [entry point](../../apps/api/src/main.ts), [environment validation](../../apps/api/src/config/environment.ts), [health module](../../apps/api/src/health/health.module.ts), and [health controller](../../apps/api/src/health/health.controller.ts).
- [Application test helper](../../apps/api/test/helpers/application.ts), [owned-process helper](../../apps/api/test/helpers/process.ts), [environment tests](../../apps/api/test/unit/environment.test.ts), [HTTP tests](../../apps/api/test/unit/health.test.ts), and [startup/smoke tests](../../apps/api/test/unit/startup.test.ts).
- [Shared package manifest](../../packages/shared-schemas/package.json), [shared TS config](../../packages/shared-schemas/tsconfig.json), [exports](../../packages/shared-schemas/src/index.ts), and [health contract](../../packages/shared-schemas/src/health.ts).
- This dated M1.1 implementation report.

Modified (11 existing files):

- [Root manifest](../../package.json), [Turbo config](../../turbo.json), [root ESLint config](../../eslint.config.mjs), [generated lockfile](../../pnpm-lock.yaml), [CI workflow](../../.github/workflows/ci.yml), and [root setup README](../../README.md).
- [M1 plan](../../docs/M1_IMPLEMENTATION_PLAN.md), [current status](../../docs/CURRENT_STATUS.md), [API specification](../../docs/API_SPECIFICATION.md), [decision log](../../docs/DECISIONS.md) (append-only ADR-009), and [latest session report](../latest-session.md).

Deleted: **none**. Generated dependency/cache/build output is ignored and not counted as source-file changes. Source/documentation remains untracked in Git, so this inventory describes session changes relative to inspected existing files, not Git's added/modified classification.

## Preservation and remaining gates

Hash checks confirmed the completed M0 report, M1 planning report, shared strict TypeScript base, original configuration tests, and frozen-install lockfile are unchanged from their respective recorded baselines. ADR-001 through ADR-008 remain unchanged; ADR-009 records only the explicit bounded P1/P2 approval. Overall M1/roadmap and all unimplemented M1 step boxes remain unchecked; M1.1 alone is checked. Changed documents were read back for consistency; 65 relative links and precise step checkbox states checked successfully.

No known applicable local M1.1 check remains failing. Hosted CI/Linux execution and an M1.1 fresh-install test remain unverified. The API is a loopback-only foundation, not production-ready authentication/security functionality. No DB connection/schema, readiness, OpenAPI, client, authentication/enrollment/recovery, encryption, sync, or worker exists. VPS CPU/RAM/disk/OS/network and hosting choices remain unknown/unresolved; authentication and cryptographic decisions remain deferred.

Final Git state: unborn `main`; empty index; no HEAD/commits/remotes; all project source/docs untracked; generated files ignored. No staging, commit, push, remote configuration, or deployment performed.

**Exact next task:** user review of M1.1, followed by resolving/approving P3 for M1.2 only: database stack, proposed local readiness contract, verified approved Docker/Compose/local engine, reviewed PostgreSQL image digest, and exact disposable-resource ownership/cleanup. P4 schema and P5 OpenAPI remain later unapproved gates. Stop here; do not begin M1.2 or M2 automatically.
