# WorkDesk — Implemented and Conceptual ERDs

## Implemented P4 metadata (M1.3)

```mermaid
erDiagram
  USERS ||--o{ DEVICES : referenced_by
  USERS {
    uuid id PK "supplied by application; no default"
    timestamptz created_at "NOT NULL DEFAULT now()"
    timestamptz deleted_at "nullable marker"
  }
  DEVICES {
    uuid id PK "supplied by application; no default"
    uuid user_id FK "NOT NULL; nonunique index"
    timestamptz created_at "NOT NULL DEFAULT now()"
    timestamptz deleted_at "nullable marker"
  }
```

Both tables are in PostgreSQL schema `identity`. Each checks that deletion time is null or
at least creation time; the user FK restricts both delete and update. There is no automatic
tombstone/purge/cascade/revival/retention behavior or implemented application immutability
boundary. The FK proves existence only, not active ownership, authorization, enrollment or trust.
UUIDs/relationships/timestamps remain server-visible. No UUID extension/default or custom trigger
is added. See [the exact schema](DATABASE_SCHEMA.md), [reviewed SQL](../apps/api/migrations/1796544000000_identity_metadata.sql)
and [verified M1.3 evidence](../reports/milestones/2026-12-06-m1-3-identity-metadata.md).

## Future conceptual relationships - not implemented

```mermaid
erDiagram
  USERS ||--o{ DEVICES : owns
  USERS ||--o{ SESSIONS : has
  USERS ||--o{ VAULT_ITEMS : owns
  VAULT_ITEMS ||--o{ VAULT_ITEM_VERSIONS : versions
  USERS ||--o{ DOCUMENTS : owns
  DOCUMENTS ||--o{ DOCUMENT_VERSIONS : versions
  DOCUMENTS }o--o{ TAGS : tagged
  USERS ||--o{ BOOKMARKS : owns
  USERS ||--o{ COLLECTIONS : owns
  USERS ||--o{ PROJECTS : owns
  PROJECTS ||--o{ TASKS : contains
  TASKS ||--o{ REMINDERS : schedules
  USERS ||--o{ PROFILES : owns
  PROFILES ||--o{ PROFILE_FIELDS : contains
  USERS ||--o{ ACTIVITY_SESSIONS : records
  DEVICES ||--o{ SYNC_CURSORS : tracks
  USERS ||--o{ SYNC_EVENTS : queues
  USERS ||--o{ FILE_OBJECTS : owns
```

This is conceptual only. Review exact relationships, ownership, retention, indexing, encryption metadata, and tombstone behavior before migrations.
