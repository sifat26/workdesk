# WorkDesk — Technical Architecture

## Recommended monorepo

Use pnpm + Turborepo.

```text
apps/
  web/          # Next.js + React + TypeScript
  extension/    # Chrome Manifest V3 + React + TypeScript
  api/          # NestJS modular monolith
  worker/       # Background jobs, same codebase where practical
  desktop/      # Future Tauri 2 companion
  mobile/       # Future Flutter client; may live in a separate repo
packages/
  shared-types/
  shared-schemas/
  crypto/
  api-client/
  ui/
  config/
infrastructure/
  docker/
  nginx/
  deployment/
docs/
reports/
```

## Backend
- NestJS modular monolith initially.
- REST API prefix `/api/v1`.
- PostgreSQL with the accepted Nest-owned pg pool. M1 uses reviewed versioned SQL through exact node-pg-migrate 9.0.1; Drizzle/Kit are deferred to separately approved future integration.
- Worker as a separate process, not a separate microservice.
- No Redis initially; use a simple worker/PostgreSQL-backed job approach until load justifies Redis.
- Keep API contracts shared between web and extension.
- Choose Nest HTTP adapter based on compatibility with required middleware and dependencies; do not assume Fastify is mandatory.

### Accepted M1 database tooling boundary

[ADR-014](DECISIONS.md) supersedes the earlier Drizzle prerequisite while preserving historical decisions. Revised M1.2 passes strict compilation, emitted no-contact ESM and real synthetic PostgreSQL migration acceptance. The up-only command owns a short-lived client independently of the API pool, requires its own validated migration URL and exact disposable ownership, and never runs at import/API startup. Reviewed files live in the fixed [migration directory](../apps/api/migrations/README.md). [ADR-015](DECISIONS.md) records explicit P4 approval of its sole product migration, creating only `identity.users` and `identity.devices`. History is `public.workdesk_migrations`, with transactional pending batches and fail-fast session advisory locking.

This supplies execution/history only: no generated ORM schema/query types, automatic diffs, runtime row decoding, content checksums or complete drift reconciliation. Future Drizzle integration requires separate approval and explicit history preservation. Production roles/TLS/hosting remain unresolved. P5's local OpenAPI M1.4a is accepted. M1.4b portable harness/CI configuration is now approved and implemented; actual Linux/hosted acceptance remains unexecuted. See [the operating guide](../apps/api/README.md) and [M1.4b evidence](../reports/milestones/2026-12-06-m1-4b-portable-harness-ci.md).

### Implemented P4 metadata boundary

The [exact schema](DATABASE_SCHEMA.md) has application-supplied UUIDs, creation timestamps, nullable deletion markers, chronology checks and a restrictive user/device FK with a nonunique user index. No UUID extension/default or custom trigger is added. Tombstones have no automatic lifecycle behavior. Intended future immutability of IDs/creation timestamps has no implemented application enforcement. The FK establishes row existence, not authorization, active ownership, enrollment or trust; all fields remain server-visible metadata.

M1.3 adds SQL and catalog/behavior tests without changing the API/pool/runner or adding routes. The accepted 20 regressions and 8 product cases run in separate fresh owned databases; four cleanup modes over five projects leave no resources. Overall M1 remains incomplete pending actual Linux/hosted M1.4b acceptance.

### Local OpenAPI boundary (M1.4a)

[ADR-016](DECISIONS.md) records the bounded P5 approval. Exact `@nestjs/swagger` **12.1.3** uses explicit response metadata derived from the existing shared health definitions and public document/setup APIs, with unchanged strict NodeNext compilation and no Swagger compiler plugin. The health module is the sole document source; `/api/v1` occurs once and the document is OpenAPI 3.0.0. No product/authentication route is invented.

The application conditionally registers `/api/v1/docs`, local UI assets and `/api/v1/openapi.json` only for development plus `DOCS_ENABLED=true`. The default is false; non-development opt-in fails before listening. JSON is the sole raw format, with YAML/default aliases absent. The UI uses its explicit local JSON URL with no CDN, external spec, validator, analytics, query override or persisted authorization. Disabled docs install no Swagger routes/assets. Loopback binding, CORS/proxy trust, the Nest-owned pool and migration command remain intact. Import/document generation and docs requests make no database contact; setup failure closes the newly constructed application and startup diagnostics stay sanitized. See [the exact exposure contract](API_SPECIFICATION.md).

M1.4a changed no harness, Compose or CI file. Its historical [M1.4b proposal](../reports/milestones/2026-12-06-m1-4a-local-openapi.md#m14b-proposal---read-only-not-approved) was subsequently approved for repository implementation and Windows validation, as recorded in ADR-017 below. OpenAPI exposure and application code remain unchanged in M1.4b.

### Portable disposable harness and CI boundary (M1.4b)

[ADR-017](DECISIONS.md) approves host-specific offline validation: Windows retains selected `desktop-linux` and exact Desktop named pipe; the future GitHub-hosted `ubuntu-24.04` x64 target requires selected `default` and exactly `unix:///var/run/docker.sock`. These Linux values are approved requirements, not observed runtime facts. Overrides and context metadata are checked before daemon contact; Linux then requires an accessible local socket, installed CLI/Compose, Linux amd64 server and the same immutable PostgreSQL image. No context/permission/software/system change is automatic.

[Platform discovery/environment](../apps/api/scripts/harness-platform.ts) and [owned-process handling](../apps/api/scripts/owned-process.ts) are separate small helpers used by the existing harness. Windows preserves CIM identity/descendant checks. Linux creates detached sessions/groups and uses built-in process facilities plus `/proc` PID/start-time continuity, bounded graceful/forced termination and actual group absence/pipe closure. Uncertain closure blocks exact resource/temp teardown. Escaped detached descendants are not a general containment guarantee; Linux identity/termination/store behavior still needs real execution. Generated credentials, independent targets/labels/fresh resources, SCRAM, loopback publication, transaction/lock/query limits and all 28 PostgreSQL assertions remain intact.

[CI](../.github/workflows/ci.yml) preserves the original quality job and appends a 20-minute `database` job on `ubuntu-24.04`, after quality, using the same pinned actions/frozen scripts-disabled install. It runs forced ordinary tests on that runner, then the actual harness; no parallel database service/framework or socket mount. Windows passes 4 configuration, 41 of 44 API cases (3 Linux skips), all 28 PostgreSQL cases and four cleanup modes/five projects with zero owned resources. Local workflow structure/wiring passes. **Actual Linux and hosted execution are NOT RUN; M1.4b acceptance and overall M1 remain incomplete.** See [the separate publication/execution handoff](../reports/milestones/2026-12-06-m1-4b-portable-harness-ci.md#hosted-execution-handoff-and-requested-next-approval).

## Database hosting
Initial recommendation: managed PostgreSQL such as Neon, with NestJS/API/worker hosted on the Azure VPS. Supabase is an alternative if its integrated Auth/Storage/Realtime features are desired; with a custom NestJS backend, those services may be redundant.

Plan limits/pricing change; verify current official terms before choosing a paid tier.
- Use pooled database URL for runtime if supported by provider.
- Use direct connection for migrations/admin tasks where required.
- Never commit database URLs or credentials.

## Storage
- Small encrypted metadata/data: VPS/database.
- Large recordings: local device by default; optional encrypted cloud object storage.
- Google Drive: optional encrypted backup/export destination.
- Local cache: IndexedDB in web/extension as appropriate.
- Never assume Google Drive is a trusted encryption boundary; encrypt before upload.

## Search
- Local decrypted index for private content.
- Server must not index plaintext private payloads in a zero-knowledge design.
- Search metadata leakage must be documented.

## Implemented bounded PUBLIC web shell (2026-12-10)

`apps/web` is a private ESM Next.js App Router package using exact Next.js 16.5.1, React/React DOM 19.3.1, TypeScript 6.0.3, Node types 24.19.4, React types 19.3.3 and React DOM types 19.3.0. It reuses the existing workspace configuration. Overview (`/`), read-only Sample workspace (`/sample`) and not-found recovery render synthetic PUBLIC examples. Pages/layout remain server components; only active navigation crosses a client boundary. Local system fonts, inline SVG and CSS require no remote assets. Responsive source, semantic headings/navigation, skip link and focus styles are implemented; browser acceptance is NOT RUN.

There is no API client, authentication, private storage, editing, vault/crypto, sync, route handler or server action. The loopback-only dev/start commands were not run. [ADR-033](<DECISIONS.md#text=## ADR-033 - Limited M3 PUBLIC shell sequencing exception>) records this limited exception; [the shell report](<../reports/milestones/2026-12-10-m3-app-shell.md#text=## Scope and actual implementation>) separates fresh static/build checks from unverified live behavior. Full M3 and M1/M2 acceptance remain open.

## Client security design boundary (M2 planning only)

[ADR-019](DECISIONS.md) authorizes [the M2 plan](M2_IMPLEMENTATION_PLAN.md) while M1 hosted acceptance remains pending. No product crypto/extension package or authentication implementation exists. The bounded PUBLIC web shell above does not implement private client security or adopt any cryptographic candidate. The candidate libraries, envelope/key hierarchy, KDF costs, client key-owner and device/recovery protocols are proposals requiring explicit compatibility/review/implementation approval. See [the threat model and classification](SECURITY.md) for attacker, metadata and AI boundaries.

Future server login/session and local vault unlock are separate capabilities; a session never supplies a vault key. Proposed durable storage holds ciphertext, encrypted key envelopes and minimal nonsensitive queue metadata. Decrypted indexes and unwrapped keys stay in a privileged volatile client context; after context/service-worker restart the client is locked. Existing advice to persist state applies to restart-safe encrypted work, not passwords, key bytes, plaintext indexes or an unlocked flag. No such storage/key lifecycle exists yet.

Encryption must authenticate context/version and use approved CSPRNG nonce handling, but does not hide current UUID/relationship/timestamp metadata, authenticate future API ownership, prevent rollback by itself or protect plaintext from compromised unlocked client code. Encrypted offline backup/restore primitives can be scoped in M2; account/device/client/sync integration and cloud destinations remain separately gated. No production E2EE/zero-knowledge claim follows from the design or a standalone vector test.

## Chrome extension
- Manifest V3.
- Event-driven service worker; no permanent polling.
- Persist ciphertext queues and minimal nonsensitive worker state in approved storage, not global variables; unwrapped keys/plaintext/unlocked state remain volatile and restart locked, as detailed in [the M2 plan](M2_IMPLEMENTATION_PLAN.md).
- Request minimum permissions; ask for optional permissions only when the user enables the corresponding feature.
- Use content scripts only on demand.
- Batch sync/API requests.
- No remote executable code.
- Screen capture only after user action and browser permission.
- `webNavigation`, `idle`, `scripting`, `notifications`, and broad host permissions should be optional when feasible.

## Activity tracker
- Use browser events such as tab activation, navigation, window focus, and idle detection as appropriate.
- Track active browser time, not presumed productivity.
- Exclude background tabs, unfocused/minimized windows, idle time, and incognito.
- Avoid double-counting multiple tabs on the same domain.
- Recover safely after browser restart.
- Default to domain + duration; full URL/title optional.
- Retention configurable (e.g. 7/30/90 days); aggregate daily summaries may be retained longer only by user choice.
- Pause/clear/export controls.
- Batch sync sessions, not one network request per event.
- Avoid `history` permission by default.
- If activity data is encrypted, server-side aggregation cannot inspect it; aggregate locally and upload encrypted aggregates, or explicitly document metadata leakage.

## Sync protocol requirements
- Local IndexedDB queue.
- Encrypt client-side before upload.
- Server stores ciphertext and minimal required metadata.
- Use monotonic revisions or equivalent concurrency control.
- Idempotent event IDs; per-device cursors; retry/backoff.
- Tombstones for deletions.
- Preserve conflicting versions; never silently overwrite.
- Device revocation and key rotation plan.
- Encrypted export/restore.
