# WorkDesk

WorkDesk is a privacy-first personal workspace: encrypted vault and autofill, notes, links, tasks, developer utilities, activity insights, and a Chrome capture extension. Synced content is encrypted in the client before reaching the API; the server stores ciphertext envelopes and opaque vault metadata.

## Stack

| Part              | Technology                                                                                                 | Location               |
| ----------------- | ---------------------------------------------------------------------------------------------------------- | ---------------------- |
| API               | .NET 10 LTS ASP.NET Core N-Tier API (`WorkDesk.Api`, `Core`, `Data`, `Services`) with EF Core + PostgreSQL | `apps/api/`            |
| Cryptography      | `@workdesk/crypto` — Argon2id13 + XChaCha20-Poly1305-IETF envelopes                                        | `packages/crypto/`     |
| API client        | `@workdesk/api-client` — shared typed HTTP client                                                          | `packages/api-client/` |
| Web app           | Angular 22 standalone/zoneless + signals + Tailwind CSS v4                                                 | `apps/web/`            |
| Browser extension | Chrome Manifest V3 + TypeScript/esbuild, restart-safe service worker                                       | `apps/extension/`      |
| Deployment        | Single-VPS Docker Compose: Caddy HTTPS/SPA/proxy, API, PostgreSQL 18, backups                              | `infrastructure/vps/`  |

## Local development

Prerequisites: Node.js 24.16.x, pnpm 11.7.x, .NET 10 SDK, PostgreSQL, and Chrome.

```powershell
# Install workspace dependencies
pnpm install

# API (use the placeholder keys in apps/api/.env.example; never commit real credentials)
$env:ConnectionStrings__WorkDesk = "Host=127.0.0.1;Port=5432;Database=REPLACE_ME;Username=REPLACE_ME;Password=REPLACE_ME"
dotnet run --project apps/api/src/WorkDesk.Api
# API: http://127.0.0.1:3001 (development OpenAPI at /api/v1/docs)

# Web app (proxies /api to 127.0.0.1:3001)
pnpm --filter @workdesk/web start

# Chrome extension
pnpm --filter @workdesk/extension build
# Open chrome://extensions -> Developer mode -> Load unpacked -> select apps/extension/dist
```

The web app runs on the Angular dev server (normally `http://localhost:4200`) and proxies `/api` to the local API. The unpacked extension defaults to localhost loopback; see `infrastructure/vps/README.md` for a production domain and `infrastructure/vps/.env.prod.example` for VPS deployment variables.

## Verification

```powershell
pnpm format:check
pnpm lint
pnpm typecheck
pnpm build
pnpm exec turbo run test --force
dotnet test apps/api/WorkDesk.sln
```

If `dotnet` is not on `PATH` in PowerShell, prepend its install directory (for example `$env:PATH = "C:\Program Files\dotnet;" + $env:PATH`) before running .NET or Turbo commands.

## Repository layout

- `apps/api/` — .NET 10 N-Tier API, EF Core migrations, unit and integration tests.
- `apps/web/` — Angular workspace: Vault, Autofill, Knowledge Hub, Links, Tasks, Dev Toolbox, Capture Studio, AI Assistant, Activity Insights, Settings.
- `apps/extension/` — Chrome MV3 capture/popup: encrypted capture, autofill/login suggest, open-tab saving, BYOK translation, and opt-in local Activity tracking.
- `packages/crypto/` — shared encryption/envelope primitives and tests.
- `packages/api-client/` — generated/shared API client contracts.
- `infrastructure/vps/` — Caddy, Docker Compose, PostgreSQL, backup/restore scripts.
- `docs/` — PRD, architecture, security, schema, API specification, decisions, current status. Start with `docs/PROJECT_OVERVIEW.md` and `docs/CURRENT_STATUS.md`; the verified repository and ADR-037 reflect the current stack.
- `reports/` — session and milestone implementation evidence.

## Privacy and security

- Vault secrets, notes, links, tasks, autofill profiles, and daily activity summaries are encrypted client-side before sync. The API only receives ciphertext and required routing metadata.
- The web access token is memory-only; refresh uses an HttpOnly cookie. The master key is unlocked in memory and cleared on lock/logout.
- The extension stores its local activity history as plaintext on-device and is **OFF by default**; incognito tabs are excluded and only hostnames/time are stored. Local exports are plaintext. Encrypted summaries require an explicit signed-in/unlocked sync action.
- Universal search never displays secret passwords, API keys, private keys, or recovery codes. Knowledge Hub sanitizes Markdown with DOMPurify and only accepts strict base64 PNG/JPEG/WebP image attachments; local PDF previews use revoked object URLs and never upload the file.
- Do not commit secrets. See `docs/SECURITY.md` for the security model and limitations.
