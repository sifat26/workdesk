# 2026-12-17 — Phase 4A: .NET auth, devices, ciphertext vault & sync

**Outcome:** COMPLETE for Phase 4A; verification green.

## Changes

- Extended Core entities/contracts, Data EF configurations, and added migration `Phase4AAuthVaultSync` for `identity.users`, `identity.devices`, `identity.refresh_tokens`, and `vault.items`.
- Implemented `AuthService`, `DeviceService`, `VaultBootstrapService`, `SyncService`, `JwtSettings`, controllers, JWT auth and protected endpoint envelopes.
- Added unit tests for auth, devices, sync, JWT settings and exception mapping; added WebApplicationFactory integration tests using EF Core InMemory.

## Verification

- `dotnet build apps/api/WorkDesk.sln`: PASS (0 warnings, 0 errors)
- `dotnet test apps/api/WorkDesk.sln`: PASS (65 unit, 9 integration)
- `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm exec turbo run test --force`: PASS

## Limitations / follow-ups

- No live PostgreSQL integration run; SyncSeq concurrency hardening pending.
- `apps/web/` and `packages/crypto/` untouched.
