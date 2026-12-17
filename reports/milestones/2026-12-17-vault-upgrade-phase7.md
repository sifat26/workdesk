# 2026-12-17 — Phase 7: Secure Vault upgrade & encrypted export/restore

**Outcome:** COMPLETE for Phase 7; verification green.

## Changes

- Added `VaultSecretsService` typed encrypted secret storage (`login`, `api_key`, `database`, `ssh_key`, `wifi`, `recovery_codes`, `note`) with legacy `{title, body}` compatibility, custom fields, favorites, capped password history and reactive security health.
- Added CSPRNG `password-utils` (password/passphrase generation, strength entropy, reuse detection).
- Added auto-lock timer (`workdesk.autolockMinutes`) and 20-second clipboard auto-clear with countdown in `VaultSessionService`.
- Rebuilt Synced Vault UI with filters, search, kind-aware forms, visibility toggles, copy buttons, password generator, custom fields, history viewer, health strip and encrypted backup actions; Settings gains auto-lock and backup panel.
- Added `VaultBackupService` encrypted export/import with validation and conflict-safe outbox restore.
- Added 19 web tests; web total 57 tests across 13 files.

## Verification

- `pnpm format:check`: PASS
- `pnpm lint`: PASS
- `pnpm typecheck`: PASS (8/8 tasks)
- `pnpm build`: PASS (6/6 tasks; web initial 501.48 kB)
- `pnpm exec turbo run test --force`: PASS (12/12 tasks, 0 cached)
- `dotnet test apps/api/WorkDesk.sln`: PASS (81 unit, 9 integration)

## Limitations / follow-ups

- Backup exports local cached ciphertext items; run Sync first for remote changes.
- No browser IndexedDB/Playwright E2E yet.
- `apps/api/`, `packages/crypto/`, `packages/api-client/`, `apps/extension/`, `infrastructure/vps/` untouched.
