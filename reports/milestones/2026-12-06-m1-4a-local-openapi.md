# M1.4a - Approved local OpenAPI

**Local date:** 2026-12-06 (UTC+06:00)  
**Outcome:** **M1.4a COMPLETE**; implementation, all requested local checks and final documentation/preservation verification **PASS**. **M1.4b Linux harness/CI is unapproved and unstarted; overall M1 remains incomplete.**

## Authorization, baseline and preserved behavior

The user accepted [completed M1.3](2026-12-06-m1-3-identity-metadata.md) and approved P5's local OpenAPI portion only as M1.4a. This authorizes exact Swagger 12.1.3 compatibility/adoption, explicit development-only registration, focused tests, local regressions and handoff. Linux implementation/CI/environment installation, daemon socket exposure, system changes, product/authentication/encryption/schema/hosting/M2, staging, commits and pushes are excluded.

Read [AGENTS.md](../../AGENTS.md), mandatory project context, [the M1 plan](../../docs/M1_IMPLEMENTATION_PLAN.md), accepted M1.3 evidence, current contracts/configuration/source/tests and actual [CI](../../.github/workflows/ci.yml) before editing. The pre-implementation summary covered verified scope, existing lazy pool/health contracts, affected files, dependency gate, exposure/security tests and retained resource boundaries. No already-granted approval was requested again.

Git was checked first: unborn **main**, no HEAD/commits/remotes and an empty index. All original untracked work is treated as existing work. An independent task snapshot captured **90 project files**, **298 installed metadata records** and **755 dependency-link targets**. It supports restoration of only this task's edits without HEAD. No original snapshot is overwritten.

Preserved pins: Node **24.16.0**, pnpm **11.7.0**, Turbo **2.11.13**, TypeScript **6.0.3**, Node types **24.19.4**, Nest common/core/Express/testing **12.6.3**, Config **12.1.1**, pg/types **8.23.1**, node-pg-migrate **9.0.1**, reflect-metadata **0.2.2** and RxJS **7.8.2**. ESM/NodeNext, ES2023-only libraries, all strict settings, effective **skipLibCheck: false**, **noEmitOnError: true**, existing decorator metadata, strict engines/peers and disabled automatic peers remain unchanged. No compiler plugin, patch/stub, broad cast, extra driver, test framework or repeated Drizzle probe.

The Nest-owned pool, health bodies/readiness/lifecycle, reviewed SQL/history command, all **28** PostgreSQL cases and four cleanup modes remain intact. No environment-validator change was necessary: its existing false default and forbidden opt-in already implement the approved configuration boundary.

## Exact dependency evidence and compatibility

Consulted official [12.1.3 npm metadata](https://registry.npmjs.org/@nestjs%2fswagger/12.1.3), [exact tarball](https://registry.npmjs.org/@nestjs/swagger/-/swagger-12.1.3.tgz) and version-tagged [Swagger module](https://github.com/nestjs/swagger/blob/12.1.3/lib/swagger-module.ts), [setup options](https://github.com/nestjs/swagger/blob/12.1.3/lib/interfaces/swagger-custom-options.interface.ts), [UI initializer](https://github.com/nestjs/swagger/blob/12.1.3/lib/swagger-ui/swagger-ui.ts), [document builder](https://github.com/nestjs/swagger/blob/12.1.3/lib/document-builder.ts) and response-decorator declarations. Current/floating APIs were not assumed compatible.

- Archive: **96,171 bytes / 265 entries**, with safe package-relative paths verified before extraction into task-owned session evidence.
- SHA-512: `sha512-YNzjqbqT/Nta3rRpM19P3wMZm/K9bnMYlLhEA+KtcTODATMZHqMaiHamMsnqrg5MFOnvl+6y4pfraHvBVRATww==`.
- SHA-1: `d4961701ab28c0b92769b410971706ef5a082170`.
- Both downloaded hashes match official metadata; **all 265 installed files** match the verified artifact byte-for-byte. The package is ESM, with public main/types at `dist/index.js` / `dist/index.d.ts`.
- Required engines/peers: Node `^20.19.0 || >=22.12.0`, common/core `^12.0.0`, reflect-metadata `^0.1.12 || ^0.2.0`. Optional TypeScript `^5.5.0 || ^6.0.0` admits the existing compiler. Optional Fastify/static/class-transformer/class-validator peers are not installed.
- Exact direct tree: `@microsoft/tsdoc 0.17.1`, `@nestjs/mapped-types 12.0.1`, `@standard-schema/spec 1.1.0`, `es-toolkit 1.53.2`, `js-yaml 5.5.0`, `path-to-regexp 8.4.2`, `swagger-ui-dist 5.35.0`. Installed manifests confirm compatible declared requirements. Mapped-types requires Node >=20.19.0 and compatible Nest/reflect peers; its transformer/validator peers are optional.
- No preinstall/install/postinstall hook appears in Swagger or those seven dependency manifests. Swagger/mapped-types/path-to-regexp publish prepare scripts; **none is executed**. Installation remains scripts-disabled, strict engines/peers and automatic peers disabled.

Added only the approved exact API runtime dependency and package-manager-generated required tree. Existing-workspace scripts-disabled strict-peer installation adds **eight packages**, exit 0; frozen installation subsequently reports up to date, exit 0. These are **not clean-install evidence**.

Metadata is not the compatibility conclusion. Actual public typed imports/decorators/options compile with all unchanged checks; forced shared/API build/typecheck runs **four tasks / zero cached**, preserving dependency-build ordering. Emitted ESM loads and generates the exact OpenAPI **3.0.0** document with **zero network contacts**. Effective compiler configuration was inspected. No database resource is needed for this gate.

## Implemented exposure and document

[The small module](../../apps/api/src/openapi.ts) uses public `DocumentBuilder`, `SwaggerModule.createDocument` and `SwaggerModule.setup`. Creation includes only the health module, preserves the global prefix and explicitly selects OpenAPI 3.0.0. [Health response metadata](../../apps/api/src/health/health.controller.ts) derives from authoritative [shared definitions](../../packages/shared-schemas/src/health.ts), cloning only readonly arrays required by Swagger's mutable schema types. No duplicated contract source or generated DTO/plugin.

| Configuration/path | Actual behavior |
| --- | --- |
| Development AND `DOCS_ENABLED=true` | Explicit conditional setup registers UI/local assets and explicit JSON. |
| Flag omitted/false, including test/production | Registration is skipped: no Swagger routes/static middleware, all tested docs/assets/raw paths 404. |
| Test/production AND true | Existing validator rejects `DOCS_ENABLED` before listening, key names only. |
| `/api/v1/docs` | Local Swagger UI; normal local trailing-slash/index/static variants are provided by the package. |
| `/api/v1/openapi.json` | Explicit JSON endpoint and UI specification source. |
| YAML, default raw/unversioned/doubled-prefix aliases | 404 even when enabled; JSON is the only raw format. |

Setup uses unprefixed `docs` and `openapi.json` with `useGlobalPrefix:true`; generated route paths already include `/api/v1`, exactly once. `raw:['json']` disables YAML. The UI's explicit `swaggerUrl` is local; `spec:null` selects it over the library's embedded-spec default. `queryConfigEnabled:false`, nested `validatorUrl:null` and `persistAuthorization:false` prevent remote spec override/validation or authorization persistence. No CDN, analytics or external specification is introduced. A Nest controller guard is not the registration boundary.

Only these GET operations are generated, each with required `status` and `additionalProperties:false`:

| Path | Response |
| --- | --- |
| `/api/v1/health/live` | 200: `{"status":"ok"}` |
| `/api/v1/health/ready` | 200: `{"status":"ready"}`; 503: `{"status":"not_ready"}` |

There is no identity CRUD, authentication or future operation. Loopback binding/CORS/proxy trust remain unchanged. Imports, document generation and docs requests make no PostgreSQL connection or migration; selecting readiness's Execute still performs that existing bounded query. [Application construction](../../apps/api/src/create-app.ts) closes the new app/pool if setup fails, then propagates the error to the existing generic startup handler. No raw setup/configuration/driver values are printed.

## Meaningful tests and corrections

Seven new [OpenAPI cases](../../apps/api/test/unit/openapi.test.ts) cover exact document paths/verbs/statuses/schemas, enabled UI/locally served assets/initializer/JSON, absent YAML/default aliases, four disabled environment/flag combinations and generation-failure pool cleanup. Real HTTP and the initializer VM verify the public setup behavior. No pg client connection or allocated pool client occurs during generation/docs requests.

Three added [emitted-startup cases](../../apps/api/test/unit/startup.test.ts) cover forbidden test/production opt-in and a fault-injected public generation failure with synthetic credential-like text: nonzero exit, no listening/stdout, exact sanitized stderr and no raw text. The failure child is bounded to **10s / 16KiB**. Existing health/target/DI/startup/migration tests remain; obsolete assertions that enabled docs were absent are updated to the newly approved behavior.

An initial focused health/OpenAPI/startup run passes **18 tests**, exit 0. Inspection then found the three new startup cases accidentally nested in an older test; moved them to top level before final validation. Final **32 API** tests confirm all are executed. A session-only transitive-manifest probe initially failed because its `createRequire` base used a pnpm symlink; resolving the real Swagger path yields all seven metadata records successfully. Neither issue required a dependency/checking workaround. No final ordinary/database regression failed.

A real integrated-browser smoke opens the enabled ephemeral loopback UI, sees exactly two health operations and the explicit JSON link. Resource timing observes four local UI assets plus local JSON, **zero external resource entries**. This is actual rendering evidence in addition to HTTP/initializer tests, not an external validator certification. Its bounded helper closes the app with **exit 0**; no helper service remains.

## Commands and actual validation

Commands run from `G:\WorkDesk_Project` with existing pinned Node/pnpm in PowerShell. Node is `C:\nvm4w\nodejs\node.exe`; pnpm is invoked through its installed `pnpm.cjs` with that Node directory in process PATH. No global installation/system PATH edit. Investigation/artifact/snapshot helpers live only in session evidence.

| Command/check | Actual result and cache scope |
| --- | --- |
| Task preservation helper `capture` | **PASS, exit 0**; 90 original files / 298 installed metadata / 755 links. |
| Artifact helper `download`, then `installed` | **PASS, exit 0** each; exact official downloaded hashes and 265 installed files equal. |
| `pnpm install --ignore-scripts --strict-peer-dependencies` | **PASS, exit 0**; existing workspace, eight packages added. |
| Forced filtered shared/API build + typecheck | **PASS, exit 0**; **4 tasks / 0 cached**, actual strict public types/build ordering. |
| Emitted ESM/no-network and effective compiler probes | **PASS, exit 0**; exact document, zero contacts, all checking retained. |
| Focused health/OpenAPI/startup tests | **PASS, exit 0**, 18 tests before the test-placement correction; final result below supersedes this count. |
| `pnpm install --frozen-lockfile --ignore-scripts` | **PASS, exit 0**; existing workspace up to date, no clean-copy claim. |
| Corrected transitive-requirement inspection | **PASS, exit 0**, all seven exact direct records. |
| `pnpm format:check` | **PASS, exit 0** after the last source edit; configured code/JSON/YAML, Markdown excluded. |
| `pnpm lint` | **PASS, exit 0**, zero warnings after the last source edit. |
| `pnpm typecheck` | **PASS, exit 0**; tooling/API execute; two shared cache hits among three workspace tasks. |
| `pnpm build` | **PASS, exit 0**; two successful tasks, shared cached/API executes. |
| `pnpm exec turbo run test --force` | **PASS, exit 0**; **4/4 configuration + 32/32 API**, no failed/skipped/cancelled tests; **4 tasks / 0 cached**, including fresh shared/API builds. |
| `pnpm test:db:local` | **PASS, exit 0**; **28/28**, all cleanup modes/projects. Database compilation/tests/harness execute uncached; prerequisite shared/API build is **2/2 cached** after forced fresh builds. |
| VS Code problems for six changed/new TS files | No errors found. |
| Browser smoke and helper shutdown | Rendered expected local UI; helper **exit 0**. |
| Final documentation links/preservation helper `verify` | **PASS, exit 0**; readback complete, **164 local links / 10 changed Markdown documents**, exact intended inventory and preservation/Git checks pass. Evidence-helper resolution failure/fix is recorded below. |

No code checks need repeating solely for final Markdown edits; Markdown is outside the format glob and no documentation test is configured. All required code checks above actually ran after the final source edit.

## Actual PostgreSQL regressions and cleanup

The unchanged accepted harness uses selected `desktop-linux` at exact `npipe:////./pipe/dockerDesktopLinuxEngine`, verified offline before contact. It verifies the same official **postgres:18.7-bookworm**, Linux amd64 image:

- Index: `sha256:e742a2668255221388004f3a42b6150a2103f5054ab3a4a93ae9e4f01e551c35`.
- Child: `sha256:e7213419f07ddec4185ba84d357ab644cf19c52e7ef95ac59ff37cb6c8e1c763`.
- Config: `sha256:b13c09fd6715320d084ad6f6f91373d07129f4678d3776b63291f1354a838be3`.

Actual server is **18.7 (Debian 18.7-1.pgdg12+5) / 180007**. Generated credentials remain in exact child environments, never command arguments/raw logs. Only new owned labeled storage/network and inspected dynamic loopback publication are used, with exact finally cleanup. This is a shared workstation; no unrelated resource/process is stopped or removed.

All **12 pg + 8 synthetic migration + 8 product = 28** real cases pass. They retain exact liveness/readiness, lazy lifecycle/acquisition/query/contention/rollback/drain, synthetic fresh/reapply/history/data/failed-batch/corrected/concurrent retry, deadlines/sanitization/closure and actual product catalogs/constraints/tombstone/reapplication. Synthetic and product suites use separate fresh projects, preserving initial-empty/history assertions. No new SQL or database test was needed for local OpenAPI.

Readiness total **2808ms**, below the approved 3000ms. Migration connection/query/SQL-lock/total-work failure observations are **2013 / 5042 / 2038 / 10007ms**, including measurement/settlement overhead around configured 2s/5s/2s/10s limits. Existing assertions prove finite bounds and actual session/socket/process closure, not merely an early timeout return. The command retains its separate client, independent migration URL/ownership validation, fixed history/transaction/locking and sanitized cleanup-failure handling.

| Mode / exact owned project | Final result |
| --- | --- |
| Success/regression: `workdesk-m1-test-de04ddb2093c8350d28aab31` | 20/20; child closed; **0 containers / 0 networks / 0 volumes**. |
| Success/product: `workdesk-m1-test-d80f96a29f620d9f644614ac` | 8/8; child closed; **0/0/0**. |
| Failed test: `workdesk-m1-test-4e65162537dce8c29743b6d6` | Deliberate child 23 after query/pool closure; **0/0/0**. |
| Failed migration: `workdesk-m1-test-e7c7812b584cb0c63a8aed75` | Deliberate child 24 after rollback/session/client closure; **0/0/0**. |
| Partial startup: `workdesk-m1-test-414550afac977f7d377a8c1d` | Created but not started, no live child; **0/0/0**. |

Thus **4/4 modes / 5/5 projects** pass, with zero owned resources remaining. Exact fixture/environment temporary paths are removed. The pinned image cache and session evidence remain; no broad cleanup, persistent database, Docker/WSL/security setting or production resource is touched.

## Complete project file inventory

**Created (3):**

- [apps/api/src/openapi.ts](../../apps/api/src/openapi.ts) - public document builder and explicit conditional setup.
- [apps/api/test/unit/openapi.test.ts](../../apps/api/test/unit/openapi.test.ts) - seven exact-contract/exposure/cleanup cases.
- [This dated report](2026-12-06-m1-4a-local-openapi.md) - evidence/inventory and read-only next proposal.

**Modified (15):**

- [apps/api/package.json](../../apps/api/package.json) - sole approved direct runtime dependency.
- [pnpm-lock.yaml](../../pnpm-lock.yaml) - package-manager-generated required dependency tree.
- [apps/api/src/create-app.ts](../../apps/api/src/create-app.ts) - conditional setup hook and failure closure.
- [apps/api/src/health/health.controller.ts](../../apps/api/src/health/health.controller.ts) - explicit shared-derived response schemas.
- [apps/api/test/unit/health.test.ts](../../apps/api/test/unit/health.test.ts) - reconcile enabled docs expectations, preserve health/absent product coverage.
- [apps/api/test/unit/startup.test.ts](../../apps/api/test/unit/startup.test.ts) - three forbidden-opt-in/sanitized failure cases.
- [README.md](../../README.md) - current local commands/exposure/scope.
- [apps/api/README.md](../../apps/api/README.md) - local opt-in, failure and validation operation.
- [docs/API_SPECIFICATION.md](../../docs/API_SPECIFICATION.md) - exact implemented OpenAPI contract/partial P5.
- [docs/ARCHITECTURE.md](../../docs/ARCHITECTURE.md) - bounded docs architecture and pending Linux work.
- [docs/CURRENT_STATUS.md](../../docs/CURRENT_STATUS.md) - verified current results, historical boundaries retained.
- [docs/DECISIONS.md](../../docs/DECISIONS.md) - append ADR-016 only.
- [docs/M1_IMPLEMENTATION_PLAN.md](../../docs/M1_IMPLEMENTATION_PLAN.md) - M1.4a acceptance and unapproved M1.4b split.
- [docs/IMPLEMENTATION_ROADMAP.md](../../docs/IMPLEMENTATION_ROADMAP.md) - evidence-supported substep only; M1 unchecked.
- [reports/latest-session.md](../latest-session.md) - current handoff.

**Deleted:** none. Build/test outputs and normal caches are ignored generated files; task-only snapshot/artifact/probe/evidence files are outside the project. All historical reports, earlier ADR bytes, product SQL, migration README/runner, pool, shared contracts, configuration/compiler/CI/Compose and original untracked work outside these edits are preserved. No credential file is read or edited.

## Final readback and preservation

Changed documentation and appended ADR-016 were read back. The task verifier exits **0**, proving **75 unchanged originals / 15 intended modifications / 3 additions / 0 deletions**, **295 original installed package-manifest hashes / 755 original dependency-link targets** unchanged and the original **25,113 decision-log bytes** preserved. All historical reports remain unchanged. Existing lock settings/package/snapshot records remain intact; eight package records are added and the only importer change is the exact approved Swagger dependency. Generated installation metadata updates normally: total metadata records are now **306**, compared with the original 298, and dependency links **778**, compared with 755.

All **164 local links across 10 changed Markdown documents** resolve. The M1.4b proposal heading and its linked anchor were manually read back; the verifier checks local file targets, not general heading-anchor correctness. Git remains unborn **main**, empty index/no remotes, with no staging/commit/push. External URL availability and full schema drift detection are not certified.

The first final-verifier attempt exits **1** because it searches for a `yaml` virtual-store entry that is absent. The session-only helper now resolves the already installed `js-yaml` through Swagger's real package path; all preservation assertions are retained. The corrected verifier exits **0**. This changes no project dependency or application/checking setting. Snapshot, artifact and final JSON evidence are retained in the task's session directory.

Verifier command (session evidence is retained, not committed):

```powershell
& 'C:\nvm4w\nodejs\node.exe' 'C:\Users\sifat\.copilot\session-state\50dd26c7-5f28-4fb3-a565-f2a5bdb6d674\files\m1-4a-preservation.mjs' verify
```

## M1.4b proposal - read-only, not approved

**Verified current state:** [the harness](../../apps/api/scripts/postgres-test.ts) deliberately asserts Windows, discovers Docker through `LOCALAPPDATA`, builds a restricted Windows PATH, checks Process/User/Machine overrides and exact selected Desktop pipe before contact, and uses PowerShell/CIM for exact owned-descendant closure. Teardown refuses to proceed without verified child closure. [CI](../../.github/workflows/ci.yml) has one Ubuntu quality job, no database/deployment job, SHA-pinned actions, read-only permissions and no persisted checkout credentials. It already invokes frozen scripts-disabled installation, format/lint/typecheck/build and forced ordinary tests.

Read-only WSL inventory finds only Docker's internal `docker-desktop` distribution, stopped, version 2. No usable general Linux Node execution environment is established. Running a Linux PostgreSQL container from Windows does not prove Linux-hosted harness/process portability. No distribution, daemon/socket exposure, package or system setting was installed/changed here. **Linux/hosted acceptance is NOT RUN.**

**Recommended bounded scope for separate approval:**

1. Approve an explicit Linux execution environment and local endpoint contract before implementation. A GitHub-hosted Ubuntu runner with a verified local Unix socket is a proposed route; `/var/run/docker.sock` is a proposed target to approve/verify, **not a discovered/approved endpoint**. A local Linux environment would need separately authorized availability/setup. Do not reuse Docker's internal distro or expose/mount a daemon socket to manufacture an environment.
2. Extend the existing harness, preserving Windows behavior. On Linux, inspect only relevant override presence and local Docker context/endpoint metadata **offline before daemon contact**. Require the exact approved local Unix socket/context, reject TCP/SSH/remote/ambiguous overrides, then verify server OS/architecture and the same immutable image. Do not change contexts, permissions, socket ownership or system settings automatically.
3. Replace Windows-only assumptions only where needed: executable discovery/restricted PATH, override checks and child handling. Use existing Node/built-in platform facilities for exact owned child/descendant termination, with finite graceful/forced limits and actual exit/handle/descendant closure proof. Preserve Windows CIM behavior. A child exit alone or a timeout race is insufficient; verify no surviving owned test/API/migration process or backend before cleanup. No broad process-name kill or unowned group termination.
4. Preserve generated credentials/child-only environment, independently validated URLs/ownership, exact labels/fresh volume/network, inspected loopback publication, SCRAM, fixed image/hash verification, all command/query/lock/work/closure/startup/output bounds and sanitized diagnostics. Keep exact finally cleanup, partial-start checks and explicit cleanup failure. No remote test database, persistent volume, fixed password, privilege workaround or relaxed missing-prerequisite result.
5. Expected edits: [the harness](../../apps/api/scripts/postgres-test.ts), directly affected existing process-test helpers/tests only if needed, [CI](../../.github/workflows/ci.yml), [API operation guide](../../apps/api/README.md), [M1 plan](../../docs/M1_IMPLEMENTATION_PLAN.md), status/roadmap/decision/evidence docs. Retain existing action pins, read-only permissions, disabled persisted credentials and scripts-disabled/frozen quality baseline. Add a bounded Linux database invocation of the **actual harness**, not a parallel replacement service/test framework. No new dependency is currently justified.
6. Demonstrate actual Linux acceptance in the approved environment: scripts-disabled frozen install, format/lint/typecheck/build, forced **4 configuration + 32 API** tests, and uncached `pnpm test:db:local` with all **28 PostgreSQL** tests and **4 cleanup modes / 5 projects**, including all migration application/reapply/failure/retry/deadline/session/process checks and final zero-resource inspection. Add focused platform/override/termination failure cases needed to prove new Linux branches. Preserve Windows acceptance. Record exact OS/Node/Docker/context/socket/image, commands/exit codes/counts/cache/cleanup, without credentials. A dry-run, mocked suite or Windows success cannot satisfy this gate.

**Approval and acceptance boundary:** M1.4b implementation and any Linux environment/system setup remain unapproved. No remote/push route currently exists; authoring CI later would not itself demonstrate a hosted run. Actual GitHub-hosted acceptance additionally needs an explicitly authorized repository/workflow execution route; no staging/commit/push is implied. Select that route before claiming overall M1 complete. These are proposed future commands/tests, **PLANNED / NOT RUN** here.

## Limitations, rollback and next task

No known remaining approved-code defect. Local OpenAPI documents only health and supplies no authentication/product/encryption/schema change. Browser/HTTP/schema tests verify implemented behavior; no online/external validator or general API-security certification. Existing history has no content checksum/unique-name constraint/full drift detection, and pg row typing/decoding remains an application responsibility. Windows-only harness and unverified Linux/hosted execution remain the next dependency; production roles/TLS/hosting and future Drizzle/history integration stay deferred.

**NOT RUN in M1.4a:** clean-copy installation, Linux harness/CI/hosted workflow, persistent/user/production database migration, future Drizzle runtime/history conversion, external validator, new product/authentication/encryption/M2 or deployment. No applied migration edit, down/reset/fake/prune, CI/compiler setting change, dependency patch/stub, disabled check, staging, commit or push.

If abandoning M1.4a, restore only its exact affected originals from the independent snapshot and remove only its exact additions, then restore frozen dependencies with scripts disabled as needed and rerun ordinary/database acceptance. No HEAD reset, schema rollback, global cleanup or deletion of other untracked work. Record a superseding decision rather than rewriting accepted history.

**Next recommended task:** review and explicitly approve the bounded M1.4b endpoint/process/environment/CI proposal above. Stop before that implementation and M2; overall M1 remains incomplete.
