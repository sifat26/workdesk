# WorkDesk — Architecture Decision Log

Record decisions as append-only entries. If a decision changes, add a new entry with date, rationale, impact, and migration plan. Do not silently rewrite history.

## ADR-001 — Personal-first product
**Status:** Accepted  
Build for personal use first while keeping public release possible later.

## ADR-002 — Hybrid local and encrypted cloud sync
**Status:** Accepted  
Local-first usability with client-side encryption before cloud sync.

## ADR-003 — Optional AI
**Status:** Accepted  
AI is opt-in and uses user-provided API keys or optional local AI. Vault secrets are excluded.

## ADR-004 — Chrome-only browser extension for v1
**Status:** Accepted  
Avoid cross-browser complexity in the initial release.

## ADR-005 — Modular monolith
**Status:** Proposed/initial direction  
NestJS modular monolith with a separate worker process. Avoid microservices until justified.

## ADR-006 — PostgreSQL and Drizzle
**Status:** Proposed/initial direction  
Use PostgreSQL with Drizzle; verify operational needs before final hosting choice.

## ADR-007 — No domain initially
**Status:** Accepted  
Use localhost and VPS testing; acquire domain/subdomain later.

## ADR-008 — Future desktop/mobile clients
**Status:** Deferred  
Tauri desktop and Flutter mobile are future phases, not v1 requirements.

## ADR-009 - Bounded M1.1 API/compiler/local exposure
**Date:** 2026-12-06  
**Status:** Accepted for M1.1 only, by explicit user approval of P1/P2

Use private ESM Nest 12.6.3 with the Express adapter and existing strict TypeScript 6.0.3/NodeNext compilation. Scope legacy decorator/metadata options to the API, load `reflect-metadata` before decorated modules, separate application construction from listening, and validate actual constructor DI. Use the compiled Node test runner and Nest testing utilities; build/typecheck API source/tests and the minimal shared health-contract package through the existing workspace/quality CI.

Load configuration only from explicit process input, optionally populated by Node's explicitly selected `--env-file`. Disable Nest's implicit env-file/process fallback. Require `NODE_ENV`, validate loopback-only `HOST` and port 1-65535, and accept only literal `true`/`false` for `DOCS_ENABLED`, with enabling forbidden outside development. Invalid startup configuration exits nonzero before listening and reports key names only. No CORS or proxy trust is enabled.

Approve anonymous local `GET /api/v1/health/live` with HTTP 200 and exactly `{"status":"ok"}`. This is a narrow local liveness exception to the future product authentication rule. It does not approve readiness, OpenAPI routes, anonymous product endpoints, remote exposure, or deployment. `DOCS_ENABLED` validates a future option; it registers no route in M1.1.

**Rationale and impact:** This makes the smallest approved application foundation runnable and testable on the existing pinned toolchain, without another compiler/runner or global strictness reductions. Exact engine/peer metadata and local compilation/runtime tests verified the installed API stack. No persistent schema/data exists, so no migration is needed for this entry.

ADR-005 remains proposed for its broader monolith/eventual-worker direction; ADR-006 remains proposed. P3/P4/P5, database resources/schema, worker, hosting, authentication, and cryptographic decisions remain unapproved or unresolved. Later steps require their own approval; this entry does not advance them.

## ADR-010 - Bounded Windows local container prerequisite setup
**Date:** 2026-12-06  
**Status:** Accepted for setup only, by explicit user approval; WSL installed, Docker completion pending manual Windows restart

Use modern stable WSL 2 without a separate user Linux distribution, retaining the already-enabled Virtual Machine Platform feature. WSL 3.0.5.0 x64 was installed from Microsoft's official release MSI after its published SHA-256 and Microsoft Authenticode signature were verified. The initial no-distribution CLI download was unexpectedly interrupted; the user confirmed continuing before the supported MSI alternative was used. Automatic restart was suppressed. The pending Windows servicing restart must be completed manually before continuing.

The approved remaining setup is per-user Docker Desktop 4.101.0 at its default user-local location, with the WSL 2 Linux-container backend and bundled CLI/Compose. Docker is not installed yet. Require signature/published-checksum verification before execution and the user's manual legal acceptance. Do not add a separate Linux distribution, Windows containers, Kubernetes, cloud/offload integration, a remote daemon, Docker VMM/full Hyper-V backend, or docker-users membership. Establish effective endpoint locality offline before any narrow server query; stop if remote or ambiguous.

**Rationale and impact:** This is the smallest reviewed local prerequisite path on the existing Windows workstation and avoids a second database installation or privileged Docker helper. It authorizes environment setup/verification only, not image pulls, containers/volumes, database resources, dependencies, readiness, schema, migrations, or deployment. WSL runtime/status output is not operational engine acceptance; complete verification after restart. See [the dated setup evidence](../reports/milestones/2026-12-06-local-wsl-docker-setup.md).

No project/data migration is needed. Earlier decisions remain unchanged. ADR-006 and P3/P4/P5 remain proposed/unapproved; hosting, authentication and cryptographic decisions are not resolved by this setup choice.

## ADR-011 - Bounded M1.2 local database/readiness approval and compatibility gate
**Date:** 2026-12-06  
**Status:** Accepted for P3/M1.2 scope only; implementation BLOCKED, candidate dependencies not retained

The user explicitly approved M1.2 lifecycle, disposable local PostgreSQL testing and anonymous loopback-only readiness. Exact stable candidates are `pg` 8.23.1, `@types/pg` 8.23.1, `drizzle-orm` 0.45.4 and `drizzle-kit` 0.31.11, subject to verified peers and unchanged strict compilation. Metadata/peer checks and scripts-disabled installation succeeded. Actual ORM declaration checking failed; a PostgreSQL-adapter-only reproduction yields 72 diagnostics. The attempted application/dependency changes were removed and the accepted M0/M1.1 baseline restored. This approval does not mean the candidate stack works or is installed. No alternate release, RC, compiler/configuration relaxation, dependency patch/stub, or unrelated adapter was adopted. See [the blocked attempt and reproduction](../reports/milestones/2026-12-06-m1-2-database-foundation.md).

Require selected local `desktop-linux` at `npipe:////./pipe/dockerDesktopLinuxEngine`, established offline before narrow engine contact, and Linux-container mode. Official registry metadata confirmed approved `postgres:18.7-bookworm@sha256:e742a2668255221388004f3a42b6150a2103f5054ab3a4a93ae9e4f01e551c35`, platform `linux/amd64`, child `sha256:e7213419f07ddec4185ba84d357ab644cf19c52e7ef95ac59ff37cb6c8e1c763`. Metadata confirmation is not a pulled-image/server-version/workload test; none occurred. Reverify identity before resumed execution and report changes rather than substitute.

The approved future harness uses a unique project/run label and synthetic database/role/password, refuses collisions/inherited resources, publishes only an inspected dynamically allocated `127.0.0.1` port, and uses new task-owned disposable storage. No host data mount/networking, trust authentication, existing/user-data database or remote target. Credentials stay out of arguments/logs/rendered Compose/checked-in files. Apply finite startup/query/test/teardown limits, verify ownership including partial startup, close owned processes/clients first, and remove only exact owned resources in `finally`. Cleanup failure fails the run and reports remaining owned identifiers. No prune or broad deletion. Real workload/query and successful/failed-run cleanup must pass before acceptance; idle WSL state alone is not a gate. Do not change Resource Saver/security settings or restart/reinstall to force progress. Any legal prompt requires the user's manual review.

Use one Nest-owned `pg.Pool` per API process and supply it to Drizzle. Validate required runtime `DATABASE_URL` as a loopback target before connection; test/migration targets remain explicit and command-specific with no runtime fallback. Bound connection/query/transaction behavior, sanitize failures, release clients, roll back failed transactions and drain on application close. The exact approved readiness contract is `GET /api/v1/health/ready`: HTTP 200 `{"status":"ready"}` after a real bounded database query, otherwise HTTP 503 `{"status":"not_ready"}`, within three seconds including acquisition. Liveness stays exactly HTTP 200 `{"status":"ok"}` and independent of database availability. No database names, URLs, versions, SQL errors or stack traces appear in responses. Readiness remains unimplemented/404 after the safe rollback.

**Rationale and impact:** Approve only the smallest local lifecycle/readiness foundation without selecting hosting or adding a product schema. Preserve strictness and working M1.1 rather than hide a demonstrated dependency failure. The next decision is a reviewed exact strict-compatible dependency solution; P3's scope does not need approval again. No schema/data exists to migrate. Earlier ADRs remain historical and unchanged. P4/P5, schema/migrations/OpenAPI, authentication/cryptography, cloud/VPS/deployment and M2 remain unapproved.

## ADR-012 - Approved M1.2a pg-only driver/workload/readiness split
**Date:** 2026-12-06  
**Status:** Accepted by explicit user approval; M1.2a local acceptance verified, overall M1.2 incomplete

Implement the already-approved PostgreSQL driver/pool lifecycle, disposable local harness and exact local readiness independently of the unresolved Drizzle declaration gate. Retain Drizzle as the planned ORM; defer both ORM integration and Kit, including configuration. This does not select another ORM or authorize a custom persistence framework, prerelease, third repeated stable probe, weaker checking or compiler change. Preserve ADR-011 and [both failed stable investigations](../reports/milestones/2026-12-06-m1-2-drizzle-compatibility.md) as historical evidence.

Reverified exact `pg` **8.23.1** and `@types/pg` **8.23.1** are installed with strict peers/engines and lifecycle scripts disabled. Existing Node **24.16.0**, TypeScript **6.0.3** and every shared strict option/library check remain unchanged. One small Nest-owned lazy `pg.Pool` per API process is exposed for eventual reuse by a verified Drizzle integration, without a generic repository/query framework. Validate required runtime `DATABASE_URL` into explicit loopback connection fields before connecting. Explicit authorized `TEST_DATABASE_URL` has no runtime fallback; migration commands/configuration do not exist. Sanitize failures, bound acquisition/query/statement execution, release clients, roll back failed transactions and drain on application shutdown.

Retain P3's exact local `desktop-linux` named pipe and Linux-server gates before engine work. Reverify official `postgres:18.7-bookworm@sha256:e742a2668255221388004f3a42b6150a2103f5054ab3a4a93ae9e4f01e551c35`, platform `linux/amd64`, child `sha256:e7213419f07ddec4185ba84d357ab644cf19c52e7ef95ac59ff37cb6c8e1c763` before pulling; never substitute on mismatch. Use a uniquely labeled project, synthetic credentials, inspected dynamic `127.0.0.1` publication, new owned volume/network, SCRAM and finite limits. No real/user data, inherited resources, host data/networking or trust auth. Credentials stay out of arguments, logs, rendered Compose and checked-in files. Verify ownership and test-process closure before exact teardown, including failed tests/partial startup; cleanup failure fails the command. No prune/broad deletion, reinstall, restart or Resource Saver/security change is authorized.

The anonymous loopback-only contracts are unchanged from P3: live is 200 exactly `{"status":"ok"}`; ready is 200 exactly `{"status":"ready"}` after a bounded real query, otherwise 503 exactly `{"status":"not_ready"}`, within **three seconds total including acquisition**. Valid unavailable database configuration still allows liveness. No internal names, URLs, versions, SQL errors or stack traces appear in responses. Readiness establishes connectivity, not authentication, migration or production readiness.

**Rationale and verified impact:** Decouple working driver/lifecycle acceptance from the independently reproduced ORM declaration defects while preserving the architecture and checking policy. Local acceptance now includes **4 configuration, 17 API and 12 real PostgreSQL tests**, exact HTTP behavior, timeouts/contention, rollback/reuse/drain and **3/3** owned cleanup scenarios. Actual PostgreSQL **18.7 / 180007** execution resolves the workload uncertainty. The final combined acquisition/query HTTP check measured **2813ms**. See [the M1.2a report](../reports/milestones/2026-12-06-m1-2a-driver-readiness.md) for commands, cache scope, image identity and limitations. No product schema/data exists, so no migration is required or performed.

**Deferred boundary:** M1.2 remains incomplete until stable Drizzle/Kit passes both isolated and fresh real-workspace gates and the missing integration is accepted. Existing conditional adoption permission remains valid; no renewed P3 request is needed. P4/P5 remain unapproved. Schema/migrations, OpenAPI/database CI, authentication/encryption, cloud/VPS/deployment and M1.3/M2 are not authorized by this split.

## ADR-013 - Single-candidate Drizzle RC evaluation exception, without adoption
**Date:** 2026-12-06  
**Status:** Accepted for temporary evaluation only; evaluation complete, candidate fails strict compatibility

The user accepted M1.2a and authorized exactly one evidence-backed compatibility candidate. A published release candidate may be installed only in an isolated temporary project and, conditional on strict isolated success, a disposable copy of the current M1.2a workspace. This exception does not authorize prerelease adoption in the main workspace, another ORM, a custom persistence framework, weaker checking, or repeated failed stable probes. P3 and the existing conditional authorization for a proven stable pair remain valid; P4/P5 remain unapproved.

Official stable metadata was unchanged at ORM 0.45.4/Kit 0.31.11, so the selected candidate was exact ORM/Kit **1.0.0-rc.6**. The official RC tag's Kit manifest and published Kit peer `drizzle-orm >=1.0.0-rc.5` establish correspondence; matching numbers alone were not the evidence. Both require Node `^20.19.0 || >=22.12.0`, satisfied by existing Node 24.16.0. Downloaded tarball SHA-512/SHA-1 and isolated-lockfile integrity checks match official metadata. No floating-tag installation occurred.

Scripts-disabled strict-peer installation succeeds with the existing compiler/runtime/pg pins and every strict setting retained. Adapter-only compilation fails with **three** unresolved builder-type declarations; the full Pool/query/Kit probe fails with **four**, including an undeclared PGlite type import. No JavaScript is emitted. Kit CLI version/help succeed but do not establish ORM/configuration ESM, workspace, database or migration compatibility. The disposable-workspace gate is **NOT RUN** because isolated strict compilation failed. No additional candidate, declaration patch/stub, unrelated driver, broad cast, type erasure or checking-policy change was used.

**Rationale and impact:** A published declaration fix is insufficient until the exact artifact passes the real consumer settings. Continue deferring ORM/Kit, including local-development adoption of this RC. Preserve accepted M1.2a and historical ADRs/reports. Main application/manifests/lockfile/compiler/CI were not changed or installed into; preservation metadata was verified, and the owned temporary project/private store were removed after retaining evidence. No database resource or schema/data migration was needed or performed. [The evaluation report](../reports/milestones/2026-12-06-m1-2-drizzle-rc-evaluation.md) records defects, exact checks, future adoption scope and rollback. The next compatibility opportunity is a published release fixing these defects, not renewed P3 approval or automatic M1.3 work.

## ADR-014 - Accepted pg and reviewed SQL adjustment for M1
**Date:** 2026-12-06  
**Status:** Accepted by explicit user approval of the bounded proposal; revised M1.2 acceptance verified

Retain accepted pg/types **8.23.1** and the Nest-owned pool/readiness implementation. Adopt exactly stable **node-pg-migrate 9.0.1** as the sole added direct development dependency after its downloaded artifact integrity, public typed API, unchanged strict compilation, actual shared/API build ordering and emitted no-contact ESM gate pass. Use the tagged v9.0.1 API, not the repository's v10 alpha documentation. Existing Node/pnpm/TypeScript, declaration checking, compiler options, engine/peer/scripts policy, CI and Compose remain unchanged.

This supersedes the Drizzle prerequisite in ADR-011/012 for M1 completion. Drizzle/Kit are deferred to **separately approved future integration**, requiring fresh strict/ESM/real PostgreSQL compatibility, Nest pool reuse and a reviewed schema/history reconciliation plan. No old failed probe is repeated or workaround adopted. Earlier ADRs/reports and [the creation-time proposal](../reports/milestones/2026-12-06-m1-dependency-unblocking-proposal.md) remain unchanged historical records.

Use a small up-only command with a separate short-lived connected pg.Client, independent `MIGRATION_DATABASE_URL` and the existing exact disposable ownership contract before connection. No runtime/test/dotenv/inherited `PG*` fallback, import-time connection, API startup migration or raw upstream CLI discovery. Resolve `apps/api/migrations/` from emitted module location; permit only reviewed uniquely versioned SQL plus README, rejecting unexpected/executable/symlink files before connection. The product directory stays SQL-free until P4 approves exact product SQL; synthetic fixtures live only in tests.

Fix history at **public.workdesk_migrations**, single pending-batch transaction, order checking and the default session advisory lock **7241865325823964** in fail mode. Do not expose down/fake/reset/repair/prune/dry-run or directory/URL flags. Applied files are immutable and corrections append; history has no checksums/unique-name constraint or complete drift detection. History metadata precedes the transaction, so an empty table/sequence and sequence gaps may survive a failed first batch. Review excludes transaction control and nontransactional operations; this is not a custom migration framework.

Bound connection/lock to **2s**, query/statement/idle transaction to **5s**, total work to **10s** and closure to **3s**. Destroy the owned socket on deadline, await actual client/socket/work settlement and fail explicitly on cleanup failure. Set session-only `client_connection_check_interval=100ms` on the approved Linux PostgreSQL server so executing SQL detects a lost client; no global server/Docker/security change. Discard upstream raw diagnostics and report fixed safe categories only. Reuse the existing offline endpoint/image gates and exact ownership-checked teardown.

**Verified impact:** revised M1.2 passes **4 configuration / 22 API / 20 real PostgreSQL tests**, including all 12 accepted pg regressions and 8 migration cases, plus **4/4 cleanup modes** with zero owned resources remaining. Actual fresh apply/reapply/history/data, failed pending-batch rollback, corrected/concurrent retries, finite deadlines, sanitized output and session/process closure pass. Formatting/lint/typecheck/build pass; every strict option remains intact. See [the implementation evidence](../reports/milestones/2026-12-06-m1-2-sql-migration-tooling.md). Existing-workspace installation is not clean-install evidence; Linux/hosted CI, product SQL and future Drizzle runtime remain NOT RUN.

**Rationale, limitations and rollback:** reviewed SQL/history execution unblocks M1 without hiding demonstrated ORM declaration defects. SQL/query typing and runtime decoding remain explicit application responsibilities; automatic schema diffs/types and future history conversion are not assumed. No product data exists or persistent database is touched. If abandoned, restore only this task's exact manifest/lock/source/test edits from its 78-file pre-edit snapshot, remove only its exact added files, restore frozen dependencies with scripts disabled as needed and rerun preserved pg acceptance; record a superseding outcome rather than rewrite this decision. No HEAD-based reset or down migration is required.

**Boundary:** revised M1.2 is complete; overall M1 remains incomplete. Exact product schema/migrations require P4/M1.3 approval; OpenAPI/database CI require P5/M1.4. Authentication, encryption, production roles/TLS, hosting, M2, staging, commits and pushes are outside this adjustment. Stop before M1.3.

## ADR-015 - Approved P4 identity/device metadata and M1.3 acceptance
**Date:** 2026-12-06  
**Status:** Accepted by explicit user approval of the exact P4 schema; M1.3 local acceptance verified

Implement only PostgreSQL `identity.users` and `identity.devices` through the single reviewed [1796544000000_identity_metadata.sql](../apps/api/migrations/1796544000000_identity_metadata.sql). Both have application-supplied `id uuid PRIMARY KEY` with no database default, `created_at timestamptz NOT NULL DEFAULT now()`, nullable `deleted_at timestamptz` and `deleted_at IS NULL OR deleted_at >= created_at` checks. Devices additionally require `user_id uuid NOT NULL`, a validated nondeferrable FK to users with **ON DELETE RESTRICT / ON UPDATE RESTRICT**, and an explicit nonunique B-tree index on `user_id`. Use Node `crypto.randomUUID()` for synthetic fixtures; no UUID extension/custom implementation or custom trigger.

`deleted_at` reserves a marker only. No automatic deletion, purge, cascade, revival, retention or synchronization is implemented. IDs/creation timestamps are intended immutable at a future application boundary; no such enforcement exists here. A FK proves referenced-row existence, not authorization, active ownership, device trust, enrollment or revocation. UUIDs, relationships and timestamps remain server-visible metadata. No email/login/password/passkey/session, device key/trust or encryption fields are added.

Reuse ADR-014's unchanged pg/node-pg-migrate command, fixed history, transaction, locking, preflight, deadlines, sanitized output and ownership checks. Review the complete SQL before execution; applied migrations remain immutable and corrections append. Product acceptance uses a separate fresh owned project, preserving all 20 serial pg/synthetic regressions and their initial-empty/history assertions. No API startup migration or new route, runner, dependency, compiler/CI/Compose or pool/health change is made.

**Verified impact:** 4 configuration / 22 API / **28 real PostgreSQL tests** pass, comprising all 20 accepted regressions plus 8 product cases. Catalogs verify exact schema/columns/types/defaults/nullability/constraints/indexes; real writes verify valid fixtures, duplicate/null/orphan/chronology rejection, restrictive parent delete/update, retained tombstones and unchanged history/data on reapplication through the emitted command. PostgreSQL 18 reports RESTRICT violations as `23001`, distinct from orphan inserts (`23503`); three test assertions were corrected after an initial 26/28 run without changing approved SQL. Final **4/4 cleanup modes over 5/5 projects** leave zero owned containers/networks/volumes, with children closed. Formatting, lint, strict typecheck and build pass. See [the M1.3 report](../reports/milestones/2026-12-06-m1-3-identity-metadata.md).

**Rationale, limitations and rollback:** exact metadata establishes the approved relational foundation without prematurely selecting authentication or M2 fields. Catalog/behavior checks are scoped acceptance, not full drift detection or authorization. History retains ADR-014's checksum/unique-name limitations. No persistent/user database is touched; only owned disposable resources are removed. The independent 87-file task snapshot permits restoring only this task's edits without relying on unborn HEAD; do not edit applied SQL or use down/reset against another database. Record any later schema correction as a newly reviewed migration and decision.

**Boundary:** M1.3 is complete; overall M1 is incomplete. P5/M1.4 OpenAPI and Linux database-harness/CI work remains unapproved and unstarted. Drizzle/Kit require separate future integration approval. Authentication, CRUD, RLS, encryption, synchronization, hosting/production resources, M2, staging, commits and pushes are excluded. Earlier ADRs/reports remain unchanged historical records.

## ADR-016 - Partial P5 approval: local OpenAPI M1.4a only
**Date:** 2026-12-06  
**Status:** Accepted by explicit user approval of M1.4a; local implementation/validation verified; M1.4b remains unapproved

The user accepted M1.3 and approved the local OpenAPI portion of P5 only. Use exactly **@nestjs/swagger 12.1.3**, verified from official exact metadata, downloaded SHA-512/SHA-1 and version-tagged public source. Scripts-disabled strict-peer and frozen existing-workspace installs, unchanged strict NodeNext/declaration compilation, real shared/API build order and emitted no-contact ESM pass. No compiler plugin, extra framework, toolchain update or optional unrelated peer is added.

Register Swagger explicitly only when **NODE_ENV=development AND DOCS_ENABLED=true**, retaining the existing false default and pre-listen non-development opt-in rejection. Serve UI/local assets at **/api/v1/docs** and JSON at **/api/v1/openapi.json**. JSON is the only raw format; disabled configurations register no Swagger route or asset middleware. YAML/unversioned/default raw aliases remain absent. Preserve loopback binding, CORS and proxy-trust settings. Do not use controller guards as the exposure boundary, CDN/external specs, online validation, analytics, query-string spec overrides or persisted authorization.

Generate OpenAPI **3.0.0** for only the implemented health GET routes, with the prefix exactly once: live 200 `{ "status": "ok" }`, ready 200 `{ "status": "ready" }` and ready 503 `{ "status": "not_ready" }`. Explicit response metadata derives from the authoritative shared definitions, including required status/no extra properties; no future identity/authentication operation. Imports, document generation and docs requests make no database contact or migration. Setup failure closes the constructed app/pool and emitted startup diagnostics remain generic/sanitized. The Nest-owned pool, health behavior, reviewed SQL and accepted command/harness are unchanged.

**Verified impact:** all **4 configuration / 32 API / 28 real PostgreSQL tests** pass, with **4/4 cleanup modes across 5/5 projects** and zero owned resources. Forced ordinary tests execute four tasks/zero cached; database tests/harness are uncached. Both installs, formatting, lint, strict typecheck and build pass. Real browser rendering observes only same-origin UI/assets/JSON and both health operations; its bounded loopback helper closes. See [the exact contract](API_SPECIFICATION.md) and [M1.4a evidence](../reports/milestones/2026-12-06-m1-4a-local-openapi.md). Installation uses existing dependencies; no clean-install or hosted/Linux success is claimed.

**Rationale, limitations and rollback:** explicit opt-in documents the actual local health API without widening production exposure or choosing authentication. Tests verify implemented response schemas/exposure, not an external validator certification or full future API compatibility. Restore only this task's exact source/test/manifest/lock/doc edits from the independent 90-file snapshot if abandoning it, restore frozen dependencies with scripts disabled as needed, and rerun preserved ordinary/database acceptance. No schema rollback, destructive reset or HEAD-based restore is needed. Record a superseding decision instead of rewriting earlier entries.

**Boundary:** M1.4a is the only newly approved implementation. **M1.4b Linux harness/CI remains UNAPPROVED / NOT IMPLEMENTED / NOT RUN; overall M1 remains incomplete.** Its read-only proposal requires a reviewed local Linux endpoint, portable owned-process closure proof and actual Linux database acceptance in an approved environment. This task edits no CI/harness/Compose/compiler/SQL, installs no Linux environment, exposes no daemon socket and changes no Docker/WSL/security setting. No product/auth/encryption/hosting/M2, staging, commit or push is authorized. Earlier ADRs and historical reports remain unchanged.

## ADR-017 - Approved M1.4b portable harness/CI configuration; execution boundary
**Date:** 2026-12-06  
**Status:** Accepted by explicit user approval for repository implementation and Windows validation; actual Linux/hosted acceptance NOT RUN

The user accepted M1.4a and approved the portable harness/database CI proposal with exact contracts. Preserve selected Windows `desktop-linux` at `npipe:////./pipe/dockerDesktopLinuxEngine`, offline Process/User/Machine override checks and owned-process safeguards. Approve the future GitHub-hosted **ubuntu-24.04 x64** target, selected **default** context, exactly **unix:///var/run/docker.sock**. These Linux values are requirements, not observed runtime facts. Reject relevant overrides and nonexact/remote/TCP/SSH/TLS-bypass/ambiguous metadata offline before daemon contact. Require installed CLI/Compose, accessible local socket, Linux amd64 server and the unchanged immutable PostgreSQL image. No automatic installation, context switch, permission or system-setting change.

Use small platform/environment and owned-process helpers with existing Node/built-in facilities. Restricted environments omit inherited database, Docker override, loader and token settings. Windows retains bounded termination and CIM descendant identity/disappearance verification. Linux creates its own detached session/group, authenticates `/proc` PID/start-time/session continuity before group signals, bounds graceful/forced waits and requires actual group absence plus pipe closure. Uncertain closure blocks resource/temp teardown; no broad process-name or unauthenticated group signals. Arbitrary detached/daemonized-descendant containment is not claimed. Fast leader exit, conservative identity continuity and zombie reaping remain actual Linux acceptance risks. Synthetic cleanup fixtures self-expire and only observe PID disappearance if emergency cleanup is needed.

Preserve all dependencies/lockfile/toolchain/compiler checks, product SQL, pool/health, migration transaction/lock/deadlines and OpenAPI exposure. Retain all 28 PostgreSQL cases/four cleanup modes/five projects, generated child-only credentials, independent URL/ownership validation, exact labels/fresh resources, loopback publication, SCRAM, output limits and finally cleanup. Settle ownership-discovery children before propagating errors; cleanup failure remains failure. No persistent/shared-resource removal, prune, Docker-in-Docker, socket mount/exposure or Docker internal WSL use.

Append a bounded **database** job to [workflow CI](../.github/workflows/ci.yml), dependent on unchanged **quality**, using ubuntu-24.04 with a 20-minute limit. Preserve action SHA pins, read-only permissions, disabled persisted checkout credentials and frozen scripts-disabled install. Run forced ordinary tests on that exact runner, then the actual **pnpm test:db:local** harness. No parallel service/framework, fixed password, remote database, self-hosted runner, dependency or deployment.

**Verified impact:** Windows frozen existing-workspace install, format, lint, strict typecheck, build and forced tests exit 0. Configuration **4 pass**; API **44 registered / 41 pass / 3 Linux-only skips**, including all 32 accepted cases; four forced tasks/zero cached. Actual Windows database execution passes **28/28**, four cleanup modes/five projects, verified children/backend/socket closure and final zero owned containers/networks/volumes. Local workflow structure/command wiring passes. Linux-only tests/process/socket/image-store behavior and hosted execution are **NOT RUN**. See [the full report and handoff](../reports/milestones/2026-12-06-m1-4b-portable-harness-ci.md).

**Rationale, limitations and rollback:** author the approved portability/CI path while retaining the accepted Windows behavior and evidence boundary. Windows execution against a Linux PostgreSQL container does not prove a Linux-hosted harness. No usable general Linux Node environment was established locally; do not use Docker's internal distro or install one implicitly. Restore only this task's exact originals from its independent 93-file snapshot and remove only its exact additions if abandoning it; no HEAD reset or unrelated untracked-work deletion. Earlier decision/report bytes are preserved and any changed outcome appends a new decision.

**Boundary:** repository implementation/Windows regression work is complete; **M1.4b acceptance and overall M1 remain incomplete until real Linux execution passes**. Initial staging/commit, private repository/remote creation, push and hosted workflow execution are not authorized/performed. The next task needs explicit owner/repository/permission inputs and separate approval in the linked handoff. No Linux installation, context/socket/system-setting change, product feature, authentication, encryption, hosting, deployment or M2 follows automatically.
