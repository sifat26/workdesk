# WorkDesk — Current Status

**Last updated:** 2026-12-17

## Summary

- **Stack (ADR-037):** ASP.NET Core **.NET 10 LTS** API (`apps/api`), Angular 22 web app (`apps/web`), Chrome MV3 extension (`apps/extension`), shared packages (`packages/`), single-VPS deployment bundle (`infrastructure/vps`).
- **Phases 1–7:** complete — backend auth/vault/sync APIs, shared OpenAPI client, client crypto, Angular shell, encrypted modules, Chrome extension, MVP hardening/VPS deployment, upgraded Secure Vault + encrypted export/restore.
- **Phase 8 (V2.2 modules upgrade):** complete inside `apps/web/`.
- **Phase 9:** not started.

## Phase 8 — Modules upgrade

- **Developer Toolbox (`/toolbox`):** now 10 local zero-network tools — JSON, Base64/Base64URL, JWT decoder, UUID v4, SHA-256, plus **URL Encode/Decode + query-parameter table**, **Regex Tester** (g/i/m/s flags, highlighted matches, capture groups, invalid-pattern guard), **Unix Timestamp Converter** (seconds/ms/auto ↔ ISO UTC + local + Now button), **Color Converter** (HEX/RGB/HSL, live swatch, WCAG contrast ratio with AA/AAA checks), and **SQL Formatter** (pure-TS uppercase clauses and indentation for SELECT/FROM/WHERE/JOIN/GROUP BY/ORDER BY/LIMIT/INSERT/UPDATE/DELETE), all with copy buttons and inline errors.
- **Tasks & Reminders (`/tasks`):** backward-compatible task payload extensions — `subtasks` (inline add/toggle/delete + done/total progress), `recurrence` (`daily`/`weekly`/`monthly`, automatically creating the next occurrence with rolled-forward due date and undone subtasks when marked done), and `project` (optional label + filter). Added explicit-click browser reminder toggle (requests `Notification.requestPermission()` only on click; notifies due-today tasks when granted). Legacy tasks missing new fields default cleanly.
- **Link Manager (`/links`):** encrypted-at-rest import/export — JSON (`workdesk-links.json`) and Netscape HTML bookmark exports with strict escaping; import parses JSON/HTML, rejects non-`http(s)` URLs (`javascript:`/`data:` etc.), deduplicates existing/in-batch URLs, and saves new links via `VaultItemsService.createLink()`.
- **Knowledge Hub (`/knowledge`):** Download `.md` with safe filename sanitization, tag filter chips with counts and clear action, Duplicate note, word/character count footer, and read-only Markdown preview/code-block styling via sanitized preview (DOMPurify retained; no unsafe innerHTML).
- **Tooling:** Angular CLI disk cache disabled in `apps/web/angular.json`; added 15 web tests (web total 72 across 15 files).

## Verification baseline

- `pnpm format:check`, `pnpm lint`, `pnpm typecheck` (8/8), `pnpm build` (6/6), `pnpm exec turbo run test --force` (12/12, 0 cached) — PASS.
- `dotnet test apps/api/WorkDesk.sln` — PASS (81 unit + 9 integration).

## Known limitations / follow-ups

- Browser reminders require an explicit permission click and only notify for tasks due today while the app page is open.
- Markdown code styling is CSS-only for read-only previews (no tokenizer/syntax highlighter library).
- Link HTML import targets Netscape `<A>`/`<DD>` bookmarks; malformed files are rejected or entries skipped with a summary.
- No browser IndexedDB/Playwright E2E or live extension run yet; `dotnet` requires `C:\Program Files\dotnet` on PATH.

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
- [ ] Phase 9 — not started
