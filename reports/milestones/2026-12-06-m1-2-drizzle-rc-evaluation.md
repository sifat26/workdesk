# M1.2 - Single-Candidate Drizzle RC Compatibility Evaluation

**Date:** 2026-12-06  
**Result:** Evaluation **COMPLETE**, candidate **FAILS** the isolated strict gate. **Continue deferral; do not adopt 1.0.0-rc.6 even for local development.** The conditional disposable-workspace gate is **NOT RUN**. Accepted M1.2a is unchanged; overall M1.2/M1 remain incomplete and P4/P5 unapproved.

## 1. Authority, baseline and preservation

The user accepted [M1.2a](2026-12-06-m1-2a-driver-readiness.md) and authorized exactly one evidence-backed candidate, allowing a published RC only in isolated temporary projects and, after isolated success, a disposable current-workspace copy. Main prerelease adoption was not authorized. Neither [failed stable pair](2026-12-06-m1-2-drizzle-compatibility.md) was installed or probed again. No Docker setup or pg-only implementation was repeated. [ADR-013](../../docs/DECISIONS.md) records this evaluation-only exception; ADR-011/012 remain unchanged.

Inspected mandatory project/requirements/security documents, actual application/provider/tests, manifests, shared/API/build/test compiler configurations, Turbo ordering, installed tooling and Git. Node **24.16.0**, pnpm **11.7.0**, TypeScript **6.0.3**, Node types **24.19.4**, pg/types **8.23.1** remain the baseline. Main Git is unborn `main`, with an empty index/no remotes; existing untracked files are preserved project work. Initial `git log` exits 128 because there is no initial commit, not because a commit was lost.

Captured SHA-256 for **76 nonignored project files**, covering source/tests/manifests/lockfile/compiler/CI/documentation, plus **261 installed dependency metadata files** and **641 dependency-link targets**. Before documentation edits, all matched exactly. No main-workspace installation, source edit, compiler run or generated output occurred. No real credential/environment file was read. Temporary configuration uses synthetic loopback values and is never connected.

## 2. Exactly one candidate and official evidence

Official stable metadata checked once remains ORM **0.45.4** / Kit **0.31.11**, with no new stable containing the required fixes. The sole evaluated pair is:

| Package | Exact version | Verified requirements |
| --- | --- | --- |
| `drizzle-orm` | **1.0.0-rc.6** | Node `^20.19.0 || >=22.12.0`; optional selected-driver peers pg `>=8`, types `*`. Existing pins satisfy them. |
| `drizzle-kit` | **1.0.0-rc.6** | Same Node range; optional ORM peer `>=1.0.0-rc.5` satisfied by rc.6; optional `oxc-parser ^0.157.0` not installed or needed for the requested help/version checks. |

The [RC release](https://github.com/drizzle-team/drizzle-orm/releases/tag/v1.0.0-rc.6) includes both ORM and Kit changes and explicitly records strict declaration fixes. Its tag resolves to **f163324decffcc67b47c6f3dda43ca7bb5aaec49**. The [tagged Kit manifest](https://github.com/drizzle-team/drizzle-orm/blob/f163324decffcc67b47c6f3dda43ca7bb5aaec49/drizzle-kit/package.json) gives version rc.6 and the ORM peer range. This establishes correspondence independently of matching numbers. No floating tag, Git dependency, nightly or second candidate was installed.

Exact metadata: [ORM rc.6](https://registry.npmjs.org/drizzle-orm/1.0.0-rc.6), [Kit rc.6](https://registry.npmjs.org/drizzle-kit/1.0.0-rc.6). Downloaded the official tarball bytes and independently checked SHA-512 SRI and SHA-1; isolated-lockfile integrity values match the same metadata. This proves artifact identity, not security or compatibility.

| Artifact | Bytes | Verified SHA-512 SRI |
| --- | --- | --- |
| ORM rc.6 | 971454 | `sha512-z/2UDIuD/IbA862MbficiLc0BZodaWoXqSrv3Opdi1k0lx5oK4iX+rayJ1RwHbwFvvDGJpVP2mTYwxefar1xEg==` |
| Kit rc.6 | 1754900 | `sha512-UNwJcuwG8Iw/5M/aKmmzaX61OQgX+gj87MIEZE4J/2pSDCnQJHjhFhmPq8YNHAHnY81bbGsqiWxlyiybDD1E/g==` |

SHA-1: ORM `a20df879bab9e49f4870511ec190acb0f71bf51f`; Kit `a4382f8f77020571486ff34b3cb924582e04513d`. Installed direct versions are exactly the two rc.6 packages plus pg/types 8.23.1, TypeScript 6.0.3 and Node types 24.19.4. Strict peer/engine installation succeeds, without unrelated adapters or automatic peers.

## 3. Isolated inputs, compiler and exact commands

Unique owned project: `C:\Users\sifat\AppData\Local\Temp\workdesk-drizzle-eval-QDuxaG\isolated`; private package store: its sibling `store`. No dependencies/cache/output were inherited from main. This is a fresh **temporary** installation, not a clean main-workspace install.

Inputs: private ESM package with exact pins; workspace settings `autoInstallPeers: false`, `engineStrict: true`, `strictPeerDependencies: true`, `ignoreScripts: true`; adapter-only project; full Pool/query/configuration project. The adapter wraps a typed existing Pool using `drizzle({ client: pool, logger: false, paramsInErrors: false })`. The representative query uses public `sql<number>`, `.mapWith(Number)`, `.select(...).from(sql...)` and a typed `{ probe: number }[]` result. No table/schema is declared. The query function is never invoked. Typed Kit configuration imports `defineConfig`/`Config`, selects PostgreSQL, and supplies a synthetic loopback URL only. No migration is generated or applied.

Effective compiler options below come from actual `--showConfig`; all shared options were programmatically compared, including the ES2023-only library list. API decorator settings remain enabled. Only input/output paths differ from the main no-emit project to allow the requested isolated emission test.

```json
{
  "target": "es2023",
  "lib": ["es2023"],
  "module": "nodenext",
  "moduleResolution": "nodenext",
  "types": ["node"],
  "strict": true,
  "noUncheckedIndexedAccess": true,
  "exactOptionalPropertyTypes": true,
  "noImplicitOverride": true,
  "noFallthroughCasesInSwitch": true,
  "noUncheckedSideEffectImports": true,
  "noUnusedLocals": true,
  "noUnusedParameters": true,
  "forceConsistentCasingInFileNames": true,
  "isolatedModules": true,
  "verbatimModuleSyntax": true,
  "experimentalDecorators": true,
  "emitDecoratorMetadata": true,
  "skipLibCheck": false,
  "noEmitOnError": true,
  "rootDir": "./src",
  "outDir": "./dist",
  "moduleDetection": "force",
  "preserveConstEnums": true
}
```

Each `pnpm` command below was executed from that isolated directory as `C:\nvm4w\nodejs\node.exe C:\nvm4w\nodejs\node_modules\pnpm\bin\pnpm.cjs` followed by the listed arguments. Exact executable/argument arrays, stdout/stderr and exit codes are retained in the evidence transcript. Installation/compiler calls have a 120-second per-command bound; CLI calls have 30 seconds. No Turbo/cache reuse was involved.

| Command after the pnpm executable prefix | Actual result |
| --- | --- |
| `install --ignore-scripts --strict-peer-dependencies --registry=https://registry.npmjs.org/ --store-dir C:\Users\sifat\AppData\Local\Temp\workdesk-drizzle-eval-QDuxaG\store` | Exit **0**, 20 packages; 0 reused, 20 downloaded. |
| `exec tsc --project tsconfig.json --showConfig` | Exit **0**, effective options above. |
| `exec tsc --project tsconfig.adapter.json --pretty false` | Exit **2**, **3** published declaration errors. |
| `exec tsc --project tsconfig.json --pretty false` | Exit **1**, **4** published declaration errors. |
| `exec drizzle-kit --version` | Exit **0**, reports Kit and ORM **1.0.0-rc.6**. |
| `exec drizzle-kit --help` | Exit **0**, usage/commands only. No generate/migrate/push/pull/studio command was invoked. |

Adapter diagnostics, with only the pnpm virtual-store prefix omitted:

```text
drizzle-orm/mysql-core/db.d.ts(30,13): error TS2304: Cannot find name 'MySqlDatabaseBuilders'.
drizzle-orm/pg-core/db.d.ts(34,13): error TS2304: Cannot find name 'PgDatabaseBuilders'.
drizzle-orm/sqlite-core/db.d.ts(27,13): error TS2304: Cannot find name 'SQLiteDatabaseBuilders'.
```

The full probe reports those same three plus:

```text
drizzle-kit/chunks/postgres-CZxl-ioE.d.ts(3,24): error TS2307: Cannot find module '@electric-sql/pglite' or its corresponding type declarations.
```

There are **zero probe-source diagnostics**. No JavaScript/output directory was emitted because `noEmitOnError` remained true. ORM/configuration ESM loading is **NOT RUN**, not a runtime failure or pass. The intended emitted entry would assert `$client` identity, parameterized SQL construction, zero pool clients/waiters/socket events and close the pool without executing the query; it was neither emitted nor run. Editor diagnostics were unavailable because the IDE tool had no connected client; the actual TypeScript commands above provide the failure evidence.

## 4. Supported root cause and workspace stop

All three published database constructors reference builder names absent from the package's declarations. A scan of all installed ORM `.d.ts` files finds only six occurrences: three documentation links and three constructor parameters, **zero declarations**. The [exact tagged PostgreSQL source](https://github.com/drizzle-team/drizzle-orm/blob/f163324decffcc67b47c6f3dda43ca7bb5aaec49/drizzle-orm/src/pg-core/db.ts) declares `PgDatabaseBuilders` with `@internal`, while its published constructor still requires that omitted name. This supports an internal-declaration stripping/public-signature packaging defect, independent of Nest or shared build output.

Kit's public configuration graph additionally imports `PGlite` from `@electric-sql/pglite`; its published dependency/peer metadata does not declare that package. The probe uses PostgreSQL/pg, not PGlite. Installing an unrelated driver would violate scope and would not resolve the three missing ORM types. No such package, ambient declaration, source patch, cast, type erasure, compiler downgrade or checking relaxation was attempted.

The release's older strict-declaration fixes are shipped, but this exact artifact still fails consumer checking. **Disposable current-workspace gate: NOT RUN.** No copy was created, dependencies added there, API integration compiled, shared/API build ordering executed, emitted API ESM loaded or configuration/API tests run. Conditional permission was not treated as success. Real Drizzle/PostgreSQL, decoding, transactions, readiness/lifecycle, shutdown and migrations remain unverified; prior pg-only results do not establish them.

## 5. Adoption implications and recommendation

Source/release assessment only; none of these changes was applied to main or a workspace copy:

| Area | Stable-to-candidate implication |
| --- | --- |
| Existing pool | The [0.45.4 adapter](https://github.com/drizzle-team/drizzle-orm/blob/0.45.4/drizzle-orm/src/node-postgres/driver.ts) accepts positional Pool and object-client forms. The [rc.6 adapter](https://github.com/drizzle-team/drizzle-orm/blob/f163324decffcc67b47c6f3dda43ca7bb5aaec49/drizzle-orm/src/node-postgres/driver.ts) requires the object form for an existing Pool: use `{ client: databaseService.pool }`; never a URL/connection form that constructs a second pool. |
| Types/relations | Stable database generics describe a schema; rc.6 uses the new relations/async database types. The [official 0.x-to-RQB-v2 guide](https://orm.drizzle.team/docs/relations-v1-v2) describes `defineRelations` and `relations` configuration replacing legacy relational setup. That guide is live RC documentation; the tagged source anchors rc.6-specific conclusions. No existing WorkDesk schema/relations need conversion, and no new product schema is authorized. |
| Result decoding | RC6 raw/unmapped `db.execute` follows pg's configured decoders; mapped selections use codecs/lossless per-query input. Do not treat a TypeScript `sql<T>` annotation as runtime conversion. Explicit decoding tests are needed for int8/numeric, timestamps/date/time zones, JSON and buffers; custom parsers need review. RC6 requires ISO DateStyle for its temporal text decoders. |
| API/module changes | ORM and Kit are ESM-only with the stated Node floor; current NodeNext/ESM fits the declared format but loading was not reached. RC6 removes query-cache APIs and cast-codec switches. WorkDesk has no cache integration to migrate. |
| Kit configuration | `defineConfig`/PostgreSQL configuration still exist, but its public type graph fails. The previous stable probe's `strict: true` field is absent from the tagged candidate's [Config shape](https://github.com/drizzle-team/drizzle-orm/blob/f163324decffcc67b47c6f3dda43ca7bb5aaec49/drizzle-kit/src/index.ts); do not copy it unchanged or infer future CLI confirmation behavior. An eventual configuration must read only an explicitly validated migration target, with no runtime fallback. No actual config/command was added. |
| Migrations | RC6 bumps PostgreSQL snapshots to format 10 and removes concurrent-index schema support; generation, snapshots, reviewed SQL, application and reapplication require separate M1.3/P4 acceptance. Compilation/help cannot establish compatibility. There are no WorkDesk migration artifacts to upgrade now. |

**Recommendation: continued deferral, including local development.** Fix publication of the three builder definitions/public constructor signatures and remove the unrelated Kit type import, then evaluate a published corrected release. Do not adopt this RC or reopen the same failed probes. A later stable pair retains existing conditional P3 adoption authorization after both strict gates; another prerelease would need its own explicit policy authorization. This report does not request or grant it.

**Concrete future adoption scope, conditional and not applied:** exact verified ORM runtime/Kit development pins in [the API manifest](../../apps/api/package.json) and [lockfile](../../pnpm-lock.yaml); a small typed Drizzle property/provider using only [the existing Nest pool](../../apps/api/src/database/database.service.ts), logging/parameter-in-errors disabled; explicit migration-only typed configuration included in API checking if authorized; focused DI/pool-identity/type/ESM tests; then real query/result-decoding/transaction/readiness/deadline/shutdown tests through [the existing disposable harness](../../apps/api/scripts/postgres-test.ts), with success/failure cleanup. Preserve exact HTTP contracts and all M1.2a checks. Raw ORM errors must remain sanitized, and using the pool directly through Drizzle must be tested against existing release/drain tracking. No product schema/migration, new pool/framework, OpenAPI, M1.3/M2 or P4/P5 expansion.

**Rollback procedure for that future work:** before adoption, capture reviewed backups/hashes of the exact touched manifest, lockfile, provider/config/test/documentation files. If a gate fails, remove only newly introduced integration files/edits and restore those reviewed pre-adoption versions without overwriting intervening user edits. Restore dependencies with scripts disabled/strict peers and a frozen lockfile, then rerun the original M1.2a checks and verify pool/resource cleanup. Git is unborn, so do not rely on a nonexistent baseline commit or broad reset/checkout. This evaluation needs no application rollback because main was never adopted into; no schema/data rollback exists.

## 6. Evidence, cleanup, files and unexecuted checks

Retained outside the repository in the session's `files` directory: `rc-eval-baseline.json`, exact npm metadata, artifact hashes, installed versions, complete command transcript/stdout/stderr, effective compiler output, declaration evidence, cleanup record and `rc-eval-isolated-retained` source/config/lockfile. Helper scripts used only built-in filesystem/process/HTTPS APIs. No private project code or credentials were sent to a third party; network work was public registry/source retrieval and package installation.

After retention and successful preservation checks, removed only these exact owned paths with Windows namespaced-path support: the unique `isolated` project and sibling private `store`; removed their empty parent with nonrecursive directory removal. All are absent. No workspace copy, database/API process, Docker engine contact or container/network/volume allocation occurred. No global package-store cleanup, prune, unrelated deletion, system change, staging/commit/push/remote configuration, VPS or deployment work.

Repository inventory for this evaluation:

- Modified [current status](../../docs/CURRENT_STATUS.md), [the M1 plan](../../docs/M1_IMPLEMENTATION_PLAN.md), [decision log](../../docs/DECISIONS.md) (append-only ADR-013) and [latest-session handoff](../latest-session.md).
- Created this dated evaluation report. No existing file was deleted; historical M0/M1.1/M1.2a/blocked/compatibility/setup reports remain unchanged.
- Main application source/tests/dependencies/lockfile/installed metadata/compiler settings/CI remain preserved.

| Validation scope | Actual status |
| --- | --- |
| Temporary install/effective compiler/artifact identity | PASS as recorded above; temporary installation was fresh. |
| Temporary adapter/full typecheck and emission | FAIL, 3/4 errors; no output. |
| Temporary Kit CLI version/help | PASS/PASS. |
| Temporary ORM/configuration ESM; disposable-workspace build/typecheck/tests | **NOT RUN** after isolated failure. |
| Main install/frozen install; formatting; lint; typecheck; build | **NOT RUN** for this documentation-only main-workspace task. |
| Main configuration/API/database tests | **NOT RUN / NOT RUN / NOT RUN**; no new counts or cache results. Accepted prior M1.2a counts are 4/17/12, not this evaluation. |
| Docker/image/server execution, migrations, hosted CI, VPS/deployment | **NOT RUN**. |

Final readback and verification pass: **72 unchanged originals, exactly 4 intended Markdown modifications, exactly 1 added report, 0 deletions**; all **261 installed metadata hashes / 641 dependency-link targets** unchanged. The first **13,727 bytes** of the decision log hash exactly to its starting value; ADR-013 is appended. All **60 relative local links** across the five changed documents resolve. Main source/tests/manifests/lockfile/compiler/CI and every earlier report therefore match their captured file hashes.

The retained `rc-eval-preserve-cleanup.mjs` and `rc-eval-final-preservation.mjs` helpers both execute with exit **0**. Final read-only Git/process checks exit **0**: `git status --short` shows the legitimate untracked project tree, `git diff --cached --name-only` and `git remote` return empty, `git symbolic-ref --short HEAD` is `main`, and `git rev-parse --verify --quiet HEAD` returns the expected **1** for an unborn branch. A filtered local process inventory finds **0** command lines referencing the exact owned scratch path, which is absent. No Docker query was used for this evaluation's cleanup verification. The final preservation JSON is retained beside the commands and diagnostics.

Known blocker: the exact published declaration defects above. Remaining uncertainties include all ORM runtime/decoding/lifecycle, workspace integration and migration behavior. Next task is review of a published fix and its eligibility for a new bounded evaluation, preserving accepted M1.2a. No next milestone was started.
