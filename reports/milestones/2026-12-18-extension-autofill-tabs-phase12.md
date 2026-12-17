# Phase 12 - Extension Autofill, Tabs & Translation

**Date:** 2026-12-18 local (checks 2026-12-17 UTC).
**Status:** implementation and required automated verification COMPLETE; review pending. Live Chrome/provider acceptance NOT RUN.
**Starting point:** `7b4f026 Phase 11 implemented`; clean working tree before this task.

## Scope and result

Implementation stays within `apps/extension/`; durable outputs are limited to `docs/CURRENT_STATUS.md`, `reports/latest-session.md` and this report. No changes to web, API, crypto/API-client packages, VPS infrastructure, dependencies, schema or API contracts. No commit, push, deployment or Phase 13 work.

The existing popup already signed in, unlocked a memory-only master key, captured links/notes/tasks and used a plaintext local pending queue when locked/offline. Phase 12 reuses those contracts and the existing web-compatible encrypted login/profile payloads. Older broad architecture/API documents contain pre-pivot proposals; verified source, generated API client and ADR-037 determine current behavior.

## Implemented behavior

- Autofill scans only after clicking Scan active page, using `activeTab` + `chrome.scripting.executeScript` in the top frame. It reads labels/attributes, never existing control values. No persistent content scripts, all-URL injection or polling.
- Compatible `secret` records with `kind: login` or `autofill_profile` decrypt in caller-owned popup memory with the existing authenticated vault-record envelope context. Sync pagination handles updates/tombstones, skips corrupt envelopes, bounds pages and rejects nonadvancing cursors. Lock/failure clears records; late work cannot restore them.
- Login suggestions match the saved host or its descendants, reject malformed/credential URLs and lookalikes, and show HTTPS-to-HTTP warnings. Profiles map semantic labels/autocomplete/name/id/placeholder, including Mobile, Portfolio and companyName. Unsupported, hidden, disabled, readonly, OTP/payment and new/confirmation-password controls are excluded.
- Every fill uses a visible field preview with masked passwords and explicit Confirm & Fill. Active tab ID and exact URL are checked again; injection targets the scanned document ID, with no fallback. The serialized function validates all selected controls before writing, uses native setters and bubbling input/change, checks later event-driven mutations and never submits.
- Fake mode generates coherent synthetic profile/login identifiers using reserved example.test addresses and visibly warns about development use. It excludes passwords and still requires preview/confirmation. This generator is not a credential generator.
- Load open tabs synchronously requests optional tabs permission; current-window web URLs are canonicalized, fragments removed and duplicates filtered. A checkbox list supports optional tags/collection-as-tag and sequential save through existing encrypted delivery or pending queue. The UI explicitly warns that locked/offline URLs/titles/tags remain plaintext locally until unlock/flush.
- Translate selection context menu stores at most 20,000 characters plus timestamp in chrome.storage.session. Freshness is 15 minutes; session data is reread on badge events, with fresh T taking priority over queue count. Opening the popup consumes the selection and opens Translate without sending it. Freshness is evaluated on access, not by a cleanup timer.
- Explicit Translate requests provider-origin access from the click gesture and calls Gemini or OpenAI-compatible endpoints with Bengali default and optional English technical-term preservation. Prompts identify source as untrusted and request exact code preservation. HTTPS or literal loopback HTTP only; credentials/query/fragment in base URLs are refused. API keys travel only in auth headers, requests refuse redirects/ambient credentials/cache/referrer, errors discard raw provider bodies and cancellation combines caller signal with a 60-second timeout.
- Provider keys and translation input/output remain in popup memory and clear on lock/close; selected text temporarily uses session storage as described above. No vault-record picker or automatic vault-to-AI path exists. Page scripts can read any values deliberately filled; arbitrary user-pasted text is the user's explicit provider disclosure.
- Manifest adds scripting, optional tabs/provider hosts and self-only wasm-unsafe-eval for existing bundled libsodium WASM. No remote executable code or new dependency. Popup visibility styling respects hidden panels. Pending operations are invalidated on lock/close, including delayed selection restore and failed scans.

## File inventory

Modified existing files:

- `apps/extension/manifest.json` - permissions and bundled-WASM CSP.
- `apps/extension/popup.html` - Autofill, Open tabs, Translate panels, previews and privacy notices.
- `apps/extension/popup.css` - tool navigation, hidden state, previews/checklists and warnings.
- `apps/extension/src/popup.ts` - controller wiring and lock/close/unlock lifecycle guards.
- `apps/extension/src/background.ts` - restart-safe selection context menu and badge event handling.
- `apps/extension/src/core/chrome-storage.ts` - session-aware translation/queue badge precedence.
- `docs/CURRENT_STATUS.md` - verified Phase 12 state, totals and limits.
- `reports/latest-session.md` - current task handoff.

Created files:

- `apps/extension/src/autofill-matcher.ts` - URL/semantic matching and synthetic values.
- `apps/extension/src/page-autofill.ts` - independently serializable scan/fill functions.
- `apps/extension/src/core/autofill-vault.ts` - compatible memory-only record decryption/loading/clearing.
- `apps/extension/src/popup-tools.ts` - explicit popup workflows and async lifecycle guards.
- `apps/extension/src/tabs-and-translate.ts` - tab/selection/provider validation and requests.
- `apps/extension/test/autofill-matcher.test.ts` - domain, semantics, exclusions and fake data.
- `apps/extension/test/page-autofill.test.ts` - serialized scan/fill, native events, preflight and mutation checks.
- `apps/extension/test/autofill-vault.test.ts` - real authenticated crypto, compatibility, pagination and clearing.
- `apps/extension/test/popup-tools.test.ts` - explicit clicks, masked preview/exact document, lock/navigation/selection races and provider nonpersistence.
- `apps/extension/test/tabs-and-translate.test.ts` - tab filtering, request/prompt safety, provider parsing/errors, cancellation and background lifecycle.
- `reports/milestones/2026-12-18-extension-autofill-tabs-phase12.md` - this report.

Deleted files: none. Generated ignored `apps/extension/dist/` contains background.js, popup.js, popup.html, popup.css and manifest.json; generated output is not staged/tracked.

## Validation evidence

| Category | Command actually run | Result |
| --- | --- | --- |
| Format | `pnpm format:check` | PASS, exit 0 |
| Lint | `pnpm lint` | PASS, exit 0 |
| Typecheck | `pnpm typecheck` | PASS, 8/8 tasks; 6 cached |
| Build | `pnpm build` | PASS, 6/6 tasks; 5 cached; extension freshly built to dist |
| Tests | `pnpm exec turbo run test --force` | PASS, 12/12 tasks; 0 cached; extension/web/API builds rerun |
| API tests | `dotnet test apps/api/WorkDesk.sln` | PASS, 81 unit + 9 integration, zero skipped |
| Whitespace | `git diff --check` | PASS |

`.NET` commands used `C:\Program Files\dotnet` prepended to PATH. Forced test run totals: config 4, API-client 8, crypto 27, extension 61, web 136 across 24 files, API 81 unit + 9 integration. Extension increased from 10 to 61 counted cases; no failures/skips. Existing Turbo warning about missing declared API build outputs remains; API build itself passed with zero warnings/errors.

Additional focused commands actually run during implementation: `pnpm --filter @workdesk/extension typecheck`, `pnpm --filter @workdesk/extension test`, `pnpm --filter @workdesk/extension test:compile`, extension `pnpm build`, scoped `pnpm exec eslint ... --max-warnings 0`, scoped `pnpm exec prettier --check ...`, and targeted `pnpm exec prettier --write ...` all passed in their final runs. Focused `node --test build/test/test/popup-tools.test.js` passed 15 counted cases; tabs-and-translate focused suite passed 16. Early matcher/test-double compile assertions were corrected before the final forced run.

## Limits and review handoff

- Live unpacked Chrome installation/rendering, permission prompts, actual service-worker suspension, activeTab/document injection, WASM CSP and provider CORS/network QA: NOT RUN. Automated tests exercise serialized page functions and minimal DOM/Chrome doubles; they do not establish live browser compatibility.
- No iframe/shadow-root support; numeric inputs and sensitive form classes are conservatively excluded. Site-controlled labels may mislead heuristics, so preview is mandatory; filled values become available to that site. JS strings cannot be reliably zeroized; mutable master-key/plaintext byte buffers are wiped, references/UI are cleared best effort.
- Existing capture queue persists plaintext drafts locally until successful flush; this is explicitly disclosed and never stores decrypted credentials/profiles or provider keys. New tab saves reuse this behavior, including plaintext fallback after an online save failure. No new encryption guarantee for the queue is claimed.
- HTTP IPv6 loopback URLs validate, but ::1 host permission is undeclared because Chrome match-pattern support was not established. Use localhost/127.0.0.1. Optional HTTPS grants are origin-scoped on click; Chrome match patterns do not restrict ports. No actual provider quality/technical-term preservation guarantee is established by prompt tests.
- Selection text can remain in session storage after expiry until consumed/browser session end; stale text is ignored. A T badge refreshes on relevant events, with no polling/timer. No independent security audit performed.
- Next recommended task: review this diff and perform live Chrome QA for permissions, vault unlock, login/profile/fake preview+fill, navigation refusal, selected tabs encrypted/queued saves and explicit BYOK translation. Stop here for review; no next milestone started.
