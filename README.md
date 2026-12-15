# WorkDesk — Project Kit

**Positioning:** Personal Digital Workspace for Developers and Power Users  
**Tagline:** Capture anything. Store securely. Find instantly. Use anywhere.

This kit is the shared source of truth for ChatGPT, GitHub Copilot, Codex, and human contributors.

## Start here

1. Open this folder as the project root in VS Code.
2. Ask Copilot to read `AGENTS.md`, then all relevant files in `docs/`.
3. Before implementation, ask it to inspect the repository and report the current state.
4. Implement only the next approved milestone.
5. After every implementation session, require updates to:
   - `docs/CURRENT_STATUS.md`
   - `docs/DECISIONS.md` (only when a decision changes or is added)
   - `reports/latest-session.md`
   - a milestone report under `reports/milestones/`
6. Review the diff, tests, and report before approving the next milestone.

## Important

- M0 and M1.1-M1.4a are complete locally. Approved M1.4b adds portable harness code and database CI configuration; Windows regressions pass. Actual Linux/hosted execution is NOT RUN, so M1.4b acceptance and overall M1 remain incomplete. Accepted pg/node-pg-migrate tooling, P4 metadata and development-only opt-in OpenAPI are preserved. Drizzle/Kit require separate future approval. Product endpoints remain unimplemented.
- All schedules and estimates are provisional.
- Do not store API keys, passwords, recovery keys, or real user secrets in this repository.
- Do not claim security certification or production-grade security without independent review.
- The first release is Chrome-only for the browser extension. Desktop and mobile are future phases.

## Local development foundation and M1.4b execution boundary

- Node.js **24.16.0** is pinned in `.node-version`; pnpm **11.7.0** is pinned in `package.json`.
- Install the pinned tools through your existing version manager. No global tool installation is performed by this repository.
- Run `pnpm install --frozen-lockfile --ignore-scripts` from the repository root. Keep strict peer/engine checks and lifecycle scripts disabled.
- The private ESM workspace contains the root, `@workdesk/config`, `@workdesk/shared-schemas`, `@workdesk/api`, and `@workdesk/web` projects.
- `pnpm build` compiles the shared health contract to JavaScript/declarations, emits the API entry at `apps/api/dist/main.js` using TypeScript, and builds the Next.js web shell. Set `$env:NEXT_TELEMETRY_DISABLED='1'` in PowerShell before web/Turbo commands.
- The bounded web shell offers `/` (Overview) and `/sample` (Sample workspace), using only synthetic PUBLIC content. It has no authentication, vault, editing, persistence, sync, or API integration. See the [web shell guide](apps/web/README.md) for package commands and the validation boundary.
- The API provides loopback-local `GET /api/v1/health/live` (200, exactly `{"status":"ok"}`) and `GET /api/v1/health/ready` (200 `{"status":"ready"}` or 503 `{"status":"not_ready"}`). One Nest-owned pg pool performs bounded readiness; liveness is database-independent. A separate up-only migration command applies the reviewed [P4 metadata SQL](apps/api/migrations/1796544000000_identity_metadata.sql) only in owned disposable tests. No Drizzle/Kit, product endpoints, authentication or encryption is implemented.
- With **development plus explicit `DOCS_ENABLED=true` only**, local Swagger UI is at `/api/v1/docs` and OpenAPI 3.0 JSON at `/api/v1/openapi.json`, documenting only the implemented health routes. The default is disabled; non-development opt-in fails before listening. Assets are local; YAML/default aliases are absent. Imports, generation and docs requests make no database contact. See [the exact exposure contract](docs/API_SPECIFICATION.md).

Run the sample configuration explicitly from the repository root, after installation/build:

```powershell
node --env-file=.env.example apps\api\dist\main.js
```

This explicitly selects [the placeholder example](.env.example), not a secret file, and **does not provision a database**. Existing process environment takes precedence. `NODE_ENV` and a validated loopback `DATABASE_URL` are required; invalid configuration exits nonzero with key names only. With a valid unavailable target, liveness still works and readiness is 503. Stop with Ctrl+C. See [the API setup/environment guide](apps/api/README.md) for safe local configuration and shutdown.

From the repository root:

| Command | Coverage |
| --- | --- |
| `pnpm format:check` / `pnpm format` | Check/apply formatting to configured code, CSS, JSON, and YAML extensions; Markdown is not in this formatter glob. |
| `pnpm lint` | Root/configuration and application TypeScript linting. |
| `pnpm typecheck:tooling` | Preserved root/configuration `.mjs` check only. |
| `pnpm typecheck` | Tooling plus workspace checks, including shared contract and API source/tests/TypeScript harness; dependency declarations build first. |
| `pnpm build` | Shared JavaScript/declarations, runnable API JavaScript, and production web shell. |
| `pnpm test` | Turbo configuration/API/web tests, subject to normal task caching. API/configuration suites include listeners, temporary files, and cleanup; use only permitted subsets when those operations are excluded. |
| `pnpm exec turbo run test --force` | Execute configuration/API tests, including OpenAPI, migration preflight, HTTP/emitted-entry and platform/owned-process checks; bypass test/build caches. No live database required. Windows: 4 configuration pass; 44 API registered, 41 pass, 3 Linux-only skips. |
| `pnpm test:db:local` | Build/compile, enforce the approved host-specific local endpoint and pinned image, then execute 28 real PostgreSQL tests (12 pg + 8 synthetic migration + 8 product schema) and 4 cleanup modes across 5 projects. Database acceptance is uncached and missing prerequisites fail. Windows passes; Linux execution is pending. |
| `pnpm --filter @workdesk/api db:migrate` | Up-only emitted command after build; exercise only through harness-owned tests with independently validated migration URL/ownership. No general development database target is authorized. |

Tests use the compiled Node runner, finite limits, synthetic configuration, ephemeral loopback ports and owned cleanup. Synthetic migration regressions and product acceptance use separate fresh databases, preserving their independent initial-empty/history assertions. The harness uses only new labeled storage/network, generated credentials and inspected `127.0.0.1` publication. It removes exact owned resources after success, failed tests, failed migrations and partial startup, leaving no development database. Migration targets are independent of runtime/test URLs and require matching disposable ownership. Never render credential-populated Compose or supply existing/user data. See [the API guide](apps/api/README.md), [reviewed-SQL directory contract](apps/api/migrations/README.md) and [M1.4b implementation/Windows evidence and hosted handoff](reports/milestones/2026-12-06-m1-4b-portable-harness-ci.md).

Windows retains selected `desktop-linux` at exactly `npipe:////./pipe/dockerDesktopLinuxEngine`. The approved future Linux target is GitHub-hosted `ubuntu-24.04` x64, selected `default`, exactly `unix:///var/run/docker.sock`. Overrides/context metadata are checked offline before daemon contact; Linux also requires an accessible local socket and installed CLI/Compose. No context switch, socket-permission change or software installation is automatic. Linux process-group handling is authored but unexecuted; failed closure verification refuses resource teardown.

[GitHub Actions](.github/workflows/ci.yml) preserves the original `quality` job and appends `database` (`Disposable PostgreSQL acceptance`), dependent on quality, on `ubuntu-24.04` with a 20-minute limit. Both use the same SHA-pinned actions, read-only permissions, disabled persisted checkout credentials and frozen scripts-disabled install. Database runs forced ordinary tests on that runner, then the actual `pnpm test:db:local` harness. Workflow structure/wiring passes locally; no hosted run, staging, commit, remote creation or push is authorized/performed. There is no deployment job. Publication/execution requires the separate approval described in [the handoff](reports/milestones/2026-12-06-m1-4b-portable-harness-ci.md#hosted-execution-handoff-and-requested-next-approval).

See [current status](docs/CURRENT_STATUS.md) and [the session report](reports/latest-session.md) for verified progress.
