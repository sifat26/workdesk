# M2.1b compiled broker derivative - 2026-12-13

## Outcome

The authorized compiled-broker subtask is COMPLETE; M2.1b remains PARTIAL. A versioned C# derivative of the inherited `WorkDeskBrokerV5` write path is compiled in-process with `Add-Type` and exercised by a no-browser control. It corrects four inherited ordering defects: slot name, limit, type and size are validated before the retained copy; aggregate reserve is charged before the copy; Stop and Cleanup sit in independent catches so neither can supersede the primary error; and a receipt object is written after both callbacks with the observed cleanup outcome.

Focused tests PASS **15/15 groups** with a real process exit code of **0** measured in a child `powershell -File` run. Zero failures and zero browser/host/native dispatch. The compiled type is an in-memory control only: it has no filesystem, process, socket or environment access, and it is **not** a drop-in `WorkDeskBrokerV5` replacement. No milestone checkbox or architecture decision changed. All historical ob-01 through ob-15 remain REJECT_UNPROVED; fullSourceAttestation, allDiagnosticSinksBounded, runtimeAuthorized and runnableCandidate remain false.

## Implementation and contract

[SlotBroker-v31.cs](<evidence/2026-12-08-m2-1b-next-attempt/compiled-broker-v31-20261213-a1/SlotBroker-v31.cs>) defines `SlotReceiptV31` and `WorkDeskSlotV31`. [Route-v31.json](<evidence/2026-12-08-m2-1b-next-attempt/compiled-broker-v31-20261213-a1/Route-v31.json>) binds exact SHA-256 values and textual anchors for the inherited integrated broker, the pinned v28 slice and the new source; the closeout re-verifies every hash and anchor and fails on drift.

`Commit(name, input, limit, closure)` rejects an unknown slot name, an unsupported per-call limit, a null payload, a payload outside the per-call size or over the applicable aggregate reserve, and only then charges the slot and clones. Ordinary `result` capacity is 65,536 bytes at a 1,024-byte per-call limit; cleanup `verify` capacity is 16,384 bytes at 126. The inherited C# broker clones the input first (`OutputBroker-integrated-v6.cs`, `byte[] bytes=(byte[])input.Clone();`) and checks the declared slot afterwards, so an oversized or undeclared payload is copied before refusal.

`WriteFailure(primary, resultBytes)` validates the primary, attempts the receipt commit inside its own catch, then runs Stop and Cleanup each in a separate catch inside `finally`, writes the receipt with the observed cleanup status, and finally throws the **original exception object**. The inherited broker calls `Stop` from inside a catch that also rethrows, so a Stop failure can replace the primary error. The exception reference is preserved because the same object is thrown last; record and stack identity are not claimed.

Two limitations are stated rather than glossed. First, `Copies` counts retained clones, so a successful commit is observable, but the control does not model the inherited `charged` dictionary, repeated-name refusal or any projection/serialization step. Second, trust boundaries are unchanged: Stop and Cleanup are trusted synchronous owner delegates whose own resource use, reentrancy and native effect are outside the bound, and actual CLR heap, shared/atomic reservation and concurrency remain unmeasured.

A PowerShell binder observation was tested rather than assumed. Passing `[object[]]@(65,66)` to the `byte[]` parameter **is** coerced by the binder into a 2-byte array before C# sees it, so no out-of-range integer can reach the contract through that route; the suite asserts the honest in-range conversion-plus-charge case and the out-of-range rejection instead of claiming a coercion barrier that does not exist. Two further failures during development were harness defects, not contract defects: PowerShell wraps .NET method exceptions in `MethodInvocationException`, so rejection codes must be read from `InnerException`; and a reserve fixture that tried to drain 65,536 bytes in one call violated the 1,024-byte per-call limit. Both were fixed in the harness without weakening an assertion.

## Commands and validation

Repository instructions, overview, status, decisions, relevant PRD/architecture/security sections, package manifests, actual tests and recent Git were inspected. Git remains `main` at sole visible commit `5b462263326ad50f54c37ecc8fc1057a9510d309` with inherited staged/unstaged/untracked work preserved; the index hash is unchanged from the v30 baseline.

Commands actually run:

- `powershell -NoProfile -ExecutionPolicy Bypass -File Test-SlotBroker-v31.ps1`: first run exit 1 with 3 harness failures, then two intermediate iterations, then final **exit 0, 15 passed / 0 failed**. The child-process run is used because the in-session `$LASTEXITCODE` is not reliable for `-File` scripts. Final output is retained verbatim as [tests-v31.json](<evidence/2026-12-08-m2-1b-next-attempt/compiled-broker-v31-20261213-a1/tests-v31.json>) with `compiled=true` and `sourceSha256=6b9852727d5b2addffe8966821ad48ca3b5993d401a0a9694b0faebcec255652`.
- `Try { Add-Type -Path SlotBroker-v31.cs }`: compiled once per run; `WorkDeskSlotV31` is present afterwards, so a compiler error fails the suite rather than skipping it.
- `Verify-Broker-v31.ps1 -Mode Baseline`: exit 0, PASS, chaining **768** originals from the verified v30 baseline and re-confirming the carried charge of **1,570,757** bytes.
- `Verify-Broker-v31.ps1 -Mode Closeout`: exit 0, PASS with unchanged HEAD, index and status hash, zero PowerShell parse errors, and a measured growth equal to the artifacts and document bytes actually added. Exact self-inclusive totals, task remainder and protected headroom are in [preservation-v31.json](<evidence/2026-12-08-m2-1b-next-attempt/compiled-broker-v31-20261213-a1/preservation-v31.json>).
- `Get-FileHash -Algorithm SHA256` on the inherited broker, pinned slice and new source: exact bindings retained in Route-v31.json.

Validation categories: compiled contract tests **PASS 15/15**; PowerShell syntax **PASS** as recorded in closeout; product unit/integration **NOT RUN**; lint **NOT RUN**; formatter **NOT RUN**; typecheck **NOT RUN**; product build **NOT RUN**; database **NOT RUN**. Historical v24-v30 suites **NOT RERUN**.

No Chrome, host, Node, crypto, candidate evaluation, Run/Verify, real profile/session, process or OS signal, installation, deletion, policy change, Git mutation or next milestone occurred. Browser acceptance stays historical 0/84 normal and 0/9 failure. Historical v20 throw remains UNKNOWN and the PID 15348 cause UNRESOLVED.

## Preservation and funding

Created under compiled-broker-v31-20261213-a1: SlotBroker-v31.cs, Test-SlotBroker-v31.ps1, Route-v31.json, tests-v31.json, Verify-Broker-v31.ps1, baseline-v31.json and preservation-v31.json, plus this dated report. Modified only by appending: docs/CURRENT_STATUS.md and reports/latest-session.md. Deleted: none.

Because the v30 baseline already proves all 768 originals, this task **chains** to it by hash instead of duplicating a 94 KB baseline, which is why baseline-v31.json is a fraction of the prior size. The closeout re-verifies `baseline-v30.json` and `preservation-v30.json` by hash, re-checks all 768 rows, checks the three append-only documents by prefix hash, and requires the measured global delta to equal the artifacts actually added after the baseline measurement.

Funding note requiring attention: `docs/DECISIONS.md` already contains ADR-034, which records approval of an M2.1b ceiling of **2,150,000** bytes. In this session the user selected **1,638,400** instead. The stricter number is used here because it is the smaller of the two and the work fits inside it; ADR-034's text is left unmodified rather than rewritten. `preservation-v30.json` recorded 1,570,757 charged, so this task's local allocation is 67,643 bytes. Cap 109,051,904; protected reserve 5,242,880; candidate envelope 2,784,260 including its 4,096-byte receipt once; emergency slot 16,384 all remain unchanged. Measurement is sequential, not an atomic filesystem reservation.

## Remaining defects and next task

The compiled control proves ordering, charge-before-copy, primary preservation and a post-cleanup receipt in compiled code. It does not prove the inherited broker's `charged`/repeat refusal, projection or serialization bounds, native Stop/Force effects, real host behaviour, CLR heap use or concurrent reservation. All 15 historical obligations remain REJECT_UNPROVED.

Next recommended task, not begun: extend this compiled derivative to cover the inherited repeated-name and projection path with the exact producer contract, then test it before any guarded integration. Do not connect the browser candidate or remove the runtime guard on the strength of this in-memory control. No dependent work or next milestone begins here.
