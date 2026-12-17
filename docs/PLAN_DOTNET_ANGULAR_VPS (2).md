TASK: Phase 1 — Record ADR-037 and scaffold the ASP.NET Core (.NET 10 LTS) N-Tier backend in `apps/api/`.

READ FIRST:
- `docs/PLAN_DOTNET_ANGULAR_VPS.md`
- `docs/CURRENT_STATUS.md`
- `docs/DECISIONS.md` (tail only)

EXPLICIT USER AUTHORIZATION:
You are authorized to:
1. Append `## ADR-037 - Pivot to ASP.NET Core (.NET 10 LTS) N-Tier API, Angular 22 Web App, and Single-VPS Self-Hosting` to `docs/DECISIONS.md` summarizing the stack in `docs/PLAN_DOTNET_ANGULAR_VPS.md`.
2. Replace the NestJS implementation in `apps/api/` with a clean `.NET 10` (`net10.0`) N-Tier solution (`apps/api/WorkDesk.sln`) containing:
   - `apps/api/src/WorkDesk.Core/` (Domain entities `User` and `Device`, `ApiResponse<T>` envelope, domain exceptions, interfaces)
   - `apps/api/src/WorkDesk.Data/` (`WorkDeskDbContext`, EF Core + `Npgsql.EntityFrameworkCore.PostgreSQL`, entity configurations for `identity.users` and `identity.devices` preserving `deleted_at >= created_at`, `ON DELETE RESTRICT / ON UPDATE RESTRICT`, and `devices_user_id_idx`, plus initial EF Core migration)
   - `apps/api/src/WorkDesk.Services/` (Health check service and service registration extension)
   - `apps/api/src/WorkDesk.Api/` (ASP.NET Core Controllers, `GET /api/v1/health/live` returning `200 {"status":"ok"}`, `GET /api/v1/health/ready` returning `200 {"status":"ready"}` or `503 {"status":"not_ready"}`, GlobalExceptionHandler, Development-only OpenAPI at `/api/v1/openapi.json`, strict configuration validation)
   - `apps/api/tests/WorkDesk.UnitTests/` (`xUnit`, `FluentAssertions`, `NSubstitute`, `Bogus`)
   - `apps/api/tests/WorkDesk.IntegrationTests/` (`WebApplicationFactory` + `xUnit` + `FluentAssertions`)
3. Update `pnpm-workspace.yaml` / root `package.json` scripts so `pnpm` workspace checks remain green alongside `dotnet build` / `dotnet test`.
4. Update `docs/CURRENT_STATUS.md` (<100 lines) and `reports/latest-session.md` (<60 lines).

STRICT RULES:
- Do NOT touch `apps/web/` yet (Angular 22 pivot is Phase 3).
- Do NOT create custom PowerShell/C# process harnesses, byte-budget receipts, or SHA-256 inventories.
- Run and report exact results of:
  - `dotnet --version`
  - `dotnet build apps/api/WorkDesk.sln`
  - `dotnet test apps/api/WorkDesk.sln`
  - `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm exec turbo run test --force`
- Stop after reporting results and wait for user review/commit/push.