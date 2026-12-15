# M2.1b single-use review, 2026-12-14

Two independent [v38 readers](evidence/2026-12-08-m2-1b-next-attempt/ack-reader-v38-20261214-a1/AckReader-v38.cs) each confirmed the same synthetic acknowledgment. The [v43 harness](2026-12-14-m2-1b-combined.md) returned Partial both times and rejected a second Finish on each instance. The consumed flag belongs to the reader. Recreating a reader loses that state.

## Controller model

The [offline test](evidence/2026-12-08-m2-1b-next-attempt/lifecycle-v44-20261214-a1/Test-Lifecycle-v44.ps1) models one controller serializing all calls. It removes an issued attempt from a private set before constructing a reader. An absent entry denies the call. The controller never restores the entry. A replacement controller starts empty and discards unfinished work. This deliberately sacrifices recovery of a valid result if interrupted, even after validation. A future run would need a fresh attempt, independent authorization and funding reconciliation. This model does not permit retrying receipt creation.

The [46 checks](evidence/2026-12-08-m2-1b-next-attempt/lifecycle-v44-20261214-a1/tests-v44.json) include the two reader controls and four assertions for each of 11 scenarios. An unknown attempt leaves the issued grant intact. The first call stops after claim, reader creation, partial frame, full frame, EOF, supervisor exit, acknowledgment or validation, or reaches timeout, contradictory runner exit or normal completion. Only normal completion returns Partial. All 11 retries and all 11 calls against empty replacement controllers were denied.

Each scenario starts independently with a fixed fixture ID. The model assumes one issuer, no ID reuse and no restoration from evidence. A second issuer or reissued ID could authorize another reader. Replacement uses an empty set in the same process. Actual restart, concurrency, durable state, transport identity and isolation remain unverified. Next, review where a future controller would issue attempts and prevent duplicate issuance across owners.

## Verification

Ran `powershell.exe -NoProfile -File` on Test-Lifecycle-v44.ps1, including the pinned v43 and v42 suites (1,630 and 1,021 checks). Git status, log, `git --no-optional-locks diff --check`, Get-FileHash and sequential Measure33 checks support the [preservation record](evidence/2026-12-08-m2-1b-next-attempt/lifecycle-v44-20261214-a1/preservation-v44.json). Added this report, test, results and record. Appended [status](../../docs/CURRENT_STATUS.md) and [handoff](../latest-session.md). No deletions or product changes.

Product tests, lint, typecheck, build, database and browser checks were NOT RUN. No candidate execution. M2.1b remains PARTIAL with 0/84 normal and 0/9 failure browser cases. Runtime stays disabled.
