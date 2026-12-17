# 2026-12-17 — Phase 8: Modules upgrade (Toolbox, Tasks, Links, Knowledge)

**Outcome:** COMPLETE for Phase 8; verification green.

## Changes

- Added 5 Dev Toolbox utilities (URL encode/decode + query params, Regex tester, Unix timestamp converter, Color converter + WCAG contrast, SQL formatter) with UI tabs, copy buttons and inline errors.
- Extended task payloads with subtasks, recurrence and project (backward-compatible defaults); inline subtask add/toggle/delete with progress, recurring next-occurrence creation on completion, project filtering, optional explicit-click browser reminders for tasks due today.
- Added Link Manager JSON/Netscape HTML export and strict import (HTML escaping, http(s)-only validation, duplicate skipping) saving via `VaultItemsService.createLink`.
- Added Knowledge Hub `.md` download with safe filename sanitization, counted tag filter chips with clear action, note duplication, word/character count, and read-only Markdown code/block styling.
- Added specs covering new toolbox utilities, task persistence/backcompat/recurrence, link import/export, and filename sanitization; web total 72 tests across 15 files.
- Disabled Angular CLI disk cache in `apps/web/angular.json` to keep generated cache files out of linting.

## Verification

- `pnpm format:check`: PASS
- `pnpm lint`: PASS
- `pnpm typecheck`: PASS (8/8 tasks)
- `pnpm build`: PASS (6/6 tasks; web initial 526.31 kB)
- `pnpm exec turbo run test --force`: PASS (12/12 tasks, 0 cached)
- `dotnet test apps/api/WorkDesk.sln`: PASS (81 unit, 9 integration)

## Limitations / follow-ups

- Notification permission is requested only on explicit button click; due-today check uses local date.
- Syntax styling is CSS-based for read-only Markdown code blocks (no tokenizer).
- No browser IndexedDB/Playwright E2E run; backend/packages/extension/VPS untouched.
