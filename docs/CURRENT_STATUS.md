# WorkDesk — Current Status

**Last updated:** 2026-12-18

## Summary

- **Stack (ADR-037):** ASP.NET Core **.NET 10 LTS** API (`apps/api`), Angular 22 + Tailwind v4 web app (`apps/web`), Chrome MV3 extension (`apps/extension`), shared packages (`packages/`), single-VPS Docker Compose bundle (`infrastructure/vps`).
- **Phases 1–14:** complete and verified — backend auth/vault/sync APIs, shared client/crypto, Angular shell and modules, extension capture/autofill/translate/activity, VPS deployment, Secure Vault, Knowledge/Links/Tasks upgrades and universal `Ctrl+K` search.
- **Phase 15 (final feature wave):** Universal File Studio, Pro Prettier formatter, Notion/Obsidian bulk importer and offline encrypted `.md` snapshot share implemented inside `apps/web/` plus approved dependency updates; all six required checks pass; review pending.

## Phase 15 - Universal File Studio, Formatter, Importer & Snapshot Share

- **Encrypted file schema (`core/vault-items.service.ts`):** backward-compatible `NotePayload` adds optional `folder`, `filename`, `language` and `versions` (max 10 newest snapshots, pruned oldest-first). Legacy notes default to `folder: ''`, derived filename (`<title>.md` or `note.md`), inferred language and empty versions. Folder paths resolve `/`, backslashes, empty segments and `..` with no leading/trailing slash. All new fields remain inside the encrypted note envelope; `updateNote` preserves omitted fields for existing callers. `addNoteVersionSnapshot` helper exported.
- **Routes/navigation:** lazy `/studio` (`File Studio · WorkDesk`) and public `/share` (`Shared Document · WorkDesk`), **File Studio** sidebar/`NAV_ITEMS`/`AppNavIcon` and automatic `Ctrl+K` entry. Knowledge Hub editor now links to `/studio?item=<id>` and Studio links back to `/knowledge?item=<id>`.
- **File Studio (`pages/studio/`):** nested folder tree with expand/collapse, search filter, file-type badges, create folder, rename/move metadata (`Apply rename / move`), confirmed file/folder delete, new file, unsaved/saved state, pending count, auth/unlock gates and `?item=<id>` auto-open. Preview modes Edit/Split/Preview for Markdown/HTML; resizable split divider, scroll-sync toggle, interactive ToC, word/char count, cursor position; CodeMirror editor for all other code/config files with Copy, Download, Format and line-wrap toggle. Empty created folders live in session memory until a file is saved in them (folder tree derives from encrypted file paths).
- **CodeMirror component (`shared/code-editor.ts`):** standalone Angular wrapper using CodeMirror 6 `basicSetup` (line numbers/folding), dynamic language extensions for markdown, HTML, CSS/SCSS, JS/JSX/TS/TSX, JSON, YAML, SQL, XML, Python and plaintext, light/dark theme sync via `ThemeService`, line-wrapping input, scroll-ratio output, `insertAtCursor` and `jumpToLineColumn` cursor APIs.
- **Markdown/HTML preview:** Markdown uses existing DOMPurify-sanitized `renderMarkdownPreview` bound as `SafeHtml`; code-copy buttons remain post-sanitization DOM actions. HTML preview uses `<iframe sandbox="" referrerpolicy="no-referrer">` with locally generated `srcdoc` whose injected CSP is `default-src 'none'; style-src 'unsafe-inline'; img-src data: blob:`. No scripts or external requests are allowed by the sandbox/CSP combination.
- **Version history:** explicit Save of changed existing content auto-archives the previous markdown; manual snapshot saves current draft plus snapshot; drawer lists newest-first timestamps/snippets; Restore version loads and persists a version (format-on-save bypassed for exact restore). Capped at 10 snapshots inside encrypted payload.
- **Pro Prettier formatter (`core/code-formatter.service.ts`):** lazy dynamic `prettier/standalone` plus only active-language plugin imports (Babel/TypeScript/Estree/PostCSS/HTML/Markdown/YAML/GraphQL; HTML embeds JS/CSS plugins only if needed); JSONC uses safe string-aware comment/trailing-comma stripping; XML and SQL use pure-TS fallbacks; plaintext unchanged. Settings popover persisted at `localStorage['workdesk.formatterSettings']` (tabWidth 2/4, singleQuote, semi, printWidth 80/100/120, trailingComma all/es5/none, htmlWhitespaceSensitivity css default, formatOnSave false). `Ctrl/Cmd+S` save (formats first when enabled), `Shift+Alt+F` format, 1 MB guard, sanitized error banner with `Jump to line X, col Y` using Prettier `loc.start`.
- **Bulk importer (`core/bulk-importer.ts` + `pages/studio/studio-import-modal.*`):** unified folder picker (`webkitdirectory`), `.zip` picker using `fflate.unzipSync` (nested `.zip` depth 3, 2,000-file / 50 MiB bounds), multi-file picker and recursive `FileSystemDirectoryEntry` drop. Default-on toggles strip Notion 32-char/hyphenated UUIDs, parse Obsidian YAML frontmatter title/tags (keeping wikilinks), and ignore `.git/`, `node_modules/`, `.obsidian/`, `__MACOSX/`, `.DS_Store`, `Thumbs.db`. Preview shows detected/ready/duplicate/skipped/folders counts, file list, skipped reasons and Skip/Keep Both/Overwrite strategy before writing. Individual files over 512 KiB skip without aborting batch. Chunked async encryption/save with progress bar, Cancel and final summary; each file uses `VaultItemsService`.
- **Offline snapshot share (`core/snapshot-share.ts`, `shared/snapshot-share-dialog.*`, `pages/share/`):** compresses `{title, filename, markdown, language}` with `fflate` into URL hash `#v1=<base64url>`; optional password uses PBKDF2-SHA256 310,000 iterations + AES-GCM-256 with random 16-byte salt/12-byte IV and minimum 12-code-point passphrase → `#v1e=<base64url>`. Dialog offers Copy Link, QR preview/download (`qrcode`), >1,800-char warning and QR-unavailable fallback, immutable/no-server disclosure. Public `/share` reads/decrypts locally, sanitizes Markdown via DOMPurify, shows code safely in `pre`/`code`, handles wrong passphrase, supports Copy Markdown, Download `.md` and Save Copy to WorkDesk only when signed in and vault-unlocked. Zero server storage or API changes.

## Prior phases (condensed)

- **Phase 14:** universal `Ctrl+K` search (secret values never matched/displayed), Knowledge paste images/local PDF/code-copy, Links collections/read-later, Tasks calendar/templates, real-stack README and route mojibake polish. See `reports/milestones/2026-12-18-universal-search-polish-phase14.md`.
- **Phase 13:** opt-in extension Activity tracker (OFF by default, hostname-only, incognito excluded, local plaintext history, explicit encrypted daily-summary sync) and Angular `/activity` dashboard. See `reports/milestones/2026-12-18-activity-insights-phase13.md`.
- **Phases 1–12:** backend auth/vault/sync APIs, crypto, API client, Angular shell/modules, MV3 extension capture/autofill/translate, VPS deployment, Secure Vault, Toolbox/Tasks/Links/Knowledge, Autofill/Clipboard, Capture Studio/BYOK AI Assistant and audio/recovery upgrades.

## Verification baseline

- `pnpm format:check`, `pnpm lint`, `pnpm typecheck` (8/8, 7 cached), `pnpm build` (6/6, 5 cached; fresh web production build with lazy Prettier/Codemirror chunks), `pnpm exec turbo run test --force` (12/12, 0 cached, 1m45.555s) — PASS for Phase 15.
- `dotnet test apps/api/WorkDesk.sln` — PASS (81 unit + 9 integration); `.NET` PATH includes `C:\Program Files\dotnet`.
- Test totals: config 4, api-client 8, crypto 27, extension 117, web **268 across 32 files**, API 81 unit + 9 integration. Phase 15 added 69 web tests (formatter 28, importer 19, snapshot share 10, schema +1, Studio 7, Share 4).

## Known limitations / follow-ups

- Local encrypted file history/folders and note envelopes remain plaintext only in unlocked browser memory; saved notes, versions and imports are encrypted before local sync queue. Empty folders are memory-only until a file is saved in them. Deletions queue tombstones and do not delete downloaded exports/shares.
- Formatter is client-side Prettier: `.jsonc` comments/trailing commas are stripped by the safe fallback; XML/SQL fallbacks are lightweight and not full parsers; Markdown embedded code blocks are formatted by the markdown plugin only. Settings are non-sensitive localStorage prefs. No format service or network call is used.
- HTML preview depends on iframe `sandbox` + injected CSP; browsers differ in PDF/local file and CodeMirror behavior. Markdown preview uses DOMPurify-sanitized output; clipboard copies require browser permission/fallback. Snapshot share is immutable and URL-embedded: unprotected links are readable by anyone with the URL, protected links are only as strong as the passphrase, and URLs may remain in history/clipboard; no server recovery.
- Imports are UTF-8 decoded with replacement; Obsidian frontmatter parser supports simple `title`/`tags` forms only; Notion UUID stripping is name-based; nested zip/archive extraction is bounded (depth 3, 2,000 files, 50 MiB) and per-file cap 512 KiB; `node_modules`/junk skipped by default when unchecked/checked. Import preview/candidates stay in browser memory until modal closes.
- Live browser E2E (CodeMirror typing/shortcuts, clipboard, iframe rendering, folder drag/drop, file pickers, QR scan/rendering, `/share` hash navigation): **NOT RUN**. Tests use Vitest/TestBed/DOM doubles and real crypto/fflate/Prettier. No independent security audit or commit/push performed.
- Existing extension capture queue draft and Activity local plaintext disclosures remain unchanged. No `apps/api/`, `apps/extension/`, `packages/` or `infrastructure/` changes.

## Roadmap state

- [x] Phases 1–10 — `.NET 10` backend, crypto, API client, Angular shell/modules, MV3 extension, VPS deployment, Secure Vault, Toolbox/Tasks/Links/Knowledge, Autofill/Clipboard, Capture Studio/BYOK AI Assistant
- [x] Phase 11 — Capture Audio, Pause/Resume, Text & Vault Recovery Keys
- [x] Phase 12 — Extension Autofill, Fake Data, Open Tabs & BYOK Translate
- [x] Phase 13 — Opt-in Activity Tracker & Analytics Dashboard
- [x] Phase 14 — Universal Search, Knowledge/Links/Tasks Upgrades & Final Polish
- [x] Phase 15 — Universal File Studio, Pro Prettier Formatter, Notion/Obsidian Bulk Importer & Offline Encrypted `.md` Share (automated verification complete; review/live QA pending)

Next recommended task: final review and live browser QA. No commit, push, deployment or further phase started.
