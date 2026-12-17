# WorkDesk — Current Status

**Last updated:** 2026-12-18

## Summary

- **Stack (ADR-037):** ASP.NET Core **.NET 10 LTS** API (`apps/api`), Angular 22 web app (`apps/web`), Chrome MV3 extension (`apps/extension`), shared packages (`packages/`), single-VPS deployment bundle (`infrastructure/vps`).
- **Phases 1–8:** complete — backend auth/vault/sync APIs, shared OpenAPI client, client crypto, Angular shell, encrypted modules, Chrome extension, VPS hardening/deploy bundle, Secure Vault upgrade/export-restore, and V2.2 module upgrades.
- **Phase 9 (V2.3):** Smart Autofill Profiles + explicit-capture Clipboard Manager complete inside `apps/web/`.
- **Phase 10 (V2.4):** Smart Capture Studio + optional BYOK AI Assistant complete inside `apps/web/`.
- **Phase 11:** capture audio mixing, pause/resume, text annotations and client-side Recovery Keys implemented and verified inside `apps/web/`; review pending.

## Phase 11 - Capture Audio & Vault Recovery

- **Capture:** separate system/tab and microphone toggles; AudioContext mixes both when available, with direct single-audio/video-only fallbacks and nonfatal permission notices. All display/microphone/output tracks and the AudioContext clean up on stop, error, destroy and late permission results. Pause/resume excludes paused time; text pills participate in undo/clear/PNG/copy.
- **Recovery:** CSPRNG 32-byte grouped `WDK1` hex key; one-time generation/rotation, copy and plaintext offline `.txt` Recovery Kit in synced Vault/Settings; locked Vault recovery form checks passphrase confirmation. Existing accounts remain compatible without recovery metadata.
- **Crypto/data flow:** existing XChaCha20-Poly1305-IETF envelope wraps the unchanged master key under recovery bytes; only a versioned encrypted wrapper is added to opaque `vaultKdfParamsJson.recovery`. Reset uses a fresh salt and existing Argon2id interactive cost. No plaintext keys/passphrases uploaded or stored in localStorage; operation-owned buffers wipe on lock and finally; stale results cannot reveal keys or unlock.
- **Tests:** 41 additional tests; web total 136 across 24 files. See `reports/milestones/2026-12-18-capture-audio-recovery-phase11.md` for file inventory and limitations.

## Phase 10 — Smart Capture Studio & BYOK AI Assistant

- **Capture Studio (`/capture`, `pages/capture/`):** explicit click-gated `getDisplayMedia` screen/tab frame capture (tracks stopped immediately), local image file/paste input, Canvas highlight/arrow/freehand/blur-redact tools, undo/clear/reset, PNG download, clipboard image copy with fallback message, optional `MediaRecorder` `.webm` recording with audio toggle, elapsed timer, local downloads and cleanup on destroy. Pure helpers in `core/capture-utils.ts`.
- **AI Assistant (`/assistant`, `pages/assistant/`):** opt-in BYOK provider config for Gemini or OpenAI-compatible endpoints (`https` only, loopback `http` allowed), in-memory-only API key with show/hide/clear, cleared on vault lock, model and base URL validation, prompt templates (summarize, explain code, translate, fix grammar, action items, custom), pasted/typed input, Knowledge Hub note picker requiring title + length confirmation, explicit confirm-send panel, response copy (20s clipboard auto-clear), and save response as encrypted Knowledge Hub note.
- **Service & privacy boundaries (`core/ai-assistant.service.ts`):** builds and parses provider requests, sanitizes HTTP/network errors so API keys are never echoed, and injects only `VaultSessionService` for `onLock`; never reads `VaultSecretsService`, `AutofillProfilesService` or `ClipboardManagerService`. Privacy banners state this in the UI.
- **Navigation:** added `capture`/`assistant` `NavIconName` + `NAV_ITEMS` entries, `LucideCamera`/`LucideBot` icons, and lazy routes.
- **Tests:** added capture-utils and AI service specs; web total 95 tests across 20 files.

## Phase 9 — Smart Autofill & Privacy-first Clipboard Manager

- **Routes/navigation:** added lazy routes `/autofill` and `/clipboard`, sidebar nav items and automatic `Ctrl+K` command-palette entries via `NAV_ITEMS`/`AppNavIcon`.
- **Autofill Profiles Service (`core/autofill-profiles.service.ts`):** typed encrypted profiles stored through `VaultSessionService` + `SyncEngineService` as `itemType: 'secret'` with `kind: 'autofill_profile'` (zero backend migration), fields for label/category/fullName/email/phone/address/city/postal/country/dateOfBirth/company/jobTitle/website/skills/notes/customFields, categories `personal`/`professional`/`address`/`education`/`custom`, category+text filtering, create/edit/duplicate/soft-delete; `VaultSecretsService` skips autofill-profile records while keeping existing secret kinds intact.
- **Fake Test-Data Generator (`core/fake-data.ts` + panel):** clearly badged `FAKE TEST DATA` / "Synthetic / Fake Test Data — Not Real"; local placeholder pools generate Name, `@example.test` email, `+1-555-01XX` phone, street address, city/postal/country, company, job title, website, date of birth and UUID v4 with copy buttons and "Populate form".
- **Autofill UI (`/autofill`):** auth/locked gate linked to `/auth`/`/vault`; one-click copy for every populated field plus formatted full summary with 20s clipboard auto-clear countdown; search/category chips; create/edit form with custom fields; duplicate/delete confirmation.
- **Clipboard Manager (`core/clipboard-manager.service.ts` + `/clipboard`):** explicit-capture only (paste event in capture box or "Paste from clipboard" button — no background reads/polling); auto-classifies `text`/`code`/`link` (`http(s)` only)/`sensitive` (key/token/JWT/password/private-key heuristics with warning and default exclusion plus explicit override); in-memory-only storage cleared on reload/vault lock; pin, favorite, tags, search/kind/favorites filters, copy-back, per-item delete, clear-all confirmation, and configurable expiry (15 min / 1 hour / Session) with pruning.

## Verification baseline

- `pnpm format:check`, `pnpm lint`, `pnpm typecheck` (8/8), `pnpm build` (6/6), `pnpm exec turbo run test --force` (12/12, 0 cached) — PASS.
- `dotnet test apps/api/WorkDesk.sln` — PASS (81 unit + 9 integration); `dotnet` requires `C:\Program Files\dotnet` on PATH for turbo tasks.
- Test totals: config 4, api-client 8, crypto 27, extension 10, web 136 (24 files), api 81 unit + 9 integration.

## Known limitations / follow-ups

- Capture Studio requires browser screen-capture permissions and runs entirely in-browser; no upload, OCR or cloud storage.
- AI Assistant sends only explicitly confirmed text to the user's chosen provider; responses are not saved automatically and no streaming is implemented.
- Clipboard Manager is in-memory only by design (no persistence); sensitive detection is pattern-based and requires explicit override.
- No browser E2E or live Chrome extension run yet.
- Unchanged bootstrap PUT is last-writer-wins: simultaneous recovery/passphrase updates on different clients can overwrite one another. Change them on one device at a time. An interrupted rotation may commit without displaying its kit; unlock with the passphrase and generate again. No server revision/conditional-write guarantee is claimed.
- Recovery Kit is an intentional plaintext download; store offline. Clipboard clearing and JS memory erasure are best effort. No independent recovery protocol audit or live browser media/permission test performed.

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
- [x] Phase 10 — Smart Capture Studio & BYOK AI Assistant
- [x] Phase 11 - Capture Audio, Pause/Resume, Text & Vault Recovery Keys
