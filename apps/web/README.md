# WorkDesk Web — Angular 22 Workspace Shell

Standalone, signal-based, zoneless Angular 22 application styled with Tailwind CSS v4, wired to `@workdesk/crypto` and the shared `@workdesk/api-client`.

## Commands

```powershell
pnpm --filter @workdesk/web start   # ng serve on 127.0.0.1 with /api proxy -> 127.0.0.1:3001
pnpm --filter @workdesk/web build   # production bundle in dist/
pnpm --filter @workdesk/web test    # Vitest via ng test --watch=false
```

## Features

- Lazy-loaded routes: Overview (`/`), Vault (`/vault`), Account access (`/auth`), Knowledge Hub, Links, Tasks, Dev Toolbox, Settings, Not Found.
- `AuthService`: in-memory access token only (never localStorage), reload restore via `POST /api/v1/auth/refresh` using the HttpOnly cookie, single-flight refresh-once retry on 401, logout.
- `VaultSessionService`: separate vault passphrase bootstraps a random 32-byte master key, wraps it with Argon2id `KDF_INTERACTIVE`, uploads only opaque salt/KDF params/wrapped envelope, unlocks in memory, and zeroes on lock. (Uses existing `vault-root-wrap` envelope purpose.)
- `LocalStoreService` + `SyncEngineService`: IndexedDB (`items`, `outbox`, `meta`) per user, offline ciphertext outbox, push/pull cursor sync, preserved conflicts with "keep server" or "overwrite local" resolution.
- `/vault` keeps the signed-out local sandbox and adds a synced mode for authenticated users with encrypted note create/edit/delete.
- `/settings` lists/enrolls/revokes devices when authenticated.
- Dark/light theme, command palette, and Lucide icons (`@lucide/angular`). Accessible primitives via `@angular/cdk` + Tailwind v4.

## Boundaries

All synced item payloads are encrypted with `@workdesk/crypto` via `VaultCryptoService` before entering IndexedDB or `/api/v1/sync/push`. The API receives only ciphertext envelopes and opaque vault bootstrap JSON. No plaintext vault data is sent or persisted server-side.
