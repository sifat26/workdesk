# WorkDesk — Database Schema and Future Logical Model

## Implemented P4 identity metadata (M1.3, 2026-12-06)

The user explicitly approved only the following product schema. [ADR-015](DECISIONS.md),
[the reviewed SQL](../apps/api/migrations/1796544000000_identity_metadata.sql) and
[real acceptance evidence](../reports/milestones/2026-12-06-m1-3-identity-metadata.md)
record its implementation. Execution is limited to owned disposable PostgreSQL databases;
no persistent/user database is provisioned or migrated.

| Table | Column | PostgreSQL type | Nullability/default |
| --- | --- | --- | --- |
| `identity.users` | `id` | `uuid` | PRIMARY KEY, NOT NULL; **no database default** |
| `identity.users` | `created_at` | `timestamptz` | NOT NULL DEFAULT `now()` |
| `identity.users` | `deleted_at` | `timestamptz` | Nullable; no default |
| `identity.devices` | `id` | `uuid` | PRIMARY KEY, NOT NULL; **no database default** |
| `identity.devices` | `user_id` | `uuid` | NOT NULL; FK to `identity.users(id)` |
| `identity.devices` | `created_at` | `timestamptz` | NOT NULL DEFAULT `now()` |
| `identity.devices` | `deleted_at` | `timestamptz` | Nullable; no default |

- Primary keys: `users_pkey` and `devices_pkey`.
- `users_deleted_at_check` and `devices_deleted_at_check`: `deleted_at IS NULL OR deleted_at >= created_at`; equality is allowed.
- `devices_user_id_fkey`: `ON DELETE RESTRICT ON UPDATE RESTRICT`, validated and nondeferrable.
- Explicit nonunique B-tree index `devices_user_id_idx` on `identity.devices(user_id)`.
- Application/test code supplies IDs. Synthetic fixtures use Node `crypto.randomUUID()`; no UUID extension, database UUID default, custom UUID implementation, custom trigger or function is added.

`deleted_at` reserves a tombstone marker only. There is no automatic deletion, purge, cascade,
revival, retention or synchronization behavior. IDs/creation timestamps are intended immutable
at a future application boundary; that boundary is not implemented or enforced by triggers.
The FK proves row existence, not authorization, active ownership, device trust, enrollment
or revocation. UUIDs, relationships and timestamps remain server-visible metadata.

Real tests apply the checked-in SQL through the emitted up-only command, inspect exact
relations/columns/types/defaults/nullability/constraints/indexes, accept synthetic fixtures,
reject duplicate/null/orphan/invalid chronology writes, enforce restrictive parent delete/update,
retain tombstoned rows and preserve exact history/data on reapplication. PostgreSQL 18 RESTRICT
violations use SQLSTATE `23001`; orphan inserts use `23503`. These are scoped acceptance checks,
not full drift detection or authorization testing. See [the implemented ERD](ERD.md).

## Future conceptual model - not implemented or field-level approved

Use UUID primary keys, `user_id` ownership on user-owned rows, timestamps, indexes, foreign keys, and explicit deletion/tombstone semantics. Keep private payloads encrypted client-side.

The lists below preserve future product direction. Only the two tables and exact columns above
are implemented; no email/login/password/passkey/session/device-key/trust fields are approved here.

## Suggested logical schemas/tables

### identity
- users
- devices
- sessions
- passkeys
- auth_credentials (only if password-based auth is selected)

### security
- device_keys
- recovery_records
- security_events

### vault
- vault_items
- vault_item_versions

### knowledge
- documents
- document_versions
- tags
- document_tags

### links
- bookmarks
- collections
- bookmark_tags

### tasks
- projects
- tasks
- reminders

### autofill
- profiles
- profile_fields
- field_mappings

### activity
- activity_sessions
- daily_summaries
- domain_categories

### files
- file_objects
- file_chunks (only if chunking is required)

### sync
- sync_events
- sync_cursors
- conflict_records

### ai
- ai_provider_configs
- prompt_templates
- ai_preferences

## Important data rules
- Vault/document bodies and other private fields should be ciphertext.
- Do not assume all metadata is encrypted; document what remains visible.
- Every sync event needs an idempotency identifier.
- Use tombstones for deletes so offline devices can learn about deletion.
- Keep per-device cursors and preserve conflicting versions.
- Store ciphertext for each document/vault version independently.
- Use key version identifiers and algorithm metadata as needed.
- Activity data should be encrypted or minimized; server cannot aggregate ciphertext without leakage or special privacy design.
- `users.email` and account metadata are PII and must be protected with access controls and retention rules.

## Example entities (conceptual)
- User 1—many Devices
- User 1—many VaultItems
- VaultItem 1—many VaultItemVersions
- User 1—many Documents
- Document 1—many DocumentVersions
- User 1—many Bookmarks
- User 1—many Projects
- Project 1—many Tasks
- Task 1—many Reminders
- User 1—many Profiles
- User 1—many ActivitySessions
- Device 1—many SyncCursors

Do not generate production migrations from this logical model without reviewing exact field types, indexes, constraints, encryption metadata, and deletion semantics.

## Accepted M1.2/M1.3 local operating boundary (2026-12-06)

P3 and the accepted dependency adjustment established disposable PostgreSQL lifecycle/readiness and synthetic migration acceptance. Subsequent explicit P4 approval adds only the exact product metadata SQL above. Other conceptual tables, persistent databases, hosting and authentication remain outside this approval. P5/OpenAPI/database CI remains unapproved.

The accepted pg-only split in [ADR-012](DECISIONS.md) remains intact: `pg` and `@types/pg` 8.23.1, one Nest-owned pool, bounded real queries/readiness and the owned Compose harness. [ADR-014](DECISIONS.md) accepts exact development dependency node-pg-migrate 9.0.1 after actual compatibility and synthetic acceptance; revised M1.2 is complete. M1.3 reuses that unchanged tooling and adds no dependency or API route. Drizzle/Kit remain deferred to separate future approval.

Implemented operating contract:

- Require a validated loopback runtime `DATABASE_URL`; keep `TEST_DATABASE_URL` and `MIGRATION_DATABASE_URL` command-specific with no runtime fallback. Reject malformed, remote and unauthorized non-disposable test targets before connection, without exposing values.
- Own one lazy Nest `pg.Pool`, maximum 5, available for later Drizzle reuse. Acquisition/query/statement limits are 2000ms, idle-in-transaction 2000ms, idle 10000ms and shutdown drain 3000ms. Readiness uses a 2800ms internal total deadline to meet the approved three-second HTTP bound. Release clients, roll back failed transactions and drain on close; errors are sanitized. No generic repository/query framework is added.
- Verify local Docker endpoint/Linux mode offline-first. Use the approved official PostgreSQL index/platform in [the M1 plan](M1_IMPLEMENTATION_PLAN.md), unique synthetic credentials/resources, an inspected dynamic `127.0.0.1` host port and new task-owned disposable storage only. No existing databases, host data, trust auth or remote providers.
- Keep credentials out of command arguments/logs/rendered Compose. Use finite startup/query/test/teardown limits. Verify ownership including partial startup, close API/client processes, then remove only exact owned resources in `finally`. Cleanup failure is command failure; never prune globally or remove persistent/user data.
- Historical M1.2a acceptance passed **12 real database tests and 3 cleanup scenarios**, actual server **18.7 (Debian 18.7-1.pgdg12+5)** / **180007**; see [the preserved evidence](../reports/milestones/2026-12-06-m1-2a-driver-readiness.md). Revised M1.2 passed **20 tests / 4 cleanup modes**. Current M1.3 reruns all 20 and adds 8 product cases: **28 tests / 4 cleanup modes / 5 projects**, zero owned resources. Regression/product suites use separate fresh owned databases so synthetic history cannot invalidate product/initial-empty assertions. This is pg/SQL acceptance, not Drizzle integration.

From the repository root, `pnpm test:db:local` builds required outputs, strictly compiles the test/harness TypeScript, verifies locality/image identity, and executes the disposable tests plus cleanup scenarios without caching database acceptance. It intentionally requires the approved Windows Docker Desktop endpoint and uses its installed CLI path; missing/unsafe prerequisites fail, never skip. Do not run Compose manually with existing data/credentials. The API's `test:db` entry requires the harness's explicit synthetic `TEST_DATABASE_URL` and ownership markers, with no `DATABASE_URL` fallback. Ordinary configuration/API tests need no live database. See [the API operating guide](../apps/api/README.md).

The checked-in environment example contains placeholders and provisions no database. Runtime requires explicit user-selected valid loopback configuration; it does not use a test/migration target implicitly. `MIGRATION_DATABASE_URL` is independently validated for the up-only command, not an API startup requirement. It must match the harness's exact disposable markers; no runtime/test/dotenv/inherited PG fallback. The command owns a separate short-lived client; the Nest pool/health contract is unchanged.

### Reviewed SQL and history contract

- [The product migration directory](../apps/api/migrations/README.md) contains README and the sole approved `1796544000000_identity_metadata.sql`. Files use unique `<13-digit-timestamp>_<lowercase_name>.sql`, plain reviewed transactional SQL, immutable after application. No JS/TS loader, transaction-control/nontransactional SQL, generator or directory override is exposed.
- `pnpm --filter @workdesk/api db:migrate` maps to `node dist/database/migrate.js up` after build, and is exercised only through owned harness tests. Resolve paths from the emitted module, not cwd. Imports/API startup do not connect or migrate. No down/fake/reset/repair/prune/dry-run operation is exposed.
- Fixed `public.workdesk_migrations` history has `id SERIAL PRIMARY KEY`, `name varchar(255)`, `run_on timestamp`. No content checksum or unique-name constraint exists. Reapplication checks names/order, not file contents or full schema drift; an empty product directory is not history/drift verification. Preserve applied files and append reviewed corrections.
- Pending SQL/history inserts share one transaction. Metadata creation precedes it, so an empty history table/sequence and sequence gaps are permitted after failure. Default session advisory key **7241865325823964**, fail mode, coordinates compliant migration runners only. Corrected/concurrent retries and actual session closure are tested.
- Command limits: connection/SQL lock **2s**, query/statement/idle transaction **5s**, work **10s**, closure **3s**. Session-only client-loss checking **100ms** is supported by the approved Linux PostgreSQL target; real backend closure on deadline is verified. Raw upstream diagnostics are discarded; fixed failure categories and cleanup failure are nonzero.
- Test-only fixtures verify fresh application, unchanged reapplication data/history, failed pending-batch rollback preserving prior state, corrected retry, locking, deadlines and sanitized output. [M1.3 evidence](../reports/milestones/2026-12-06-m1-3-identity-metadata.md) adds actual product SQL/catalog/behavior acceptance while preserving [M1.2 evidence](../reports/milestones/2026-12-06-m1-2-sql-migration-tooling.md). Persistent databases, hosted/Linux CI and future Drizzle/history reconciliation remain unexecuted or separately gated. pg row generics do not provide runtime result decoding or ORM query types.
