# Latest Session — Phase 5B: Chrome MV3 extension & Phase 5A review fixes

**Date:** 2026-12-17. **Outcome:** COMPLETE for Phase 5B; all checks green.

## What changed

- **Web review fixes:** `VaultItemsService` includes `envelopeJson` when mapping decrypted items so `deleteItem` sends the original ciphertext envelope; Markdown preview returns DOMPurify sanitized output directly (even empty) and fallback sanitization is fail-closed. Added regression specs (web tests now 38).
- **New `apps/extension` (`@workdesk/extension`):**
  - MV3 `manifest.json` with `activeTab`, `contextMenus`, `storage`; ES-module service worker; popup action; loopback host permissions.
  - Popup quick capture: configurable API Base URL, sign-in via `@workdesk/api-client` (token in `chrome.storage.session` only), vault passphrase unlock in memory via `@workdesk/crypto`, Save current tab (`http(s)` validation), Capture note, Capture task, pending queue UI and Flush queue.
  - Background service worker: restart-safe right-click menus for link, selection note and page captures queued in `chrome.storage.local`; badge count updated from storage.
  - Encryption: captures encrypt as `vault-record` envelopes before `/api/v1/sync/push`; signed-out/locked/offline captures stay local in the pending queue until encrypted flush.
  - `esbuild` build to gitignored `apps/extension/dist/`; 10 extension tests for URL validation, payload builders, queue persistence/dedup/flush.
- Added `esbuild 0.28.2` and `@types/chrome 0.3.10`; added TypeScript 6 peer allowance in `pnpm-workspace.yaml` for `openapi-typescript`; updated lockfile and extension README.
- `apps/api/`, `packages/crypto/`, `packages/api-client/` untouched.

## Exact command results

| Command | Result |
| --- | --- |
| `pnpm format:check` | **PASS** — exit 0 |
| `pnpm lint` | **PASS** — exit 0 |
| `pnpm typecheck` | **PASS** — 8/8 tasks |
| `pnpm build` | **PASS** — 6/6 tasks; extension popup 602.9 kB, background 7.4 kB; web initial 484.61 kB |
| `pnpm exec turbo run test --force` | **PASS** — 12/12 tasks, 0 cached |
| `dotnet test apps/api/WorkDesk.sln` | **PASS** — 65 unit + 9 integration |

Test totals: config 4, api-client 8, crypto 27, extension 10, web 38, api 65 unit + 9 integration.

## Notes / limitations

- Extension host permissions cover loopback only; custom API hosts need manifest updates. Vault bootstrap creation is done in the web app; popup unlock requires an existing bootstrap.
- Pending queue drafts live in `chrome.storage.local` until encrypted on flush; nothing plaintext is sent to the API.
- No live Chrome load or E2E test yet; extension logic is unit-tested with `node:test`.
- `dotnet` requires `C:\Program Files\dotnet` prepended to PATH on this machine.
- Stopped before Phase 6 pending review, commit and push.
