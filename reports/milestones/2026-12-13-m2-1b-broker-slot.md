# M2.1b broker-slot failure route - 2026-12-13

## Outcome

The recommended follow-up subtask is COMPLETE; M2.1b remains PARTIAL. A new standalone PowerShell receiver models the inherited `WorkDeskBrokerV5` write path with three specific defects corrected: the slot name, limit, input type and size are checked before any retained copy; aggregate capacity is charged before the copy; and Stop and Cleanup errors are caught separately so neither can supersede the primary error. A separate post-callback receipt slot now captures the observed cleanup outcome.

Focused tests PASS **19/19 groups**, including all four Stop/Cleanup outcome combinations, zero failures and zero hostile producer/generic-serializer dispatch. The compiled C# broker was **NOT** compiled or executed; this is a PowerShell contract model only. No milestone checkbox or architecture decision changed. All historical ob-01 through ob-15 remain REJECT_UNPROVED; fullSourceAttestation, allDiagnosticSinksBounded, runtimeAuthorized and runnableCandidate remain false.

## Implementation and contract

[BrokerSlot-v30.ps1](<evidence/2026-12-08-m2-1b-next-attempt/broker-slot-v30-20261213-a1/BrokerSlot-v30.ps1>) defines the exact `BrokerSlot30` receiver and `Write-BrokerFailure30`. [Route-v30.json](<evidence/2026-12-08-m2-1b-next-attempt/broker-slot-v30-20261213-a1/Route-v30.json>) binds exact hashes and anchors for both inherited brokers, the pinned v28 slice and the new source; the route test verifies every binding and fails on drift.

Two defects found during this work were fixed rather than documented around. First, PowerShell variable names are case-insensitive, so an assigned local `$state` silently overwrote the `$State` parameter and every diagnostic was discarded; the corrected code uses a distinct `$validated` name. Second, the `Commit` input parameter was typed `[byte[]]`, which coerced a hostile `object[]` into bytes at binding; it is now untyped with an explicit runtime type check so rejection happens before conversion.

The receiver mirrors the inherited slot rules with corrected ordering. The inherited C# broker clones its input first (`OutputBroker-integrated-v6.cs` line 112), checks the declared slot afterwards (line 116) and charges at line 124, so an oversized or undeclared payload is copied before refusal. Here name, limit, mode, exact `byte[]` type, per-slot size and aggregate reserve all precede the copy, and the charge occurs before allocation. Ordinary `result` and cleanup `verify` slots have separate 65,536 and 16,384 logical budgets; each payload is at most 1,024 bytes.

The inherited broker also calls `Stop` from inside a catch that rethrows, so a Stop failure can replace the original error. This route gives Stop and Cleanup independent catches inside `finally`, continues to the receipt even when both fail, and terminates with the retained primary. The receipt is serialized after the callbacks, so it carries the observed `FAILED` cleanup outcome and secondary count; the earlier v29 route explicitly could not, because its bytes were a pre-callback snapshot. The measured worst case for one added secondary label is 415 bytes, well inside the 1,024-byte slot.

Limits remain explicit. Owner callbacks are trusted synchronous code; their resource use, reentrancy, preference overrides and native effect are outside the bound. The outgoing PowerShell wrapper preserves exception reference, error ID, category and target, but record and stack identity are not claimed. Actual CLR heap, shared or atomic reservation, concurrency, compiled-broker behavior and every other inherited runtime route remain unproved.

## Commands and validation

Repository instructions, actual package scripts, relevant security/architecture requirements and Git state were inspected in this and preceding sessions. Git remains at sole commit 5b462263326ad50f54c37ecc8fc1057a9510d309 with inherited staged/unstaged/untracked work preserved. An earlier attempt in this session created two temporary copies inside the closed v29 evidence directory; both were removed immediately and the directory was verified back to its recorded seven files.

Commands actually run:

- `& Verify-BrokerSlot-v30.ps1 -Mode Baseline`: exit 0, PASS; **768** originals, carried funding **128,160** after charging the two pre-baseline sources (15,059 bytes), local allocation 90,000.
- `& Test-BrokerSlot-v30.ps1`: one failing run after writing, then two failing runs after the state fix, then a final exit 0 with **19 passed / 0 failed / 4 combinations / 0 hostile dispatch**. Failures were real: the case-insensitive `$state` overwrite, a test stub that also broke receipt re-serialization, and an incorrect 718-byte expectation. Each root cause was corrected; no assertion was weakened.
- `Get-FileHash -Algorithm SHA256` on both inherited brokers and the new receiver: exact bindings retained in Route-v30.json.
- Final test output is saved verbatim as [tests-v30.json](<evidence/2026-12-08-m2-1b-next-attempt/broker-slot-v30-20261213-a1/tests-v30.json>).
- `& Verify-BrokerSlot-v30.ps1 -Mode Closeout`: final outcome and self-inclusive totals are in [preservation-v30.json](<evidence/2026-12-08-m2-1b-next-attempt/broker-slot-v30-20261213-a1/preservation-v30.json>). It checks original file hashes and document prefixes, unchanged HEAD/index/status, PowerShell syntax, funding and post-receipt accounting.

Validation categories: focused broker-slot tests **PASS 19/19**; PowerShell syntax **PASS** as recorded in closeout. Compiled broker/native execution **NOT RUN**; product unit/integration tests **NOT RUN**; lint **NOT RUN**; formatter **NOT RUN**; typecheck **NOT RUN**; build **NOT RUN**; database **NOT RUN**. Historical v24-v29 suites **NOT RERUN**.

No Chrome/host/Node/crypto/candidate evaluation/Run/Verify, native compilation, real session/profile, process signaling, installation/deletion/policy change, Git mutation/publication or next milestone occurred. Test callbacks are inert or throw synthetic errors; no process is controlled. Browser acceptance stays historical 0/84 normal, 0/9 failure. Historical v20 throw UNKNOWN and PID15348 cause UNRESOLVED.

## Preservation and changed files

Created under broker-slot-v30-20261213-a1: BrokerSlot-v30.ps1, Test-BrokerSlot-v30.ps1, Route-v30.json, Verify-BrokerSlot-v30.ps1, baseline-v30.json, tests-v30.json and preservation-v30.json, plus this dated report. Modified only by appending: docs/CURRENT_STATUS.md and reports/latest-session.md. Deleted: none. Existing sources, dependencies, lockfile, API/schema/migrations, decisions and milestone checkboxes were not edited.

Funding is carried from the verified v29 receipt rather than restarted. **Authorized adjustment:** the task's local allocation was explicitly approved by the user to rise from 90,000 to **160,000** bytes after the first closeout correctly refused the measured growth; the system cap, protected reserve, candidate envelope and emergency slot were **not** changed, and no prior evidence was edited. Cap 109,051,904; protected reserve 5,242,880; candidate envelope 2,784,260 including its 4,096-byte receipt once; emergency slot 16,384 remain unchanged. The receipt self-includes and checks actual global growth. Measurement is sequential, not an atomic reservation.

## Next task

Next recommended task, not begun: move this contract into the actual C# broker as a versioned derivative and run a no-browser control that proves check-before-copy, Stop error preservation and a final post-cleanup receipt in compiled code. Do not connect the browser candidate until that passes. Compiled-broker behavior, broader producer mappings, native/event/history aggregates, semantic closure and browser acceptance all remain open; the runtime guard stays in place.
