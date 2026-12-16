# WorkDesk — Master Implementation Plan (.NET 10 + Angular 22 + Single-VPS)

**Date:** 2026-12-17  
**Status:** Active Execution Plan (Supersedes NestJS/Next.js stack direction; pairs with ADR-036 & ADR-037)  
**Goal:** Build WorkDesk (*"Capture anything. Store securely. Find instantly. Use anywhere."*) using a modern enterprise **.NET 10 LTS + Angular 22** stack that runs 100% free on a single Azure Student Pack VPS.

## 1. Architecture & Technology Stack

| Layer | Directory | Technology | Rationale |
| :--- | :--- | :--- | :--- |
| **Backend API** | `apps/api/` | **ASP.NET Core (.NET 10 LTS)**, Controllers, Built-in DI, OpenAPI | Modern LTS backend (supported through Nov 2028), low RAM footprint (~60–100 MB) on a small VPS, aligned with enterprise .NET N-Tier architecture. |
| **Data Access** | `apps/api/WorkDesk.Data/` | **EF Core + Npgsql** (PostgreSQL 18) + optional **Dapper** for complex read queries | Mature migrations, strongly-typed LINQ, and clean repository/service separation. |
| **Backend Testing** | `apps/api/tests/` | **xUnit + FluentAssertions + NSubstitute + Bogus** | Industry-standard .NET testing stack matching enterprise conventions. |
| **Web Application** | `apps/web/` | **Angular 22** (Standalone, Signals, Zoneless) + **Tailwind CSS v4** + **Spartan UI** + `lucide-angular` | Local-first E2EE SPA; zero SSR overhead; full design control via Spartan Brain/Helm + Tailwind tokens. |
| **Client Crypto Core** | `packages/crypto/` | **TypeScript** + `libsodium-wrappers-sumo 0.8.4` (`Argon2id` + `XChaCha20-Poly1305`) | Already verified in M2.1a (31/31); shared directly between Angular 22 and Chrome MV3 Extension. |
| **API Contract** | `packages/api-client/` | **OpenAPI -> `openapi-typescript`** | Type-safe frontend/extension API types generated automatically from `.NET` `openapi.json`. |
| **Browser Extension** | `apps/extension/` | **Chrome Manifest V3** (TypeScript) | Lightweight event-driven capture, quick vault lookup, and restart-safe service worker. |
| **Hosting & Infra** | `infrastructure/vps/` | **Single Azure VPS + Docker Compose + Caddy + PostgreSQL 18** | Zero paid managed databases or PaaS; Caddy handles automatic free Let's Encrypt HTTPS and serves Angular static files. |

## 2. Backend N-Tier Solution Structure (`apps/api/`)

```text
apps/api/
├── WorkDesk.sln
├── src/
│   ├── WorkDesk.Core/        # Domain entities, interfaces, exceptions, ApiResponse<T> envelope, constants
│   ├── WorkDesk.Data/        # WorkDeskDbContext, EF Core entity configs, migrations, generic/typed repositories
│   ├── WorkDesk.Services/    # Business logic (Auth, Devices, Vault, Knowledge, Tasks, Sync, Background jobs)
│   └── WorkDesk.Api/         # ASP.NET Core Controllers, Auth/JWT middleware, RateLimiting, GlobalExceptionHandler, OpenAPI
└── tests/
    ├── WorkDesk.UnitTests/        # xUnit + NSubstitute + FluentAssertions + Bogus
    └── WorkDesk.IntegrationTests/ # WebApplicationFactory + disposable PostgreSQL 18 container
```

## 3. Single-VPS Free Deployment Topology

All components run on one Linux VPS via `infrastructure/vps/docker-compose.prod.yml`:

1. **Caddy (Reverse Proxy & Static Host)**: Terminates free HTTPS (Let's Encrypt), serves compiled Angular 22 static assets (`dist/apps/web/browser`), and proxies `/api/*` to the `.NET 10` container.
2. **WorkDesk.Api (.NET 10 Container)**: Runs Kestrel on internal Docker network only (never exposed directly to public internet). Uses built-in `IMemoryCache` and `BackgroundService` instead of Redis/RabbitMQ to keep RAM minimal.
3. **PostgreSQL 18 Container**: Internal Docker network only, persisted in a named Docker volume, with an automated daily `pg_dump` cron backup script (optionally encrypted before off-box copy).

## 4. Phased Execution Roadmap

### Phase 1 — .NET 10 N-Tier Backend Foundation (M1-DotNet)
- Replace NestJS scaffold in `apps/api/` with `WorkDesk.sln` (`Core`, `Data`, `Services`, `Api`, `UnitTests`, `IntegrationTests`).
- Implement `GET /api/v1/health/live` (`200 {"status":"ok"}`) and `GET /api/v1/health/ready` (`200 {"status":"ready"}` / `503 {"status":"not_ready"}`).
- Configure EF Core + Npgsql with `identity.users` and `identity.devices` tables matching existing schema constraints (`deleted_at >= created_at`, restrictive FK, `devices_user_id_idx`).
- Enable OpenAPI (`/api/v1/openapi.json`) and local Scalar/Swagger UI in Development only.
- **Exit Gate**: `dotnet build`, `dotnet test` (unit + disposable Postgres integration), and OpenAPI export pass cleanly.

### Phase 2 — Client-Side Encryption Core (`packages/crypto`)
- Create `packages/crypto` using `libsodium-wrappers-sumo 0.8.4` (Argon2id v1.3 + XChaCha20-Poly1305-IETF).
- Implement versioned authenticated envelopes, vault root key + data key wrapping, fresh 24-byte CSPRNG nonces, tamper detection, and memory clearing helpers.
- **Exit Gate**: Strict TypeScript build + full round-trip, tamper, malformed-input, and KDF unit tests pass.

### Phase 3 — Angular 22 Web App Shell & UI System (`apps/web`)
- Replace Next.js shell in `apps/web/` with **Angular 22** (Standalone + Signals + Zoneless) + **Tailwind CSS v4** + **Spartan UI** + `lucide-angular`.
- Wire `packages/crypto` and generated OpenAPI client (`packages/api-client`).
- Build the core workspace layout: dark/light theme tokens, persistent sidebar, `Ctrl+K` command palette, Overview dashboard, and Vault Unlock gate.
- **Exit Gate**: `ng build`, `ng test` (Vitest), and lint pass with zero warnings.

### Phase 4 — Auth, Device Enrollment & Encrypted Vault + Sync
- Backend: Account registration/login (JWT + rotating HttpOnly Refresh Tokens), device enrollment/revocation, and opaque ciphertext Vault/Sync endpoints (`/api/v1/vault/*`, `/api/v1/sync/*`).
- Frontend: Local IndexedDB encrypted cache, offline pending sync queue, conflict preservation, and encrypted backup/restore.
- **Exit Gate**: End-to-end encrypted write/read/sync verified; server database stores ciphertext only.

### Phase 5 — Knowledge Hub, Links, Tasks, Dev Toolbox & Chrome MV3 Extension
- Add Knowledge Hub (`marked` + `dompurify`), Link & Research Manager, Tasks & Reminders, and offline Developer Toolbox utilities.
- Build `apps/extension/` (Chrome MV3) sharing `packages/crypto` and `packages/api-client` with restart-safe service worker storage.
- **Exit Gate**: Core workflows tested locally; optional Playwright smoke tests for critical browser flows.

### Phase 6 — Single-VPS Production Hardening & Deployment
- Add `infrastructure/vps/docker-compose.prod.yml`, `Caddyfile`, multi-stage `Dockerfile` for `.NET 10` + Angular 22 build, and automated daily `pg_dump` backup script.
- Verify HTTPS, security headers (CSP, HSTS), rate limiting, and backup/restore drill on the Azure Student Pack VPS.

## 5. Engineering & AI-Agent Guardrails

- **No Loop Artifacts**: Never create custom PowerShell/C# process-tree harnesses, byte-budget receipts, or SHA-256 preservation inventories (per ADR-036).
- **One Phase at a Time**: Complete and verify each phase before starting the next; keep `docs/CURRENT_STATUS.md` under 100 lines.
- **Security Invariants**: Never log secrets or plaintext vault content; never send vault secrets to AI providers; never invent custom cryptography.
- **Standard Verification**: Use `dotnet build` / `dotnet test`, `pnpm lint` / `pnpm build` / `pnpm test`, and Playwright (only when real browser checks are needed).
