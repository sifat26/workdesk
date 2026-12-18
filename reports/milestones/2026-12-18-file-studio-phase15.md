# Phase 15 - Universal File Studio, Pro Prettier Formatter, Bulk Importer & Offline Snapshot Share

**Date:** 2026-12-18 local.
**Outcome:** implementation and all six required automated checks COMPLETE; review pending.

## Scope and constraints

Implemented strictly inside `apps/web/`, `pnpm-lock.yaml` (for approved `apps/web` dependencies), and the three permitted reports. No `apps/api/`, `apps/extension/`, `packages/` or `infrastructure/` changes, no backend/schema/API changes, no commits/pushes, no custom process harnesses, byte receipts or hash inventories.

Approved dependencies added to `apps/web/package.json`: `codemirror`, `@codemirror/state`, `@codemirror/view`, `@codemirror/language`, `@codemirror/theme-one-dark`, `@codemirror/lang-markdown`, `@codemirror/lang-html`, `@codemirror/lang-css`, `@codemirror/lang-javascript`, `@codemirror/lang-json`, `@codemirror/lang-yaml`, `@codemirror/lang-sql`, `@codemirror/lang-xml`, `@codemirror/lang-python`, `prettier`, `fflate`, `qrcode`, and dev `@types/qrcode`. `apps/web/angular.json` allows the CommonJS `qrcode` dependency so the production build stays warning-free. All files are edited/written through UTF-8-safe tools.

## Implemented behavior

### Backward-compatible encrypted file schema

- `NotePayload` keeps existing fields and adds optional `folder?: string`, `filename?: string`, `language?: string`, `versions?: readonly NoteVersionSnapshot[]`; `NoteVersionSnapshot` is `{ id, savedAt, markdown }`. `MAX_NOTE_VERSIONS = 10`.
- Legacy notes without file fields normalize on decrypt/read to `folder: ''`, a filename derived from title (`<safe-title>.md`) or `note.md`, inferred `language`, empty `versions`, and existing attachments behavior unchanged. Unknown languages infer from extension; supported `NOTE_LANGUAGES` are markdown, html, css, scss, javascript, typescript, json, yaml, sql, xml, python, plaintext.
- `normalizeNoteFolder` converts backslashes to `/`, trims segments, drops empty/`.` segments and resolves `..` with stack popping (never escapes root); no leading/trailing slash. `normalizeNoteFilename` keeps basename, strips control chars, bounds length and falls back to title-derived filename. `normalizeNoteVersions` accepts runtime records, validates date/id, sorts newest-first, deduplicates ids and keeps newest 10 (oldest-first pruning). `addNoteVersionSnapshot` prepends/normalizes snapshots.
- `createNote`/`updateNote` normalize new fields; `updateNote` preserves existing folder/filename/language/versions/attachments when old callers (e.g. Knowledge Hub) omit them. All fields are serialized only inside the encrypted note envelope; existing envelopes remain readable.

### Routing, navigation and cross-links

- Lazy `/studio` route titled `File Studio · WorkDesk`; lazy public `/share` route titled `Shared Document · WorkDesk`; **File Studio** added to `NAV_ITEMS`, `AppNavIcon` (`LucideFolderTree`) and therefore sidebar/Ctrl+K palette.
- Knowledge Hub editor adds **Open in File Studio** (`/studio?item=<id>`) for the active note and **Share .md Snapshot**; Studio has **Open in Knowledge Hub** (`/knowledge?item=<id>`) for the active file. Studio opens `?item=<id>` from snapshot/query changes after reload.

### File Studio

- Folder tree built from encrypted note folders plus session `extraFolders` using `core/file-tree.ts`: nested folder hierarchy, expand/collapse, search by filename/title/folder/language, file-type badges, folder creation (`folder/path`, normalized, parent-aware), file rename/folder move via metadata row, confirmed file/folder deletion (confirmed folder cascades encrypted file tombstones; confirm modal), new file creation, unsaved/saved badge, pending count, auth/sign-in and vault-unlock gates. Empty folders are session-only until a file is saved inside; file deletion and folder deletion are explicit and never delete exports/shares.
- Metadata fields: title, filename, folder with datalist of all folders, language selector, tags, pinned, move/rename action. New files save through `VaultItemsService.createNote`; moves update existing payload metadata without discarding unsaved editor drafts.
- Modes for `.md` and `.html/.htm`: Edit / Split / Preview. Resizable split divider via pointer events (20–80%, CSS grid custom property), scroll-sync toggle for Markdown (editor scroll ratio ↔ preview scroll), interactive Table of Contents from fenced-code-aware heading extraction, word/character count, cursor line/col, line-wrap toggle, Copy/Download/Format/Save/History/Share/Import controls.
- For `.md`, preview uses existing `renderMarkdownPreview` (marked + DOMPurify, post-sanitization code-block badges/copy buttons) bound as SafeHtml; delegated click copies code without inline handlers. For `.html/.htm`, preview renders `<iframe sandbox="" referrerpolicy="no-referrer" title="Sandboxed HTML preview">` with local `srcdoc`; `buildSandboxedHtmlPreview` injects CSP `default-src 'none'; style-src 'unsafe-inline'; img-src data: blob:;` into head (or prepends for fragments) so scripts and external requests are blocked. All other files use the full CodeMirror editor plus Copy/Download/Format.
- Version history drawer: explicit Save of changed existing content auto-archives previous markdown via `addNoteVersionSnapshot` into `payload.versions`; manual Snapshot saves current draft and snapshot; newest-first timestamped entries with snippet and one-click **Restore version** (persists restored markdown without format-on-save modifying it). Payload stays capped at 10 encrypted snapshots.

### CodeMirror 6 editor

- `shared/code-editor.ts` standalone Angular component wraps CodeMirror 6 `basicSetup` (line numbers, code folding and related extensions), line-wrapping compartment, read-only compartment, light/dark theme compartment synced with `ThemeService`, scroll-ratio output, cursor output, and dynamic lazy language extensions for `markdown`, `html`, `css`/`scss`, `javascript` (JS/JSX), `typescript` (TS/TSX), `json`, `yaml`, `sql`, `xml`, `python`, `plaintext`.
- Value updates stay controlled (external value replacement detected, user changes emit `valueChange`), cursor API `insertAtCursor(text)` and `jumpToLineColumn(line, column)` (1-based line/column clamped), `scrollToRatio`, `focus`, `getContent`; editor destroy cleans up CodeMirror. Line wrapping is toggleable in Studio.

### Pro Prettier formatter

- `core/code-formatter.service.ts` `@Injectable({providedIn:'root'})` with readonly `settings` signal, `updateSettings`, `saveSettings`, `loadSettings`, `format(source, filename, settingsOverride?)`; exported types/constants including `DEFAULT_FORMATTER_SETTINGS` (tabWidth 2, singleQuote true, semi true, printWidth 100, trailingComma all, htmlWhitespaceSensitivity css, formatOnSave false), `FORMATTER_STORAGE_KEY = 'workdesk.formatterSettings'`, `MAX_FORMATTER_INPUT_BYTES = 1024 * 1024`, pure `detectFormatterLanguage`, `stripJsonComments`, `formatXml`, `formatSql`.
- Detection: js/jsx/mjs/cjs → JavaScript, ts/tsx → TypeScript, json/jsonc, css/scss/less, html/htm, md/markdown, yaml/yml, graphql/gql, xml, sql, else plaintext.
- Browser Prettier loaded via dynamic imports only when formatting: `prettier/standalone` plus exact active-language `prettier/plugins/*` (Babel/TypeScript + Estree for JS/TS; Babel + Estree for JSON/JSONC after strip-safe comments/trailing commas; PostCSS; HTML with embedded JS/CSS plugins added only when needed; Markdown; YAML; GraphQL). XML/SQL/plaintext use pure-TS fallbacks with no Prettier plugin. No eager static plugin imports; production build emits separate lazy chunks.
- Settings popover in Studio persists non-sensitive UI preferences in localStorage and offers tabWidth 2/4, singleQuote, semi, printWidth 80/100/120, trailingComma all/es5/none, htmlWhitespaceSensitivity css (default)/strict/ignore, formatOnSave. `Shift+Alt+F` formats; `Ctrl/Cmd+S` saves (runs Prettier first when formatOnSave is on; aborts save on formatting error). 1 MB max UTF-8-byte guard; sanitized error banner (no raw full source) with optional **Jump to line X, col Y** from Prettier `loc.start.line`/`column`, moving CodeMirror cursor.

### Notion & Obsidian bulk importer

- `core/bulk-importer.ts` pure engine: path normalization with `..`/control rejection, junk detection, Notion UUID stripping (32-hex and hyphenated UUIDs from file/folder names preserving extensions), Obsidian frontmatter parsing for `title`/`tags` (inline array/string/YAML list, normalized tags, body cleaned, `[[wikilinks]]` kept, malformed frontmatter tolerated), title/filename helpers, Unicode-safe allowed extension map, 512 KiB per-file cap, UTF-8 decode, archive bounds (2,000 files / 50 MiB / nested zip depth 3), `unpackZipImport` using `fflate.unzipSync` including recursive nested zips with skipped invalid nested archives, `prepareBulkImport` and `applyImportDuplicateStrategy`.
- `pages/studio/studio-import-modal.*`: unified modal/dropzone with **Import Folder** (`webkitdirectory`), **Import .zip** (fflate; nested archives), **Multi-File Picker** and recursive `FileSystemDirectoryEntry` drag/drop; early junk skip when enabled; toggles default ON for strip Notion UUIDs, parse Obsidian frontmatter and auto-ignore junk (`.git/`, `node_modules/`, `.obsidian/`, `__MACOSX/`, `.DS_Store`, `Thumbs.db`).
- Preview before any write: total detected, folder count, ready files, duplicate count, skipped list/reasons (junk, unsupported, oversized, empty, unsafe path, unreadable/invalid archive) and conflict selector `Skip` / `Keep Both` / `Overwrite`; file list capped display for performance. Import runs chunked async encryption/save through `VaultItemsService` with live `Encrypting & saving X / N files...` progress bar, Cancel (stops after current file), per-file error containment (never aborts whole batch for one bad file) and final created/overwritten/failed/cancelled summary. Overwrite snapshots old markdown into versions and preserves pinned/attachments; Keep Both generates collision-free ` (2)` names.

### Offline encrypted snapshot share

- `core/snapshot-share.ts`: strict snapshot validation (`title`, `filename`, `markdown`, `language`; trimmed, basename-only filename, allowed languages fallback, 512 KiB max markdown; typed `SnapshotShareError` codes). Compression via `fflate.zlibSync` of JSON `{v:1,...}` encoded as base64url fragment `v1=...`. Optional password requires min 12 Unicode code points; random 16-byte salt + 12-byte IV via Web Crypto; PBKDF2-SHA256 310,000 iterations derives AES-GCM-256 key; ciphertext/tag container base64url as `v1e=...`. `decodeSnapshotShare` accepts URL/hash/fragment, validates container, maps wrong/tampered decryption to `wrong-password`, missing password to `password-required`, malformed to `invalid-format`/`unsupported`, never leaks plaintext in errors. `isEncryptedSnapshotLink`, `buildSnapshotShareUrl`, `generateQrDataUrl` (qrcode PNG data URL with input bounds) exported.
- `shared/snapshot-share-dialog.*`: reusable dialog used by Studio and Knowledge Hub with password-protection toggle/passphrase input, Generate snapshot link, read-only URL, Copy Link, QR preview, Download QR PNG (sanitized filename), >1,800-character warning, QR-unavailable fallback allowing Copy Link, immutable/no-server disclosure and sensitive state clearing on close/destroy.
- `pages/share/share.*`: public reader works signed out; decodes `#v1=` locally or prompts for passphrase on `#v1e=` with wrong-password error and retry; renders Markdown through DOMPurify-sanitized `renderMarkdownPreview` (code-copy delegation) or safe `pre/code` for other languages; Copy Markdown, Download `.md`, and **Save Copy to My WorkDesk** only when signed in and vault unlocked via `VaultItemsService.createNote` (encrypted note envelope; saved link to Studio); malformed/empty links show a safe error; hash changes reload.

## File inventory

Modified existing files (13):

- `pnpm-lock.yaml`
- `apps/web/package.json`
- `apps/web/angular.json`
- `apps/web/src/app/app.routes.ts`
- `apps/web/src/app/core/navigation.ts`
- `apps/web/src/app/core/vault-items.service.ts`
- `apps/web/src/app/core/vault-items.service.spec.ts`
- `apps/web/src/app/pages/knowledge/knowledge.ts`
- `apps/web/src/app/pages/knowledge/knowledge.html`
- `apps/web/src/app/shared/nav-icon.ts`
- `apps/web/src/styles.css`
- `docs/CURRENT_STATUS.md`
- `reports/latest-session.md`

Created new files (19):

- `apps/web/src/app/core/code-formatter.service.ts`
- `apps/web/src/app/core/code-formatter.service.spec.ts`
- `apps/web/src/app/core/bulk-importer.ts`
- `apps/web/src/app/core/bulk-importer.spec.ts`
- `apps/web/src/app/core/snapshot-share.ts`
- `apps/web/src/app/core/snapshot-share.spec.ts`
- `apps/web/src/app/core/file-tree.ts`
- `apps/web/src/app/shared/code-editor.ts`
- `apps/web/src/app/shared/snapshot-share-dialog.ts`
- `apps/web/src/app/shared/snapshot-share-dialog.html`
- `apps/web/src/app/pages/studio/studio.ts`
- `apps/web/src/app/pages/studio/studio.html`
- `apps/web/src/app/pages/studio/studio-import-modal.ts`
- `apps/web/src/app/pages/studio/studio-import-modal.html`
- `apps/web/src/app/pages/studio/studio.spec.ts`
- `apps/web/src/app/pages/share/share.ts`
- `apps/web/src/app/pages/share/share.html`
- `apps/web/src/app/pages/share/share.spec.ts`
- `reports/milestones/2026-12-18-file-studio-phase15.md`

No files deleted. No out-of-scope paths modified.

## Verification

| Exact required command | Result |
| --- | --- |
| `pnpm format:check` | **PASS** — exit 0; all matched files use Prettier style |
| `pnpm lint` | **PASS** — exit 0; zero warnings |
| `pnpm typecheck` | **PASS** — 8/8 tasks, 7 cached (fresh `@workdesk/web` typecheck, API build zero warnings/errors) |
| `pnpm build` | **PASS** — 6/6 tasks, 5 cached; fresh web production build (lazy Studio, Prettier plugin chunks, CodeMirror chunks); no qrcode CommonJS warning after allowed config |
| `pnpm exec turbo run test --force` | **PASS** — 12/12 tasks, 0 cached; 1m45.555s; fresh builds/tests |
| `dotnet test apps/api/WorkDesk.sln` | **PASS** — 81 unit + 9 integration, zero failed/skipped |

Forced totals: config **4**, api-client **8**, crypto **27**, extension **117**, web **268 across 32 files**, API **81 unit + 9 integration**. Web grew from 199 to 268 tests (+69). Phase 15 focused tests verified separately and in full run: code formatter **28**, bulk importer **19**, snapshot share **10**, Studio component **7**, Share component **4**, vault schema/backward compatibility (+1 new case; 9 in file), and existing suites. Existing Turbo warning about unmapped API build outputs remains; API build itself reports zero warnings/errors. `.NET` PATH included `C:\Program Files\dotnet`. `git diff --check` passed.

## Privacy, security and limitations

- Saved files, folder/filename/language metadata, attachments and version snapshots remain inside encrypted note envelopes; only decrypted in unlocked browser memory. `VaultItemsService.updateNote` preserves fields for legacy callers. Empty folders created without files are session-only until a file is saved in them; folder/file deletion queues encrypted tombstones and cannot recall downloads/shares.
- Formatting runs 100% locally through lazy dynamic Prettier imports; no source is sent externally. Settings are non-sensitive localStorage UI preferences. JSONC comment/trailing-comma stripping is safe but removes comments; XML/SQL pure-TS fallbacks are lightweight (not full parsers) and mixed-content whitespace/unknown function spacing may differ; Markdown embedded code blocks are formatted by the markdown plugin only. 1 MB text guard, sanitized error message, and inline Jump use Prettier loc start.
- HTML preview intentionally renders in a script-disabled `sandbox=""` iframe with no-referrer and injected CSP; browser PDF/iframe/plugin support may vary, and external resources in preview are blocked. Markdown preview stays DOMPurify-sanitized (post-sanitized generated code-copy buttons via event delegation; no inline onclick). Clipboard actions depend on browser permissions/fallbacks. CodeMirror interactions and drag/drop still need live browser QA.
- Bulk importer processing is local and fault tolerant with per-file cap 512 KiB and archive bounds (depth 3, 2,000 files, 50 MiB); nested zip extraction and huge folders need live browser QA; Obsidian frontmatter supports simple title/tags forms only; Notion UUID stripping is name-based. Junk folders skipped early when auto-ignore is on; toggling it off after selecting files does not re-read already-skipped entries. Preview candidates remain in browser memory until modal closes. Imported files are saved only after explicit Import confirmation.
- Snapshot share is intentionally serverless and immutable: unprotected `#v1=` links are readable by anyone with the URL; `#v1e=` links rely on passphrase strength (PBKDF2-SHA256 310,000, AES-GCM-256, random 16-byte salt/12-byte IV, min 12 code points); there is no recovery. Links and QR images can persist in browser/clipboard history; QR scanning may fail for very long >1,800-char URLs (Copy Link stays available). Markdown/code display is sanitized/escaped; shared snapshot metadata is untrusted input. Save Copy requires signed-in unlocked vault and encrypts locally via existing `VaultItemsService`.
- Live browser E2E/rendering (CodeMirror, clipboard, PDF/HTML iframe CSP behavior, folder drag/drop, file picker, QR scan/download, `/share` hash/navigation/responsive layout) **NOT RUN**. Automated tests use Vitest/Angular TestBed/DOM doubles plus real Web Crypto, fflate and Prettier. No independent security audit or commit/push/deployment/Phase 16 work performed.
- Next recommended task: final review and live browser QA.
