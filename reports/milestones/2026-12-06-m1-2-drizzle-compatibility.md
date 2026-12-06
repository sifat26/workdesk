# M1.2 - Isolated Stable Drizzle Compatibility Investigation

**Date:** 2026-12-06  
**Outcome:** **BLOCKED for M1.2.** The authorized two-candidate investigation is complete; neither stable pair passed. No main-workspace implementation resumed. P3 and conditional adoption after both compatibility gates remain approved; P4/P5 remain unapproved.

## 1. Starting state and preservation

Read the required project/approval documents, ADR-011, saved plan, setup/blocker evidence, real manifests, compiler configurations and tests. The accepted M0/M1.1 baseline has liveness only; readiness remains 404, and no database dependencies/provider/configuration/harness/schema/migrations remain. [The earlier blocked attempt](2026-12-06-m1-2-database-foundation.md) is preserved unchanged.

Git is unborn `main`, with no commits, empty index and no remotes. `git log` cannot succeed before the first commit; its expected error was not an application failure. A new baseline captured **64 current nonignored project files**, rather than restoring the older 63-file baseline over legitimate report changes. Four main installed-dependency metadata files were also hashed. Before documentation edits, **all 64 + 4 hashes matched**; no new project file had appeared.

No installation/compiler command targeted the main workspace. No real environment/credential file was read. Temporary probes used synthetic loopback configuration, no database connection and no schema. No source, tests, manifests, lockfile, shared configuration, CI or main `node_modules` modification was made. Shared package-store downloads/caches were not globally removed.

## 2. Evidence-based candidate selection

Official npm metadata still identifies ORM **0.45.4** and Kit **0.31.11** as latest stable. ORM 0.45.4 release notes describe a postgres-js prepared-query fix, not these declaration fixes. It is the current-release control, extending the earlier minimal reproduction to the complete required strict/probe/configuration gate.

For the second and final candidate, official ORM **0.40.0** notes identify the introduction of Gel support, one source of the transitive declaration errors. ORM **0.39.3** is the final stable release before that feature; contemporary stable Kit **0.30.4** provides the typed PostgreSQL configuration API. This is a targeted pre-Gel boundary test, not a claim that a downgrade repairs intrinsic PostgreSQL errors. Official peers accept pg >=8 and pg types; Kit declares no ORM/TypeScript peer restriction. Published peers alone are not compatibility proof.

Other historical release metadata/pages were inspected, but only these **two** pairs were installed or compiled. No third candidate, prerelease, Git dependency, declaration patch, unrelated database driver, ambient stub, type-erasing cast, compiler change or check suppression was used.

| Exact dependency | Current stable probe | Targeted pre-Gel probe |
| --- | --- | --- |
| `drizzle-orm` | 0.45.4 | 0.39.3 |
| `drizzle-kit` | 0.31.11 | 0.30.4 |
| `pg` | 8.23.1 | 8.23.1 |
| `@types/pg` | 8.23.1 | 8.23.1 |
| `typescript` | 6.0.3 | 6.0.3 |
| `@types/node` | 24.19.4 | 24.19.4 |
| Node / pnpm | 24.16.0 / 11.7.0 | 24.16.0 / 11.7.0 |

Both projects were private ESM projects outside the repository. Each used exact direct pins, engine `>=24.16.0 <25`, `autoInstallPeers: false`, `engineStrict: true`, `strictPeerDependencies: true` and scripts-disabled installation from the official npm registry. Installed package versions and all **six direct package artifact integrity values per project** matched official metadata and each isolated lockfile. Both installations added 35 packages and reported deprecated transitive `@esbuild-kit/core-utils`/`@esbuild-kit/esm-loader`; no install scripts were enabled to bypass that limitation.

## 3. Strict probe inputs and actual compiler results

Every shared compiler option was programmatically compared with [the actual shared base](../../packages/config/tsconfig.base.json): ES2023 target/library, NodeNext module/resolution, strict mode, exact optional properties, unchecked indexed access, unused checks, isolated modules, verbatim module syntax and the remaining strict flags were identical. Node types and API decorator options were present. **`skipLibCheck: false` and `noEmitOnError: true` were explicit.** `tsc --showConfig` captured the effective options. No stale output or Turbo cache was used.

The adapter-only input was the same two-line import/export shape as the earlier reproduction. The full probe additionally used a real typed pg pool and the intended public typed query API:

```typescript
import pg from 'pg';
import type { Pool } from 'pg';
import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';

export const pool: Pool = new pg.Pool({
  host: '127.0.0.1',
  port: 1,
  max: 1,
  connectionTimeoutMillis: 100,
});
export const database = drizzle({ client: pool });

export async function representativeQuery(): Promise<number> {
  const result = await database.execute<{ probe: number }>(sql`select 1::integer as probe`);
  const row = result.rows[0];
  if (row === undefined) throw new Error('Expected one synthetic query result');
  return row.probe;
}
```

The query function was **never called**; this is compilation evidence, not a successful query. The typed configuration imported `defineConfig` from `drizzle-kit`, selected dialect `postgresql`, supplied synthetic `postgresql://127.0.0.1:1/compatibility_probe`, and enabled `strict: true`/`verbose: false`. No schema file, table, generation, migration or `push` command was created or invoked. A separate pg-only input typed `Pool`, `QueryResult<{ probe: number }>` and `pool.query` without executing it.

| Gate | ORM 0.45.4 / Kit 0.31.11 | ORM 0.39.3 / Kit 0.30.4 |
| --- | --- | --- |
| Scripts-disabled strict installation | PASS, exit 0 | PASS, exit 0 |
| Adapter-only strict compilation | FAIL, **73 errors**, exit 2 | FAIL, **61 errors**, exit 2 |
| Full typed Pool/query/Kit/ESM-entry compilation | FAIL, **73 errors**, exit 1, no emit | FAIL, **61 errors**, exit 1, no emit |
| Probe-source diagnostics | 0; all errors in dependency declarations | 0; all errors in dependency declarations |
| pg-only strict compilation | PASS, 0 errors, exit 0 | PASS, 0 errors, exit 0 |
| Kit-only typed configuration compilation | PASS, 0 errors, exit 0 | PASS, 0 errors, exit 0 |
| Emitted Kit configuration ESM load | PASS, exit 0; no DB connection | PASS, exit 0; no DB connection |
| Full emitted ORM ESM load | **NOT RUN**, strict emit failed | **NOT RUN**, strict emit failed |
| Disposable real-workspace gate | **NOT RUN**, isolated gate failed | **NOT RUN**, isolated gate failed |

The planned full ESM entry would verify the database method, zero pool connections/waiters and `pool.end()` without invoking a query. It was not emitted or run. No error-tolerant emit was used to manufacture this gate. Successful Kit ESM loading is only configuration loading; it does not validate the Kit CLI, migration generation/application, PostgreSQL or the full ORM entry.

## 4. Root cause supported by installed artifacts

Both packages contain these intrinsic PostgreSQL declaration failures:

- **TS2420, `PgRelationalQuery`:** the class declares `implements SQLWrapper`, but its published declaration omits required `getSQL()`.
- **TS2559, `PgRole`:** the declaration claims `implements PgRoleConfig`, but omits the config members `createDb`, `createRole`, `inherit`.
- **TS2420, `PgPolicy`:** required properties indexed from optional config properties conflict with the optional interface under `exactOptionalPropertyTypes`.

The official **0.45.4 source** marks `getSQL()` internal, while its root compiler configuration combines **`stripInternal: true`** with **`skipLibCheck: true`** and **`exactOptionalPropertyTypes: false`**. The public interface remains in the consumer declaration after members are stripped. This directly supports a published-declaration/build-policy problem rather than a Nest, schema, Kit, shared-output or application-code problem. Installed declarations in 0.39.3 contain the same PostgreSQL mismatches.

| Diagnostic code | Current stable | Pre-Gel |
| --- | --- | --- |
| TS2307: transitive optional-driver modules missing | 11 | 5 |
| TS2420: invalid interface implementation | 7 | 5 |
| TS2559: role/config structural mismatch | 2 | 1 |
| TS2344: generic constraints | 18 | 18 |
| TS2515: abstract member missing | 33 | 31 |
| TS2416: incompatible override | 1 | 1 |
| TS2749: `TextDecoder` used as a type | 1 | 0 |
| **Total** | **73** | **61** |

Removing Gel reduced cross-dialect errors but did not solve PostgreSQL or other declaration errors. Installing missing unrelated drivers would not repair those intrinsic defects and was not attempted.

The historical minimal current-stable command produced **72**, not 73. It specified `--target ES2023` but omitted an explicit `lib` list; the actual shared configuration supplies **only ES2023**, and the new equivalent probe additionally reports `utils.d.ts` TS2749 for `TextDecoder`. Comparing saved diagnostic locations confirms that extra error; the PostgreSQL failures persist. Historical results have not been rewritten to 73.

## 5. Merged fixes versus published releases

- [Issue 5187](https://github.com/drizzle-team/drizzle-orm/issues/5187) remains open and describes matching failures. Its detailed comment tested combined proposed patches; that is not evidence of a stable published fix.
- [PR 5403](https://github.com/drizzle-team/drizzle-orm/pull/5403), [PR 5408](https://github.com/drizzle-team/drizzle-orm/pull/5408) and [PR 5409](https://github.com/drizzle-team/drizzle-orm/pull/5409) are **open/unmerged**, not adopted fixes.
- [PR 6588](https://github.com/drizzle-team/drizzle-orm/pull/6588) **merged to `beta` on 2026-11-20**. Its declaration fix is also listed in the official [1.0.0-rc.6 release notes](https://github.com/drizzle-team/drizzle-orm/releases/tag/v1.0.0-rc.6), including optional-driver type leakage and exact-optional role/policy errors.
- Official npm metadata confirms publication of ORM/Kit **1.0.0-rc.6** on 2026-11-20. Therefore this is a **published prerelease fix**, not merely a merged PR. Stable tags remain **0.45.4 / 0.31.11**. The prerelease is excluded by the user's stable-only rule; it was not installed, compiled or treated as verified compatible.

No claim is made that rc.6 passes this exact compiler/runtime/workspace gate or that any migration works.

## 6. Commands actually run and check boundaries

The following commands ran in **each** isolated project; compiler calls used the local compiler's fully resolved path through Node. Each compiler child had a 90-second timeout; emitted configuration loading had a 10-second timeout. None timed out.

```powershell
pnpm install --ignore-scripts --registry=https://registry.npmjs.org
node .\node_modules\typescript\bin\tsc --project tsconfig.json --showConfig
node .\node_modules\typescript\bin\tsc --project tsconfig.adapter.json --pretty false
node .\node_modules\typescript\bin\tsc --project tsconfig.json --pretty false
node .\node_modules\typescript\bin\tsc --project tsconfig.kit.json --pretty false
node .\node_modules\typescript\bin\tsc --project tsconfig.pg.json --pretty false
node --input-type=module -e "import assert from 'node:assert/strict'; import config from './kit-dist/drizzle.config.js'; assert.equal(config.dialect, 'postgresql'); console.log('Typed Kit configuration ESM loads without database contact.');"
```

Both compiler wrappers returned **exit 2 overall**, after recording the distinct child exits above; successful pg/Kit subchecks did not mask ORM failure. All eight compilation checks actually executed, with no cached output.

Additional read-only/generated-evidence operations: `node --version`, `pnpm --version`, `git status --short --untracked-files=all`, `git diff --cached --name-only`, `git remote`, Git branch/log checks, SHA-256 snapshots/comparisons, official registry fetches, release/issue/PR/source reads, direct installed-version/integrity/declaration reads and saved diagnostic comparisons. A GitHub releases REST request returned 403; official release HTML and authenticated GitHub tools supplied the evidence. A helper's `drizzle-orm/package.json` resolver lookup failed because that subpath is not exported; reading the installed package file directly corrected it. Neither helper failure was reported as a passing compatibility check.

| Application/acceptance command | Current investigation result |
| --- | --- |
| Main `pnpm install --ignore-scripts` / frozen install | **NOT RUN / NOT RUN**, main manifests/installation unchanged |
| `pnpm format:check` | **NOT RUN**, final changes are Markdown outside its configured scope |
| `pnpm lint` | **NOT RUN**, no main code/configuration change |
| `pnpm typecheck` | **NOT RUN** on main; isolated compiler results above are separate |
| `pnpm build` | **NOT RUN** on main |
| Forced configuration/API tests | **NOT RUN**; current-run counts **0 configuration / 0 API** |
| `pnpm test:db:local` / database tests | **NOT RUN**, command absent; **0 database tests** |
| PostgreSQL query/readiness/timeouts/rollback/pool lifecycle | **NOT RUN** |
| Successful/failed database-run cleanup | **NOT RUN**; scratch removal is not database cleanup acceptance |
| Docker locality/server / image verification/pull | **NOT RUN**, no engine contact or image operation |
| Migrations / hosted CI | **NOT RUN / NOT RUN** |

Historical baseline formatting/lint/typecheck/build and **4 configuration + 13 API tests** passed in the prior task; they were not rerun or relabeled as new evidence. Existing ordinary tests remain runnable without a database.

## 7. Cleanup, files and final boundaries

Exact probe sources/configurations, effective options, compiler outputs, results and isolated-lockfile hashes were retained as generated session evidence before cleanup. Windows PowerShell `Remove-Item -LiteralPath ... -Recurse -Force` returned exit 1 while partially removing the first probe, reporting nested long-path errors. Read-only inspection confirmed the remaining exact task-owned directories. Node `fs.rmSync(path.toNamespacedPath(exactOwnedPath), ...)` removed both named projects; `fs.rmdirSync` removed their empty unique scratch parent. Existence checks passed. No broad/root/session-directory deletion or shared package-store cleanup occurred.

No API/database process, Docker project, image, container, network or volume was allocated during this investigation; no resource ownership ID exists to tear down. Docker inventory/server checks were not repeated. The previous report's 0/0/0 resource observation is historical, not a current inventory claim. No PostgreSQL server version or active-workload/Resource Saver resolution is established.

**Created:** this compatibility report.  
**Modified:** [current status](../../docs/CURRENT_STATUS.md), [M1 plan](../../docs/M1_IMPLEMENTATION_PLAN.md), [latest session](../latest-session.md).  
**Deleted pre-existing project files:** none.

The [decision log/ADR-011](../../docs/DECISIONS.md), original setup report and blocked-attempt report remain unchanged. No dependency/policy choice was adopted, so no new ADR was appended. No staging, commit, push, remote configuration, WSL/Docker/settings/security change, legal acceptance, restart, VPS/cloud/deployment or M1.3 work occurred.

Final readback/preservation checks passed: **61 protected original files and all four installed metadata hashes match**, exactly the three listed existing documents changed, this is the only added project file, and none was deleted. All **41 relative links** across the four changed/new documents resolve; editor diagnostics found no errors. Git checks confirm unborn `main`, zero staged paths and zero remotes. Both temporary projects and their empty unique parent remain absent.

## 8. Specific recommendation and tradeoff

**Recommended next decision:** keep the existing strict/stable-only policy and defer M1.2 until a **stable ORM release containing the declaration fixes published in PR 6588/1.0.0-rc.6** is available. Then test its exact stable ORM/Kit pins through the same isolated gate and a fresh disposable real workspace with correct build ordering. Passing both permits adoption under the user's existing conditional authorization; no renewed P3 request is needed. Tradeoff: database progress waits for an eligible release while the working M0/M1.1 baseline and full declaration checks remain intact.

**Proposal only, not applied:** permitting evaluation of exact ORM/Kit 1.0.0-rc.6 would change the user's stable-only dependency policy and introduce prerelease/breaking-change risk. Release notes demonstrate a published fix, not verified compatibility. This alternative is not recommended or executed in this task. Compiler changes, `skipLibCheck`, patches/stubs, unrelated drivers and replacement architecture were not applied.

No exact stable solution passed, so conditional implementation did not start. P3 stays approved, M1.2/M1 stay incomplete, and P4/P5 remain unapproved. After eventual compatibility and all real database/readiness/ownership-cleanup acceptance succeeds, the next approval is **P4 for M1.3 schema/migrations**; it is not reached now.

## Sources

- Official npm metadata: [ORM 0.45.4](https://registry.npmjs.org/drizzle-orm/0.45.4), [ORM 0.39.3](https://registry.npmjs.org/drizzle-orm/0.39.3), [Kit 0.31.11](https://registry.npmjs.org/drizzle-kit/0.31.11), [Kit 0.30.4](https://registry.npmjs.org/drizzle-kit/0.30.4), [pg 8.23.1](https://registry.npmjs.org/pg/8.23.1), [pg types 8.23.1](https://registry.npmjs.org/%40types%2Fpg/8.23.1).
- Official release notes: [0.45.4](https://github.com/drizzle-team/drizzle-orm/releases/tag/0.45.4), [0.39.3](https://github.com/drizzle-team/drizzle-orm/releases/tag/0.39.3), [0.40.0/Gel introduction](https://github.com/drizzle-team/drizzle-orm/releases/tag/0.40.0), [Kit 0.30.4](https://github.com/drizzle-team/drizzle-orm/releases/tag/drizzle-kit%400.30.4), [1.0.0-rc.6](https://github.com/drizzle-team/drizzle-orm/releases/tag/v1.0.0-rc.6).
- Official stable source: [0.45.4 compiler configuration](https://github.com/drizzle-team/drizzle-orm/blob/0.45.4/tsconfig.json), [PostgreSQL relational query source](https://github.com/drizzle-team/drizzle-orm/blob/0.45.4/drizzle-orm/src/pg-core/query-builders/query.ts); installed declarations were independently inspected.
- Preserved [prior blocked attempt](2026-12-06-m1-2-database-foundation.md), [setup evidence](2026-12-06-local-wsl-docker-setup.md), [M1 plan](../../docs/M1_IMPLEMENTATION_PLAN.md), [decisions](../../docs/DECISIONS.md).
