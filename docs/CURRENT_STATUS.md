# WorkDesk — Current Status

**Last updated:** 2026-12-17

## Summary

- **Stack (ADR-037):** ASP.NET Core **.NET 10 LTS** N-Tier API in `apps/api/`, Angular 22 web app in `apps/web/`, Chrome MV3 extension in `apps/extension/`, shared packages in `packages/`, single-VPS deployment in `infrastructure/vps/`.
- **Phase 1:** .NET backend foundation complete.
- **Phase 2:** `@workdesk/crypto` libsodium Argon2id13 + XChaCha20-Poly1305-IETF core complete (27 tests).
- **Phase 3:** Angular 22 shell complete.
- **Phase 4A:** .NET auth, devices, vault bootstrap and ciphertext sync APIs complete.
- **Phase 4B:** Shared OpenAPI client, Angular auth/devices/vault session, IndexedDB encrypted cache and offline sync engine complete.
- **Phase 5A:** Encrypted productivity modules (Knowledge Hub, Links, Tasks, Dev Toolbox) complete.
- **Phase 5B:** Phase 5A review fixes and Chrome MV3 quick-capture extension complete.
- **Phase 6:** MVP hardening and single-VPS deployment bundle complete.

## Phase 6 — MVP hardening & single-VPS deployment

- **JWT boolean fix:** `JwtSettings` now parses `true`/`false`/`True`/`False` for `Jwt:RequireHttpsCookie`; invalid values still fail fast. Unit tests cover all casings and invalid values.
- **Container networking opt-in:** `ApiSettings` keeps loopback-only defaults in Development/Testing; Production accepts non-loopback `WorkDesk:Host` (e.g. `0.0.0.0`) and non-loopback PostgreSQL hostnames (e.g. `postgres`) only with `WorkDesk:AllowContainerNetworking=true`. Unit tests verify opt-in and rejection paths.
- **Sync concurrency:** `SyncService.PushAsync` serializes per-user `SyncSeq` assignment inside a transaction with `pg_advisory_xact_lock` on Npgsql; non-Npgsql providers (EF InMemory tests) use an in-process per-user semaphore. Added concurrent-push unit test.
- **Dockerfiles:** `apps/api/Dockerfile` (multi-stage .NET 10 SDK -> aspnet, non-root `app`, port 8080, container networking env, `/api/v1/health/live` healthcheck); `apps/web/Dockerfile` (Node 24 + pnpm frozen install, builds crypto/api-client/web, exports Angular `dist/browser` static files via `webdist` volume). Dockerfile-specific `.dockerignore` files added.
- **VPS bundle (`infrastructure/vps/`):** `docker-compose.prod.yml` (Caddy 2, API internal-only, PostgreSQL 18 with `pgdata`, daily `pg_dump` backup service, optional `migrate` profile), `Caddyfile` (domain from env, `/api/*` reverse proxy, SPA fallback, immutable hashed asset caching, strict security headers + WASM-enabled CSP), `backup.sh`, `restore.sh`, `.env.prod.example` (placeholders + openssl generation commands), and `README.md` deployment guide.
- **Validation:** `docker compose config` and `caddy validate` pass; `sh -n` passes for backup/restore scripts.

## Verification baseline

- `dotnet build apps/api/WorkDesk.sln` — PASS (0 warnings, 0 errors).
- `dotnet test apps/api/WorkDesk.sln` — PASS (81 unit + 9 integration).
- `pnpm format:check`, `pnpm lint`, `pnpm typecheck` (8/8), `pnpm build` (6/6), `pnpm exec turbo run test --force` (12/12, 0 cached) — PASS.

## Known limitations / follow-ups

- No live VPS deployment or full Docker image build/live container test performed in this environment; compose/Caddy/scripts validated statically.
- Sync/cache tests use in-memory fakes; no browser IndexedDB/Playwright E2E or live Chrome extension run.
- Extension host permissions are loopback-only by default; add the production domain and rebuild for live use (documented in VPS README).
- `dotnet` is installed at `C:\Program Files\dotnet` but not on this machine's default `PATH`.

## Roadmap state

- [x] Phase 1 — .NET 10 N-Tier backend foundation
- [x] Phase 2 — Client-Side Encryption Core (`packages/crypto`)
- [x] Phase 3 — Angular 22 Web App Shell & UI System (`apps/web`)
- [x] Phase 4A — Backend Auth, Device Enrollment & Ciphertext Vault/Sync APIs
- [x] Phase 4B — Shared API Client, Web Auth, Vault Bootstrap & Offline Sync
- [x] Phase 5A — Encrypted Productivity Modules (Knowledge, Links, Tasks, Toolbox)
- [x] Phase 5B — Chrome MV3 Extension
- [x] Phase 6 — Single-VPS Production Hardening & Deployment
