# WorkDesk — Current Status

**Last updated:** 2026-12-17

## Summary

- **Stack (ADR-037):** ASP.NET Core **.NET 10 LTS** N-Tier API in `apps/api/`, Angular 22 web app in `apps/web/`, shared packages in `packages/`, single VPS planned for Phase 6.
- **Phase 1:** .NET backend foundation complete.
- **Phase 2:** `@workdesk/crypto` libsodium Argon2id13 + XChaCha20-Poly1305-IETF core complete (27 tests).
- **Phase 3:** Angular 22 shell complete.
- **Phase 4A:** .NET auth, devices, vault bootstrap and ciphertext sync APIs complete (65 unit + 9 integration tests).
- **Phase 4B:** Shared OpenAPI client, Angular auth/devices/vault session, IndexedDB encrypted cache and offline sync engine complete.
- **Phase 5A:** Encrypted productivity modules — Knowledge Hub (`/knowledge`), Link Manager (`/links`), Tasks (`/tasks`) and local Dev Toolbox (`/toolbox`) — complete.
- **Phase 5B:** Chrome MV3 extension not started.

## Phase 5A — Encrypted productivity modules

- **`VaultItemsService`:** typed encrypted item repository on `VaultSessionService` + `SyncEngineService` for `note`, `link`, and `task` JSON payloads (`vault-record` envelopes), soft-delete tombstones, reactive signals by type, unreadable-item flagging, strict `http(s)` URL validation, and tag normalization.
- **Knowledge Hub (`/knowledge`):** Markdown editor with Write/Split/Sanitized Preview modes, DOMPurify sanitized preview (`marked` + `dompurify`), pin, tags, search/filter, soft-delete confirmation, pending badge and Sync now.
- **Link Manager (`/links`):** Bookmark cards with safe `rel="noopener noreferrer"` links, optional description, tags, favorites toggle, quick-add, edit, search/filter, and inline rejection of non-`http(s)` URLs (e.g. `javascript:`).
- **Tasks (`/tasks`):** Quick-add, status cycling (`todo`/`doing`/`done`), priority badges, due dates with overdue indicator, tags, edit, soft-delete confirmation, All/Active/Overdue/Completed tabs and search.
- **Dev Toolbox (`/toolbox`):** 100% local in-memory utilities that work signed out — JSON formatter/validator/minifier with error location, UTF-8-safe Base64/Base64URL, JWT decoder (explicitly does not verify signatures), UUID v4 batch generator, and Web Crypto SHA-256 hex.
- **Guards & overview:** signed-out/locked states link to `/auth` or `/vault`; `/` Overview shows real decrypted counts when authenticated and unlocked, neutral locked state otherwise.
- **Tests:** added 10 Vitest specs (web total 37 across 10 files) for item repository, URL validation, Markdown sanitization, and toolbox utilities.

## Verification baseline

- `pnpm format:check`, `pnpm lint`, `pnpm typecheck` (7/7), `pnpm build` (5/5), `pnpm exec turbo run test --force` (10/10, 0 cached) — PASS.
- `dotnet test apps/api/WorkDesk.sln` — PASS (65 unit + 9 integration).

## Known limitations / follow-ups

- Sync/cache tests use in-memory fakes; no browser IndexedDB or Playwright E2E yet.
- Conflict UI remains in `/vault`; module pages show pending badge and Sync now only.
- Local API dev startup still needs `Jwt__RequireHttpsCookie=false` due Phase 4A boolean parsing.
- `dotnet` is installed at `C:\Program Files\dotnet` but not on this machine's default `PATH`.

## Roadmap state

- [x] Phase 1 — .NET 10 N-Tier backend foundation
- [x] Phase 2 — Client-Side Encryption Core (`packages/crypto`)
- [x] Phase 3 — Angular 22 Web App Shell & UI System (`apps/web`)
- [x] Phase 4A — Backend Auth, Device Enrollment & Ciphertext Vault/Sync APIs
- [x] Phase 4B — Shared API Client, Web Auth, Vault Bootstrap & Offline Sync
- [x] Phase 5A — Encrypted Productivity Modules (Knowledge, Links, Tasks, Toolbox)
- [ ] Phase 5B — Chrome MV3 Extension
- [ ] Phase 6 — Single-VPS Production Hardening & Deployment
