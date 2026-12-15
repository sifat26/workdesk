# M2.1b guarded-integration readiness review - 2026-12-13

## Decision

**Guarded integration is not warranted yet.** The v31-v33 compiled controls are useful evidence, but they remain standalone in-memory derivatives. They do not establish the source/dependency closure, receiver binding, filesystem/funding behavior, diagnostic-sink bounds, native ownership, or browser compatibility required to create an executable guarded candidate. No candidate, browser, host, native process, listener, network endpoint, installation, or runtime authorization was started by this review.

M2.1b remains **PARTIAL**. The existing first-statement guard and false authority flags remain mandatory. This is a review-only checkpoint, not an integration implementation or a milestone completion.

## Findings

### High: semantic source closure is still not independently established

The v21 attestor verifies the nodes and edges declared by its caller-owned manifest, then requires the manifest's own `requiredIds` to match its node set. The existing independent review deliberately removed `Classify.integrated-v21.pending.txt` and its declarations, supplied a new manifest digest, and observed acceptance of the revised 113-node set while the candidate text still referenced the classifier. That concrete counterexample is recorded in [the no-browser integration review](2026-12-11-m2-1b-no-browser-integration-preparation.md#four-gap-assessment), lines 19-23, and the 11/11 static review receipt.

Until the evaluation/import/reflection/dynamic-source/compile/read/fallback/platform closure is independently derived and anchored, a guarded candidate could be internally consistent while omitting a required executable input. Digest equality alone is not semantic closure.

### High: v33 does not bind the inherited receiver contract

`ControlBroker-v33.cs:52-61` accepts only the synthetic `result` name and an in-memory byte array. `ReserveControls` at lines 63-83 checks duplicate/policy/repeated names and aggregate arithmetic, but it does not consult the inherited known-limits dictionary, closure map or filesystem collision check. `WriteControl` at lines 85-92 operates on the in-memory set and charged-byte map rather than the inherited broker's control receiver and file-backed writer.

The route is honest about this gap: `Route-v33.json:32` says the inherited catch wrappers are not modeled, and `Route-v33.json:39-42` excludes known-slot lookup, sidecar binding, actual-drive funding, `FileStream` writes and `EvidenceEntries` hashing. The inherited source anchor in `Route-v33.json:11` still points to `catch { Stop("control-reservation"); throw; }`, but v33 does not implement that behavior.

### High: failure and cleanup evidence is not host evidence

`ControlBroker-v33.cs:94-120` normalizes cleanup and constructs a UTF-8 record in memory. It does not write a real receipt, preserve a PowerShell `ErrorRecord`, execute the inherited Stop/Force path, or verify native handle/listener closure. The v33 receipt explicitly leaves `fullSourceAttestation`, `allDiagnosticSinksBounded`, `runtimeAuthorized` and `runnableCandidate` false, despite its 21/21 focused checks.

The prior v28 review reached the same boundary for the integrated finite derivative: ob-02/03, ob-04/05, ob-08/10 and ob-11/12 remain unproved, including native effects, mutable filesystem state, arbitrary host/socket diagnostics, broker receiver binding, generic serialization and primary-error retention. The v33 controls add useful in-memory checks but do not remove those host-level findings.

### Medium: accounting is sequential and non-atomic

The v33 preservation receipt records `accounting: "Sequential measurement, not atomic reservation"`. The route also states that shared/atomic reservation and concurrency remain unmeasured. This is sufficient for a bounded sequential derivative, not for claiming that a live broker can reserve the candidate envelope safely under concurrent or mutable inputs.

### High: runtime and browser gates remain intentionally closed

The dormant candidate's first executable statement remains `throw 'Integration pending: execution prohibited'` in `Browser104-v21.pending.txt:3`. Its later selection gate rejects when `runtimeAuthorized` is false (`Browser104-v21.pending.txt:27-29`). Existing status and receipts remain browser **0/84 normal / 0/9 failure**, with the historical v20 throw UNKNOWN and PID 15348 cause UNRESOLVED. No new runtime evidence can be inferred from the compiled controls.

## Verified Evidence

- Existing v33 receipt: `tests-v33.json` records 21 passed, 0 failed, compiled true, source SHA-256 `dcd5a16087f566b36acaafdf536b3baf07771d24514e6af047ad69317cf5be99`, and all four authority flags false.
- Existing v33 preservation receipt: `preservation-v33.json` records 768 chained originals, unchanged HEAD `5b462263326ad50f54c37ecc8fc1057a9510d309`, task remaining 423,765 under the approved 2,150,000-byte task ceiling, and protected headroom 881,663.
- Existing v21 static integration validation: `validation-review-a1.json` records 49 passed checks and semantic closure pending.
- Existing independent binding/closure review: `review-static-a1.json` records 11 passed checks, including the coordinated-omission counterexample; it did not authorize evaluation.
- Existing v28 finite integration review: all 15 historical obligations remain REJECT_UNPROVED and the finite candidate retains an unconditional execution guard.

## Read-Only Validation

Commands and checks performed for this review:

- Read-only `git status --short`, `git diff --stat`, `git diff --name-only` and `git log --oneline -10` to preserve the pre-existing worktree state.
- SHA-256 and JSON checks for `ControlBroker-v33.cs`, `Route-v33.json`, `tests-v33.json` and `preservation-v33.json`.
- PowerShell AST parsing of `Test-ControlBroker-v33.ps1`, `Verify-ControlBroker-v33.ps1` and the dormant `Browser104-v21.pending.txt`; all had zero parse errors.
- Verified the dormant candidate's first AST statement is exactly `throw 'Integration pending: execution prohibited'`.
- Read existing v21/v22/v28 static reports and receipts; no historical browser, host, native, Node, crypto or candidate execution was repeated.

Product tests, lint, formatter, typecheck, product build and database tests **NOT RUN**. Browser/MV3, native, host/listener, candidate Run/Verify, installation, deletion, network and Git mutation **NOT RUN**.

## Required Next Task

Before proposing guarded integration, perform one independently anchored typed transitive-closure review for the exact dormant candidate and its transformation recipe. It must:

1. Derive every evaluation, import, dot-source, reflection, dynamic-source, compile, read, conditional-fallback, generated, native/platform and mutable-runtime input rather than trusting a caller-supplied `requiredIds` list.
2. Bind each producer to its exact receiver and operation, including the inherited limits/closure/file checks, `ReserveControls` and `WriteControl` catch/rethrow path, real writer/receipt sink, and cleanup ownership.
3. Add adversarial omission and rebinding checks that retain the original caller anchor and reject a revised manifest that omits a source still referenced by the candidate.
4. Keep the first-statement guard, false authority flags, existing caps/reserve/envelope, ownership/signature/parent gates and all runtime exclusions unchanged.

If that closure review passes, a separate approval can scope an inert guarded derivative. It must still not remove the guard or claim browser/host acceptance without fresh ownership, native cleanup, listener, Chrome/MV3, CSP/RNG/WASM and lifecycle evidence. Do not begin browser/runtime work or M2.2 from this checkpoint.

## Preservation

Created: this dated review report. Appended: `docs/CURRENT_STATUS.md` and `reports/latest-session.md`. Deleted: none. Modified product source, package manifests, API/schema/migrations, candidate fixtures, `docs/DECISIONS.md` and milestone checkboxes: none. Existing staged, unstaged and untracked work was preserved.

**Status:** review complete; integration not ready; next task is the independent typed transitive-closure review above.
