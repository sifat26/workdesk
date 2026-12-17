# 2026-12-17 — Phase 4B: Shared API client, Angular auth & offline sync

**Outcome:** COMPLETE for Phase 4B; verification green.

## Changes

- Created `packages/api-client` with OpenAPI snapshot/schema generation, typed fetch wrapper, `ApiResponse<T>`/`ApiError` handling, `credentials: 'include'` endpoints for auth/devices/vault/sync, and `node:test` coverage.
- Added Angular `AuthService`, `/auth` page, topbar auth indicator, and `/settings` device management.
- Added `VaultSessionService` bootstrap/unlock/lock, `LocalStoreService` IndexedDB wrapper, and `SyncEngineService` offline outbox/push/pull/conflicts with reactive UI in synced vault mode; local sandbox untouched.
- Added lazy routes and dev-server `/api` proxy; added 14 new web specs (27 total web tests).

## Verification

- `pnpm format:check`: PASS
- `pnpm lint`: PASS
- `pnpm typecheck`: PASS (7/7 tasks)
- `pnpm build`: PASS (5/5 tasks; initial 438.93 kB, lazy vault 596.40 kB)
- `pnpm exec turbo run test --force`: PASS (10/10 tasks, 0 cached)
- `dotnet test apps/api/WorkDesk.sln`: PASS (65 unit, 9 integration)

## Limitations / follow-ups

- Vault wrap uses existing `vault-root-wrap` purpose (crypto package has no `vault-key-wrap`, not modified).
- No browser IndexedDB/E2E tests; sync tests use in-memory fake store.
- Local API startup requires `Jwt__RequireHttpsCookie=false` env override due Phase 4A boolean parsing; not modified per scope.
- `apps/api/` and `packages/crypto/` untouched.
