# Reviewed product migrations

P4 explicitly approves [1796544000000_identity_metadata.sql](1796544000000_identity_metadata.sql),
the sole product migration: `identity.users` and `identity.devices`, UUID primary keys without
database defaults, creation timestamps, nullable deletion markers, chronology checks, restrictive
user FK and an explicit nonunique `devices.user_id` index. The complete SQL was reviewed before
execution. The up-only command resolves this directory from its emitted module, never from cwd.

Synthetic fixture IDs use Node `crypto.randomUUID()`. Deletion markers implement no automatic
deletion, purge, cascade, revival or retention. Future application immutability is not implemented
by this schema; there are no custom triggers. The FK proves existence, not authorization, active
ownership or device trust. UUIDs/relationships/timestamps remain server-visible metadata.

Future reviewed files use `<13-digit-timestamp>_<lowercase_name>.sql`; versions must be unique.
Only ordinary transactional SQL is permitted: no transaction control, nontransactional operations,
or executable JavaScript/TypeScript. Applied files are immutable; append reviewed corrections.

The command uses node-pg-migrate 9.0.1, `public.workdesk_migrations`, one pending-batch transaction,
order checking and its default session advisory lock in fail mode. History has no content checksums
or unique-name constraint. History metadata can survive a failed first batch; sequence gaps are valid.

Run only inside the approved disposable harness with independently validated `MIGRATION_DATABASE_URL`
and matching ownership markers. No runtime/test URL fallback, dotenv, startup migrations, down,
fake, reset, prune, repair or directory override is exposed. Synthetic fixtures live in
[test infrastructure](../test/fixtures/migrations), never here. Real product acceptance uses a
separate fresh owned database and checks catalogs, constraints, tombstones and unchanged
history/data on reapplication. See [the exact schema](../../../docs/DATABASE_SCHEMA.md),
[the API guide](../README.md) and [M1.3 evidence](../../../reports/milestones/2026-12-06-m1-3-identity-metadata.md).
