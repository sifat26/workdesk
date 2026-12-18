# Phase 13 - Opt-in Activity Insights

**Date:** 2026-12-18 local; verification 2026-12-17 UTC.
**Outcome:** implementation and all six required automated checks COMPLETE; review pending.

## Goal and scope

Implement local website active-time tracking in the Chrome MV3 extension and an Angular `/activity` dashboard, with explicit consent and no backend schema change. Starting worktree was clean at `050b036` (`Implement Phase 12 of Extension Autofill, Tabs & Translation`). Changes are confined to `apps/extension/`, `apps/web/` and the three permitted status/reports files. No dependency, migration, shared-package or infrastructure change is needed.

## Extension behavior

- Initial state is `enabled: false`. Initial default-off operation does not inspect tabs/windows/idle, create an alarm, or write activity state. The explicit Enable checkbox requests optional `tabs`, `idle` and `alarms` permissions; there is no `history` permission or automatic enable after permission grant.
- Events reconcile exactly one focused active web tab. Incognito windows/tabs, incognito extension contexts, missing privacy/focus metadata, minimized/unfocused windows, non-HTTP(S) pages, user pause and OS idle fail closed. Idle detection uses 60 seconds. A named one-minute alarm exists only while enabled; permission revocation disables tracking.
- Only canonical hostnames and UTC daily durations/categories persist. Titles, paths, full URLs, query strings, fragments, form contents and tokens never enter activity records. Credential-bearing URLs are rejected entirely. IPv4 and bracketed IPv6 hosts are supported.
- All mutations use a serialized worker queue and rehydrate `chrome.storage.local`. The active checkpoint persists there; a nonsensitive `chrome.storage.session` browser-session marker distinguishes worker suspension from browser restart. Browser restart discards offline time. Worker revival accounts a bounded interval only if the same active hostname can still be observed; uncertainty drops the interval.
- Each flush contributes at most five minutes, splits at UTC midnight and caps a source/day at 24 hours. Same-domain tab switching cannot run parallel clocks. Default categories have exact hostname-boundary matching and editable overrides.
- Popup Activity panel provides Enable, Pause/Resume, refresh, UTC today total and top domains, inline category selection, Ignore domain, undo exclusion, 7/30/90-day retention, confirmed Clear, and JSON/CSV exports. Ignoring a host also purges its matching host/subdomain history locally.
- Optional Sync today's summary requires a signed-in unlocked popup and an explicit click. Existing `@workdesk/crypto` encrypts `kind: 'activity_daily'` under the established `vault-record` context before `itemType: 'secret'` is sent through `/api/v1/sync/push`. Only ciphertext and existing routing metadata reach the API. Failure retains local history without sending the summary through the plaintext capture queue. Lock/close/account/key changes invalidate delayed operations before upload.

## Web behavior

- Lazy `/activity` route titled `Activity Insights · WorkDesk`, sidebar navigation, icon and automatic Ctrl+K entry through existing `NAV_ITEMS`. Secure Vault excludes `activity_daily` payloads.
- Activity Insights reads encrypted secret rows through the existing session/sync services while signed in and unlocked, wipes decrypted byte buffers, and keeps parsed activity in memory. Account/lock guards prevent delayed reads or file imports from repopulating a cleared view.
- Extension JSON/CSV imports work offline and signed out. Validation rejects malformed schemas, URLs in hostname fields, invalid dates/categories/source IDs, negative/nonfinite/oversized daily totals, duplicate rows, malformed CSV and oversized inputs. Invalid imports are atomic.
- The shared exchange format is `{version:1,kind:'activity_export',days:[{kind:'activity_daily',version:1,date,sourceId,domains:[{domain,milliseconds,category}]}]}`. CSV columns are `date,sourceId,domain,milliseconds,category`. Source identity remains stable across local clear/disable. Same-source/date snapshots replace rather than add; newest synced records win and synced copies take precedence over imported copies.
- Daily, Monday-based weekly and calendar-month aggregation supplies total active time, unique domains, top category, descending domain bars and category totals. Focus progress counts Development + Research on the selected day; daily warnings use that selected day even when viewing a week/month. Categories describe time, not measured productivity.
- Category preferences use `localStorage['workdesk.activityCategories']`; separate preferences hold goal minutes and domain warning limits. Stored preferences contain hostname keys and labels/limits, never browsing durations or activity snapshots. The dashboard discloses these plaintext keys and lets users remove them.
- Range JSON/CSV downloads use `downloadTextFile`, preserve source/day interchange, apply displayed category overrides and guard CSV formula cells. The dashboard explains imported/synced precedence, UTC dates, local memory cleanup, plaintext downloads and source totals.
- Local Refresh reads the existing ciphertext cache; explicit Sync & Refresh first runs the existing whole-workspace encrypted sync. Imported activity is never queued or uploaded by that action.

## Files

Created extension files:

- `apps/extension/src/activity-tracker.ts`
- `apps/extension/src/activity-background.ts`
- `apps/extension/src/core/activity-sync.ts`
- `apps/extension/src/popup-activity.ts`
- `apps/extension/test/activity-tracker.test.ts`
- `apps/extension/test/activity-background.test.ts`
- `apps/extension/test/activity-sync.test.ts`
- `apps/extension/test/popup-activity.test.ts`

Modified extension files:

- `apps/extension/manifest.json`
- `apps/extension/popup.html`
- `apps/extension/popup.css`
- `apps/extension/src/background.ts`
- `apps/extension/src/popup.ts`
- `apps/extension/test/tabs-and-translate.test.ts` (existing background mock now supports multiple install/startup listeners and inert Activity events)

Created web files:

- `apps/web/src/app/core/activity-insights.service.ts`
- `apps/web/src/app/core/activity-insights.service.spec.ts`
- `apps/web/src/app/pages/activity/activity.ts`
- `apps/web/src/app/pages/activity/activity.html`

Modified web files:

- `apps/web/src/app/app.routes.ts`
- `apps/web/src/app/core/navigation.ts`
- `apps/web/src/app/core/vault-secrets.service.ts`
- `apps/web/src/app/shared/nav-icon.ts`

Reports:

- `docs/CURRENT_STATUS.md`
- `reports/latest-session.md`
- `reports/milestones/2026-12-18-activity-insights-phase13.md`

No files deleted. Generated extension `dist/` and Angular/API build outputs remain ignored.

## Validation

| Exact required command | Result |
| --- | --- |
| `pnpm format:check` | **PASS**, exit 0; all matched files conform |
| `pnpm lint` | **PASS**, exit 0; zero warnings |
| `pnpm typecheck` | **PASS**, 8/8 tasks, 6 cached; fresh extension/web checks plus tooling check |
| `pnpm build` | **PASS**, 6/6 tasks, 4 cached; fresh extension and Angular production builds |
| `pnpm exec turbo run test --force` | **PASS**, 12/12 tasks, 0 cached; 1m47.81s; fresh dependency/API/extension/web builds and tests |
| `dotnet test apps/api/WorkDesk.sln` | **PASS**, 81 unit + 9 integration, zero failed/skipped |

Full forced totals: config **4**, api-client **8**, crypto **27**, extension **117**, web **172 across 25 files**, API **81 unit + 9 integration**. Phase 13 added **56 counted extension cases** (26 engine/runtime, 1 encrypted summary, 29 popup workflow) and **36 web cases**. No failing/skipped cases. Existing Turbo warning about unmapped API build outputs remains; actual API build reports zero warnings/errors. `.NET` PATH included `C:\Program Files\dotnet` for .NET/turbo commands.

Additional actual commands: `pnpm --filter @workdesk/extension typecheck`, `pnpm --filter @workdesk/extension test:compile`, `pnpm --filter @workdesk/extension test`, `pnpm --filter @workdesk/extension build`, `pnpm --filter @workdesk/web typecheck`, `pnpm --filter @workdesk/web test`, `pnpm --filter @workdesk/web build`, focused `node --test --test-timeout=30000 apps/extension/build/test/test/popup-activity.test.js`, scoped `pnpm exec eslint ... --max-warnings 0` and `pnpm exec prettier --write/--check ...` all passed on the final implementation. `git status --short`, `git log --oneline -5`, `git diff --stat` and `git diff --check` were inspected; final scope consists of 25 changed/new paths, no deletions. No custom process harness, byte receipt or hash inventory was created.

## Privacy limits and follow-up

- Local extension activity is plaintext in `chrome.storage.local`; opt-in and hostname minimization do not encrypt this device's history. Downloaded JSON/CSV is plaintext. The UI discloses both boundaries.
- Clear, Ignore and retention apply to local extension history; they cannot recall downloaded exports or delete earlier encrypted server snapshots. Manual sync creates immutable snapshots using the existing secret API; the dashboard deduplicates them for display. Existing server operational metadata remains visible.
- UTC dates are deliberate. Time is an estimate of observed browser activity, not proof of attention/productivity. The five-minute cap limits sleep spikes; worker/browser observation uncertainty can undercount.
- Imported/decrypted web data is memory-only and clears on reload, lock, logout or account change. Hostname category/limit preferences intentionally remain in plaintext browser localStorage until removed. Import limits are disclosed: 5 MiB, 3,660 snapshots, 50,000 rows, 1,000 domains per source/day and 24 hours per source/day. CSV cannot represent empty snapshots.
- Live Chrome installation, permission prompts, actual suspension/restart/idle/window behavior, file downloads, responsive browser rendering and live extension-to-web sync: **NOT RUN**. Automated verification uses standard node:test/Vitest and minimal browser API doubles, plus real shared crypto. No independent security audit is claimed.
- Existing Phase 12 pending link/note/task drafts remain plaintext locally until successful flush; activity summaries never enter that queue. Existing Autofill/Translate limitations remain unchanged.
- Next recommended task: review Phase 13 and run live Chrome/web QA, including default-off, incognito, permission refusal/revocation, pause/idle/blur, sleep/restart, retention/clear and encrypted sync/import equivalence. Stop for review; no commit, push, deployment or Phase 14 work.
