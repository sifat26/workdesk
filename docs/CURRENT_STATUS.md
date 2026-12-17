# WorkDesk — Current Status

**Last updated:** 2026-12-17

## Summary

- **Stack (ADR-037):** ASP.NET Core **.NET 10 LTS** N-Tier API in `apps/api/`, Angular 22 web app in `apps/web/`, Chrome MV3 extension in `apps/extension/`, shared packages in `packages/`, single VPS planned for Phase 6.
- **Phase 1:** .NET backend foundation complete.
- **Phase 2:** `@workdesk/crypto` libsodium Argon2id13 + XChaCha20-Poly1305-IETF core complete (27 tests).
- **Phase 3:** Angular 22 shell complete.
- **Phase 4A:** .NET auth, devices, vault bootstrap and ciphertext sync APIs complete (65 unit + 9 integration tests).
- **Phase 4B:** Shared OpenAPI client, Angular auth/devices/vault session, IndexedDB encrypted cache and offline sync engine complete.
- **Phase 5A:** Encrypted productivity modules — Knowledge Hub (`/knowledge`), Link Manager (`/links`), Tasks (`/tasks`) and local Dev Toolbox (`/toolbox`) — complete; two review bugs fixed in Phase 5B.
- **Phase 5B:** Lightweight Chrome MV3 quick-capture extension complete; Phase 6 not started.

## Phase 5B — Chrome MV3 extension & review fixes

- **Bug fixes:** `VaultItemsService` now preserves `envelopeJson` on decrypted items so `deleteItem()` sends valid ciphertext; Markdown preview returns DOMPurify output directly (including empty) and the fallback sanitizer is fail-closed (strips script/style/svg/math/link/meta, event handlers and `src`/`href` javascript/data URLs). Regression tests added.
- **Extension (`apps/extension`, `@workdesk/extension`):** MV3 manifest with minimal `activeTab`, `contextMenus`, `storage` permissions and loopback host permissions; `esbuild` bundle output to gitignored `dist/` for Chrome "Load unpacked".
- **Popup:** configurable API Base URL (default `http://127.0.0.1:3001`), sign-in via `@workdesk/api-client` (access token in `chrome.storage.session` only), vault passphrase unlock in memory via `@workdesk/crypto`, Save current tab (safe `http(s)` URLs), Capture note/task, pending queue and Flush queue.
- **Background service worker:** restart-safe right-click context menu items (link, selection note, page) queueing captures in `chrome.storage.local` and updating the action badge from storage.
- **Encryption path:** captures are encrypted client-side as `vault-record` envelopes before `POST /api/v1/sync/push`; when signed out, locked or offline they remain in the local pending queue until flushed with an unlocked vault — no plaintext is sent to the API.
- **Tests:** extension `node:test` specs (10) cover URL validation, payload builders/dedup queue persistence and flush logic; web total 38 tests (10 files).

## Verification baseline

- `pnpm format:check`, `pnpm lint`, `pnpm typecheck` (8/8), `pnpm build` (6/6), `pnpm exec turbo run test --force` (12/12, 0 cached) — PASS.
- `dotnet test apps/api/WorkDesk.sln` — PASS (65 unit + 9 integration).

## Known limitations / follow-ups

- Sync/cache tests use in-memory fakes; no browser IndexedDB/Playwright E2E or live Chrome extension test yet.
- Extension host permissions are loopback-only; custom remote API hosts require manifest permission updates. Vault bootstrap creation stays in the web app.
- Local API dev startup still needs `Jwt__RequireHttpsCookie=false` due Phase 4A boolean parsing.
- `dotnet` is installed at `C:\Program Files\dotnet` but not on this machine's default `PATH`.

## Roadmap state

- [x] Phase 1 — .NET 10 N-Tier backend foundation
- [x] Phase 2 — Client-Side Encryption Core (`packages/crypto`)
- [x] Phase 3 — Angular 22 Web App Shell & UI System (`apps/web`)
- [x] Phase 4A — Backend Auth, Device Enrollment & Ciphertext Vault/Sync APIs
- [x] Phase 4B — Shared API Client, Web Auth, Vault Bootstrap & Offline Sync
- [x] Phase 5A — Encrypted Productivity Modules (Knowledge, Links, Tasks, Toolbox)
- [x] Phase 5B — Chrome MV3 Extension
- [ ] Phase 6 — Single-VPS Production Hardening & Deployment
