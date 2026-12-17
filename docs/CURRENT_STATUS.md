# WorkDesk — Current Status

**Last updated:** 2026-12-17

## Summary

- **Stack (ADR-037):** ASP.NET Core **.NET 10 LTS** API (`apps/api`), Angular 22 web app (`apps/web`), Chrome MV3 extension (`apps/extension`), shared packages (`packages/`), single-VPS deployment bundle (`infrastructure/vps`).
- **Phases 1–6:** complete — backend auth/vault/sync APIs, shared OpenAPI client, client crypto, Angular shell, encrypted productivity modules, Chrome extension, MVP hardening and single-VPS deployment bundle.
- **Phase 7 (V2.1 Secure Vault upgrade):** complete inside `apps/web/`.
- **Phase 8:** not started.

## Phase 7 — Secure Vault upgrade & encrypted export/restore

- **`VaultSecretsService`:** typed encrypted `itemType: 'secret'` storage over `VaultSessionService` + `SyncEngineService` for `login`, `api_key`, `database`, `ssh_key`, `wifi`, `recovery_codes`, and `note`; optional `customFields`, `favorite`, `passwordHistory` (last 5 on password changes), `updatedAt`; strict `http(s)` login URL validation; legacy Phase 4B `{ title, body }` secret payloads read as note secrets; reactive security health (total/weak/reused) and unreadable-item flagging.
- **`password-utils.ts`:** CSPRNG password generator via `crypto.getRandomValues` (length 8–64, charset toggles, avoid `0O1lI`), memorable passphrase mode (4–8 words), entropy/strength estimator (`weak`/`fair`/`strong`/`very strong`), and duplicate/reused password detector across in-memory `login`/`database`/`wifi` secrets (returns IDs only, never plaintext).
- **Auto-lock & clipboard clearing:** configurable inactivity auto-lock (`Off / 5 / 15 / 30`, preference stored under `workdesk.autolockMinutes` only), reset on pointer/key activity, zeroes master key on timeout; `copySecret()` copies and attempts best-effort clipboard clearing after 20 seconds with a live countdown banner.
- **`/vault` Synced Vault UI:** filter chips (All, Login, API Key, Database, SSH, Wi-Fi, Recovery, Note, Favorites, Reused), search by title/username/provider/tag, kind-aware create/edit form with show/hide sensitive fields, copy buttons, inline password generator panel, custom fields add/remove, password history viewer, favorite toggle, soft-delete confirmation, sync controls/conflicts, and local backup panel. Local Sandbox tab remains intact.
- **Encrypted export/restore:** `VaultBackupService` exports `.workdesk-backup.json` containing only `version`, `exportedAt`, opaque `vaultKdfSalt` / `vaultKdfParamsJson` / `encryptedVaultKeyJson`, and ciphertext `items`; import validates structure, rejects malformed files, and queues ciphertext into the sync outbox without overwriting newer/dirty local items. `VaultBackupPanel` is available in `/settings` and `/vault`.
- **Settings:** added auto-lock selector and backup panel for authenticated users.
- **Tests:** added `password-utils`, `vault-secrets`, `vault-backup` specs and auto-lock/clipboard tests; web total is 57 tests across 13 files.

## Verification baseline

- `dotnet build apps/api/WorkDesk.sln` / `dotnet test apps/api/WorkDesk.sln` — PASS (81 unit + 9 integration; backend unchanged).
- `pnpm format:check`, `pnpm lint`, `pnpm typecheck` (8/8), `pnpm build` (6/6), `pnpm exec turbo run test --force` (12/12, 0 cached) — PASS.

## Known limitations / follow-ups

- Backup export uses locally cached ciphertext items (run Sync first to include remote changes); import queues ciphertext for sync and preserves conflicts.
- Password history/reuse tracking covers `login`, `database`, and `wifi` password fields; other secrets remain encrypted with show/hide and copy controls.
- No browser IndexedDB/Playwright E2E or live Chrome extension run yet.
- `dotnet` is installed at `C:\Program Files\dotnet` but not on this machine's default `PATH`.

## Roadmap state

- [x] Phase 1 — .NET 10 N-Tier backend foundation
- [x] Phase 2 — Client-Side Encryption Core (`packages/crypto`)
- [x] Phase 3 — Angular 22 Web App Shell
- [x] Phase 4A — Backend Auth, Device Enrollment & Ciphertext Vault/Sync APIs
- [x] Phase 4B — Shared API Client, Web Auth, Vault Bootstrap & Offline Sync
- [x] Phase 5A — Encrypted Productivity Modules
- [x] Phase 5B — Chrome MV3 Extension
- [x] Phase 6 — Single-VPS Production Hardening & Deployment
- [x] Phase 7 — Secure Vault Upgrade & Encrypted Export/Restore
- [ ] Phase 8 — not started
