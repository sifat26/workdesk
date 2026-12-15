# M2.1b compiled repeated-name and projection control - 2026-12-13

## Outcome

The authorized follow-up subtask is COMPLETE; M2.1b remains PARTIAL. A second versioned C# derivative extends the v31 slot control to the two gaps v31 left open: the inherited `charged` dictionary and its repeated-name refusal, and the bounded projection/serialization path. It compiles in-process with `Add-Type` and is exercised by a no-browser control.

Focused tests PASS **19/19 groups** with a real process exit code of **0**, including **159 parity cases** where the compiled ASCII output is compared **byte-for-byte** against the pinned PowerShell `Convert-BoundedJson26`, and the compiled fallback against the pinned 126-byte `Get-BoundedFallback26`. Zero failures and zero browser/host/native dispatch. The type is an in-memory control only: no filesystem, process, socket, environment or generic-serializer access, and it is **not** a drop-in `WorkDeskBrokerV5` replacement. No milestone checkbox or architecture decision changed. All historical ob-01 through ob-15 remain REJECT_UNPROVED; fullSourceAttestation, allDiagnosticSinksBounded, runtimeAuthorized and runnableCandidate remain false.

## Implementation and contract

[ProjectionBroker-v32.cs](<evidence/2026-12-08-m2-1b-next-attempt/projection-broker-v32-20261213-a1/ProjectionBroker-v32.cs>) defines `ProjectionReceiptV32` and `WorkDeskProjectionV32`. [Route-v32.json](<evidence/2026-12-08-m2-1b-next-attempt/projection-broker-v32-20261213-a1/Route-v32.json>) binds exact SHA-256 values and textual anchors for the inherited integrated broker, the pinned v28 slice and the new source; the closeout re-verifies every hash and anchor and fails on drift.

Two inherited ordering defects are corrected. First, the inherited broker clones the input at line 112 (`byte[] bytes=(byte[])input.Clone();`) and only then checks `charged` at line 118, so a repeated slot name is copied before refusal. Here the repeated-name check runs first, over an ordinal-ignore-case dictionary, and the refusal happens before any clone or charge; a test asserts `Copies`, `Used` and both budget remainders are unchanged after a refused repeat. Second, projection work must not precede reservation: `WriteProjection` validates the exact 12-slot state, refuses a repeat, charges the 1,024-byte ordinary and 126-byte cleanup reserve, and only then projects and encodes.

State validation mirrors the pinned contract exactly: twelve positional slots, bools at indices 0/3/6/7/9, ints elsewhere, and the published ranges (cleanup 0-2, secondary 0-16, normal 0-84, failure 0-9, roots and members 0-128, events 0-32) with the one-directional rule that overflow true requires secondary 16. Bags, getters, enumerables and arbitrary dictionaries are never accepted as producer input.

`WriteFailure(primary, state)` validates the state, attempts the projection in its own catch, runs Stop and Cleanup each in a separate catch inside `finally`, writes the receipt with the observed cleanup status, and finally throws the **original exception object**. All four Stop/Cleanup combinations are tested for primary preservation.

Limitations are stated rather than glossed. The control models `charged` and repeat refusal but **not** `ReserveControls`, `BindControllerSidecars`, the disk/funding checks, `FileStream` writes or `EvidenceEntries` hashing, so it is not the host broker. Actual CLR heap, shared or atomic reservation and concurrency remain unmeasured, and outgoing `ErrorRecord` and stack identity are not claimed.

## Commands and validation

Repository instructions, overview, status, decisions and the relevant PRD/architecture/security sections were read along with the actual inherited broker source. Git remains `main` at sole visible commit `5b462263326ad50f54c37ecc8fc1057a9510d309` with inherited staged/unstaged/untracked work preserved; the index hash is unchanged from the v30 and v31 baselines.

Commands actually run:

- `powershell -NoProfile -ExecutionPolicy Bypass -File Test-ProjectionBroker-v32.ps1`: first run exit 1 with 2 failures, then final **exit 0, 19 passed / 0 failed / 159 parity cases**. Output is retained verbatim as [tests-v32.json](<evidence/2026-12-08-m2-1b-next-attempt/projection-broker-v32-20261213-a1/tests-v32.json>) with `compiled=true` and `sourceSha256=57ee5897e09c03010a7519a71072808f4242df9c712aa5e7dcbc0bc4a32dfe4a`.
- `Try { Add-Type -Path ProjectionBroker-v32.cs }`: compiled once per run; a compiler error fails the suite rather than skipping it.
- `Verify-ProjectionBroker-v32.ps1 -Mode Baseline`: exit 0, PASS, chaining the **768** originals through the v31 and v30 baselines, re-confirming the carried charge of **1,620,323** bytes, and requiring the measured pre-baseline growth to equal the v32 artifacts, the append-only document growth and this report.
- `Verify-ProjectionBroker-v32.ps1 -Mode Closeout`: exit 0, PASS with unchanged HEAD, index and tracked-file status, zero PowerShell parse errors, and measured growth equal to the artifacts and document bytes actually added. Exact self-inclusive totals, task remainder and protected headroom are in [preservation-v32.json](<evidence/2026-12-08-m2-1b-next-attempt/projection-broker-v32-20261213-a1/preservation-v32.json>), not restated here so the numbers cannot drift from the receipt.
- `Get-FileHash -Algorithm SHA256` on the inherited broker, pinned slice and new source: exact bindings retained in Route-v32.json.

Two development failures were harness defects, not contract defects, and both were fixed without weakening an assertion. The first asserted that secondary 16 with overflow false must be rejected; the pinned rule is one-directional, so that state is valid and the test now asserts the real invalid combination (secondary 3 with overflow true). The second reused a single slot name to drain capacity 64 times; the new repeated-name rule correctly refused that, so the reserve test now exercises the real boundary, which is the rule working as intended.

A later code review found one real modelling gap and one dead assignment, both fixed here. `Commit` accepted the slot name and the closure flag independently, so a test could pass on `result` charged to the cleanup budget or `verify` charged at the 1,024-byte limit — combinations the inherited broker refuses via its `closure.Contains(name) != reserved` check. `Commit` now rejects any name/closure mismatch (`slot-closure32`) and any limit that disagrees with the resolved slot (`slot-limit32`), and a new test asserts all four mismatched combinations reject before any copy or charge. The dead `Fallback()` assignment in the parity loop was removed.

Validation categories: compiled projection tests **PASS 19/19**; PowerShell syntax **PASS** as recorded in closeout; product unit/integration **NOT RUN**; lint **NOT RUN**; formatter **NOT RUN**; typecheck **NOT RUN**; product build **NOT RUN**; database **NOT RUN**. Historical v24-v31 suites **NOT RERUN**.

No Chrome, host, Node, crypto, candidate evaluation, Run/Verify, real profile/session, process or OS signal, installation, deletion, policy change, Git mutation or next milestone occurred. Browser acceptance stays historical 0/84 normal and 0/9 failure. Historical v20 throw remains UNKNOWN and the PID 15348 cause UNRESOLVED.

## Preservation and funding

Created under projection-broker-v32-20261213-a1: ProjectionBroker-v32.cs, Test-ProjectionBroker-v32.ps1, Route-v32.json, tests-v32.json, Verify-ProjectionBroker-v32.ps1, baseline-v32.json and preservation-v32.json, plus this dated report. Modified only by appending: docs/CURRENT_STATUS.md and reports/latest-session.md. Deleted: none.

Funding note requiring attention. `docs/DECISIONS.md` ADR-034 already records explicit approval of an M2.1b ceiling of **2,150,000** bytes. The v31 closeout used the stricter 1,638,400 figure the user selected at that time, which left only 18,077 bytes; that is insufficient for v32's sources, tests and receipts, so the existing ADR-034 authorization of 2,150,000 is applied here rather than re-requested. ADR-034's text is not rewritten and no new decision entry is invented. Carried charge from the verified v31 receipt is **1,620,323**, leaving a **529,677**-byte local allocation. Cap 109,051,904; protected reserve 5,242,880; candidate envelope 2,784,260 including its 4,096-byte receipt once; emergency slot 16,384 all remain unchanged. Measurement is sequential, not an atomic filesystem reservation, and volatile development logs are measured but excluded from the growth equality so they cannot justify or mask a delta.

## Remaining defects and next task

The compiled control proves repeated-name refusal before copy, reserve-before-projection, byte-exact parity with the pinned projection, and primary preservation with a post-cleanup receipt. It does not prove `ReserveControls`, sidecar binding, disk or funding checks, real `FileStream` writes, `EvidenceEntries` hashing, native Stop/Force effects, CLR heap use or concurrent reservation. All 15 historical obligations remain REJECT_UNPROVED.

Next recommended task, not begun: map this control onto the inherited broker's remaining non-file contracts (`ReserveControls` exact-2048 allocation and the `Stop` receipt-funding checks) as a further standalone derivative, then evaluate whether a guarded integration is warrantable. Do not connect the browser candidate or remove the runtime guard on the strength of these in-memory controls. No dependent work or next milestone begins here.
