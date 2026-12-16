# 2026-12-17 — Phase 1: .NET 10 N-Tier backend foundation

**Outcome:** COMPLETE for Phase 1; monorepo checks green. ADR-037 recorded.

## Changes

- Added `apps/api/WorkDesk.sln` with `WorkDesk.Core`, `WorkDesk.Data`, `WorkDesk.Services`, `WorkDesk.Api`, `WorkDesk.UnitTests`, `WorkDesk.IntegrationTests`.
- Implemented health endpoints, strict `ApiSettings`, `GlobalExceptionHandler`, Development-only OpenAPI (`/api/v1/openapi.json`) and Swagger UI (`/api/v1/docs`).
- Implemented EF Core configurations and initial migration for `identity.users` / `identity.devices`: check constraints, `devices_user_id_fkey` with `ON DELETE RESTRICT ON UPDATE RESTRICT`, `devices_user_id_idx`.
- Removed legacy NestJS implementation, tests, migrations, scripts and build outputs from `apps/api/`.
- Updated `apps/api/package.json` (dotnet scripts), `apps/api/README.md`, root `test:db:local`, `pnpm-lock.yaml`, `docs/DECISIONS.md` (ADR-037), `docs/CURRENT_STATUS.md`, `reports/latest-session.md`.

## Verification

- `dotnet --version`: 10.0.405
- `dotnet build apps/api/WorkDesk.sln`: PASS (0 warnings, 0 errors)
- `dotnet test apps/api/WorkDesk.sln`: PASS (36 unit, 5 integration)
- `pnpm format:check`: PASS
- `pnpm lint`: PASS
- `pnpm typecheck`: PASS
- `pnpm build`: PASS
- `pnpm exec turbo run test --force`: PASS (6/6 tasks, 0 cached)

## Limitations / follow-ups

- `dotnet` not on default shell PATH on this host.
- Hosted CI not updated for .NET toolchain or old database harness.
- Live PostgreSQL integration test not automated; migration SQL and 503 readiness path verified without a database connection.
- Phase 2 (`packages/crypto`) not started. `apps/web/` untouched.
- `dotnet-ef 10.0.15` was installed to a temporary tool path for migration generation; no repo tool manifest was added.
