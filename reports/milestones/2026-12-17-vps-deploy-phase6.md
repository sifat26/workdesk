# 2026-12-17 — Phase 6: MVP hardening & single-VPS deployment

**Outcome:** COMPLETE for Phase 6; all checks green.

## Changes

- Fixed `JwtSettings` boolean casing parsing for `Jwt:RequireHttpsCookie` with tests.
- Added Production-only `WorkDesk:AllowContainerNetworking` opt-in to `ApiSettings` for `0.0.0.0` and PostgreSQL hostnames, with tests.
- Hardened `SyncService.PushAsync` with Npgsql `pg_advisory_xact_lock` transaction and per-user semaphore fallback for EF InMemory; added concurrent push test.
- Added `apps/api/Dockerfile` and `apps/web/Dockerfile` plus Dockerfile-specific `.dockerignore` files.
- Added `infrastructure/vps/` deployment bundle: prod compose, Caddyfile, backup/restore scripts, `.env.prod.example`, README.
- Updated `docs/CURRENT_STATUS.md`, `reports/latest-session.md`, and this report.

## Verification

- `dotnet build apps/api/WorkDesk.sln`: PASS (0 warnings, 0 errors)
- `dotnet test apps/api/WorkDesk.sln`: PASS (81 unit, 9 integration)
- `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm exec turbo run test --force`: PASS
- `docker compose config`: PASS; `caddy validate`: PASS; `sh -n` backup/restore: PASS

## Limitations / follow-ups

- No live VPS deployment or full Docker image build/live run; static validation only.
- `packages/crypto/`, `packages/api-client/`, `apps/extension/` untouched.
