# WorkDesk API — .NET 10 N-Tier Backend

ASP.NET Core **.NET 10 LTS** (`net10.0`) solution at [WorkDesk.sln](WorkDesk.sln). Replaces the earlier NestJS scaffold under ADR-037.

## Solution layout

| Project | Path | Responsibility |
| --- | --- | --- |
| `WorkDesk.Core` | `src/WorkDesk.Core/` | Domain entities (`User`, `Device`), `ApiResponse<T>` envelope, domain exceptions, repository/readiness interfaces. |
| `WorkDesk.Data` | `src/WorkDesk.Data/` | `WorkDeskDbContext`, EF Core + Npgsql configurations, initial migration, repositories, readiness implementation. |
| `WorkDesk.Services` | `src/WorkDesk.Services/` | Business services (currently the bounded health check) and service registration. |
| `WorkDesk.Api` | `src/WorkDesk.Api/` | Controllers, `GlobalExceptionHandler`, strict configuration validation, development-only OpenAPI. |
| `WorkDesk.UnitTests` | `tests/WorkDesk.UnitTests/` | xUnit + FluentAssertions + NSubstitute + Bogus unit tests. |
| `WorkDesk.IntegrationTests` | `tests/WorkDesk.IntegrationTests/` | WebApplicationFactory + xUnit + FluentAssertions endpoint/OpenAPI tests. |

## Health contracts

| Route | Response |
| --- | --- |
| `GET /api/v1/health/live` | HTTP 200 `{"status":"ok"}`; never queries the database. |
| `GET /api/v1/health/ready` | HTTP 200 `{"status":"ready"}` after a bounded database connectivity check, otherwise HTTP 503 `{"status":"not_ready"}`. |

## Configuration

Configuration is read from standard ASP.NET Core sources (`appsettings.json`, environment variables). Defaults: loopback host `127.0.0.1`, port `3001`, docs disabled. A loopback `ConnectionStrings:WorkDesk` value is required before startup; invalid settings fail before listening and report only the key name. See [.env.example](.env.example) for the placeholder environment variable form. Never commit real credentials.

Development-only OpenAPI is opt-in with `WorkDesk__DocsEnabled=true` in the Development environment:

- UI: `/api/v1/docs`
- JSON: `/api/v1/openapi.json`

## Database schema (initial EF Core migration)

Applies `identity.users` and `identity.devices` with exact constraints: `deleted_at IS NULL OR deleted_at >= created_at`, `devices_user_id_fkey` with `ON DELETE RESTRICT ON UPDATE RESTRICT`, and index `devices_user_id_idx`.

```powershell
dotnet build apps/api/WorkDesk.sln
dotnet test apps/api/WorkDesk.sln
dotnet run --project apps/api/src/WorkDesk.Api
```

Database-backed PostgreSQL integration is not yet automated; tests use an unreachable loopback target for the 503 readiness path and verify generated migration SQL without connecting.
