# Phase 14 - Universal Search, Workspace Upgrades & Repo Polish

**Date:** 2026-12-18 local.
**Outcome:** implementation and all six required automated checks COMPLETE; review pending.

## Goal and scope

Implement the final feature and polish wave inside `apps/web/`, root `README.md`, and the three permitted status/milestone reports with no backend, extension, shared-package, infrastructure, dependency, schema or API changes. Starting worktree contained pre-existing uncommitted Phase 14 edits in `apps/web/src/app/core/vault-items.service.ts` and `apps/web/src/app/pages/knowledge/knowledge.ts`; those changes were preserved, hardened and completed rather than reverted.

## Implemented behavior

### Universal `Ctrl+K` content search

- `core/universal-search.service.ts` exposes pure `searchWorkspace`, `groupSearchResults`, types and injectable `UniversalSearchService`.
- Navigation routes from `NAV_ITEMS` are always returned. Empty queries show all routes; non-empty route matching includes label/description/path.
- Decrypted content is added only when `AuthService.status() === 'authenticated'`, a user exists, and `VaultSessionService.unlocked()` is true. Opening the palette triggers a single-flight refresh of Notes/Links/Tasks, secrets and autofill profiles (waiting for auth initialization while loading); errors are contained.
- Search fields: Notes (title, tags, markdown), Links (title, canonical URL hostname, collection, tags), Tasks (title, project, tags), Autofill profiles (label and category label/internal), Vault secrets (title, kind label/internal kind, username/provider and tags only). Search snippets/subtitles use only those safe fields; Vault notes, URL/host/SSID/service, custom fields, password history, passwords, API keys, private keys, passphrases, recovery codes and secret note content are never searched or displayed. Tokens are matched case-insensitively in fields plus title/project/collection/tags as applicable.
- Group order is `Pages`, `Notes`, `Links`, `Tasks`, `Vault`, `Autofill`; content groups are capped at top 5; pages match cap at 5 for non-empty queries. Results sort recent content first within groups.
- Command palette renders grouped options with icons and subtitles, uses `interpolation` only (no untrusted HTML), supports ArrowUp/ArrowDown wrap, Enter, Escape and click, and navigates content to `/knowledge?item=`, `/links?item=`, `/tasks?item=`, `/vault?item=` or `/autofill?item=` with `encodeURIComponent(id)`.
- Each module reacts to `?item=<id>`: Knowledge, Links and Tasks use `ActivatedRoute.queryParamMap`; Vault and Autofill use `Router` NavigationEnd + current URL. Matching items clear relevant filters/search, open/edit the item and highlight its card/editor. Knowledge/Links/Tasks also apply after reload or sync.

### Knowledge Hub

- Paste handler on the Markdown editor reads image clipboard files and falls back to file selection. Strict shared `validateNoteAttachment` checks claimed MIME matches strict `data:image/(png|jpeg|webp);base64,`, valid base64/padding, decoded byte size and data URL length <= 256 KiB, max 4 per note, bounded id/name without control characters, unique ids after normalization.
- Thumbnails use validated `[src]` data URLs; users can remove attachments or open an accessible lightbox (backdrop, close button, Escape). `editNote`, `saveNote`, `duplicateNote` preserve validated attachments; legacy notes without `attachments` normalize to `[]`. Attachments remain inside the encrypted note envelope.
- Local PDF pane: strict `application/pdf` MIME (or empty type with `.pdf` name), constructs a new `application/pdf` Blob before `URL.createObjectURL`, binds only that Blob URL as `SafeResourceUrl` in an iframe, and revokes on close, replace, new/cancel, save reset and DestroyRef. Discloses 100% local browser-only reading.
- `renderMarkdownPreview` still parses with `marked` and sanitizes with DOMPurify (forbidding scripts/forms/buttons/iframes/svg/styles/event handlers/data attributes; fallback tag stripping if DOMPurify unavailable). After sanitization, DOM APIs wrap each `pre > code` with a `.code-block` header, allowlisted language badge (`[a-z0-9+#._-]{1,32}`) and Copy button; code text is never re-inserted as HTML. The component binds the already-sanitized result through `DomSanitizer.bypassSecurityTrustHtml` because Angular's sanitizer strips generated buttons, and event delegation copies `textContent` via Clipboard API with a textarea fallback. No inline handlers or `data-code` duplication.
- Switching from write view to preview refreshes `draftPreview` so programmatically updated Markdown renders immediately.

### Link Manager

- `LinkPayload` / `LinkInput` add backward-compatible `collection?: string` and `readLater?: boolean`; loaded legacy records default to `''` and `false`. Create/update normalize/trims fields and preserve them.
- Links page adds collection input, auto-listed collection filter chips (`All Collections`), Read Later form toggle, All / Favorites / Read Later filter tabs, quick Read Later toggle and card badges. Editing/favorite toggles preserve collection/readLater.
- `link-bookmarks.ts` includes both fields in JSON export, accepts missing fields as legacy defaults on JSON import, escapes custom `COLLECTION`/`READLATER` attributes in Netscape HTML export, parses them back safely on HTML import (URLs still restricted to safe HTTP(S)), and `planLinkImport` carries both into new links. Collection is trimmed and capped at 120 characters on import/normalization.

### Tasks

- `core/task-planning.ts` adds pure UTC-based date parsing/formatting, due-date grouping, task keying and `buildMonthCalendar`/`buildMonthCalendarForDate` returning Sunday–Saturday weeks with `YYYY-MM-DD`, `inCurrentMonth`, `isToday`, and sorted tasks per day (status then priority then title/update/id). Invalid/missing due dates are ignored; year/month bounds validated.
- Immutable `DEVELOPER_TASK_TEMPLATES` provides exactly `Bug Fix`, `Feature Development`, `Code Review`, `Deployment`, `API Testing`, `Research Experiment`, each with title/notes/priority/tags/start subtasks. `applyDeveloperTaskTemplate` returns fresh mutable tag/subtask drafts.
- Tasks page adds List / Calendar toggle, month label, weekday headers, Prev/Today/Next, clickable day cells with task chips/status-priority dots, selected-day highlight and selected-day task panel. Selecting a day pre-fills `quickDueDate` for quick-add; Clear resets it; Today selects today; shifting to a month excluding selected day clears selection/due prefill.
- Template picker in task form supports creating new tasks from a template (including starter subtasks/tags) and editing existing tasks while preserving their subtasks. Existing list filters/search/project and recurrence behavior remain.

### Repo polish

- Root `README.md` now documents the real architecture (`.NET 10 LTS` N-Tier API, `@workdesk/crypto`, `@workdesk/api-client`, Angular 22 + Tailwind v4, Chrome MV3 extension, single-VPS Docker Compose), local development commands (`dotnet run`, web `start`, unpacked `apps/extension/dist`), verification commands and privacy boundaries.
- All `Â·` mojibake in `apps/web/src/app/app.routes.ts` replaced with UTF-8 `·`. Pre-existing Knowledge Hub mojibake (`Â·`, `â€¦`) also cleaned during module edits.

## File inventory

Modified (22):

- `README.md`
- `apps/web/src/app/app.routes.ts`
- `apps/web/src/app/command-palette/command-palette.html`
- `apps/web/src/app/command-palette/command-palette.spec.ts`
- `apps/web/src/app/command-palette/command-palette.ts`
- `apps/web/src/app/core/link-bookmarks.spec.ts`
- `apps/web/src/app/core/link-bookmarks.ts`
- `apps/web/src/app/core/markdown.spec.ts`
- `apps/web/src/app/core/markdown.ts`
- `apps/web/src/app/core/vault-items.service.spec.ts`
- `apps/web/src/app/core/vault-items.service.ts`
- `apps/web/src/app/pages/autofill/autofill.html`
- `apps/web/src/app/pages/autofill/autofill.ts`
- `apps/web/src/app/pages/knowledge/knowledge.html`
- `apps/web/src/app/pages/knowledge/knowledge.ts`
- `apps/web/src/app/pages/links/links.html`
- `apps/web/src/app/pages/links/links.ts`
- `apps/web/src/app/pages/tasks/tasks.html`
- `apps/web/src/app/pages/tasks/tasks.ts`
- `apps/web/src/app/pages/vault/synced-vault.html`
- `apps/web/src/app/pages/vault/synced-vault.ts`
- `apps/web/src/styles.css`

Created (4):

- `apps/web/src/app/core/task-planning.ts`
- `apps/web/src/app/core/task-planning.spec.ts`
- `apps/web/src/app/core/universal-search.service.ts`
- `apps/web/src/app/core/universal-search.service.spec.ts`

Reports updated/created (3):

- `docs/CURRENT_STATUS.md`
- `reports/latest-session.md`
- `reports/milestones/2026-12-18-universal-search-polish-phase14.md`

No files deleted. No backend, extension, shared-package, infrastructure or dependency files changed.

## Verification

| Exact command | Result |
| --- | --- |
| `pnpm format:check` | **PASS**, exit 0; all matched files conform |
| `pnpm lint` | **PASS**, exit 0; zero warnings |
| `pnpm typecheck` | **PASS**, 8/8 tasks, 7 cached; web app + spec TypeScript checks passed |
| `pnpm build` | **PASS**, 6/6 tasks, 5 cached; fresh Angular production build |
| `pnpm exec turbo run test --force` | **PASS**, 12/12 tasks, 0 cached, 1m49.351s |
| `dotnet test apps/api/WorkDesk.sln` | **PASS**, 81 unit + 9 integration, zero failed/skipped |

Forced totals: config **4**, api-client **8**, crypto **27**, extension **117**, web **199 across 27 files**, API **81 unit + 9 integration**. Web grew from 172 to 199 tests (+27). Focused Phase 14 selection: `ng test --watch=false --include=...` for universal search, command palette, vault-items, markdown, link-bookmarks and task-planning passed **43/43 tests across 6 files**. Existing Turbo warning about unmapped API build outputs remains; API build reports zero warnings/errors. `.NET` PATH included `C:\Program Files\dotnet` for .NET/turbo commands. `git diff --check` passed.

## Limitations and follow-up

- Universal search only searches decrypted data loaded in browser memory after authentication and vault unlock; it does not index locked data, and Vault matching deliberately excludes every secret value and non-allowlisted field. Content results cap at 5 per group; empty queries show all routes. Search does not persist query history.
- Knowledge attachments are rejected rather than recompressed when over 256 KiB; only strict PNG/JPEG/WebP base64 data URLs pass. Attachments are decrypted in browser memory inside the encrypted note envelope, never uploaded as plaintext. Local PDF rendering depends on the browser PDF viewer. Copy fallback uses deprecated `document.execCommand` only when Clipboard API fails.
- Link HTML custom attributes are WorkDesk extensions and may be ignored by other bookmark managers; JSON preserves both fields. Task calendar `isToday` recomputes on change, not at midnight, uses UTC grid arithmetic with local today key, and has no drag/reschedule or recurring-instance expansion.
- Live Angular browser QA (clipboard permissions, PDF viewer, file picker, responsive layouts, lightbox, query-param selection from palette) was **NOT RUN**. Automated specs use Vitest/Angular TestBed and synthetic DOM data. No independent security audit is claimed.
- Pre-existing extension plaintext capture queue and activity local-storage disclosures remain unchanged. No commit, push, deployment or Phase 15 work was performed.
