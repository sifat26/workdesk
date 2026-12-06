# M1.4b - Portable disposable harness and database CI configuration

**Local date:** 2026-12-06 (UTC+06:00)  
**Outcome:** **PARTIAL for M1.4b acceptance.** Approved repository implementation and actual Windows regression validation pass. Linux-specific execution and hosted Actions are **NOT RUN**. M1.4b acceptance and overall M1 remain incomplete; M2 is not started.

## Authority and preservation baseline

The user accepted [M1.4a](2026-12-06-m1-4a-local-openapi.md) and approved its complete portable harness/database CI proposal with explicit platform/process/resource limits. Authorization covers repository code/configuration and existing Windows validation, not staging, commit, private repository/remote creation, push or hosted workflow launch. [ADR-017](../../docs/DECISIONS.md) appends this decision; historical ADRs/reports are preserved. The environment may be shared; no process/resource operation is justified merely by its name or presence.

Read [AGENTS](../../AGENTS.md), mandatory context, the complete M1.4a proposal, plan, existing harness/process helpers/tests and CI before editing. Git inspection establishes unborn **main**, empty index and no remotes. `git log -1` exits **128** because no commit exists, not because history was reset. A task-specific restorable snapshot captures **93 original nonignored files**, **306 installed metadata records** and **778 dependency links**, with Node **v24.16.0**, at **2026-12-06T17:15:32.230Z**. It does not depend on HEAD. The required pre-implementation summary was delivered before edits.

Baseline/snapshots/evidence helpers remain in the session workspace, excluded from publication. Restore only exact originals/additions from this task if necessary; never reset or remove unrelated untracked work. No dependency/lock/toolchain/compiler/approved SQL/Compose/accepted API implementation or 28-test database assertion change is authorized or made.

## A. Implementation and actual Windows results

### Platform, endpoint and child environment

[The platform helper](../../apps/api/scripts/harness-platform.ts) selects from actual `process.platform/process.arch`:

| Contract | Windows, actually executed | Linux target, approved but NOT RUN |
| --- | --- | --- |
| Host | win32/x64 workstation | GitHub-hosted ubuntu-24.04 x64 |
| Selected context | `desktop-linux` | `default` |
| Exact endpoint | `npipe:////./pipe/dockerDesktopLinuxEngine` | `unix:///var/run/docker.sock` |
| Executable | Existing per-user Docker Desktop CLI | Canonical executable installed CLI resolved from `/usr/bin/docker` or `/bin/docker` |
| Local prerequisites | Existing Desktop Linux engine | Accessible real socket at exact path; no final symlink/non-socket; installed CLI/Compose; Linux amd64 server |

Presence of relevant Docker override keys, including empty/differently cased values, fails without printing values. Windows retains Process/User/Machine checks. Selected context and exact three-line endpoint/TLS metadata are inspected offline before daemon contact; remote/TCP/SSH/alternate/malformed/conflicting configurations fail. Linux socket verification precedes `docker info`. No automatic install, context switch, endpoint/image substitution, permission/security/system change or Docker internal WSL use.

Restricted child environments omit inherited `PG*`/database, Docker overrides, loaders, proxy/token/credential variables. Windows retains necessary system/home/temp values and verified Docker/Node/Windows executable locations. Linux retains absolute HOME/TMPDIR and only canonical Docker/Node plus `/usr/bin`/`/bin` PATH. Generated synthetic credentials are supplied only to command-owned children. No real env-file discovery or secret-value inspection.

The existing immutable official PostgreSQL index/platform/config is retained. Anonymous registry token content is never printed. Index and platform hashes are verified before immutable pull; local inspection checks Linux/amd64, verified ID, optional descriptor and repository digest. Classic stores without descriptors must match the verified config ID. Missing CLI/store capability fails rather than installing/substituting anything.

### Owned-process termination and cleanup

[The process helper](../../apps/api/scripts/owned-process.ts) bounds commands/output, tracks actual exit and pipe `close` separately, and emits authored typed errors with verified/unverified closure status. Normally combined output is capped at **1MiB**; raw causes/upstream diagnostics are withheld.

- Windows retains SIGTERM/1-second then SIGKILL/2-second direct-child handling, pipe-close bound and owned Node-descendant PowerShell/CIM verification. Parent/creation identity is revalidated before exact-PID termination; disappearance and no descendants are checked. CIM verifier gets 15 seconds/16KiB. Unexpected descendants fail the command even when closed; verifier failure blocks resource teardown.
- Linux creates detached sessions/groups and observes `/proc` PID/start-time/group/session membership. Initial authentication requires the live created leader; later nonempty groups must overlap authenticated membership. Observed absence retires the group ID. Identity is checked immediately before each owned-group signal. Graceful waits are 1 second each; SIGKILL gets 2 seconds; actual group absence and pipe closure are required. Zombies count as present. Metadata/continuity failure refuses uncertain signals and teardown, with bounded direct-child fallback only. **These Linux paths have not executed.**
- A separately detached escaped child is not broadly killed. A Linux-focused fixture requires refusal when inherited pipes remain open; fixtures self-exit after 12 seconds, and final cleanup observes exact PID disappearance for at most 15 seconds without an unauthenticated emergency signal. Arbitrary daemonized-descendant containment is not claimed.
- Active commands or any unverified closure block exact resource and temporary-path removal. Parallel ownership-discovery commands settle before failure propagates. Existing resource names/labels/image/storage/network validation, finally cleanup and cleanup-failure exit remain. No global prune or broad process-name/resource deletion.

### Database and API safeguards retained

All **28** PostgreSQL cases/assertions remain unchanged: **12 pg + 8 synthetic migration + 8 product metadata**. Synthetic and product acceptance retain separate fresh projects/databases. All four cleanup modes remain across five projects: success/regression, success/product, failed-test exit **23** after pool closure, failed-migration exit **24** after rollback/session/client closure, and created-but-unstarted partial startup.

Fresh exact-labeled networks/volumes, generated child-only role/database/password, independent test/migration URL and ownership validation, SCRAM, inspected dynamic `127.0.0.1` publication and immutable image are preserved. Nest-owned pool, exact liveness/readiness, reviewed SQL, migration up-only history/transaction/advisory lock/deadlines and local development-only OpenAPI exposure are unchanged. No persistent/user database, down/reset/fake/prune, product/auth/encryption/hosting/deployment change.

### CI authored and locally verified

[Workflow CI](../../.github/workflows/ci.yml) preserves the entire original workflow as an exact byte prefix, including quality semantics, triggers, read-only `contents` permissions, workflow/ref concurrency and disabled persisted checkout credentials. Original `quality` remains on `ubuntu-latest`. New job **database**, display name **Disposable PostgreSQL acceptance**, requires quality, uses **ubuntu-24.04** and **timeout-minutes: 20**.

Both jobs retain exact pins:

- Checkout: `actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1`, `persist-credentials: false`.
- Node: `actions/setup-node@949feb2413d6458794dcd2491c4babbbce0c15c1`, existing [.node-version](../../.node-version), package-manager cache false.
- pnpm: `pnpm/action-setup@ea17c68df8912ef543352723c149a84f56e3d413`, **11.7.0**.

Database has six steps: checkout, Node, pnpm, frozen scripts-disabled install, `pnpm exec turbo run test --force` on that exact runner, then `pnpm test:db:local`. The root command builds shared/API, compiles tests/harness and invokes the existing emitted harness. No parallel PostgreSQL service/framework, fixed password, remote database, self-hosted runner, Docker-in-Docker, socket mount or new dependency.

A session-only verifier uses the already installed transitive `js-yaml` resolved from Swagger's real package path. It verifies YAML structure, original quality bytes/semantics, triggers/permissions/concurrency/pins, runner/timeout/six steps and exact root/API command wiring. It exits **0**; no package is added. `actionlint`/GitHub CLI were absent on the inspected PATH and not installed. Structural verification does not execute Actions or establish Linux acceptance.

### Commands actually run and observed results

Pinned Node/pnpm were invoked through the existing Windows installation, not installed or changed. Relevant command/evidence records:

| Command/check | Exit and observed result |
| --- | --- |
| Focused compiled harness tests | Initial **exit 1**, **8 pass / 1 fail / 3 Linux skips**. Windows synthetic descendant needed explicit detached survival; corrected fixture rerun **exit 0**, **9 pass / 3 skips**. |
| `pnpm install --frozen-lockfile --ignore-scripts` | **Exit 0** (295); already up to date in the existing workspace, **not a clean install**. |
| Local YAML/command verifier | **Exit 0** (296; final six-step revision 305). |
| `pnpm format:check` | **Exit 0** (297; final 306 after fixture hardening). Markdown is outside the configured glob and separately read/link-checked. |
| `pnpm lint` | Initial **exit 1** (299), caught-error cause preservation. Retain internal cause without printing raw diagnostics; rerun **exit 0** (301), final **exit 0** (306), zero warnings. |
| `pnpm typecheck` | **Exit 0** (300 and final 306), strict settings unchanged; final 2/3 workspace tasks cached. |
| `pnpm build` | **Exit 0** (302), **2 tasks / 1 cached**; final forced tests rebuild shared/API uncached. |
| `pnpm exec turbo run test --force` | **Exit 0** (302 and final 306), **4 tasks / 0 cached**; final **4 configuration pass**, **44 API registered / 41 pass / 3 Linux-only skips / 0 failures or cancellations**. |
| `pnpm test:db:local` | **Exit 0** (303), **28/28 pass**, no skips/failures/cancellations, four cleanup modes/five projects. Acceptance compilation/tests/harness uncached; prerequisite build **2/2 cached**. |
| VS Code problems | No errors in four affected TypeScript files after final edit. |
| `git log -1` | **Exit 128** (308), expected unborn branch; no history exists. |
| Git branch/index/remotes and file inventory | **Exit 0** (309/310), unborn main, empty index, no remotes; existing work remains untracked. |
| Final snapshot/link verifier | **Exit 0** (312); **82 unchanged / 11 intended modifications / 4 additions / 0 deletions**. All dependency records/links and historical bytes preserved; **172 local links across 10 changed Markdown documents** resolve. |
| Final workflow and publication checks | **Exit 0** (313/314); original quality bytes/wiring preserved, exact **97-file** publication set matches actual inventory and linked handoff heading exists. |

The last source change hardens only synthetic fixture emergency cleanup. Final formatting/lint/typecheck/forced ordinary tests were rerun successfully afterward (306). Database acceptance was already successful against the final production harness; no database assertion or production code changed afterward, so it was not rerun for that fixture-only change. No completed dependency investigation or setup was repeated.

Actual Windows run facts:

| Evidence | Observed |
| --- | --- |
| Host/runtime | **win32/x64**, **Node v24.16.0** |
| Approved Docker connection | Selected Desktop context and exact named pipe verified offline before contact |
| Server | **linux x86_64 29.10.1** |
| PostgreSQL | **18.7 (Debian 18.7-1.pgdg12+5) / 180007** |
| Image index | `sha256:e742a2668255221388004f3a42b6150a2103f5054ab3a4a93ae9e4f01e551c35` |
| linux/amd64 manifest | `sha256:e7213419f07ddec4185ba84d357ab644cf19c52e7ef95ac59ff37cb6c8e1c763` |
| Config | `sha256:b13c09fd6715320d084ad6f6f91373d07129f4678d3776b63291f1354a838be3` |
| Readiness combined acquisition/query observation | **2815ms**, within approved 3000ms HTTP bound |
| Migration connection/query/lock/work failure observations | **2020 / 5041 / 2034 / 10018ms**, including settlement overhead around configured deadlines |
| Closure/retry | Actual socket/backend/session/owned-process closure and retry assertions pass |
| Final cleanup | **4/4 modes / 5/5 projects**, each **0 containers / 0 networks / 0 volumes**, children closed; exact temp paths removed |

The image remains cached. No persistent development database/helper is left running. Counts concern these exact owned resources, not unrelated users' containers/processes.

### Complete task change inventory

Four files created:

| File | Purpose |
| --- | --- |
| [harness-platform.ts](../../apps/api/scripts/harness-platform.ts) | Exact host/context/endpoint, overrides, executable/socket prerequisites and restricted environment. |
| [owned-process.ts](../../apps/api/scripts/owned-process.ts) | Bounded output/termination and actual owned child/descendant/group/pipe closure. |
| [harness.test.ts](../../apps/api/test/unit/harness.test.ts) | 12 focused platform/process/failure/refusal cases. |
| [This dated report](2026-12-06-m1-4b-portable-harness-ci.md) | Evidence, full inventories and hosted-execution handoff. |

Eleven original files modified:

| File | Purpose |
| --- | --- |
| [postgres-test.ts](../../apps/api/scripts/postgres-test.ts) | Integrate platform/process helpers, safe gates/settled discovery/image verification and closure-gated cleanup. |
| [ci.yml](../../.github/workflows/ci.yml) | Append the bounded dependent database job; retain original workflow bytes. |
| [Root README](../../README.md) | Current commands/platform/execution boundary. |
| [API README](../../apps/api/README.md) | Exact operating contracts/process limits/CI and pending Linux acceptance. |
| [API_SPECIFICATION.md](../../docs/API_SPECIFICATION.md) | Updated approval/timing facts; HTTP exposure unchanged. |
| [ARCHITECTURE.md](../../docs/ARCHITECTURE.md) | Portable disposable/CI boundary and limitations. |
| [CURRENT_STATUS.md](../../docs/CURRENT_STATUS.md) | Superseding implementation/Windows evidence and incomplete Linux/hosted acceptance. |
| [DECISIONS.md](../../docs/DECISIONS.md) | Append ADR-017; preserve original bytes. |
| [IMPLEMENTATION_ROADMAP.md](../../docs/IMPLEMENTATION_ROADMAP.md) | Record implementation while leaving M1.4b/overall M1 unchecked. |
| [M1_IMPLEMENTATION_PLAN.md](../../docs/M1_IMPLEMENTATION_PLAN.md) | Approved contracts/progress/remaining actual execution. |
| [latest-session.md](../latest-session.md) | Current handoff summary; historical dated reports retained. |

**Deleted files: none.** Verified final scope **11 modified / 4 created / 0 deleted**, **82 unchanged originals**, **97 proposed publication files**. The exact proposed publication set matches the actual inventory, without duplicates or missing paths. No manifest/lock/toolchain/compiler/SQL/Compose/accepted source/database-test/history file is edited.

## B. Linux-specific behavior not yet executed

All Linux runtime claims remain **NOT RUN**, even though pure contract tests select Linux values. No platform override, mock or Windows-driven PostgreSQL run is counted as Linux evidence. Local read-only environment inspection did not establish a usable general Linux Node environment; Docker's internal distro is excluded. No Linux distribution/software/socket exposure/system setting is installed or changed.

Actual execution must resolve these known limitations/risks:

1. Installed Docker/Compose capability, selected default context metadata, exact socket access and Linux amd64 server on the approved runner. No context switching, socket chmod, endpoint/image substitution or software installation if missing.
2. `/proc` visibility, fast leader exit before initial group authentication, conservative identity continuity, zombie reaping and disappearance under real runner load. Identity uncertainty intentionally fails closed.
3. Bounded ignored-SIGTERM escalation, lingering descendants after leader exit and escaped detached-child pipe/cleanup-refusal behavior. All three Linux-only tests must execute; the two Windows-only skips must be explicit. Expected API **44 registered / 42 pass / 2 skips** is a target, **not an observed result**.
4. Classic/modern Docker image-store/CLI compatibility with the pinned image and platform inspection. Unsupported capabilities must fail without substitution.
5. Cancellation/runner teardown cannot be treated as finally cleanup evidence. If interrupted, report missing closure/resource evidence rather than claiming success. The 20-minute workflow bound is an outer limit, not proof of owned-resource cleanup.

No known remaining Windows regression failure. A minor diagnostic limitation remains: a cleanup-stage prefix can replace the earlier stage while the sanitized underlying error still fails the command. Existing migration history lacks checksums/full drift detection; no authorization, product readiness or arbitrary daemonized-descendant containment claim is made.

## C. Actual hosted CI acceptance

**NOT RUN / not authorized in this task.** No remote exists, no initial commit/staging/push occurred and no hosted workflow was launched. Workflow structure/Windows results cannot close this gate. Leave M1.4b and overall M1 incomplete until real Linux execution succeeds and evidence is reviewed.

## Hosted-execution handoff and requested next approval

### Exact workflow and required evidence

Publish only the reviewed inventory below to a named **private** repository after separate approval. A push triggers **CI** automatically; therefore push and workflow execution must be approved together. Observe jobs **quality** (`Quality checks`, original ubuntu-latest) then **database** (`Disposable PostgreSQL acceptance`, ubuntu-24.04, 20-minute bound). Do not launch a duplicate manual run unnecessarily.

Required acceptance evidence from the actual run:

1. Run URL/ID and commit SHA; actual runner OS **Ubuntu24.04/x64**, Node/pnpm pins, selected default context, exact local Unix socket, Linux server architecture/version and immutable image index/platform/config. Approved target strings alone are insufficient.
2. Quality frozen scripts-disabled install, format, lint, strict typecheck, actual builds and forced ordinary test exits/counts/cache; preserve the existing settings. On the database runner, forced tests must actually execute all three Linux cases (expected 4 configuration and API44/42pass/2Windows skips only after observation).
3. The actual database command exits 0 with all **28** PostgreSQL assertions, **4 cleanup modes / 5 projects**, reported failures/fixes/cache and no prerequisite skips. Reapplication/rollback/concurrency/deadline/credential-sanitization/backend/socket/session/process closure evidence remains.
4. Final exact owned container/network/volume counts **zero**, temp/child/group/pipe closure proven before teardown, and no lingering helper. Kill requests, parent exit or runner cancellation are not substitutes.
5. Any missing prerequisite or Linux failure is recorded with sanitized diagnostics. Diagnose within approval; do not weaken identity/closure/locality/image/credential safeguards or fabricate acceptance. Update durable status/evidence only after observed results. M1/M2 do not advance automatically.

### Exact proposed initial publication inventory

The intended initial commit is the whole current reviewed kit, **97 nonignored project files**, not just this task's 15 changes. This is a proposal, not a staged index. Paths below are Git-normalized relative names; the exact set is verified against the final project inventory.

```text
.editorconfig
.env.example
.gitattributes
.github/workflows/ci.yml
.gitignore
.node-version
.prettierignore
AGENTS.md
COPILOT_START_PROMPT.md
IMPLEMENTATION_WORKFLOW.md
README.md
apps/api/README.md
apps/api/migrations/1796544000000_identity_metadata.sql
apps/api/migrations/README.md
apps/api/package.json
apps/api/scripts/harness-platform.ts
apps/api/scripts/owned-process.ts
apps/api/scripts/postgres-test.ts
apps/api/src/app.module.ts
apps/api/src/config/environment.ts
apps/api/src/create-app.ts
apps/api/src/database/database-target.ts
apps/api/src/database/database.module.ts
apps/api/src/database/database.service.ts
apps/api/src/database/migrate.ts
apps/api/src/database/migrations.ts
apps/api/src/health/health.controller.ts
apps/api/src/health/health.module.ts
apps/api/src/main.ts
apps/api/src/openapi.ts
apps/api/test/fixtures/failing-database.ts
apps/api/test/fixtures/failing-migration.ts
apps/api/test/fixtures/migrations/1796500000000_probe.sql
apps/api/test/fixtures/migrations/1796500000001_seed.sql
apps/api/test/fixtures/migrations/1796500000002_fail.sql
apps/api/test/helpers/application.ts
apps/api/test/helpers/database.ts
apps/api/test/helpers/process.ts
apps/api/test/integration/database.test.ts
apps/api/test/integration/identity.test.ts
apps/api/test/unit/database-target.test.ts
apps/api/test/unit/environment.test.ts
apps/api/test/unit/harness.test.ts
apps/api/test/unit/health.test.ts
apps/api/test/unit/migrations.test.ts
apps/api/test/unit/openapi.test.ts
apps/api/test/unit/startup.test.ts
apps/api/tsconfig.build.json
apps/api/tsconfig.harness.json
apps/api/tsconfig.json
apps/api/tsconfig.test.json
docs/API_SPECIFICATION.md
docs/ARCHITECTURE.md
docs/CURRENT_STATUS.md
docs/DATABASE_SCHEMA.md
docs/DECISIONS.md
docs/ERD.md
docs/EXTENSION_ARCHITECTURE.md
docs/IMPLEMENTATION_ROADMAP.md
docs/M1_IMPLEMENTATION_PLAN.md
docs/PRD.md
docs/PROJECT_OVERVIEW.md
docs/SECURITY.md
eslint.config.mjs
infrastructure/docker/compose.postgres.yml
package.json
packages/config/README.md
packages/config/eslint.config.mjs
packages/config/package.json
packages/config/prettier.config.mjs
packages/config/tests/config.test.mjs
packages/config/tsconfig.base.json
packages/shared-schemas/package.json
packages/shared-schemas/src/health.ts
packages/shared-schemas/src/index.ts
packages/shared-schemas/tsconfig.json
pnpm-lock.yaml
pnpm-workspace.yaml
prettier.config.mjs
reports/latest-session.md
reports/milestones/2026-12-06-local-wsl-docker-setup.md
reports/milestones/2026-12-06-m0-development-foundation.md
reports/milestones/2026-12-06-m1-1-api-foundation.md
reports/milestones/2026-12-06-m1-2-database-foundation.md
reports/milestones/2026-12-06-m1-2-drizzle-compatibility.md
reports/milestones/2026-12-06-m1-2-drizzle-rc-evaluation.md
reports/milestones/2026-12-06-m1-2-prerequisites.md
reports/milestones/2026-12-06-m1-2-sql-migration-tooling.md
reports/milestones/2026-12-06-m1-2a-driver-readiness.md
reports/milestones/2026-12-06-m1-3-identity-metadata.md
reports/milestones/2026-12-06-m1-4a-local-openapi.md
reports/milestones/2026-12-06-m1-4b-portable-harness-ci.md
reports/milestones/2026-12-06-m1-dependency-unblocking-proposal.md
reports/milestones/2026-12-06-m1-planning.md
reports/milestones/README.md
tsconfig.json
turbo.json
```

**Exclusions:** actual secret env files/credentials/tokens/keys, generated synthetic credential values, `node_modules`, build/dist/test/harness output, caches/logs/coverage, session snapshots/evidence/helpers, `.git` internals, operating-system/Docker/WSL data and unrelated files/resources. Only the placeholder `.env.example` is proposed. Do not stage all indiscriminately or inspect secret values. Recheck the explicit inventory and staged diff in the separately authorized task; any additions/changed scope need review.

### Minimum inputs and permissions

- Exact GitHub account/organization **owner** and **private repository name**; permission to create that private repository (and applicable organization approval/policies). Create it empty without generated README/license/initial commit to avoid unrelated history.
- An approved authenticated repository-creation/Git route supplied through normal local/native authentication, never tokens/passwords in chat or files. Existing inspection found no GitHub CLI on PATH; do not silently install it. A separately approved available route is needed.
- Git author name/email choice for the initial local commit; do not invent or change global identity. Preserve the required Copilot co-author trailer unless explicitly waived. Local staging/commit authorization is separate from the already approved implementation.
- GitHub repository push/write permission for contents **and workflow files**. For token-based routes, fine-grained Contents/Workflows write or the corresponding approved classic private-repository/workflow scopes may be required; repository creation has its own account permission. No credential is inspected here.
- Actions enabled for the private repository, approved pinned actions permitted by account/organization policy, hosted-runner access/quota and outbound package/official image registry access. Workflow runtime token stays `contents: read`; no deployment/database secret is required.
- Explicit approval that the initial **main push triggers CI**, and permission to read its run/jobs/logs and record actual Linux acceptance. No force push, branch protection/security-policy change, self-hosted runner, secret creation or deployment.

**Requested next authorization, not executed here:** approve staging exactly the reviewed 97-file inventory, creating the initial local commit, creating the specified empty private repository, adding its origin, pushing main once and allowing its automatic CI quality/database run plus evidence review. Supply owner/repository, authenticated route and author identity. If any of these are withheld, stop at that boundary. This task stops after handoff; it does not perform publication even if the proposal is reviewed now.

## Final documentation and preservation verification

Changed documentation and appended ADR-017 were read back. The final task-snapshot verifier exits **0**: **82 unchanged originals / 11 intended modifications / 4 additions / 0 deletions**, with no unexpected edit. All **306 installed metadata records / 778 dependency links** match the independent baseline; all historical dated reports remain unchanged and the original **29,041 decision-log bytes** are an exact prefix. All **172 local links across 10 changed Markdown documents** resolve. A separate exact-set comparison verifies all **97 proposed publication paths**, with no duplicates/missing paths, and confirms the linked handoff heading exists.

The workflow verifier separately exits **0**, preserving the original quality workflow byte prefix and verifying the actual command wiring. Git remains unborn **main**, empty index/no remotes. No staging, commit, remote creation, push or hosted workflow occurs. These local handoff checks complete the authorized documentation work; **M1.4b acceptance and overall M1 remain incomplete until actual Linux execution succeeds**.
