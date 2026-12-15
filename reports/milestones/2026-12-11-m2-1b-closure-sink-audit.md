# M2.1b supplemental closure and sink audit — 2026-12-11

**PARTIAL.** The supplemental dependency-set repair rejects the coordinated classifier omission with a deliberately revised digest. Fresh checks pass **26/26 closure, 10/10 sink, and 21/21 independent limited-oracle regressions**. Complete semantic dependency closure and complete inherited diagnostic allocation/privacy bounds remain unproved. `fullSourceAttestation=false`, `allDiagnosticSinksBounded=false`, `runtimeAuthorized=false`, `runnableCandidate=false`.

Browser acceptance remains **0/84 normal, 0/9 failure**. M2.1b and full M2 remain open. The limited PUBLIC M3 shell remains complete; full M3 remains open. No decision or milestone checkbox changes.

## Scope and verified state

HEAD is `5b462263326ad50f54c37ecc8fc1057a9510d309`; PowerShell is **5.1.26100.10248**; the actual date is **2026-12-11**. The starting Git status contained **441 entries**, including staged and unstaged user work. AGENTS.md, project overview/status/decisions, relevant PRD/architecture/security/database/API/M2-plan sections, package manifests, existing tests and recent Git history were inspected. No mandatory missing document was established. No product behavior, API, schema, migration, dependency or infrastructure changes.

The [prior four-gap assessment](<2026-12-11-m2-1b-no-browser-integration-preparation.md#text=## Four-gap assessment>) remains historical evidence. Its 49/49 and 11/11 suites were **NOT RERUN**. The 11 transform outputs were **not independently regenerated in this audit**; current checks verify their pinned bindings and reject changes. Source, candidate, JS and C# were read as inert text only.

## Four-gap results

1. **Attest before evaluation: scoped static ordering holds; runtime unverified.** The original candidate retains its unconditional first-body throw. `Browser104-v21.pending.txt:24` still calls `Assert-IntegrationManifest21`, not the supplemental attestor. Its classifier evaluation at lines 91–94 remains visible and source-pinned. The supplemental `-RequireFull` path rejects unconditionally. No guard was removed and no candidate was evaluated. A body throw alone is not a universal module-effect guard: the host wrapper has static imports at lines 4–6, whose linking/loading precedes body evaluation under ECMAScript assumptions. Actual loader/platform behavior was not tested.
2. **Typed transitive closure: the concrete omission is repaired in the supplemental validator; full semantic closure remains open.** The 114-source authority is separate from the subject's `requiredIds`. Fresh revised-digest omissions of classifier n2, CapturePipe n30, fallback broker n51 and fallback controllers n104–106 reject with `dependency-set22`. The independent oracle additionally derives the classifier obligation from the actual candidate's `Classify.integrated-v21.pending.txt` read and `. ([scriptblock]::Create($legacy))` expression. Removing its target from the typed evaluation with a newly computed digest rejects with `oracle-target-mismatch`; it does not depend on retaining the original subject digest. The same source-derived rejection covers CapturePipe and fallback broker/controller targets. All ten dependency classifications are deletion-tested with revised digests. Unknown categories and unknown edges in known categories reject; duplicate and misclassified edges reject. The original 33 selected edges, including legitimate fallback/platform/transitive dependencies, are accepted. This finite oracle is not a complete execution graph.
3. **Candidate/selection/host/preflight/adapter bindings: integrity remains verified within the pinned set; integration remains open.** The new validator pins the recipe, source identities, bytes, evaluation, transform/proof snapshots and 28 PowerShell operation fingerprints. These are change detectors. They do not resolve arbitrary dispatch, generated-code semantics or TOCTOU. The preserved guarded candidate still uses its original attestor; no integrated repair is claimed. Historical binding tests are not recounted as fresh tests.
4. **Result/envelope/funding: scoped output bounds pass; inherited producers and privacy remain open.** Fresh arithmetic verifies a conservative projected-result bound of **182,272 bytes** (`544*320+8192`) below **262,144**, a **126-byte** fixed fallback, and bounded successful nested host frames **6,214 + 393,284 = 399,498 bytes** below **524,288**. The preceding exact result maximum of 119,568 bytes is historical, not freshly recomputed. Policy totals are **2,997,252 → 2,857,988 → 2,784,260**, including the separate **4,096-byte closeout receipt** once. The emergency slot remains **16,384 bytes**. Per-slot limits neither bound allocations made before checks nor sanitize arbitrary payloads.

## Deterministic inventories and source blockers

The [fresh sink census](<evidence/2026-12-08-m2-1b-next-attempt/closure-sink-audit-20261211-a1/sinks-fresh.json>) reproduces **114 sources and 27 selected diagnostic families**, including exact regex offsets. The [independent oracle and census](<evidence/2026-12-08-m2-1b-next-attempt/closure-sink-audit-20261211-a1/oracle-fresh.json>) records each recipe source index, exact SHA-256/length, lexical counts and offset-hash aggregate, the 33 source-derived obligations, revised mutation digests and rejection reasons. Its separate lexical scan finds **637 output, 373 allocation and 325 dispatch matches**; its **28 PowerShell inventories contain 2,172 command/member invocations and 1,438 other property accesses**. Overlaps/comments are possible; zero matches never prove absence. All source semantic verdicts remain `REJECT_UNPROVED`.

The 114-source list explicitly calls itself a conservative review set rather than an execution graph. It contains provenance/build/test/history sources as well as candidate dependencies. Two earlier diagnostics `.pending.txt` sources are pinned and lexically scanned but not included in the 28 PowerShell invocation inventories. Neither 114 pins nor 33 selected typed edges establishes complete semantic reachability, even under fixed interpreter/platform assumptions.

Exact locations below are relative to `reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/`. Prefix `P/` means `integration-preparation-20261211-v21-6a93f2c8-r3/`; prefix `N/` means `runner-0af24d4f-aa30-4657-bfc1-134a9784efbf/`.

| Source location | Verified fact and unresolved proof |
| --- | --- |
| `P/DiagnosticsProjection-v21.ps1:6` | `$Value.PSObject.Properties[$Name]` then `.Value` can invoke getters. Successful fixed-schema output excludes arbitrary input strings, but getters/iterators may allocate or perform effects before projection; byte caps do not resolve their origin or behavior. |
| `NativeBindings-v5.cs:13,19`; `CapturePipe-v5.cs:54,62` | Reflected `GetMethod`/`Invoke` calls depend on actual receiver types and ambient loaded assemblies. Static expression pins do not prove method identity. Capture reads cap counts at 262,144 and names at 128 UTF-8 bytes, while payload privacy and receiver semantics remain open. |
| `P/Preflight-Browser104-v21.ps1:18,23,54`; `RawAccounting-v5.cs:25` | Generated verifier evaluation, mutable manifest-directed reads, filesystem enumeration and process/CIM observations depend on runtime state. No preflight/CIM/native invocation was performed. Static evidence cannot freeze external state or prove race freedom. |
| `P/Host.browser104-v21.mjs:4–6,41`; `Host.control-v9.mjs:1–32` | Static imports, transformed data-URL import and retained protocol import remain effects beyond hashes. Bundled worker/extension/WASM and loader/platform semantics have no complete independent closure proof. |
| `N/Job.error5-diagnostic-v1.cs:118,236,288,297,367–374` | Events and historical members accumulate; each retained pipe has a 1,048,576-byte cap, but full exception strings and secondary strings lack complete producer/count bounds. A 32-process simultaneous limit does not bound historical churn. |
| `P/Browser104-v21.pending.txt:77–78` | The member/event check follows `$job.Observe(...)`; 128/2,048 postproduction checks cannot establish pre-allocation maxima. Raw native identity metadata is internal; this audit emits no raw command line/arguments. |
| `Deadline.integrated-v5.cs:53–54,152–154,225`; `N/Operator.cs:23,79–80` | Bridge event count is checked before insertion; control bytes cap at 2,048 and evidence at 262,144. Arbitrary public strings and full failure/secondary aggregation remain unresolved. Operator status caps 2,048 UTF-16 code units; exception accumulation does not inherit that bound. |
| `OutputBroker-integrated-v6.cs:112,155,177,191–192` | Input arrays clone before slot checks. Public `Stop(category)` retains arbitrary `reason`; JSON/UTF-8 allocation occurs before the emergency size check. Disk caps and fixed normal callers do not prove every reflected/public caller is bounded or privacy-safe. |
| `P/WriterBindings-v21.ps1:34,54–56`; `P/Browser104-v21.pending.txt:246` | Generic JSON serializes arbitrary values before broker limits. Host frame parsing/encoding and closeout objects require producer proofs. Result projection bounds only its successful fixed schema. |
| `Host.control-v9.mjs:19,107` | `JSON.stringify(value)` precedes inner size tests; dynamic `error.name`, callbacks and platform/stderr failures are not covered by the two successful frame bounds. |
| `ControlTransport-v9.mjs:29,45`; `BrowserControl-v8.mjs:30` | Native control `socket.write(frame)`, HTTP response completion and `throw new Error(reason)` are transitive effects/failure sinks without their own primary source rows among the 27 families. The census contains their sources, but is not a complete semantic sink inventory. The independent oracle explicitly records them as unresolved. Network control payloads are not automatically diagnostics, and bytes alone do not prove privacy. |
| `P/Browser104-v21.pending.txt` final `[pscustomobject]` expression | Final pipeline formatting/export still depends on consumer and ambient formatting behavior. No universal allocation/privacy bound follows from the result-file slot. |

No custom cryptography was introduced. System SHA-256 establishes integrity only. Existing ownership/signature/parent/acceptance checks, primary-error retention, cleanup failures, deadlines and 1 GiB/32-process native limits are preserved as source; their runtime success was not tested.

## Fresh commands and results

From the repository root, the exact successful fresh regression commands were:

```powershell
& 'reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/closure-sink-audit-20261211-a1/Test-Closure-Audit.ps1'
& 'reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/closure-sink-audit-20261211-a1/Test-Sinks-Audit.ps1'
& 'reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/closure-sink-audit-20261211-a1/Test-Oracle-Audit-r2.ps1'
```

Exit 0 respectively: **26 passed/0 failed**, **10 passed/0 failed**, **21 passed/0 failed**. [Closure receipt](<evidence/2026-12-08-m2-1b-next-attempt/closure-sink-audit-20261211-a1/closure-fresh.json>). Scripts were parsed and effects inspected first. Closure/sink derivatives only redirect original source roots and CreateNew outputs; they preserve original assertions and never evaluate candidates. The oracle loads the exact-pinned function-only static helper and uses inert text/data mutations.

Actual earlier failures are retained: an initial baseline command named helper `H`, which collided with PowerShell's history alias (`Cannot locate the history for Id 49`); it failed before writing. After checking absence, a renamed helper captured the baseline. The initial `Test-Oracle-Audit.ps1` passed parsing but failed on an empty-array JSON hash (`GetBytes: Array cannot be null`) before creating a receipt. That failed source is preserved. The new `Test-Oracle-Audit-r2.ps1` serializes arrays explicitly and compacts the census to stay within budget; it then passed. No identical failed mutation was replayed.

Other actual read-only commands: `git rev-parse HEAD`; `git log`; `git status --porcelain=v1`; `git ls-files --cached --others --exclude-standard`; `git ls-files --stage`; `git diff --no-ext-diff --binary`; `Get-Content -Encoding UTF8`; `rg -n`; `Get-FileHash`; PowerShell `Parser.ParseFile`/`ParseInput`. Dedicated file reads/listings and source-linked review were also used. The existing `.gitignore` CRLF normalization warning was observed during read-only Git inspection.

Final accounting command:

```powershell
& 'reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/closure-sink-audit-20261211-a1/Verify-Audit.ps1'
```

Its [self-inclusive preservation receipt](<evidence/2026-12-08-m2-1b-next-attempt/closure-sink-audit-20261211-a1/preservation-audit.json>) is the authority for final raw bytes, funded headroom, exact file hashes, UTF-8 validation, append lengths and passage-link checks. A final separate readback checks its hashes/totals after creation.

| Validation | Result |
| --- | --- |
| Fresh source/static/inert mock regression suites | 26/26 + 10/10 + 21/21 PASS; no runtime acceptance |
| PowerShell parser/static inspection | PASS before permitted helper/test execution; exact source fingerprints compared |
| Product unit/integration tests | NOT RUN — Node/product boundary |
| Lint | NOT RUN — Node tooling excluded |
| Format checker | NOT RUN — no formatter execution; text readback only |
| Typecheck | NOT RUN — Node tooling excluded |
| Build | NOT RUN — Node/native/product execution excluded |
| Database/migrations | NOT RUN — outside bounded task |
| Browser/Chrome/MV3/Node/JS import or execution | NOT RUN |
| Native compile/job, host/listener/HTTP, signals, candidate Run/Verify/import/evaluation, consumed replay | NOT RUN |
| Installs/deletions/staging/commit/push/deployment/M2.2/next milestone | NOT RUN |

## Preservation, inventory and budget

The baseline chain covers **696 earlier originals plus all 13 supplemental correction files = 709 preexisting files**. Final validation requires **707 whole files unchanged**, plus exact original byte prefixes for the two appended documents. Earlier derivatives, receipts and tested candidates remain untouched. HEAD and normalized staged entries must match the baseline; this audit also captured raw `.git/index` bytes before edits, matching the preceding receipt, and checks them again. The preceding correction did not capture an initial raw-index baseline, so this audit does not retroactively prove that earlier interval. Original status entries must remain; only the new report/evidence status entries are allowed. The overall unstaged diff changes because of authorized appends; byte-prefix checks preserve earlier user edits.

The supplemental correction created these **13 files**, all now preserved: `Attest-Closure-v22.ps1`, `Audit-v22.md`, `baseline-v22.json`, `checks-v22.json`, `Evaluation-v22.json`, `preservation-v22.json`, `Recipe-v22.json`, `Sinks-v22.json`, `sink-checks-v22.json`, `SourceSet-v22.txt`, `Test-Closure-v22.ps1`, `Test-Sinks-v22.ps1`, `Verify-Preservation-v22.ps1`. Its verified total is **311,825 bytes**; it modified/deleted no earlier files.

This audit creates **11 files**: this dated report and ten evidence files under `closure-sink-audit-20261211-a1`: `baseline-audit.json`, `Test-Closure-Audit.ps1`, `Test-Sinks-Audit.ps1`, `closure-fresh.json`, `sinks-fresh.json`, preserved failed `Test-Oracle-Audit.ps1`, passing `Test-Oracle-Audit-r2.ps1`, `oracle-fresh.json`, `Verify-Audit.ps1`, and `preservation-audit.json`. Only `docs/CURRENT_STATUS.md` and `reports/latest-session.md` are modified, by explicit-UTF-8 byte append. No deletions. No DECISIONS or milestone checkbox updates. The final receipt enumerates every new evidence file and report with hashes, excluding its own impossible self-hash; its own byte length is included.

Fixed budget: cap **109,051,904**, reserve **5,242,880**, candidate envelope **2,784,260** including the 4,096 closeout receipt. Before the correction raw was **98,421,866**, funded headroom **2,602,898**. After the correction raw was **98,733,691**, headroom **2,291,073**. Correction plus this review and documentation must be **≤524,288**; this review has **212,463** available. The final self-inclusive receipt enforces exact measured growth against both baselines, includes all new sources/failed derivatives/receipts/report/doc appends, and requires nonnegative headroom. Its accounting retains the previously inspected exclusions (reparse paths and designated cache/profile/store trees); it is that policy's raw total, not total disk use. No `/tmp` was used.

## Limitations and recommendation

**The bounded audit is finished; the M2.1b source-preparation objective remains PARTIAL.** Rejected/unexplained semantics remain closed to full-scope claims. Integrity of a finite source set under system/interpreter assumptions is established only for the selected checks. Full source attestation is still unsupported even before runtime, because ambient dispatch, getter/iterator behavior, generated JS/native semantics and effect/sink completeness remain unresolved. Runtime platform behavior, mutable external state and TOCTOU are additional unverified dimensions. Historical v20 exact throw and PID 15348 cause remain UNKNOWN/UNRESOLVED. No authorization/tool denial occurred in this audit.

Next recommended bounded task, **not begun**: define independently checkable generated-code/receiver/platform obligations and new bounded diagnostic adapters with privacy and pre-allocation proofs, then integrate the supplemental authority into a new guarded derivative. Retain no-browser scope until separately authorized; do not start M2.2 or another milestone.
