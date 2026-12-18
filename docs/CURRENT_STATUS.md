# WorkDesk — Current Status

**Last updated:** 2026-12-18

## Summary

- **Stack (ADR-037):** ASP.NET Core **.NET 10 LTS** API (`apps/api`), Angular 22 + Tailwind v4 web app (`apps/web`), Chrome MV3 extension (`apps/extension`), shared packages (`packages/`), single-VPS Docker Compose bundle (`infrastructure/vps`).
- **Phases 1–13:** complete and verified — backend auth/vault/sync APIs, shared client, crypto, Angular shell/modules, extension capture/autofill/translate/activity, VPS deployment, Secure Vault and module upgrades. Automated checks pass; review/live QA pending.
- **Phase 14 (final feature/polish wave):** implemented inside `apps/web/` plus root `README.md`; all six required checks pass; review pending.

## Phase 14 - Universal Search, Knowledge/Links/Tasks & Repo Polish

- **Universal Ctrl+K search (`core/universal-search.service.ts`, `command-palette/`):** searches navigation routes always; when authenticated and vault-unlocked searches decrypted Notes (title/tags/markdown snippet), Links (title/hostname/collection/tags), Tasks (title/project/tags), Vault secrets (title/kind/username or provider/tags only), and Autofill profiles (label/category). Grouped `Pages`, `Notes`, `Links`, `Tasks`, `Vault`, `Autofill`; top 5 per content group (all routes on empty query); full ArrowUp/Down/Enter/Escape navigation. Selecting content navigates to `/knowledge`, `/links`, `/tasks`, `/vault`, `/autofill` with `?item=<id>`; each page auto-opens and highlights the matching item. Secret passwords, API keys, private keys, recovery codes, notes and custom fields never enter search haystacks or snippets.
- **Knowledge Hub:** paste-first PNG/JPEG/WebP attachment capture and file picker; strict `data:image/(png|jpeg|webp);base64,` validation via shared `validateNoteAttachment`, max 4 images and 256 KiB each; thumbnails, delete and lightbox. `NotePayload.attachments` remains optional/backward compatible and is encrypted inside the note envelope. Local PDF reader uses strict MIME/extension checks, forced `application/pdf` Blob, `URL.createObjectURL`, `SafeResourceUrl` iframe and revocation on close/replace/new/destroy. Sanitized Markdown code blocks get language badges and event-delegated Copy actions without inline handlers; DOMPurify remains intact.
- **Links:** backward-compatible `collection?: string` (default `''`) and `readLater?: boolean` (default `false`); collection input/chips, Read Later toggle/filter tab, quick toggle and card badges; JSON and HTML export/import preserve both fields with legacy defaults and HTML escaping.
- **Tasks:** List/Calendar toggle with pure monthly Sunday–Saturday grid (Prev/Today/Next), due-date placement, status/priority dots, day selection, selected-day task panel and quick-add due-date prefill; six developer templates (`Bug Fix`, `Feature Development`, `Code Review`, `Deployment`, `API Testing`, `Research Experiment`) prefill title/notes/priority/tags and starter subtasks.
- **Polish:** root `README.md` documents the real `.NET 10 + Angular 22 + Chrome MV3 + VPS` stack, local commands and verification; route-title mojibake in `app.routes.ts` fixed to UTF-8 `·`; Knowledge Hub mojibake cleaned.

## Prior phases (condensed)

- **Phase 13:** opt-in extension Activity tracker (OFF by default, hostname-only, incognito excluded, local plaintext history, explicit encrypted daily-summary sync) and Angular `/activity` Insights dashboard. See `reports/milestones/2026-12-18-activity-insights-phase13.md`.
- **Phase 12:** extension click-driven Autofill/Login Suggest, fake data, selected open-tab saving and explicit BYOK selection translation. See `reports/milestones/2026-12-18-extension-autofill-tabs-phase12.md`.
- **Phase 11:** Capture Studio audio mixing/pause/text annotations and client-side Recovery Keys. See `reports/milestones/2026-12-18-capture-audio-recovery-phase11.md`.
- **Phases 1–10:** .NET backend, crypto, API client, Angular shell, encrypted modules, MV3 extension, VPS deployment, Secure Vault, Toolbox/Tasks/Links/Knowledge upgrades, Autofill/Clipboard, Capture Studio/BYOK AI Assistant.

## Verification baseline

- `pnpm format:check`, `pnpm lint`, `pnpm typecheck` (8/8, 7 cached), `pnpm build` (6/6, 5 cached), `pnpm exec turbo run test --force` (12/12, 0 cached) — PASS for Phase 14.
- `dotnet test apps/api/WorkDesk.sln` — PASS (81 unit + 9 integration); `.NET` PATH includes `C:\Program Files\dotnet`.
- Test totals: config 4, api-client 8, crypto 27, extension 117, web 199 across 27 files, API 81 unit + 9 integration.

## Known limitations / follow-ups

- Capture Studio, AI Assistant, Clipboard Manager and Activity Insights remain browser/local-feature bounded as documented in their milestone reports.
- Universal search indexes only loaded/decrypted in-memory content while signed in and unlocked; it does not search secret values, Vault notes/custom fields/URLs/SSIDs, or task notes. Secret matching is intentionally limited to title/kind/username/provider/tags. Content result lists are capped at 5 per group.
- Knowledge Hub rejects oversized images rather than recompressing; attachments are limited to strict PNG/JPEG/WebP base64 data URLs and are decrypted in browser memory. Local PDFs rely on the browser PDF viewer and are never uploaded. Code Copy uses Clipboard API with fallback.
- Link HTML custom `COLLECTION`/`READLATER` attributes may be ignored by external bookmark managers; JSON preserves both. Task calendar uses UTC grid arithmetic and local today key without a midnight timer.
- Live browser E2E/rendering, clipboard permission, PDF viewer, file picker, responsive layouts and query-param UX across modules: **NOT RUN**. No independent security audit or commit/push performed.
- Existing extension capture queue drafts remain plaintext locally until flush; Activity local history/exports are plaintext as disclosed. Existing bootstrap/recovery and extension provider limitations remain unchanged.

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
- [x] Phase 11 — Capture Audio, Pause/Resume, Text & Vault Recovery Keys
- [x] Phase 12 — Extension Autofill, Fake Data, Open Tabs & BYOK Translate
- [x] Phase 13 — Opt-in Activity Tracker & Analytics Dashboard
- [x] Phase 14 — Universal Search, Knowledge/Links/Tasks Upgrades & Final Polish (automated verification complete; review/live QA pending)

Next recommended task: final review and live browser QA. No commit, push, deployment or further phase started.
