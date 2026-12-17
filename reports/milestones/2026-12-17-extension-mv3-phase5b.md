# 2026-12-17 — Phase 5B: Chrome MV3 extension & Phase 5A fixes

**Outcome:** COMPLETE for Phase 5B; verification green.

## Changes

- Fixed `VaultItemsService` to preserve `envelopeJson` on decrypted items for valid tombstones and added regression coverage.
- Fixed Markdown preview to return purifier output directly and hardened fallback sanitization (fail-closed) with pure-script test.
- Added `apps/extension` MV3 extension: manifest, restart-safe background context menus and pending queue, popup auth/unlock/capture/flush UI, shared core modules for validation/payloads/queue/vault encryption, esbuild packaging to gitignored `dist/`, and 10 tests.
- Updated workspace peer rule for `openapi-typescript` with TypeScript 6, lockfile, and docs.

## Verification

- `pnpm format:check`: PASS
- `pnpm lint`: PASS
- `pnpm typecheck`: PASS (8/8 tasks)
- `pnpm build`: PASS (6/6 tasks; extension popup 602.9 kB, background 7.4 kB)
- `pnpm exec turbo run test --force`: PASS (12/12 tasks, 0 cached)
- `dotnet test apps/api/WorkDesk.sln`: PASS (65 unit, 9 integration)

## Limitations / follow-ups

- Extension host permissions are loopback-only; vault bootstrap creation stays in the web app.
- No live Chrome extension/Playwright E2E run; unit tests mock chrome.storage.
- `apps/api/`, `packages/crypto/` and `packages/api-client/` untouched.
