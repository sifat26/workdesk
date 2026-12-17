# 2026-12-17 — Phase 10: Smart Capture Studio & BYOK AI Assistant

**Outcome:** COMPLETE for Phase 10; verification green.

## Changes

- Added pure capture helpers in `core/capture-utils.ts` (clamping, normalization, arrow geometry, in-place pixelation redaction, safe timestamped filenames) and `core/capture-utils.spec.ts`.
- Added `/capture` (`pages/capture/`): click-gated `getDisplayMedia` screen/tab frame capture with immediate track stop, local image file/paste input, highlight/arrow/freehand/blur-redact tools, undo/clear/reset, PNG download, clipboard image copy fallback, optional `MediaRecorder` WebM recording with audio toggle, elapsed timer, downloads and destroy cleanup.
- Added `core/ai-assistant.service.ts` + spec: Gemini and OpenAI-compatible request builders/parsers, strict HTTPS or loopback-HTTP base URL validation, sanitized errors that never echo keys, in-memory key cleared on `VaultSessionService.onLock()`, and prompt builder.
- Added `/assistant` (`pages/assistant/`): provider/model/key/base-URL config, prompt templates and custom instruction, pasted text input, Knowledge Hub note picker requiring title + character-length confirmation, explicit confirm-send panel, response display/copy with 20s clipboard auto-clear, and save response as encrypted Knowledge Hub note. Never reads Vault secrets, Autofill profiles or Clipboard Manager data.
- Added lazy `/capture` and `/assistant` routes, `NAV_ITEMS` entries and `LucideCamera`/`LucideBot` icons; added 11 focused Vitest specs (web total 95 tests / 20 files).

## Verification

- `pnpm format:check`: PASS
- `pnpm lint`: PASS
- `pnpm typecheck`: PASS (8/8 tasks)
- `pnpm build`: PASS (6/6 tasks; web initial 582.28 kB; capture 27.99 kB, assistant 28.39 kB lazy chunks)
- `pnpm exec turbo run test --force`: PASS (12/12 tasks, 0 cached; rerun with `C:\Program Files\dotnet` on PATH)
- `dotnet test apps/api/WorkDesk.sln`: PASS (81 unit, 9 integration)
- Test totals: config 4, api-client 8, crypto 27, extension 10, web 95 (20 files), api 81 unit + 9 integration.

## Limitations / follow-ups

- Capture Studio relies on browser display-capture/media APIs and stays local; no upload, OCR or cloud storage.
- AI Assistant is opt-in BYOK and non-streaming; responses are never saved or sent automatically.
- Pre-existing mojibake in committed `app.routes.ts` titles was left untouched; new Phase 10 files are clean UTF-8.
- No browser/Playwright E2E run; `apps/api/`, `packages/`, `apps/extension/`, `infrastructure/vps/` untouched.
- Stopped for review, commit and push.
