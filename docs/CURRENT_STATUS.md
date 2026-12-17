# WorkDesk — Current Status

**Last updated:** 2026-12-17

## Summary

- **Stack (ADR-037):** ASP.NET Core **.NET 10 LTS** API (`apps/api`), Angular 22 web app (`apps/web`), Chrome MV3 extension (`apps/extension`), shared packages (`packages/`), single-VPS deployment bundle (`infrastructure/vps`).
- **Phases 1–8:** complete — backend auth/vault/sync APIs, shared OpenAPI client, client crypto, Angular shell, encrypted modules, Chrome extension, VPS hardening/deploy bundle, Secure Vault upgrade/export-restore, and V2.2 module upgrades.
- **Phase 9 (V2.3):** Smart Autofill Profiles + explicit-capture Clipboard Manager complete inside `apps/web/`.
- **Phase 10:** not started.

## Phase 9 — Smart Autofill & Privacy-first Clipboard Manager

- **Routes/navigation:** added lazy routes `/autofill` and `/clipboard`, sidebar nav items and automatic `Ctrl+K` command-palette entries via `NAV_ITEMS`/`AppNavIcon`.
- **Autofill Profiles Service (`core/autofill-profiles.service.ts`):** typed encrypted profiles stored through `VaultSessionService` + `SyncEngineService` as `itemType: 'secret'` with `kind: 'autofill_profile'` (zero backend migration), fields for label/category/fullName/email/phone/address/city/postal/country/dateOfBirth/company/jobTitle/website/skills/notes/customFields, categories `personal`/`professional`/`address`/`education`/`custom`, category+text filtering, create/edit/duplicate/soft-delete; `VaultSecretsService` skips autofill-profile records while keeping existing secret kinds intact.
- **Fake Test-Data Generator (`core/fake-data.ts` + panel):** clearly badged `FAKE TEST DATA` / "Synthetic / Fake Test Data — Not Real"; local placeholder pools generate Name, `@example.test` email, `+1-555-01XX` phone, street address, city/postal/country, company, job title, website, date of birth and UUID v4 with copy buttons and "Populate form".
- **Autofill UI (`/autofill`):** auth/locked gate linked to `/auth`/`/vault`; one-click copy for every populated field plus formatted full summary with 20s clipboard auto-clear countdown; search/category chips; create/edit form with custom fields; duplicate/delete confirmation.
- **Clipboard Manager (`core/clipboard-manager.service.ts` + `/clipboard`):** explicit-capture only (paste event in capture box or "Paste from clipboard" button — no background reads/polling); auto-classifies `text`/`code`/`link` (`http(s)` only)/`sensitive` (key/token/JWT/password/private-key heuristics with warning and default exclusion plus explicit override); in-memory-only storage cleared on reload/vault lock; pin, favorite, tags, search/kind/favorites filters, copy-back, per-item delete, clear-all confirmation, and configurable expiry (15 min / 1 hour / Session) with pruning.
- **Tests:** added autofill service, fake-data generator and clipboard manager specs; web total 84 tests across 18 files.

## Verification baseline

- `pnpm format:check`, `pnpm lint`, `pnpm typecheck` (8/8), `pnpm build` (6/6), `pnpm exec turbo run test --force` (12/12, 0 cached) — PASS.
- `dotnet test apps/api/WorkDesk.sln` — PASS (81 unit + 9 integration).

## Known limitations / follow-ups

- Clipboard Manager is in-memory only by design (no persistence); copying a clip reuses the vault session 20-second clipboard auto-clear.
- Sensitive detection is pattern-based; sensitive clips require explicit per-clip override.
- No browser E2E or live Chrome extension run yet; `dotnet` requires `C:\Program Files\dotnet` on PATH.

## Roadmap state

- [x] Phase 1 — .NET 10 N-Tier backend foundation
- [x] Phase 2 — Client-Side Encryption Core (`packages/crypto`)
- [x] Phase 3 — Angular 22 Web App Shell
- [x] Phase 4A — Backend Auth, Device Enrollment & Ciphertext Vault/Sync APIs
- [x] Phase 4B — Shared API Client, Web Auth, Vault Bootstrap & Offline Sync
- [x] Phase 5A — Encrypted Productivity Modules
- [x] Phase 5B — Chrome MV3 Extension
- [x] Phase 6 — Single-VPS Production Hardening & Deployment
- [x] Phase 7 — Secure Vault Upgrade & Encrypted Export/Restore
- [x] Phase 8 — Modules Upgrade (Toolbox, Tasks, Links, Knowledge)
- [x] Phase 9 — Smart Autofill Profiles & Explicit-capture Clipboard Manager
- [ ] Phase 10 — not started
