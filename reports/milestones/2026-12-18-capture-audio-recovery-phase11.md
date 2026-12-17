# 2026-12-18 - Phase 11: Capture Audio & Vault Recovery

**Outcome:** implementation and required automated verification COMPLETE within the approved web-only scope; review pending. Verification ran 2026-12-17 UTC (2026-12-18 local).

## Behavior

- Capture has separate system/tab and microphone toggles. Display capture requests selected system audio; microphone acquisition requests echo cancellation and noise suppression. Both inputs feed an AudioContext destination when present, a single input is used directly, and missing/denied audio falls back with a nonfatal notice. Stop/error/destroy stops every input/output track and closes the context; aborted permission acquisitions clean up late results.
- MediaRecorder pause/resume checks recorder state; elapsed time counts active intervals only. Text annotation creates a clamped, readable pill with contrasting background, included in undo, clear, PNG export and image copy.
- Recovery helpers generate 32 random bytes with `crypto.getRandomValues`, format `WDK1` plus 16 uppercase four-hex groups, parse case-insensitive dash/space variants, reject malformed input, and produce a printable offline Recovery Kit.
- Recovery generation requires an unlocked signed-in vault. Existing crypto wraps the unchanged master key under recovery bytes with purpose `vault-root-wrap`, vault ID bound to the account, object ID `vault-master-key-recovery`, key ID `vault-recovery-key`, epoch 1. Only `{ version: 1, wrappedKeyEnvelope }` is added inside opaque `vaultKdfParamsJson.recovery`; legacy metadata and password wrapper remain compatible.
- Recovery requires a signed-in locked vault. It authenticates the recovery envelope, validates a 32-byte master key, generates a fresh salt, derives the new wrapping key using existing Argon2id13 `KDF_INTERACTIVE`, and uploads the new password wrapper while preserving recovery metadata and unrelated metadata. Existing records remain readable. No backend migration or HTTP contract change.
- Reusable Recovery Key panel appears in synced Vault and Settings, with status, confirmed rotation, one-time key display, Copy, `.txt` kit download, and hide. Locked Vault has a collapsible recovery form with passphrase confirmation and clear inline errors. Inputs/revealed keys clear on attempts/hide/lock/destroy; delayed completions cannot reveal cleared keys or unlock a changed session.
- No plaintext master key, recovery key or passphrase goes to the server or localStorage. Owned temporary mutable key buffers are zeroed on lock/session cleanup and in finally blocks, including pending network operations. Existing shared crypto algorithms are reused unchanged.

## File Inventory

Created:

- `apps/web/src/app/core/capture-audio.ts`
- `apps/web/src/app/core/capture-audio.spec.ts`
- `apps/web/src/app/core/recovery-key.ts`
- `apps/web/src/app/core/recovery-key.spec.ts`
- `apps/web/src/app/shared/vault-recovery-panel.ts`
- `apps/web/src/app/shared/vault-recovery-panel.html`
- `apps/web/src/app/shared/vault-recovery-panel.spec.ts`
- `apps/web/src/app/pages/vault/synced-vault.spec.ts`
- `reports/milestones/2026-12-18-capture-audio-recovery-phase11.md`

Modified:

- `apps/web/src/app/core/capture-utils.ts` and `capture-utils.spec.ts`
- `apps/web/src/app/core/vault-session.service.ts` and `vault-session.service.spec.ts`
- `apps/web/src/app/pages/capture/capture.ts` and `capture.html`
- `apps/web/src/app/pages/vault/synced-vault.ts` and `synced-vault.html`
- `apps/web/src/app/pages/settings/settings.ts` and `settings.html`
- `docs/CURRENT_STATUS.md`
- `reports/latest-session.md`

Deleted: none. Dependencies, backend, shared crypto/client, extension and deployment files unchanged.

## Commands And Results

- `pnpm exec prettier --write` on Phase 11 TypeScript/templates: PASS; existing Angular template formatting retained to avoid unrelated churn.
- Focused `ng test --watch=false --include=...` runs: recovery helper/service 20/20, capture helper/audio 23/23, recovery UI 10/10. Early recovery UI test development replaced an unsupported relative `vi.mock` with browser API spies; final suites pass.
- Scoped ESLint, web typecheck and Angular template compilation: PASS.
- `pnpm format:check`: PASS, exit 0.
- `pnpm lint`: PASS, exit 0, zero warnings.
- `pnpm typecheck`: PASS, 8/8 tasks (7 cached; web fresh).
- `pnpm build`: PASS, 6/6 tasks (5 cached; web fresh). Initial web bundle 591.91 kB; capture lazy chunk 36.14 kB.
- `pnpm exec turbo run test --force`: PASS, 12/12 tasks, 0 cached. Web 136 tests across 24 files; config 4, API client 8, crypto 27, extension 10, API 81 unit + 9 integration.
- `dotnet test apps/api/WorkDesk.sln`: PASS, 81 unit + 9 integration, 0 failed/skipped. `C:\Program Files\dotnet` included on PATH for required commands.
- After removing unrelated HTML formatting churn, repeated `pnpm build`: PASS (6/6); focused recovery UI tests: PASS (10/10 across 2 files).
- `git diff --check`: PASS. Final `git status --short --untracked-files=all`: exactly 18 files inside `apps/web/` plus the three permitted docs/reports. `docs/CURRENT_STATUS.md`: 65 lines; `reports/latest-session.md`: 30 lines.

## Risks And Follow-up

- The existing unconditional bootstrap PUT has no revision/ETag. Concurrent updates on different clients can overwrite a passphrase reset or restore an earlier recovery wrapper. Update on one device at a time; atomic multi-client protection needs a future separately approved API change.
- Rotation immediately replaces the old wrapper. If its PUT commits but the response is lost or the vault locks before key display, the replacement kit may be unavailable. The service reports an unconfirmed update; unlock with the existing passphrase and generate/save another kit before relying on recovery. This limitation follows the requested one-wrapper contract; no staged/atomic recovery-key retirement is claimed.
- Recovery Kits are intentional plaintext downloads and clipboard copy is best effort. JavaScript strings and browser memory cannot guarantee complete erasure. Rotation does not revoke old ciphertext/metadata copies already obtained by another party.
- Browser/system audio support varies with the selected source. Live microphone/system-audio capture, permission-indicator testing and browser E2E: NOT RUN. Automated media tests use browser API doubles.
- Independent recovery protocol/security audit: NOT RUN. Tests establish the stated client/server data flow, not a whole-product security certification.
- Historical broad architecture/API/schema docs still contain pre-pivot text; actual Angular/.NET code and current status were used. Those docs remain untouched under this task's scope.
- Next recommended task: review these changes, then manual browser capture/recovery acceptance before committing and pushing. No Phase 12 work started; no commit or push performed.
