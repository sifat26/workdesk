# WorkDesk — Current Status

**Last updated:** 2026-12-17

## Summary

- **Stack (ADR-037):** ASP.NET Core **.NET 10 LTS** N-Tier API in `apps/api/`, Angular 22 web app in `apps/web/`, single Azure Student Pack VPS deployment planned for Phase 6.
- **Phase 1:** .NET backend foundation complete.
- **Phase 2:** `packages/crypto` (`@workdesk/crypto`) libsodium Argon2id13 + XChaCha20-Poly1305-IETF core complete (27 tests).
- **Phase 3:** Angular 22 standalone/signals/zoneless shell in `apps/web/` complete (13 tests).
- **Phase 4A:** .NET authentication, device enrollment, ciphertext-only vault bootstrap and sync APIs complete (65 unit + 9 integration tests).
- **Phase 4B:** not started.

## Phase 4A — Backend auth, devices, vault bootstrap, sync

- **Schema:** new migration `Phase4AAuthVaultSync` extends `identity.users` (`email` unique, `password_hash`, opaque `vault_kdf_salt`, `vault_kdf_params_json`, `encrypted_vault_key_json`), extends `identity.devices` (`name`, `last_seen_at`, `revoked_at`), adds `identity.refresh_tokens` and `vault.items`, preserving existing constraints and restrictive foreign keys.
- **Auth:** `POST /api/v1/auth/register`, `/login`, `/refresh`, `/logout`, `GET /api/v1/auth/me`. ASP.NET Core `PasswordHasher<User>` for server passwords (separate from client vault passphrase); JWT bearer access tokens (15 min default) + rotating refresh token cookie `workdesk_refresh_token` (`HttpOnly`, `SameSite=Lax`, 14 days default). Refresh reuse detection revokes all active device tokens.
- **Devices:** `GET /api/v1/devices`, `POST /api/v1/devices/enroll`, `DELETE /api/v1/devices/{id}` with ownership checks and cascading refresh-token revocation.
- **Vault bootstrap:** `GET`/`PUT /api/v1/vault/bootstrap` store only opaque KDF metadata and client-wrapped vault key JSON; server never derives keys or inspects plaintext.
- **Ciphertext sync:** `GET /api/v1/sync/changes?since=&limit=` (cursor pagination, limit clamped 1–200, tombstones included) and `POST /api/v1/sync/push` (batches up to 100, optimistic `expectedRevision` conflicts, monotonic per-user `SyncSeq`).
- **Security/config:** `JwtSettings` validates issuer/audience/key/durations; missing or short signing keys fail startup; production defaults to secure cookies; JWT challenge/forbidden and model-binding errors return `ApiResponse` envelopes.
- **EF/Npgsql logging:** raised from `LogLevel.None` to `LogLevel.Warning`; sensitive data logging remains disabled.

## Verification baseline

- `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm exec turbo run test --force` — PASS.
- `dotnet build apps/api/WorkDesk.sln` — PASS (0 warnings, 0 errors).
- `dotnet test apps/api/WorkDesk.sln` — PASS (65 unit + 9 integration).

## Known limitations / follow-ups

- Integration tests use EF Core InMemory provider; Npgsql migrations remain production path, but no live PostgreSQL run yet.
- SyncSeq generation is per-user max+1; concurrent push races need DB-level serialization in Phase 4B/hardening.
- No frontend auth/API client wiring yet; hosted CI still needs .NET + Angular updates.
- `dotnet` is installed at `C:\Program Files\dotnet` but not on this machine's default `PATH`.

## Roadmap state

- [x] Phase 1 — .NET 10 N-Tier backend foundation
- [x] Phase 2 — Client-Side Encryption Core (`packages/crypto`)
- [x] Phase 3 — Angular 22 Web App Shell & UI System (`apps/web`)
- [x] Phase 4A — Backend Auth, Device Enrollment & Ciphertext Vault/Sync APIs
- [ ] Phase 4B — Web Auth Integration & Sync Client
- [ ] Phase 5 — Knowledge Hub, Links, Tasks, Dev Toolbox & Chrome MV3 Extension
- [ ] Phase 6 — Single-VPS Production Hardening & Deployment
