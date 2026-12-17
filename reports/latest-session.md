# Latest Session — Phase 4B: Shared API client, Angular auth, vault bootstrap & offline sync

**Date:** 2026-12-17. **Outcome:** COMPLETE for Phase 4B; all checks green.

## What changed

- Added `packages/api-client` (`@workdesk/api-client`): OpenAPI snapshot `openapi/v1.json`, generated `src/schema.d.ts`, strict ESM `WorkDeskApiClient` fetch wrapper with `ApiResponse<T>` unwrapping, typed `ApiError`, `credentials: 'include'` on all calls, typed auth/device/vault/sync helpers, `generate` script, and 8 `node:test` tests.
- Added Angular `AuthService` (memory-only access token, refresh-cookie restore, single-flight 401 refresh-and-retry, logout), `/auth` page, topbar auth indicator, and `DevicesService` with `/settings` device list/enroll/revoke confirmation.
- Added `VaultSessionService` (bootstrap wrapped master key upload of opaque material only, unlock round-trip, lock zeroing) and `SyncedVault` UI mode; kept local sandbox mode for signed-out users and cleared copy-button timer on destroy.
- Added `LocalStoreService` (IndexedDB items/outbox/meta per user) and `SyncEngineService` (offline ciphertext outbox, batch push, conflict preservation + resolution, cursor pull, reactive signals).
- Converted routes to lazy `loadComponent`, added `apps/web/proxy.conf.json` (`/api` -> `127.0.0.1:3001`) wired into `angular.json` serve; added web Vitest specs (27 total across 7 files).
- Updated `eslint.config.mjs` to ignore generated `schema.d.ts`. `apps/api/` and `packages/crypto/` untouched.

## Exact command results

| Command | Result |
| --- | --- |
| `pnpm format:check` | **PASS** — exit 0 |
| `pnpm lint` | **PASS** — exit 0 |
| `pnpm typecheck` | **PASS** — 7/7 tasks |
| `pnpm build` | **PASS** — 5/5 tasks; initial 438.93 kB, lazy vault chunk 596.40 kB |
| `pnpm exec turbo run test --force` | **PASS** — 10/10 tasks, 0 cached |
| `dotnet test apps/api/WorkDesk.sln` | **PASS** — 65 unit + 9 integration |

Test totals: config 4, api-client 8, crypto 27, web 27 (7 files), api 65 unit + 9 integration.

## Notes / limitations

- Vault key wrap uses existing `vault-root-wrap` envelope purpose because `@workdesk/crypto` defines no `vault-key-wrap` value and was not modified in this task.
- Sync/cache tests use an in-memory store fake; no browser IndexedDB/Playwright E2E yet.
- Local API dev startup currently needs `Jwt__RequireHttpsCookie=false` env override due Phase 4A boolean-case parsing; proxy targets API port 3001.
- `dotnet` requires `C:\Program Files\dotnet` prepended to PATH on this machine.
- Stopped before Phase 5 pending review, commit and push.
