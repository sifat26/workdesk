# M2.1b result compatibility review, v40

The v21 result and closeout receipt are incompatible with the [v39 validator](2026-12-14-m2-1b-receipt-validator.md). A clean Run and a failed Run can both persist BLOCKED. The projection loses the distinction before the reader sees the bytes. A reader cannot reconstruct the original workload reliably from those files.

## Result fields

`Browser104-v21.pending.txt` lines 34, 45, 57, 130, 201 and 246-252 show the source identity, initial fields, outcome and write order. `WriterBindings-v21.ps1` lines 29-38 route the result through `DiagnosticsProjection-v21.ps1` lines 40-86. The [field inventory](evidence/2026-12-08-m2-1b-next-attempt/projection-review-v40-20261214-a1/tests-v40.json) lists 23 initial fields, 14 fixed projection fields and 10 collections.

| Candidate fields | Observed behavior and required treatment |
| --- | --- |
| runId, commandId | Both disappear. The fixed run identity identifies retained inputs. A controller must supply a fresh attempt GUID to both writer and reader. |
| outcome | Only PASS and BLOCKED survive. Record provisional work directly before projection. Run permits PARTIAL or BLOCKED. Verify permits PASS or BLOCKED and has no Run result. |
| version, acceptance, runtimeAuthorized, pid15348Cause | Projection constants are 21, PENDING BROWSER, false and UNRESOLVED. Keep browser review separate. Receipt version is 36 and the last two constants belong in the receipt. |
| failure, failureClass, secondaryFailures | Primary failures become generic categories. Up to 16 secondary markers force BLOCKED. Preserve finite failure evidence and keep late cleanup failures distinct from provisional work. |
| cleanup, handlesClosed, browserStarted | VERIFIED, NO RUNTIME STARTED and FAILED / RETAIN EXACT ROOT precede broker disposal and lease release. A supervisor needs evidence for all applicable cleanup steps before reporting OK. Record DISPOSE, LEASE, FAILED or UNKNOWN otherwise. |
| normalCases, failureCases | Integer projections cannot establish browser acceptance. Retain as diagnostic counts only. |
| preflight | outcome, reuseEligible, rootReferences, exclusiveProof, failure and up to 32 referenceIdentities describe prerequisites. Preserve independently of the terminal verdict. |
| unmatchedMembers, consoleImages | Up to 128 member summaries each. Keep bounded diagnostic handling. |
| pipes, identities, bridges, nativeFailures, members, events, stages, diagnostics | Up to 32 summaries each, including three collections absent from the initial object. Shared member fields are pid, parentPid, flagCount, assignedBeforeResume, parentOwned, nativeErrorCode, signatureValid and diagnosticCategory. This loses stage and HTTP detail. Avoid copying raw objects into the receipt. |
| blockingStage, ownedListeners, failureType, failureStage | Absent from the projection. The latter two arise in failure handling. The ownership record carries ownedListeners separately. Require independent cleanup evidence. |

The v39 bound result requires exactly `attempt` followed by `work` in compact JSON, LF and optional synthetic space padding. Both paths limit the result to 262,144 bytes. The first key alone distinguishes every ordinary v21 result and its five-field serialization fallback from that contract. A fallback cannot support BOUND. Treat missing bytes as ABSENT and unverified bytes as UNTRUSTED. Both require a BLOCKED decision.

## Receipt fields

| Fields | Compatibility |
| --- | --- |
| cap, reserve, remainingEnvelope, receiptAllowance, receiptIncludedOnce, pid15348Cause | The six values agree. Emit in v36 order. The current hashtable offers no canonical ordering guarantee. |
| rawBeforeReceipt | Currently sampled before ownership and ledger writes because arguments evaluate before closeout. Measure again after runner exit and check outstanding obligations. |
| version, attempt, mode, work | Missing. Use 36 and independently established attempt, mode and workload. |
| cleanup, runnerExit, decision | Missing. Observe final cleanup and actual exit. Only BLOCKED explicitly exits 1 today. A clean Run requires 2 for PARTIAL under v39. |
| resultState, resultName, bytes, sha256 | Missing. Bind acknowledged exact bytes including LF and the fixed Run filename. NONE applies to Verify. ABSENT and UNTRUSTED have zero bound length and null digest. |
| runtimeAuthorized | Missing from the receipt. Require false. |

The proposed supervisor must own the single 4,096-byte receipt. Verify bypasses broker creation. Both modes need a controller path for completion. A future design must budget diagnostic retention before replacing the current result. Prefer testing a versioned result that keeps bounded diagnostics alongside attempt and work, with an explicit validator revision. No additional slot or schema change was approved here.

## Evidence

Run `powershell.exe -NoProfile -File ./reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/projection-review-v40-20261214-a1/Test-ProjectionReview-v40.ps1`. The [check](evidence/2026-12-08-m2-1b-next-attempt/projection-review-v40-20261214-a1/Test-ProjectionReview-v40.ps1) parses three hash-checked sources without executing them and compiles only the standalone validator. For both PARTIAL and BLOCKED the canonical control passed. The projected key set with placeholder values, literal fallback, renamed work key, added version and seven-field receipt were each rejected with matching result lengths and hashes. All 12 expectations passed. `Test-ReceiptValidator-v39.ps1` passed 766 checks. These fixtures do not reproduce runtime serialization or prove actual browser behavior.

`git log --oneline -3`, `git --no-optional-locks status --porcelain=v1`, `git --no-optional-locks diff --check`, `Get-FileHash` and scoped `Measure33` support the [preservation record](evidence/2026-12-08-m2-1b-next-attempt/projection-review-v40-20261214-a1/preservation-v40.json). Product tests, lint, formatting, typecheck, database tests and build were not run. No candidate or browser ran. M2.1b remains PARTIAL with 0/84 normal and 0/9 failure cases. See [status](../../docs/CURRENT_STATUS.md) and [handoff](../latest-session.md).
