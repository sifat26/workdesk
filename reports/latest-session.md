# Latest Session — Phase 6: MVP hardening & single-VPS deployment

**Date:** 2026-12-17. **Outcome:** COMPLETE for Phase 6; all checks green.

## What changed

- **`JwtSettings`:** `RequireHttpsCookie` now parses `true`/`false`/`True`/`False` cleanly (no env override needed); invalid values still throw. Added casing/invalid tests.
- **`ApiSettings`:** loopback-only remains default in Development/Testing; Production allows non-loopback host (`0.0.0.0`) and PostgreSQL hostname (`postgres`) only with `WorkDesk:AllowContainerNetworking=true`. Added tests.
- **`SyncService`:** per-user `SyncSeq` serialized in a transaction with `pg_advisory_xact_lock` on Npgsql; EF InMemory uses a static per-user `SemaphoreSlim` fallback. Added concurrent push test.
- **Docker:** `apps/api/Dockerfile` (multi-stage .NET 10 SDK -> aspnet, non-root `app`, port 8080, healthcheck on `/api/v1/health/live`), `apps/web/Dockerfile` (Node 24 + pnpm frozen install, builds crypto/api-client/web, exports static files), Dockerfile-specific `.dockerignore` files.
- **`infrastructure/vps/`:** compose prod stack (Caddy 2, internal API, PostgreSQL 18, daily backup loop, optional migrate profile), Caddyfile with security headers/CSP and cache rules, POSIX backup/restore scripts, `.env.prod.example`, and Ubuntu deployment README.
- `packages/crypto/`, `packages/api-client/`, `apps/extension/` unchanged.

## Exact command results

| Command | Result |
| --- | --- |
| `dotnet build apps/api/WorkDesk.sln` | **PASS** — 0 warnings, 0 errors |
| `dotnet test apps/api/WorkDesk.sln` | **PASS** — 81 unit + 9 integration |
| `pnpm format:check` | **PASS** — exit 0 |
| `pnpm lint` | **PASS** — exit 0 |
| `pnpm typecheck` | **PASS** — 8/8 tasks |
| `pnpm build` | **PASS** — 6/6 tasks; web initial 484.61 kB, extension bundled |
| `pnpm exec turbo run test --force` | **PASS** — 12/12 tasks, 0 cached |
| `docker compose -f infrastructure/vps/docker-compose.prod.yml --env-file infrastructure/vps/.env.prod.example config -q` | **PASS** — exit 0 |
| `caddy validate` via `caddy:2-alpine` | **PASS** — "Valid configuration", exit 0 |
| `sh -n backup.sh` / `sh -n restore.sh` in Alpine | **PASS** — exit 0 each |

## Notes / limitations

- No live VPS deploy or full container image build/live test performed; compose/Caddy/scripts validated statically.
- `docker compose config` showed the optional migrate service under profile; run via `--profile migrate run --rm migrate` as documented.
- Extension manifest host permissions remain loopback-only; production domain must be added and extension rebuilt (documented).
- `dotnet` requires `C:\Program Files\dotnet` prepended to PATH on this machine.
- Stopped for final review, commit, and push.
