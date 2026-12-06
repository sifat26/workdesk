# M1.2 - Database Foundation Attempt and Strict-Compatibility Blocker

**Date:** 2026-12-06  
**Status:** **BLOCKED**. P3 approved for M1.2 only; M1.2 unchecked and M1 incomplete. M0/M1.1 preserved. P4/P5 unapproved.

## 1. Scope and verified starting state

The user authorized the exact reviewed stable database dependencies, approved official PostgreSQL image after current identity/platform confirmation, uniquely owned disposable local containers/networks/volumes, necessary application/configuration/tests/docs, local API/database processes and anonymous loopback-only readiness. Schema/migrations/OpenAPI/authentication/encryption/cloud/VPS/deployment/M2, staging/commits/push/remotes and unrelated system changes were excluded.

Loaded [AGENTS](../../AGENTS.md), required project/specification documents, [current status](../../docs/CURRENT_STATUS.md), [decision history](../../docs/DECISIONS.md), [M1 plan](../../docs/M1_IMPLEMENTATION_PLAN.md), prior setup/prerequisite/M1.1 reports, actual source/tests/manifests and strict configuration. Git was unborn `main`, empty index, no commits/remotes; 63 existing nonignored project files were preserved with per-file SHA-256 evidence outside the repository. They were existing untracked work, not disposable scratch files. The expected edits, dependency/resource gates, risks and tests were explained before implementation.

The existing IDE PATH remained stale, so Docker checks used the installed CLI under `%LOCALAPPDATA%\Programs\DockerDesktop\resources\bin\docker.exe`, without reinstalling or changing system configuration. WSL/Docker setup was not repeated. Previous installed versions remain WSL 3.0.5.0/default 2, per-user Desktop 4.101.0, CLI/server 29.10.1 and Compose v5.8.1; this attempt did not rerun WSL version/status or installation checks.

## 2. Locality and official image gates

Before engine contact, checked presence only for `DOCKER_HOST`, `DOCKER_CONTEXT`, `DOCKER_CONFIG`, `DOCKER_TLS`, `DOCKER_TLS_VERIFY`, `DOCKER_CERT_PATH`, `DOCKER_API_VERSION`, `DOCKER_CUSTOM_HEADERS` and `DOCKER_AUTH_CONFIG` in process/user/machine scopes. All absent; no values/auth files were exposed. Offline `context show` and formatted `context inspect` established selected **desktop-linux** and effective **`npipe:////./pipe/dockerDesktopLinuxEngine`**. No context was switched. Only then did minimal formatted server queries establish **29.10.1 / Linux / x86_64**; the earlier query also reported **6.18.58.1-microsoft-standard-WSL2**.

Current official [Docker Hub metadata](https://hub.docker.com/v2/repositories/library/postgres/tags/18.7-bookworm) and [registry manifest](https://registry-1.docker.io/v2/library/postgres/manifests/18.7-bookworm) confirmed the candidate without substitution:

| Evidence | Verified registry identity |
| --- | --- |
| Official tag | `postgres:18.7-bookworm` / `library/postgres` |
| Immutable multi-platform index | `sha256:e742a2668255221388004f3a42b6150a2103f5054ab3a4a93ae9e4f01e551c35` |
| Selected platform | `linux/amd64` |
| Child manifest | `sha256:e7213419f07ddec4185ba84d357ab644cf19c52e7ef95ac59ff37cb6c8e1c763` |
| Pulled image/local RepoDigest | **NOT RUN**; no image pull. |
| PostgreSQL server version/query | **NOT RUN**; no PostgreSQL execution. |

Anonymous registry authorization was handled in memory, not printed/stored. Metadata identity is not a container-signature or runtime acceptance claim. A draft Compose pin was removed with the blocked application attempt; no runnable Compose definition remains. Reverify the exact identity before resumed execution.

**Resource Saver/workload uncertainty: unresolved.** Server metadata remained responsive, but no workload was started because compilation failed first. Neither idle WSL state nor metadata success was used as database acceptance. No Resource Saver/security setting, restart, backend, legal terms or installation was changed to force progress. No legal prompt appeared during these CLI-only checks.

## 3. Dependency investigation and demonstrated blocker

Rechecked official package metadata/stable tags and peers for:

| Package | Exact candidate | Actual result |
| --- | --- | --- |
| `pg` | 8.23.1 | Node >=16; existing Node 24.16.0 satisfies metadata. Installed with no native driver. Runtime untested. |
| `@types/pg` | 8.23.1 | Satisfies the adapter's optional type peer. Installed for the attempt. |
| `drizzle-orm` | 0.45.4 | Stable existing-pool node-postgres adapter verified; installation succeeds, strict declarations fail. |
| `drizzle-kit` | 0.31.11 | Stable CLI metadata checked; no declared Node/TypeScript peer is not runtime compatibility proof. No generation/migration/CLI operation run. |

Direct pins were added intentionally before `pnpm install --ignore-scripts`. Installation passed, adding 32 packages, followed by a passing existing-workspace frozen install. Strict peers/engines and disabled lifecycle scripts were preserved. Deprecated transitive `@esbuild-kit/core-utils@3.3.2` and `@esbuild-kit/esm-loader@2.6.5` warnings were observed, not hidden or solved through an unrelated upgrade.

`pnpm --filter @workdesk/api... typecheck` failed with compiler exit 2. Shared no-emit checking passed, while stale emitted shared output lacked the draft readiness export. More importantly, Drizzle's own declarations failed. A separate input with no WorkDesk/shared contract/schema/SQL/Kit imports isolated the dependency failure:

```typescript
import { drizzle } from 'drizzle-orm/node-postgres';

export const factory = drizzle;
```

From the API directory, the final bounded reproduction invoked the installed compiler directly through Node with these arguments:

```powershell
node G:\WorkDesk_Project\node_modules\typescript\bin\tsc --ignoreConfig --noEmit --module NodeNext --moduleResolution NodeNext --target ES2023 --strict --exactOptionalPropertyTypes --noUncheckedIndexedAccess --types node m12-drizzle-repro.mts
```

The compiler child returned **exit 2 / 72 diagnostics**. Its wrapper completed normally after recording that failure; wrapper exit 0 is not compiler success. TypeScript library checking remained enabled. The temporary input was removed after evidence capture.

Examples in the actual installed 0.45.4 declarations:

- `pg-core/policies.d.ts`: TS2420, `PgPolicy` incorrectly implements `PgPolicyConfig`, including exact optional-property incompatibility.
- `pg-core/query-builders/query.d.ts`: TS2420, `PgRelationalQuery` lacks required `SQLWrapper.getSQL`.
- `pg-core/roles.d.ts`: TS2559, `PgRole` has no properties in common with `PgRoleConfig`.
- Cross-dialect declarations additionally produce missing `gel`/`mysql2` optional-module errors and intrinsic MySQL/SingleStore declaration errors. Installing unrelated adapters would not repair the PostgreSQL errors.

Two preliminary PowerShell capture wrappers exited 1 without usable compiler evidence. The first direct compiler attempt hit TypeScript 6's TS5112 because a local configuration exists when source files are specified; the corrected isolated invocation used `--ignoreConfig` plus explicit unchanged strict settings and produced the 72 real dependency diagnostics. No diagnostic attempt was counted as a passing check.

Read installed stable adapter/declaration/pg configuration source. The direct public PostgreSQL adapter already imports the failing PostgreSQL declaration graph, so avoiding the broad root `sql` import does not solve it. [Upstream issue 5187](https://github.com/drizzle-team/drizzle-orm/issues/5187) documents matching strict-library errors; its [reproduction/fix-combination comment](https://github.com/drizzle-team/drizzle-orm/issues/5187#issuecomment-5742822569) also distinguishes intrinsic errors from remaining optional-driver resolution. This corroborates the local result, not a verified published fix. The early progress note mentioning release-candidate fixes was not established by this investigation; no RC was evaluated or adopted.

**Stop rule:** [the approved plan](../../docs/M1_IMPLEMENTATION_PLAN.md) explicitly requires investigation and review when exact candidates cannot work unchanged. No `skipLibCheck`, ambient stub, cast-based type erasure, node_modules patch, compiler downgrade/upgrade, unrelated database driver, forced peer, RC or substitute ORM/version was used. No alternate exact pair is currently verified.

## 4. Attempt, rollback and preservation

Draft work covered loopback database-URL validation, Nest-owned pool/Drizzle lifecycle, bounded readiness and shared contract, typed future Kit configuration, exact-digest Compose, synthetic helper/unit cases and explicit database command wiring. It was not accepted or run against PostgreSQL. The harness and real integration entry had not been completed. Two draft tests were accidentally nested; the entire unaccepted draft, including those defects, was removed rather than retained or claimed as tested.

Removed only the seven task-created draft source/configuration/test/Compose files and one temporary reproduction file. Restored the 17 manually edited pre-existing source/test/configuration/manifest files and regenerated the original lockfile through the restoring scripts-disabled install. No pre-existing file was deleted, no user work reset/overwritten, no broad directory removed. After restoration, **all 63 baseline file hashes matched**, including source/tests, `.env.example`, package manifests, strict configuration, lockfile, CI and historical documentation. Later final differences are only the documentation inventory below.

The current application remains the accepted M1.1 implementation: liveness 200 `{"status":"ok"}`, readiness/docs/product routes absent, no `DATABASE_URL` requirement or database dependency/provider/harness/commands/configuration/schema/migrations. No broken `test:db`/`test:db:local` scripts or success-shaped fallback were retained.

## 5. Commands actually executed and validation

| Command/check | Actual result |
| --- | --- |
| Required context/source/test/manifest reads, Git checks, SHA-256 baseline | Completed; 63 original project files, unborn main, empty index/no remote/commit. Expected Git log exit 128 because no commit exists. |
| Offline override checks / `docker context show` / formatted context inspect | PASS; selected exact local pipe before engine contact. |
| Endpoint-gated narrow `docker --context desktop-linux info --format ...` | PASS; 29.10.1/Linux/x86_64. Metadata only. |
| Official image/package metadata queries | PASS for recorded identity/platform/pins/peers; no pull or runtime compatibility inferred. |
| `pnpm install --ignore-scripts` after dependency edits | PASS; 32 packages added, transitive deprecation warnings above. |
| `pnpm install --frozen-lockfile --ignore-scripts` on attempted stack | PASS; existing workspace, not clean install. |
| `pnpm --filter @workdesk/api... typecheck` on draft | FAIL, exit 2; Drizzle declaration failures plus stale shared-export noise. |
| Corrected adapter-only direct `tsc` reproduction | FAIL, compiler exit 2/72 diagnostics; no stale shared-output dependency. Preliminary invocation failures distinguished above. |
| `pnpm install --ignore-scripts` after removing draft dependency edits | PASS; 32 packages removed from the workspace dependency graph and original lockfile hash restored. Store caches not globally deleted. |
| `pnpm exec prettier --write apps\api\src\config\environment.ts` | Reported unchanged; no formatting bypass. Final one-blank-line restoration then matched the original hash. |
| Baseline SHA-256 comparison | PASS, **63/63 original files identical before documentation updates**. |
| `pnpm install --frozen-lockfile --ignore-scripts` on restored baseline | PASS, already up to date; not a clean install. |
| `pnpm format:check` | PASS; existing source/config format scope, Markdown outside configured glob. |
| `pnpm lint` | PASS, zero warnings. |
| `pnpm typecheck` | PASS restored baseline; tooling and API checks executed; shared no-emit/build cached, **2 cached of 3 Turbo tasks**. |
| `pnpm build` | PASS restored baseline; API executed/shared cached, **1 cached of 2 tasks**. |
| `pnpm exec turbo run test --force` | PASS, **4 configuration + 13 API**, zero failures/cancellations/skips; **4/4 Turbo tasks executed, 0 cached**. Shared/API outputs freshly rebuilt. |
| `pnpm test:db:local` / database integration | **NOT RUN**, 0 database tests. Incomplete command/harness removed. |
| PostgreSQL server/query/Drizzle/readiness success/timeout/rollback acceptance | **NOT RUN**. |
| Cleanup after successful/failed database workload | **NOT RUN**, no workload/resource ever created. Absence check is not cleanup-path acceptance. |
| Clean installation / migrations / hosted CI | **NOT RUN / NOT RUN / NOT RUN**. |
| Final documentation/preservation QA | PASS: nine changed/new documents read back, **73 relative links / 0 broken**, **55/55 protected original hashes** identical, original ADR/setup bytes preserved before appended sections, exactly one new report and all eight task-created draft/reproduction files absent. |
| Final Git verification | PASS: unborn `main`, expected HEAD-verification exit 1, empty index, no remotes; 64 nonignored project files. |

Actual 13 API tests comprise 6 environment, 3 real DI/HTTP and 4 startup tests, including emitted-entry smoke. Ordinary tests require no database and continue to assert readiness absence. These runs validate preserved M1.1, not the removed M1.2 draft. Tests reported closure of entry PIDs 3040, 5348, 16664 and 8240; in-process HTTP applications also close through existing test teardown.

The first read-only final QA wrapper exited 1 because the session baseline JSON has a UTF-8 BOM. Correcting the reader to remove only that leading BOM in memory allowed every verification to pass; no repository or baseline file was changed by the wrapper.

## 6. Ownership/resources and final repository checks

No image pull, Compose up/down, database connection, schema generation, migration or owned API/database integration process was started in M1.2. No run/project identifier or storage was allocated. Final checks repeated the offline override/context gate, then Linux-server verification, followed by label-filtered container/network/volume lists (`label=io.workdesk.test-run`): **0 / 0 / 0**. No global listings of credentials/config, prune, resource removal or process-name-based termination occurred. The successful forced tests close their own exact entry children; final exact-entry process checks found no remaining task-owned API entry.

Read back all nine changed/new documents and verified **73 relative links, zero broken**. All **55 protected original files** still match their baseline hashes; reconstructing the original ADR/setup prefixes by removing only the appended sections and boundary newline reproduces their exact original hashes. The final inventory is eight modified original documents and one new report, with no other new nonignored file; all eight task-created draft/reproduction files are absent. Final Git checks confirm unborn main, empty index/no remotes/no commits; no staging/push/deployment. The shared workstation's authorized Desktop/backend remains installed; it is not a task-owned database process to terminate. No additional application checks were needed for the final Markdown-only handoff edits.

## 7. Final file inventory

**Created (1):**

- This [M1.2 report](2026-12-06-m1-2-database-foundation.md).

**Modified (8):**

- [Current status](../../docs/CURRENT_STATUS.md): P3 approved, M1.2 blocker/restoration/validation and next decision.
- [Decision log](../../docs/DECISIONS.md): append ADR-011 only; ADR-001 through ADR-010 preserved.
- [M1 plan](../../docs/M1_IMPLEMENTATION_PLAN.md): scoped approval, actual compatibility gate, image/resource contract and blocked acceptance.
- [API specification](../../docs/API_SPECIFICATION.md): approved readiness shape/bound distinct from current 404.
- [Database operating boundary](../../docs/DATABASE_SCHEMA.md): local-only approval, no schema/migration/working command claim.
- [API guide](../../apps/api/README.md): working M1.1 instructions preserved; P3/blocker/current absence clarified.
- [Dated setup report](2026-12-06-local-wsl-docker-setup.md): append P3 verification and unresolved workload result; historical setup evidence preserved.
- [Latest session](../latest-session.md): current blocked handoff.

**Deleted pre-existing files:** none. Task-created unaccepted drafts/reproduction were removed as described above; no application, dependency/lockfile, strict configuration, CI, existing test or schema/migration change remains.

## 8. Remaining limitations and exact next decision

M1.2 is **BLOCKED**, not partial acceptance or complete. No compatible replacement pin/fix was verified, no real PostgreSQL server version or Drizzle query was observed, and no readiness/lifecycle/owned cleanup acceptance ran. Resource Saver/workload behavior remains an explicit unknown, not grounds for reinstalling/restarting or changing security settings. Local metadata and existing API tests cannot replace real database evidence.

Next bounded review: an exact stable Drizzle/Kit solution that actually passes this PostgreSQL-only strict gate, or a specifically reviewed upstream-supported fix, without weakening current guarantees. No such substitute is adopted by this report. P3's scope is already approved and need not be approved again; after resolving compatibility, resume M1.2 and perform every required real query/readiness/timeout/transaction/shutdown/success-and-failure cleanup test. Only after M1.2 completion should P4/M1.3 schema review be requested. Stop before M1.3; P4/P5 remain unapproved.

## Sources

- Official npm metadata: [pg 8.23.1](https://registry.npmjs.org/pg/8.23.1), [pg types 8.23.1](https://registry.npmjs.org/%40types%2Fpg/8.23.1), [ORM 0.45.4](https://registry.npmjs.org/drizzle-orm/0.45.4), [Kit 0.31.11](https://registry.npmjs.org/drizzle-kit/0.31.11).
- Official [stable adapter source](https://github.com/drizzle-team/drizzle-orm/blob/0.45.4/drizzle-orm/src/node-postgres/driver.ts) and installed package declarations; [upstream issue 5187](https://github.com/drizzle-team/drizzle-orm/issues/5187).
- Official [PostgreSQL image](https://hub.docker.com/_/postgres), [Hub tag metadata](https://hub.docker.com/v2/repositories/library/postgres/tags/18.7-bookworm), [Docker registry](https://registry-1.docker.io/v2/library/postgres/manifests/18.7-bookworm).
- Preserved [prerequisite report](2026-12-06-m1-2-prerequisites.md), [setup evidence](2026-12-06-local-wsl-docker-setup.md), and [accepted M1.1 evidence](2026-12-06-m1-1-api-foundation.md).
