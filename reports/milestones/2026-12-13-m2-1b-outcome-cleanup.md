# M2.1b standalone outcome and cleanup control (2026-12-13)

**The standalone control passed. M2.1b remains partial.** The [diagnostic review](2026-12-13-m2-1b-diagnostic-review.md) found that Run could return `PARTIAL` while saving `BLOCKED`. It also found that a late exception could skip source lease release. The [v34 control](evidence/2026-12-08-m2-1b-next-attempt/outcome-cleanup-v34-20261213-a1/OutcomeCleanup-v34.cs) makes one decision after cleanup. It exposes the same outcome, exit code, cleanup status and first failure in every published record and in the returned decision.

## Decisions under test

| Synthetic case | Returned outcome | Process exit | Published in memory |
| --- | --- | --- | --- |
| Verify completes | PASS | 0 | No broker or result |
| Run finishes cleanly | PARTIAL | 2 | Ordinary result pending review |
| Last lease throws | BLOCKED | 1 | Ordinary result with failed cleanup |
| Serialization fails | BLOCKED | 1 | Emergency record |
| Ordinary write and emergency flush fail | BLOCKED | 1 | No record, `Saved` is false |

These are the five child process checks. Exit 2 is a local choice to distinguish a clean finish pending independent review from Verify success. No candidate exit policy or acceptance criterion changed. A setup failure before broker construction also blocks without publishing. `VERIFIED` describes the synthetic cleanup checks only. A later evidence failure can block a run whose cleanup succeeded.

## Ordering and limits

The [dormant entry point](evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r3/Browser104-v21.pending.txt) acquires source leases at lines 18-24. Lines 233-252 attempt cleanup, write the result, dispose the broker and then release leases. The inherited [writer](evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r3/WriterBindings-v21.ps1) and [broker](evidence/2026-12-08-m2-1b-next-attempt/OutputBroker-integrated-v6.cs) can encounter additional failures after that result has been written. The [v33 control](2026-12-13-m2-1b-controls-stop.md) tested reservations and Stop separately.

1. `Complete` accepts a trusted phase, finish indicator, optional PowerShell `ErrorRecord` and prior secondary count. An incoming primary stays private and retains reference identity. Only fixed categories enter JSON. Negative counts block as `InvalidCount`. The count saturates at 16 and further failures set the overflow bit.
2. Independent callbacks model both pipes, Stop, supervisor verification, final job cleanup, the last host frame and closeout. The supervisor must return the exact ordinal string `VERIFIED`. All other steps require `OK`. A failed step cannot be cleared by a later successful callback.
3. The `finally` block attempts broker disposal and then disposes each accepted lease in reverse order. One throwing lease cannot skip the remaining leases. Registration accepts at most 1,024 distinct references. The owner is single-use. The caller must register each acquisition and invoke `Complete` even on setup failure.
4. Run checks that both the 1,024-byte ordinary allowance and the 16,384-byte emergency reservation fit before attempting ordinary serialization. A successful write and flush expose a private byte array. A reader receives a copy. A failed write or flush leaves the draft private. When only the emergency allowance fits, the control goes straight to a blocked receipt.
5. An independent ASCII encoder caps the emergency record at 126 bytes. It carries the four decision fields, version and `runtimeAuthorized=false`. Secondary counts appear only in ordinary JSON and the returned decision. A failed attempt consumes its full reservation. A second call cannot rerun cleanup or recharge either slot. If neither attempt succeeds the owner reports `Saved=false`, returns `BLOCKED` and exposes no bytes.

The test assumes a trusted synchronous owner and a separate final destination available after disposal. It has no real file writes, callback concurrency, competing reservations, crash recovery or native cleanup. Callback exceptions simulate serialization, write and flush failures. There is no proof that a filesystem sink can hide a partial write, or that the inherited broker can publish after disposal. This control allocates no new candidate slot. The 4,096-byte candidate closeout receipt remains separate from the emergency slot.

## Verification

The [test script](evidence/2026-12-08-m2-1b-next-attempt/outcome-cleanup-v34-20261213-a1/Test-OutcomeCleanup-v34.ps1) compiles only the new C# source with `Add-Type` in Windows PowerShell 5.1. From the repository root the focused command was

```powershell
powershell.exe -NoProfile -NonInteractive -File "reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/outcome-cleanup-v34-20261213-a1/Test-OutcomeCleanup-v34.ps1"
```

- The first suite passed 1,063 scenarios. Inspection then found a negative count could set overflow with zero recorded failures. The corrected control blocks that input. Additional tests cover invalid counts, failed setup with throwing leases, duplicate registration and registration after finalization.
- The [final suite result](evidence/2026-12-08-m2-1b-next-attempt/outcome-cleanup-v34-20261213-a1/tests-v34.json) records **1,066 scenarios with zero failures** and suite exit 0. The 1,024 combinations vary an incoming primary plus nine failure switches. Some later switches are unreachable after earlier failures. The suite checks the actual order, first failure, counts, JSON fields, privacy markers, reservation usage and publication state. It also checks all 1,024 lease attempts with a failure in the middle. Five fresh PowerShell child processes checked the exit codes above.
- The largest observed ordinary and emergency records were 196 and 119 bytes. Separate in-memory `Add-Type` checks covered 33 paired failures across eleven stages and three publication failures. All 33 yielded matching blocked emergency records within 126 bytes. The PowerShell parser found no test script errors.
- Focused tests and standalone C# compilation **PASS**. Product unit and integration tests **NOT RUN**. Lint **NOT RUN**. Formatter **NOT RUN**. Typecheck **NOT RUN**. Product build **NOT RUN**. Database tests **NOT RUN**. Historical suites **NOT RERUN**. The edits are confined to offline evidence and project status. Neither candidate mode, host, browser, native job, network nor live process inspection was used.

## Preservation

Created `OutcomeCleanup-v34.cs`, `Test-OutcomeCleanup-v34.ps1`, `tests-v34.json` and [preservation-v34.json](evidence/2026-12-08-m2-1b-next-attempt/outcome-cleanup-v34-20261213-a1/preservation-v34.json) under `outcome-cleanup-v34-20261213-a1`, plus this report. Appended `docs/CURRENT_STATUS.md` and `reports/latest-session.md`. No deletion, decision, checkbox, product code, schema, API, dependency or Git publication change occurred.

`git --no-optional-locks log -5 --format="%H %s"`, `rev-parse HEAD`, `status --porcelain=v1` and `diff --check` checked the repository. The diff check retained the existing three line-ending warnings. `Get-FileHash` and SHA-256 prefix checks covered the index, 470 earlier status entries, both original document prefixes, the decision log, prior diagnostic report, 768 historical rows and six v33 inventory entries. Source pins, execution guards and the disabled selection were checked as data. New-file whitespace and local links were checked separately.

The [previous review](2026-12-13-m2-1b-diagnostic-review.md#preservation-and-status) closed at 1,854,962 charged against the 2,150,000-byte ceiling. The hash-checked `Tree33` and `Measure33` functions reproduced 100,235,923 raw bytes including 6,147 log bytes. Measured growth excludes volatile log changes. The 35,905 external checker bytes are already charged and enter conservative raw usage once. The preservation record includes its own length and both headroom calculations. Measurements are sequential. They do not reserve storage.

## Remaining work

The guarded candidate and its known outcome mismatch remain unchanged. All 15 historical obligations remain `REJECT_UNPROVED`. `fullSourceAttestation`, `allDiagnosticSinksBounded`, `runtimeAuthorized` and `runnableCandidate` remain false. Browser acceptance stays at **0/84 normal and 0/9 failure**. The earlier file sharing, ownership, MV3 and dependency findings still block integration. M1.4b hosted acceptance remains blocked, M2.2 deferred and only the limited M3 PUBLIC shell complete.

The next recommended task is to trace how the inherited broker could publish a single final decision after cleanup within the existing output slots. Check who owns the final write and how a consumer distinguishes a committed result from an incomplete one. This work has not begun.
