# WorkDesk — Current Status

**Last updated:** 2026-12-17

## Summary

- **Stack pivot (ADR-037):** ASP.NET Core **.NET 10 LTS** N-Tier API in `apps/api/`, Angular 22 web app planned for Phase 3, single Azure Student Pack VPS deployment planned for Phase 6. Master plan: [PLAN_DOTNET_ANGULAR_VPS.md](PLAN_DOTNET_ANGULAR_VPS.md).
- **Phase 1 (.NET backend foundation):** complete. `apps/api/WorkDesk.sln` contains `WorkDesk.Core`, `WorkDesk.Data`, `WorkDesk.Services`, `WorkDesk.Api`, `WorkDesk.UnitTests` and `WorkDesk.IntegrationTests`. The NestJS/Node implementation was removed.
- **Phase 2 (client crypto):** not started. `packages/crypto` will use `libsodium-wrappers-sumo 0.8.4` (M2.1a 31/31 baseline). M2.1b custom harness abandoned via ADR-036.
- **Phase 3 (Angular 22):** not started; the bounded Next.js shell in `apps/web/` remains as-is for now.
- **Phases 4–6:** auth/vault/sync, knowledge/extension, and VPS hardening/deployment are pending.

## Implemented in Phase 1

- Health contracts: `GET /api/v1/health/live` → `200 {"status":"ok"}`; `GET /api/v1/health/ready` → `200 {"status":"ready"}` or `503 {"status":"not_ready"}` via bounded database connectivity check.
- Strict startup configuration (`ApiSettings`): loopback host validation, port 1–65535, development-only docs flag, required loopback `ConnectionStrings:WorkDesk`; failures report key names only before listening.
- EF Core + `Npgsql.EntityFrameworkCore.PostgreSQL 10.0.4`: `identity.users` and `identity.devices` configurations preserving `deleted_at >= created_at`, `devices_user_id_fkey` with `ON DELETE RESTRICT ON UPDATE RESTRICT`, and `devices_user_id_idx`; initial migration generated.
- Development-only OpenAPI (`/api/v1/openapi.json`) and Swagger UI (`/api/v1/docs`) when `WorkDesk__DocsEnabled=true` in Development.
- Global exception handler returns sanitized `ApiResponse<T>` envelopes; domain exceptions map to 400, unexpected errors to 500.
- Tests: 36 unit tests and 5 integration tests (`WebApplicationFactory`) pass.

## Verification baseline

- `dotnet build apps/api/WorkDesk.sln` — PASS (0 warnings, 0 errors).
- `dotnet test apps/api/WorkDesk.sln` — PASS (36 unit + 5 integration).
- `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm exec turbo run test --force` — PASS.

## Known limitations / follow-ups

- `dotnet` CLI is installed at `C:\Program Files\dotnet` but is not on this machine's default `PATH`; prepend it when running pnpm scripts locally.
- Hosted CI (`.github/workflows/ci.yml`) has not been updated for the .NET toolchain and still targets the old database harness; treat as a follow-up.
- Live PostgreSQL integration tests and a real disposable PostgreSQL container run are not automated yet.
- `apps/web/` still contains the Next.js shell until Phase 3 replaces it with Angular 22.

## Roadmap state

- [x] Phase 1 — .NET 10 N-Tier backend foundation
- [ ] Phase 2 — Client-Side Encryption Core (`packages/crypto`)
- [ ] Phase 3 — Angular 22 Web App Shell & UI System (`apps/web`)
- [ ] Phase 4 — Auth, Device Enrollment & Encrypted Vault + Sync
- [ ] Phase 5 — Knowledge Hub, Links, Tasks, Dev Toolbox & Chrome MV3 Extension
- [ ] Phase 6 — Single-VPS Production Hardening & Deployment
