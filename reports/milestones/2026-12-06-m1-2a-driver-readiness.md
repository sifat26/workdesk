# M1.2a - pg Driver, Disposable PostgreSQL and Local Readiness

**Date:** 2026-12-06  
**Outcome:** **COMPLETE for M1.2a driver/workload/readiness acceptance. Overall M1.2 and M1 remain incomplete.** Drizzle/Kit integration remains deferred; P3 and this split are approved, P4/P5 remain unapproved.

## 1. Scope, starting state and preservation

Loaded [AGENTS](../../AGENTS.md), required product/architecture/security/database/API documents, current status, ADR-011, M1 plan, setup/compatibility evidence and actual source/tests/manifests/compiler settings. Starting Git: unborn `main`, empty index and no remotes. Captured hashes for **65 existing nonignored files** in session storage before edits. Existing untracked work was preserved; no reset, staging, commit, push or remote configuration occurred.

The user explicitly approved decoupling pg lifecycle, disposable execution and bounded readiness from the failed ORM gate. Explained dependencies, affected modules, sequence, resource/security boundaries and tests before implementation. Reverified only pg/types **8.23.1** before adoption. Did not repeat either failed stable Drizzle investigation, install ORM/Kit, create Drizzle configuration or add another persistence framework. [The original blocked attempt](2026-12-06-m1-2-database-foundation.md), [two-candidate compatibility report](2026-12-06-m1-2-drizzle-compatibility.md), M0/M1.1 reports and ADR-001 through ADR-011 remain historical evidence. [ADR-012](../../docs/DECISIONS.md) appends the approved split.

Node **24.16.0**, pnpm **11.7.0**, TypeScript **6.0.3**, Node types **24.19.4**, strict peers/engines, disabled lifecycle scripts and every shared strict option/library check remain unchanged. There was no clean-install test, compiler downgrade/relaxation, type-erasing workaround, native driver or dependency declaration patch. Real env/credential files were not read; examples use placeholders, tests use synthetic data.

## 2. Implemented behavior

- **Local targets:** required runtime `DATABASE_URL`, validated before connection into explicit host/port/user/password/database. Only numeric IPv4 `127/8` or exact `::1`; reject remote/DNS, malformed encoding, query/hash overrides, whitespace, missing/unsafe fields. Errors expose key names/generic categories, not values. Explicit pg connection/options prevent inherited `PG*` settings from overriding the target. Valid unavailable configuration permits API startup.
- **One Nest-owned lazy pool:** maximum 5; acquisition, client query, statement and idle-in-transaction limits **2000ms**; idle **10000ms**. Checked-out clients release in `finally`; failed operations discard unsafe connections. Failed transactions roll back on the same connection and successful SQL-error rollback permits verified backend reuse. Application close drains the pool with a **3000ms** bound, destroying outstanding checked-out clients and surfacing sanitized failure if exceeded. No generic repository/query framework.
- **Exact shared health contracts:** live HTTP 200 `{"status":"ok"}` without a DB query; ready HTTP 200 `{"status":"ready"}` or HTTP 503 `{"status":"not_ready"}` after a bounded real query. No error-envelope additions/internal values. Internal readiness deadline **2800ms**, including acquisition; final combined pool-contention/query HTTP test **2813ms**, below the approved **3000ms** limit. Unknown/unversioned/docs/product routes remain absent; CORS/proxy trust remain disabled.
- **Explicit integration target:** `TEST_DATABASE_URL` requires the harness's disposable marker, 24-hex run identity, matching synthetic database/role/password and inspected port. No runtime fallback. Ordinary configuration/API tests use a valid synthetic unavailable URL and require no live database. `MIGRATION_DATABASE_URL` is future command-specific work; migration configuration/commands do not exist.
- **Strict compiled harness:** source/tests/scripts are covered by API no-emit checking, with separate harness emit into ignored build output. Root `test:db:local` builds required packages, compiles tests/harness, then executes real acceptance directly. Ordinary tests invoke only the unit-test glob. Database acceptance is not cached; Turbo `test:db` is explicitly `cache: false`.

## 3. Locality, image and actual server evidence

Before engine contact, presence-only checks require absence of `DOCKER_HOST`, `DOCKER_CONTEXT`, `DOCKER_CONFIG`, `DOCKER_TLS`, `DOCKER_TLS_VERIFY`, `DOCKER_CERT_PATH`, `DOCKER_API_VERSION`, `DOCKER_CUSTOM_HEADERS` and `DOCKER_AUTH_CONFIG` in process/user/machine scopes. Offline `context show` and formatted `context inspect` require selected **desktop-linux** and exact **`npipe:////./pipe/dockerDesktopLinuxEngine`**. Only then query Linux-engine metadata; no context switch or remote contact. The harness stops on ambiguity.

Used the already installed CLI at `%LOCALAPPDATA%\Programs\DockerDesktop\resources\bin\docker.exe`, avoiding the existing IDE's stale PATH. Docker CLI/server **29.10.1**, Compose **v5.8.1**, server Linux/x86_64. Restricted child PATH contains verified Docker/Node/Windows executable locations for the bundled helper; no user/system PATH was changed. No WSL/Docker reinstall, restart, Resource Saver/security change, new distribution, legal acceptance, cloud integration or backend change. WSL version/status/installer checks were **NOT RUN again**; their earlier evidence is preserved in [the setup report](2026-12-06-local-wsl-docker-setup.md).

Official anonymous registry authorization stays in memory. Before pulling, verify the registry digest header against computed manifest content, exact approved index and unique linux/amd64 child, then inspect the local pulled image/platform/descriptor. No tag substitution on mismatch.

| Evidence | Actual verified value |
| --- | --- |
| Official image | `postgres:18.7-bookworm` / `library/postgres` |
| Pinned index | `sha256:e742a2668255221388004f3a42b6150a2103f5054ab3a4a93ae9e4f01e551c35` |
| Platform / child manifest | `linux/amd64` / `sha256:e7213419f07ddec4185ba84d357ab644cf19c52e7ef95ac59ff37cb6c8e1c763` |
| Child config | `sha256:b13c09fd6715320d084ad6f6f91373d07129f4678d3776b63291f1354a838be3` |
| Official source revision / created metadata | `31f4af9d429410ba4ad1f6e394daecd9ae7edfa7` / 2026-11-24 |
| Local repository digest | `postgres@sha256:e742a2668255221388004f3a42b6150a2103f5054ab3a4a93ae9e4f01e551c35` |
| Actual PostgreSQL server | **18.7 (Debian 18.7-1.pgdg12+5)** |
| Actual `server_version_num` | **180007** |

Docker 29's image store reports index identity on unqualified inspect and child-manifest identity/descriptor for explicit platform inspect; `.Id` is not necessarily the config digest. Container ownership accepts only the verified content-chain identities and exact pinned image reference, labels/storage/network. These content checks are not a container-signature or independent security certification claim. The approved image cache is intentionally retained.

**Active-workload uncertainty is resolved:** bounded real PostgreSQL startup and successful real queries/HTTP readiness executed. Idle WSL distribution state was not an acceptance gate, and the earlier Stopped observation's exact cause is not diagnosed by this success.

## 4. Owned resources, finite limits and cleanup

Each run generates a unique `workdesk-m1-test-<24hex>` project, run label `io.workdesk.test-run`, synthetic `wd_<run>` database/role and random password. Refuse colliding names/projects or unexpected/inherited resources. Compose uses a new named owned volume at PostgreSQL 18's `/var/lib/postgresql` root and one owned network; no host mounts/networking, existing database, user data or trust authentication. Host/local initialization authentication uses SCRAM.

Only a dynamic **127.0.0.1** host port is published; inspect actual binding before connecting. Credentials pass only to bounded child environments, never command arguments, checked-in files, logs or rendered Compose. An exact owned empty env file, isolated project directory and disabled implicit Compose env discovery prevent reading real files. Raw Docker/test stderr is classified/withheld rather than exposed with possible credentials.

Limits: official HTTP requests **20 seconds**, pull **240 seconds**, Compose startup health wait **90 seconds** with CLI bound **110 seconds**, test process **120 seconds**, integration test **15 seconds**, process-descendant closure **15 seconds**, container stop **5 seconds** with CLI bound **15 seconds**, exact resource removal **20 seconds**. Test clients and API children close before resource teardown. Bounded exact-parent PowerShell checks verify descendants; an unverified process closure prevents removal. No broad name-based process killing occurs.

In `finally`, discover resources by exact run/project/name, verify names, labels and container image/mount/network ownership, then stop/remove exact owned IDs and verify absence. Created-but-unstarted partial startup is covered. Cleanup failure fails the command and reports remaining owned identifiers; no global prune or broad deletion. Exact empty temporary files/directories are also removed.

Final successful **root** run:

| Scenario | Unique project | Actual publication / result | Cleanup |
| --- | --- | --- | --- |
| Success | `workdesk-m1-test-d6f6b93bcf564896f48a18e9` | `127.0.0.1:32770`; **12/12 tests**, no failures/skips/cancellations; suite 12382.3929ms | Child closed; **0 containers/0 networks/0 volumes** |
| Failed test | `workdesk-m1-test-2c53cd3a9f825dfd1ed8ab7c` | `127.0.0.1:32771`; real query, pool closed, intentional exit **23** observed | Child closed; **0/0/0** |
| Partial startup | `workdesk-m1-test-f3718e27511148784682524b` | Container created but unstarted; intentional failure reached | **0/0/0** |

Harness reports **cleanup acceptance 3/3**. The expected failed-test/partial-start fixtures count as cleanup scenarios, not additional database test passes. Earlier successful direct-harness projects `workdesk-m1-test-973c3f8cf10c929ea741c79b`, `workdesk-m1-test-edb734cf93678329c147d0fb` and `workdesk-m1-test-a0bbc14e41fe7e238abbc3d3` also ended at 0/0/0.

Final independent offline-locality-gated engine checks again returned Linux/x86_64/29.10.1 and **zero resources with `io.workdesk.test-run`**. A narrow read-only process check found **zero matching API/test processes** and **zero M1.2a scratch directories**. No cleanup command targeted unrelated resources. Docker Desktop/backend and the immutable image cache are intentionally retained.

## 5. Real database acceptance (12 tests)

1. Real pg query and actual server version; initially no public product relations.
2. One Nest pool, real HTTP readiness success and exact independent liveness.
3. Emitted API entry queries PostgreSQL through readiness and closes.
4. Unavailable target yields 503 readiness while liveness remains 200.
5. Stalled handshake is bounded and failed connections release.
6. Five checked-out clients bound acquisition under contention; liveness remains available and pool later recovers.
7. Combined acquisition delay and real delayed query meet the total three-second readiness HTTP budget.
8. Slow statement times out with sanitized failure, release and recovery.
9. Real division-by-zero transaction rolls back `SET LOCAL`; subsequent operation reuses the same backend PID.
10. Successful transaction releases; Nest shutdown drains the pool.
11. Shutdown waits for a checked-out client returned after 150ms.
12. Unsafe integration targets reject before socket acquisition.

Mocks/ordinary tests do not establish this database acceptance. No test creates a product table/schema or generates/applies a migration. Missing prerequisites fail instead of skipping.

## 6. Commands actually executed and results

Read-only inspection used file tools, Git status/index/log/remote checks, preservation hashing, official npm metadata, Docker offline context/override checks and narrow local-engine/registry metadata. The expected `git log` failure means unborn main, not a failed application check. No real credential file/configuration dump was used.

The following root validation commands actually ran:

```powershell
pnpm install --ignore-scripts
pnpm install --frozen-lockfile --ignore-scripts
pnpm format:check
pnpm lint
pnpm typecheck
pnpm build
pnpm exec turbo run test --force
pnpm test:db:local
```

| Command/check | Actual final result and cache scope |
| --- | --- |
| Official pg/types metadata | PASS, exact 8.23.1 pins; existing Node satisfies pg >=16. No native driver installed. |
| `pnpm install --ignore-scripts` | PASS after intentional manifest changes; **15 packages added**. Strict peers/engines retained. |
| `pnpm install --frozen-lockfile --ignore-scripts` | PASS in existing workspace. **Not a clean/fresh installation.** |
| Targeted formatter writes | Applied to changed code/JSON/YAML, followed by passing root format check. Markdown is outside the configured formatter glob. |
| `pnpm format:check` | **PASS**. |
| `pnpm lint` | **PASS**, no warnings. |
| `pnpm typecheck` | **PASS**; tooling/API executed; **2/3 Turbo tasks cached**. Includes harness and test source, no shared strictness reduction. |
| `pnpm build` | **PASS**; API executed, shared build cached (**1/2**). |
| `pnpm exec turbo run test --force` | **PASS: 4 configuration + 17 API**, zero failures/skips; **4/4 tasks executed, 0 cached**, shared/API freshly rebuilt. |
| `node apps\api\build\harness\postgres-test.js` | **PASS** in the direct rerun after fixing bounded harness defects: 12 real tests and 3 cleanup scenarios. |
| Final `pnpm test:db:local` | **PASS: 12 real database tests**, zero failures/skips; **3/3 cleanup scenarios**. Its prerequisite build was **2/2 cached** immediately after forced rebuild; test/harness compilation and acceptance actually executed uncached. |
| Final Docker resource/process/scratch checks | **PASS**, all owned resources/processes/temporary directories absent; approved image retained. |
| Clean install | **NOT RUN**. Historical M0 clean install is not M1.2a evidence. |
| Hosted CI / Linux database CI | **NOT RUN / NOT RUN**; quality workflow unchanged, no database job added. |
| Drizzle/Kit integration / migration generation/application | **NOT RUN / NOT RUN**, deferred/excluded. No compatibility claim. |

The harness's actual Docker operations are explicit-context `pull --platform linux/amd64` of the exact approved reference, formatted `image inspect --platform linux/amd64`, uniquely named Compose `up --detach --wait --wait-timeout 90 --no-build --pull never postgres` (or `create --no-build --pull never postgres` for partial startup), filtered discovery/ownership inspection, then exact-ID stop/removal. Generated project/env-file arguments contain no credential values. The code defines the complete bounded invocation and exact ownership checks; no Compose rendering or prune ran.

### Failures found, fixes and reruns

- Initial strict checking rejected a per-query `query_timeout` field absent from the installed public `QueryConfig` type. Retained the typed public query API and used an explicit readiness deadline; no cast/type stub/check suppression.
- Initial lint found a control-character regex and throw from `finally`; replaced validation with character-code checks and surfaced cleanup failure after `finally`. Exact empty-directory cleanup uses `rmdir`.
- First root database run failed **before resource creation**: restricted child PATH omitted the bundled Docker credential helper. Added only verified executable directories to that child's PATH, not workstation configuration. The command failed honestly; no success or database test count was claimed.
- Next root run verified/pulled the approved image but failed **before resource creation** on the assumed config-style image ID. Inspected the index/child/config identities separately and changed ownership validation to the verified content chain, retaining exact image/labels/storage/network checks. No image substitute or weaker type check.
- Added explicit descendant-closure verification before teardown. The direct harness then passed, followed by all final quality/build/forced tests and the **root** database command passing. Earlier failures are not erased by the final pass.

## 7. File inventory

**Created (11):**

- [Database target validator](../../apps/api/src/database/database-target.ts), [Nest lifecycle service](../../apps/api/src/database/database.service.ts), [database module](../../apps/api/src/database/database.module.ts).
- [Strict disposable harness](../../apps/api/scripts/postgres-test.ts), [harness compilation config](../../apps/api/tsconfig.harness.json), [pinned Compose](../../infrastructure/docker/compose.postgres.yml).
- [Test target helper](../../apps/api/test/helpers/database.ts), [target unit tests](../../apps/api/test/unit/database-target.test.ts), [real integration tests](../../apps/api/test/integration/database.test.ts), [intentional failure fixture](../../apps/api/test/fixtures/failing-database.ts).
- This dated M1.2a report.

**Modified existing (25):**

- [Root manifest](../../package.json), [lockfile](../../pnpm-lock.yaml), [Turbo tasks](../../turbo.json), [placeholder environment example](../../.env.example).
- [API manifest](../../apps/api/package.json), [API no-emit config](../../apps/api/tsconfig.json), [test emit config](../../apps/api/tsconfig.test.json).
- [Application module](../../apps/api/src/app.module.ts), [environment validation](../../apps/api/src/config/environment.ts), [health controller](../../apps/api/src/health/health.controller.ts).
- [Application test helper](../../apps/api/test/helpers/application.ts), [process helper](../../apps/api/test/helpers/process.ts), [environment tests](../../apps/api/test/unit/environment.test.ts), [health tests](../../apps/api/test/unit/health.test.ts).
- [Shared health contract](../../packages/shared-schemas/src/health.ts), [shared exports](../../packages/shared-schemas/src/index.ts).
- [Root guide](../../README.md), [API operating guide](../../apps/api/README.md), [current status](../../docs/CURRENT_STATUS.md), [append-only decisions](../../docs/DECISIONS.md), [M1 plan](../../docs/M1_IMPLEMENTATION_PLAN.md), [API specification](../../docs/API_SPECIFICATION.md), [database operating boundary](../../docs/DATABASE_SCHEMA.md).
- [Latest session](../latest-session.md), [setup evidence - appended continuation only](2026-12-06-local-wsl-docker-setup.md).

**Deleted:** none. No product schema/migration, Drizzle configuration or database CI file was created. Historical failed-investigation/M0/M1.1 reports, shared strict settings, root compiler settings, workspace engine/peer policy and quality CI remain unchanged. The final hash/link/Git readback checks are recorded below.

## 8. Limitations and exact next decision

- **Overall M1.2 is not complete.** Drizzle remains planned; pg execution proves neither ORM declaration/runtime compatibility nor Kit CLI/migration correctness. The existing conditional authorization requires an eligible stable exact pair with shipped fixes to pass isolated and fresh real-workspace gates before adoption. Do not repeat the same two failed probes, evaluate a prerelease or weaken checking without a new specific policy decision.
- Current harness intentionally requires the approved **Windows Docker Desktop** endpoint and uses bounded PowerShell checks. Linux portability/database CI is future P5 work; no hosted/Linux success is claimed.
- All databases are synthetic/disposable; no persistent development database remains. Placeholder runtime configuration does not provision one. Runtime connectivity is not authentication, tenant isolation, encryption, schema/migration readiness, hosting selection or production readiness.
- No schema/table/migration, OpenAPI, authentication/encryption, cloud/VPS/deployment, system/security/restart/reinstall, staging/commit/push/remote or M1.3/M2 work. Future legal prompts still require manual review.

**Next:** review this M1.2a handoff and retain the pg-only split while awaiting a stable Drizzle/Kit solution that passes both gates under existing permission. P3 does not need approval again. After eventual full M1.2 acceptance, obtain exact **P4 schema/migration approval**; **P5 remains unapproved**. Neither next milestone is started automatically.

## 9. Final documentation, preservation and Git verification

- Read back the changed sections of all **10 Markdown documents**. Checked **119 local file-link targets**, with **zero broken targets**. Historical external source URLs were retained; this final documentation pass did not re-fetch them or repeat the Drizzle investigation.
- Compared all **65 starting files** with the captured SHA-256 snapshot: **40 unchanged, 25 intentionally modified, zero deleted**; **11 new nonignored files**, exactly matching section 7. No unexpected existing-file change. Historical M0/M1.1/failed-Drizzle reports, shared compiler/lint/format configuration, engine/peer policy and quality CI retain their starting hashes.
- Independently hashed the original byte prefixes of the decision log and setup report: both match their starting full-file hashes. ADR-001 through ADR-011 and prior setup evidence are preserved exactly; only the new entries are appended.
- Final Git inspection: **unborn main, zero staged files, zero remotes**. The untracked tree is expected for this repository; no baseline commit was created. `rev-parse --verify --quiet HEAD` returned the expected exit **1** for unborn HEAD.
- Final cleanup evidence is in section 4: **zero labeled containers/networks/volumes, zero matching API/test processes, zero M1.2a scratch directories**. No additional workload or process was started during documentation completion.
- Application validation in section 6 preceded these final documentation-only edits. No source/dependency/configuration changed afterward; the passing application suites were not rerun solely for Markdown changes.
