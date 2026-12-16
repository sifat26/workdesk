# Latest Session — Phase 1: .NET 10 N-Tier backend scaffold

**Date:** 2026-12-17. **Outcome:** COMPLETE for Phase 1; monorepo checks green.

## What changed

- Appended **ADR-037** to `docs/DECISIONS.md`: pivot to ASP.NET Core .NET 10 LTS N-Tier API, Angular 22 web app (Phase 3), and single-VPS self-hosting per `docs/PLAN_DOTNET_ANGULAR_VPS.md`.
- Replaced the NestJS implementation under `apps/api/` with `WorkDesk.sln` and six projects:
  - `src/WorkDesk.Core` — `User`, `Device`, `ApiResponse<T>`, domain exceptions, interfaces.
  - `src/WorkDesk.Data` — `WorkDeskDbContext`, EF Core + Npgsql configs, initial migration, repositories, readiness.
  - `src/WorkDesk.Services` — `HealthService` and service registration.
  - `src/WorkDesk.Api` — controllers, `GlobalExceptionHandler`, strict `ApiSettings`, Development-only OpenAPI/Swagger UI.
  - `tests/WorkDesk.UnitTests` — xUnit, FluentAssertions, NSubstitute, Bogus (36 tests).
  - `tests/WorkDesk.IntegrationTests` — WebApplicationFactory, xUnit, FluentAssertions (5 tests).
- Deleted legacy NestJS source, tests, migrations, scripts and build artifacts from `apps/api/`; updated `apps/api` pnpm scripts, README, root `test:db:local` script and `pnpm-lock.yaml`.
- Rewrote `docs/CURRENT_STATUS.md`; added this report. `apps/web/` untouched.

## Exact command results

| Command | Result |
| --- | --- |
| `dotnet --version` | `10.0.405` (invoked via `C:\Program Files\dotnet`, not on default PATH) |
| `dotnet build apps/api/WorkDesk.sln` | **PASS** — build succeeded, 0 warnings, 0 errors |
| `dotnet test apps/api/WorkDesk.sln` | **PASS** — UnitTests 36/36, IntegrationTests 5/5, exit 0 |
| `pnpm format:check` | **PASS** — exit 0 |
| `pnpm lint` | **PASS** — exit 0 |
| `pnpm typecheck` | **PASS** — 3/3 turbo tasks, exit 0 |
| `pnpm build` | **PASS** — 3/3 turbo tasks, exit 0 |
| `pnpm exec turbo run test --force` | **PASS** — 6/6 tasks, 0 cached, exit 0 |

## Notes / limitations

- `dotnet` is not on the default shell PATH on this machine; commands were run with `C:\Program Files\dotnet` prepended to PATH.
- Initial migration was generated with `dotnet-ef 10.0.15` and edited to include `ON UPDATE RESTRICT` (EF model API does not express update actions).
- No live PostgreSQL container integration test was run; readiness 503 path uses an unreachable loopback target and migration SQL is asserted without connecting.
- `.github/workflows/ci.yml` still targets the old Node/database harness; CI update is a follow-up and was not modified.
- `apps/web/` untouched; Angular 22 pivot is Phase 3. Phase 2 (`packages/crypto`) not started.
