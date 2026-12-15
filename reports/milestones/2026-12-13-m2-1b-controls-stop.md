# M2.1b compiled controls and Stop receipt control - 2026-12-13

## Outcome

The authorized v33 follow-up subtask is complete; M2.1b remains PARTIAL. A compiled in-memory C# derivative exercises exact-2048 control allocation accounting and Stop receipt refusal/funding order. It runs through PowerShell `Add-Type` only and is not the `WorkDeskBrokerV5` host or a runnable candidate.

Focused tests PASS **21/21 checks**, with process exit code **0**. The result receipt records `compiled=true`, source SHA-256 `dcd5a16087f566b36acaafdf536b3baf07771d24514e6af047ad69317cf5be99`, `browserStarted=false`, and false values for `fullSourceAttestation`, `allDiagnosticSinksBounded`, `runtimeAuthorized` and `runnableCandidate`. Historical obligations ob-01 through ob-15 remain REJECT_UNPROVED; browser acceptance remains 0/84 normal and 0/9 failure. No milestone checkbox or architecture decision changed.

## Implementation and Contract

[ControlBroker-v33.cs](<evidence/2026-12-08-m2-1b-next-attempt/controls-stop-v33-20261213-a1/ControlBroker-v33.cs>) models a case-insensitive set of exact-2048 control reservations, aggregate `used + reservations + cleanup` limits, a small ordinary result write, and the Stop receipt checks for emergency size, `used + receipt <= maximum`, an existing lease and disk funding. Cleanup status normalization and repeated-Stop latching are also covered. [Route-v33.json](<evidence/2026-12-08-m2-1b-next-attempt/controls-stop-v33-20261213-a1/Route-v33.json>) pins the inherited integrated broker and compiled source by SHA-256 and textual anchors.

The derivative remains deliberately narrower than the inherited broker. It does not use the real limits dictionary to confirm that a control name is declared, does not write to a filesystem, and does not implement the inherited `ReserveControls`/`WriteControl` catch wrappers that call Stop before rethrowing. It also does not prove sidecar binding, actual-drive funding, `FileStream` behavior, `EvidenceEntries` hashing, native Stop/Force effects, atomic reservation or concurrency. These gaps are explicit in the route and are not credited as host behavior.

Two test expectations were corrected without changing the C# control. The empty-result size refusal now runs before the first successful result write, because repeat-name refusal is checked first. The receipt-overflow test lowers `Maximum` to exactly the already-used 2,048 bytes, so any positive receipt deterministically exceeds the maximum.

## Commands and Validation

Commands actually run:

- `powershell -NoProfile -ExecutionPolicy Bypass -File Test-ControlBroker-v33.ps1`: initial rerun **19 passed / 2 failed** due to the two test-fixture expectations described above; after correction, **21 passed / 0 failed, exit 0**. The final output is retained in [tests-v33.json](<evidence/2026-12-08-m2-1b-next-attempt/controls-stop-v33-20261213-a1/tests-v33.json>).
- The test script compiles `ControlBroker-v33.cs` with `Add-Type`; compilation failure fails the suite.
- `Verify-ControlBroker-v33.ps1 -Mode Baseline`: final exit 0 / PASS, chaining 768 originals, carrying 1,682,041 bytes against the 2,150,000 ceiling; pre-baseline measured growth was 40,707 bytes. A provisional baseline was discarded after closeout caught status notes placed before the original document prefix; those notes were moved to EOF and the baseline rerun.
- `Verify-ControlBroker-v33.ps1 -Mode Closeout`: initial run correctly failed the `document-prefix33` preservation check; after restoring the prior prefixes and appending the status notes, final exit 0 / PASS, with 768 originals and two PowerShell syntax files checked. Exact self-inclusive growth, raw total, task remainder and protected headroom are retained in [preservation-v33.json](<evidence/2026-12-08-m2-1b-next-attempt/controls-stop-v33-20261213-a1/preservation-v33.json>).

The verifier chains the v32 receipt and baseline, rechecks the v30 manifest's 768 original rows, checks PowerShell syntax, verifies all route hashes and anchors, and records the current HEAD/index/tracked-status state for closeout. Pre-existing staged, unstaged and untracked work is preserved. The current HEAD remains `5b462263326ad50f54c37ecc8fc1057a9510d309`; the v33 baseline captures the current index hash and closeout checks that it remains unchanged.

Product unit/integration tests **NOT RUN**; lint **NOT RUN**; typecheck **NOT RUN**; product build **NOT RUN**; database tests **NOT RUN**. Historical suites were not rerun. No browser, host, native process, candidate evaluation, Run/Verify, installation, deletion, Git mutation or runtime authorization occurred.

## Preservation and Funding

Created under `controls-stop-v33-20261213-a1`: `ControlBroker-v33.cs`, `Test-ControlBroker-v33.ps1`, `Route-v33.json`, `tests-v33.json`, `Verify-ControlBroker-v33.ps1`, `baseline-v33.json` and `preservation-v33.json`, plus this report. Modified by append-only status records: `docs/CURRENT_STATUS.md` and `reports/latest-session.md`. Deleted: none. `docs/DECISIONS.md` was not changed.

The approved 2,150,000-byte M2.1b ceiling from ADR-034 is carried forward. v32 charged 1,682,041 bytes, leaving 467,959 bytes for this subtask. Cap 109,051,904; reserve 5,242,880; candidate envelope 2,784,260; candidate receipt 4,096; emergency slot 16,384 remain unchanged. The preservation receipt is authoritative for exact v33 growth, remaining allocation and protected headroom. Accounting is sequential measurement rather than an atomic filesystem reservation; volatile development logs are measured but excluded from the growth equality.

## Remaining Work

This subtask closes only the in-memory control exercise. M2.1b remains PARTIAL, all 15 historical obligations remain REJECT_UNPROVED, and the runtime guard is not authorized for removal. The next recommendation is an independent review of whether a bounded guarded integration is warranted; no integration or later milestone is started here.
