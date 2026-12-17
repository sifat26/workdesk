# WorkDesk — Current Status

**Last updated:** 2026-12-17

## Summary

- **Stack (ADR-037):** ASP.NET Core **.NET 10 LTS** N-Tier API in `apps/api/`, Angular 22 web app in `apps/web/`, shared packages in `packages/`, single Azure Student Pack VPS deployment planned for Phase 6.
- **Phase 1:** .NET backend foundation complete.
- **Phase 2:** `@workdesk/crypto` libsodium Argon2id13 + XChaCha20-Poly1305-IETF core complete (27 tests).
- **Phase 3:** Angular 22 shell complete.
- **Phase 4A:** .NET auth, devices, vault bootstrap and ciphertext sync APIs complete (65 unit + 9 integration tests).
- **Phase 4B:** Shared OpenAPI client, Angular auth/devices/vault session, IndexedDB encrypted cache and offline sync engine complete (27 web tests, 8 api-client tests).
- **Phase 5:** not started.

## Phase 4B — Web auth, vault bootstrap and offline sync

- **`packages/api-client`:** strict ESM package with `openapi/v1.json` snapshot from the .NET API, generated `src/schema.d.ts` (`openapi-typescript 7.13.0`), `generate` script, typed `WorkDeskApiClient` fetch wrapper, `ApiResponse<T>` unwrapping, typed `ApiError`, `credentials: 'include'` on every request, and endpoint helpers for auth, devices, vault bootstrap and sync.
- **Angular auth:** `AuthService` keeps `accessToken` in memory only, restores sessions through refresh cookie, handles single-flight refresh-once retry on 401, and supports register/login/logout; `/auth` page with Login/Register tabs and device name field; topbar signed-in email + sign out / sign in indicator.
- **Devices:** `/settings` lists enrolled devices, enrolls new devices and revokes with inline confirmation when authenticated.
- **Vault lifecycle:** `VaultSessionService` bootstraps a random 32-byte master key wrapped with Argon2id `KDF_INTERACTIVE` (uploads only opaque salt, KDF params and wrapped key), unlocks in memory, decrypts/encrypts `vault-record` envelopes via `VaultCryptoService`, and zeroes the key on lock/logout. Uses existing `vault-root-wrap` purpose because `@workdesk/crypto` has no `vault-key-wrap` value and was out of scope to change.
- **Offline cache/sync:** `LocalStoreService` wraps IndexedDB (`items`, `outbox`, `meta` per user); `SyncEngineService` queues ciphertext mutations offline, pushes up to 100 per batch, applies results, preserves conflicts in a reactive signal with keep-server/overwrite-local actions, and pulls cursor deltas until `hasMore` is false.
- **Vault UI:** `/vault` adds Local Sandbox / Synced Vault mode tabs; signed-out local sandbox remains unchanged; synced mode gates on vault unlock, decrypts items only in memory, and manages encrypted notes/secrets; copy-button timer cleared on destroy.
- **Routing/proxy:** all routes use lazy `loadComponent` (libsodium stays in the lazy vault chunk); `apps/web/proxy.conf.json` proxies `/api` to `http://127.0.0.1:3001` in dev serve. Generated `schema.d.ts` is ignored by ESLint.

## Verification baseline

- `pnpm format:check`, `pnpm lint`, `pnpm typecheck` (7/7), `pnpm build` (5/5), `pnpm exec turbo run test --force` (10/10, 0 cached) — PASS.
- `dotnet test apps/api/WorkDesk.sln` — PASS (65 unit + 9 integration).

## Known limitations / follow-ups

- Sync/cache tests use an in-memory fake store; no browser IndexedDB or Playwright E2E test yet.
- Local API startup with Development `appsettings.Development.json` requires `Jwt__RequireHttpsCookie=false` (boolean casing issue in Phase 4A config parsing) unless that is fixed separately; proxy target is port 3001.
- No conflict UI for pull-side dirty items; push conflicts are preserved and resolved explicitly.
- `dotnet` is installed at `C:\Program Files\dotnet` but not on this machine's default `PATH`.
- Hosted CI still needs updates for .NET/OpenAPI/Angular tooling.

## Roadmap state

- [x] Phase 1 — .NET 10 N-Tier backend foundation
- [x] Phase 2 — Client-Side Encryption Core (`packages/crypto`)
- [x] Phase 3 — Angular 22 Web App Shell & UI System (`apps/web`)
- [x] Phase 4A — Backend Auth, Device Enrollment & Ciphertext Vault/Sync APIs
- [x] Phase 4B — Shared API Client, Web Auth, Vault Bootstrap & Offline Sync
- [ ] Phase 5 — Knowledge Hub, Links, Tasks, Dev Toolbox & Chrome MV3 Extension
- [ ] Phase 6 — Single-VPS Production Hardening & Deployment
