# M2.1b - Non-destructive ownership inspection and retained-root drift

**Date:** 2026-12-07 (Asia/Dhaka)  
**Outcome:** Ownership-control implementation **COMPLETE**; retained-root closeout **BLOCKED**. Historical process identities are absent and the exact-root reference query returned zero, but the retained tree has nine content drifts against its historical inventory. No cleanup or browser reuse is authorized.

## Scope

This stage assembled a read-only process identity probe, exact no-follow file checks and an attested inspection bootstrap. It did not terminate processes, delete files, repair the retained tree, launch Chrome, load an extension, grant a directory or execute cryptography. The prior source capsule remains the source-recovery boundary; all existing M2.1b limits remain.

## Implemented controls

Temporary owned task root: \`C:\\Users\\sifat\\AppData\\Local\\Temp\\workdesk-m2-1b-ownership-NNrMFk\`.

The task created and hash-attested:

- A read-only process probe using creation identity, immediate native error capture, zero-wait state classification and guaranteed handle closure.
- The existing hash-verified no-follow file identity source, used without changing it.
- A read-only root inspector checking marker/run identity, historical process identities, exact-root process references, current file hashes/kinds and native no-follow identities.
- A locked bootstrap that verifies every source/input hash before invocation and again afterward.

Historical configuration consumed run \`f6284704-c231-4060-8197-ae5b91f0f9cb\`, 38 process identities, 1,048 inventory entries and nine recorded owned links. The old inventory SHA-256 and no-follow source hash were reverified before use.

## Control validation

The synthetic/non-destructive control suite passed **16 cases / 25 assertions**. It covered live and different process identities, PID-zero rejection, absent/error 87, access denied, unknown errors, query/wait/close failure classification, exhausted budget, exclusive file identity, actual sharing error 32, wrong entry kind, junction target mismatch and handle release. No process was signaled and no file was deleted.

## Retained-root inspection

- Source and marker verification passed.
- Historical process identities: **38/38 historical-identity-exited-pid-absent**.
- Exact-root process references: **0**.
- The sandbox CIM attempt was blocked by host access. The same read-only attested inspection was retried outside the sandbox and reached current inventory verification.
- Verification stopped on \`probe\\src\\page\\page.ts\`: historical bytes **11,669**, current bytes **14,138**; historical SHA-256 \`821565926c3261be3e00a44f8e242da50538fc1fd1b66556b4ea5c266e873fe8\`, current SHA-256 \`0bef746bba2bf62cca8a283f83fdf19f490dc15d76e97170b91243aaf8882788\`.
- A separate read-only comparison found **nine changed files**, including generated page bundles, MV3 HTML, the corrected page source and related assets. No missing files were found.

Because current bytes no longer match the historical inventory, full current exclusive/no-follow proof was not reached. The retained root remains present and untouched. Historical recovery eligibility is not current cleanup proof. The compact closeout evidence preserves the exact drift list and result hashes.

## Actual validation

| Category | Result |
| --- | --- |
| Process/no-follow control suite | **PASS: 16 cases / 25 assertions** |
| Source/manifest pre/post identity | **PASS** |
| Historical process identity inspection | **PASS: 38 absent** |
| Exact-root process references | **PASS: 0** |
| Current inventory comparison | **BLOCKED: nine changed files** |
| Full-tree no-follow/exclusive proof | **NOT RUN after drift** |
| Cleanup/removal | **NOT RUN; zero deletions** |
| Process termination/signaling | **NOT RUN; zero signals** |
| Browser / MV3 / lifecycle / cryptography | **NOT RUN** |
| Main installation/tests/format/lint/typecheck/build/PostgreSQL | **NOT RUN** |
| Linux / hosted CI | **NOT RUN** |

The first sandbox inspection stopped with a CIM access error before root-reference data. The approved unsandboxed retry was read-only and reached the content-drift blocker. These are inspection outcomes, not application test failures.

## Decision and next task

The retained root is **ineligible for cleanup or browser reuse** because its content differs from the inventory used to authorize ownership. Do not restore historical bytes into it, run the old runner against it, remove it, signal saved identities or treat zero current references as sufficient.

The next operational task is a fresh, uniquely owned run created from the verified source capsule, with a new marker, inventory and attested companion set. It must pass source integrity, current process/reference checks, exact inventory and no-follow proof before any browser work. The retained drifted root stays as immutable evidence. M2.1b remains incomplete; M2.2 and product crypto adoption remain unapproved.

## Repository changes

Modified:

- docs/CURRENT_STATUS.md
- docs/DECISIONS.md
- docs/M2_IMPLEMENTATION_PLAN.md
- reports/latest-session.md

Created:

- this report
- compact closeout evidence

No repository files were deleted. Main application/dependency/lockfile/compiler/schema/CI files were not changed. Nothing was staged, committed or pushed.

Main tests, formatting, lint, typecheck and build were not run. Targeted documentation/preservation check: **PASS**, 46 Markdown files / 692 local links / 11 heading fragments, 105 baseline files unchanged; four modified / two created / zero deleted, index empty. Raw `git diff --check` exits **2** on inspected Markdown hard-break spaces; no blanket suppression or unrelated formatting was applied.
