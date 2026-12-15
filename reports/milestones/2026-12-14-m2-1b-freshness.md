# M2.1b history freshness review, 2026-12-14

The [v46 recovery model](2026-12-14-m2-1b-recovery.md) accepts a Boolean assertion that history is current. The [v47 test](evidence/2026-12-08-m2-1b-next-attempt/freshness-v47-20261214-a1/Test-Freshness-v47.ps1) shows why comparing two restored copies cannot establish that assertion. After the issuer advanced from Issued to Claimed, the old snapshot and its cached record still matched. Supplying the cache as the authority led to Reconcile. Comparing again against the updated record produced Hold. Reconcile closes the attempt for accounting and grants no execution permission.

## Evidence needed

A future controller needs an independently current record from the issuing authority that survives restoration of the local copy. The record must identify the issuer and its history epoch, revision, controller generation, approval, attempt, phase and retained approval and ID history. Changes to that history must advance the revision. Comparing the expected revision and replacing the owner must be one serialized operation. An earlier successful read can become stale before replacement. If the authority cannot establish continuity, keep the attempt on hold.

The existing receipt digest binds bytes. A matching digest, local timestamp or preserved report cannot rule out a later transition. No independent current record was established in this review. The test uses a fixed issuer, epoch, revision and first approval, in-memory records and sequential calls. It assumes the authority is trusted and the comparison and update are serialized. It supplies no durable storage, real restart, concurrent exclusion or protection against both histories being restored together. Next, assess whether the existing controller design can supply an independent record and serialized replacement within the current scope.

## Verification

The [55 checks](evidence/2026-12-08-m2-1b-next-attempt/freshness-v47-20261214-a1/tests-v47.json) include three controls, 22 authority record cases, 22 incomplete local histories, three timing checks and five recovery checks. Successful replacement advances the modeled revision and generation, closes the slot and prevents reuse of the old snapshot.

Ran `powershell.exe -NoProfile -File` on Test-Freshness-v47.ps1 including the pinned 107 v46 and 182 v45 checks. Git status, log, `git --no-optional-locks diff --check`, Get-FileHash and sequential Measure33 measurements support the [preservation record](evidence/2026-12-08-m2-1b-next-attempt/freshness-v47-20261214-a1/preservation-v47.json). Added this report, script, results and record. Appended [status](../../docs/CURRENT_STATUS.md) and [handoff](../latest-session.md). No deletions or product changes.

Product tests, lint, typecheck, build, database and browser checks were NOT RUN. No candidate execution. Runtime stays disabled. M2.1b remains PARTIAL with 0/84 normal and 0/9 failure browser cases.
