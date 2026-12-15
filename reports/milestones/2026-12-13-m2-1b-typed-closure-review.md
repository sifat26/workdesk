# M2.1b typed source and receiver closure review - 2026-12-13

## Outcome

**The finite typed source map is integrity-verified; complete semantic closure remains REJECT_UNPROVED. Guarded integration is not ready.** This review found and verified an existing v22 supplemental closure package that already addresses the earlier coordinated-omission defect with a separately pinned source list, a typed evaluation recipe, and revised-digest adversarial regressions. It would be inaccurate to describe that specific omission check as unaddressed.

The supplemental authority is not wired into the exact r3 candidate: its guarded body would call `Assert-IntegrationManifest21` and `Assert-TransformProof21` at `Browser104-v21.pending.txt:20-26`, not `Assert-Closure22`. The candidate retains the first executable statement `throw 'Integration pending: execution prohibited'` at line 3. No candidate, JavaScript, native code, Node module, browser, process, listener, network, or build recipe was evaluated or executed in this review.

## Typed Source and Receiver Map

The following map is based on the exact r3 candidate, its `Build-Integration-v21.ps1`/`TransformClosure-v21.ps1` recipe, and the 33 declared edges in `integration-closure-20261211-v22-a1/Evaluation-v22.json`. “Receiver named” means a statically recorded target; it does not certify the runtime type, dispatch target, or complete effect.

| Producer/source | Typed edge and receiver | Verified status / remaining issue |
| --- | --- | --- |
| `Browser104-v21.pending.txt:19-32` bootstrap | Dot-source `Attest-Integration-v21.ps1`; read `integration-v21-sources.json`; dot-source `TransformClosure-v21.ps1`, `DiagnosticsProjection-v21.ps1`, `Runtime104-v21.ps1`, and `SupervisorCleanup-v21.ps1`; read v21 selection | Current v21 flow and pins are source-identifiable. Supplemental `Attest-Closure-v22.ps1` is not called by this candidate. V21 subject `requiredIds` is not a semantic completeness oracle. |
| `Browser104-v21.pending.txt:91-94` | Read `Classify.integrated-v21.pending.txt`, then `[scriptblock]::Create($legacy)` and dot-source/evaluate that exact text | The v22 typed recipe records both `dynamic-source` and `evaluate` edges. Source membership is pinned; execution semantics are intentionally not exercised. |
| `Runtime104-v21.ps1:4-10` | Transform and `Add-Type` `OutputBroker-integrated-v6.cs`; compile `RawAccounting-v5.cs`, `NativeBindings-v5.cs`, `CapturePipe-v5.cs`; dot-source `ControlRouting-v21.ps1` | The v22 recipe records compile and dot-source targets. .NET type/assembly resolution, Windows loader/DLL identity, and runtime receiver identity remain unproved. |
| `ControlRouting-v21.ps1:3-15` | Dot-source `WriterRuntime-v21.ps1`; transform `CapturePipe-v5.cs`; compile `WorkDeskControlPipeV8`; reflection calls `GetMethod("WriteControl")` against the broker receiver | Literal transformation and intended `WriteControl` target are pinned, but reflection resolves by name and the concrete receiver/method identity is not independently established. |
| `WriterRuntime-v21.ps1:3-6,22-46` | Dot-source `WriterBindings-v21.ps1`; conditional compile fallback; read `writer-integrated-sources-v6.json`; install controller sidecars from source files and retained extension HTML | Declared fallback, manifest-driven reads, and sidecar sources appear in the typed map. Optional/dormant reachability and the complete set of manifest-driven paths are not proven as a finite execution graph. |
| `WriterBindings-v21.ps1:7-37,46-66` | Read `full-output-envelope-v1.json`; build `WorkDeskBrokerV5` policy; serialize evidence and deliver `Write`/`WriteClosure` to broker | Producer and nominal broker receiver are identified. Generic JSON serialization occurs before size enforcement; output allocation/privacy and arbitrary callers remain unresolved. |
| `Deadline104-v21.ps1` and `TransformClosure-v21.ps1:38-60` | Insert handshake gate into `Deadline.integrated-v5.cs`; concatenate native job, deadline, operator, and socket sources; evaluate transformed preflight verifier via `ScriptBlock.Create` | The finite text recipes and their inputs are source-pinned. C# compilation and scriptblock execution are dormant; assembly/runtime behavior, mutable filesystem/process state, and verifier effects are not certified. |
| `Host.browser104-v21.mjs:4-41` | Static Node imports; read `Host.control-v9.mjs`; generate a data-URL module; import control transport and browser identity; read selection/bootstrap text | Exact textual imports and transforms are pinned. Static ESM imports resolve/evaluate before the module-body throw; Node loader and generated-module semantics were not parsed or executed. |
| `Host.control-v9.mjs`, `ControlTransport-v9.mjs`, browser and retained fixtures | Import Node built-ins and retained protocol; dynamic controller text; browser extension workers, page assets and optional WASM/RNG variants | Sources and selected edges are pinned. Browser/worker/WASM import closure, callbacks, CSP/engine behavior, and every dynamic module/effect are not independently derived. |
| Native `NativeBindings-v5.cs`, `CapturePipe-v5.cs`, runner C# inputs | Reflection by method name (`Force`, `Write`, `Stop`); P/Invoke to Windows libraries; process, pipe, and listener receivers | File/needle pins establish identity of text only. Receiver types, method resolution, DLL identity, ownership, native cleanup, and platform behavior remain unproved. |

`Build-Integration-v21.ps1` and `TransformClosure-v21.ps1` record eleven finite text transformations: broker-cap replacement; control-pipe rename/limit/receiver rewrite; deadline gate insertion; native source concatenation; generated verifier/preflight; host data-URL module; served host page/controller; optional controller; and three sidecar HTML outputs. The v22 transformation snapshots and hashes detect drift in those outputs; they are not an independent JavaScript/native semantic parser or an execution graph.

## V22 Supplemental Authority

The existing v22 supplement contains:

- `SourceSet-v22.txt`: 114 exact source keys, explicitly described as a conservative review set, not an execution graph.
- `Recipe-v22.json`: separately pinned source byte lengths and SHA-256 values, plus transformation/provenance fingerprints.
- `Evaluation-v22.json`: 33 source-linked typed edges: 9 dot-source, 4 read, 3 evaluate, 5 dynamic-source, 4 compile, 2 fallback, 2 import, 2 reflection, 1 mutable, and 1 platform.
- `Attest-Closure-v22.ps1`: exact source/recipe pins, source-set matching, edge-needle presence and target membership, PowerShell operation fingerprints, and a first-statement guard check. `-RequireFull` deliberately rejects with `full-closure-rejected22`.
- `Test-Closure-v22.ps1` / `checks-v22.json`: recorded 26/26 static/mocked regressions, including six omissions (n2/n30/n51/n104/n105/n106), same-count substitution, revised-digest omission, new edge/source, stale transformation, and authorization-promotion refusal. These historical tests were inspected, **not rerun**.

## Fresh Read-Only Checks

A structured PowerShell 5.1 read-only cross-check of the existing v22 package found:

- The ordered 114-key source set exactly matches the recipe's 114 ordered records.
- All 114 current source lengths and SHA-256 values match the recipe; **0 pin failures**.
- The recipe SHA-256 matches the literal recipe pin in the v22 test harness.
- All 33 declared edge needles are present in their declared source; **0 needle failures**. This validates the declared needles, not completeness of the edge list.
- All declared edge targets belong to the fixed 114-source set except the explicitly permitted subject manifest target; **0 target-membership failures**.
- PowerShell AST parsing of 30 source-set `.ps1`/`.pending.txt` inputs produced **0 parse failures**; the candidate AST’s first statement remains the exact pending-execution throw.
- `checks-v22.json` and `preservation-v22.json` were read and report 26 passed / 0 failed and preservation PASS. Their suites were not executed again because the harness uses `CreateNew` for its existing receipt.
- Git at review start: HEAD `5b462263326ad50f54c37ecc8fc1057a9510d309`; index SHA-256 `c578ef0f5c293ceb0542c4a5afef857f556424f42d32755dd784093a35ff9566`; 465 existing status entries (312 staged, 11 unstaged, 148 untracked). This review preserves them.

Commands/checks actually performed:

- Read-only `git status --porcelain=v1`, `git rev-parse HEAD`, `git hash-object .git/index`, and `git log --oneline -10`.
- PowerShell 5.1 JSON parsing, path/length/SHA-256 comparisons for all v22 sources, edge-needle searches, candidate AST parsing, and parser checks across the 30 PowerShell/pending-text sources.
- Read-only searches and reads of the exact r3 candidate, build/transform recipe, runtime/writer/control/preflight/host sources, v22 evaluation/attestor/test receipts, and prior no-browser/closure/sink reports.

Product tests, lint, formatter, typecheck, build, database tests, v21/v22 regression suites, JavaScript parsing, candidate/host evaluation, Node, C# compilation, browser, native, process/CIM, listener, HTTP, installation, and Git mutation: **NOT RUN**.

## Decision and Remaining Work

The concrete coordinated-omission defect in the v21 subject-derived `requiredIds` oracle is repaired **inside the supplemental v22 static validator**. That is a finite integrity/control improvement, not full semantic closure and not an integrated candidate repair. The unaltered candidate continues to call only the v21 validator and stays unconditionally dormant. All four flags remain false: `fullSourceAttestation`, `allDiagnosticSinksBounded`, `runtimeAuthorized`, `runnableCandidate`. Browser acceptance remains 0/84 normal and 0/9 failure; historical v20 throw is UNKNOWN and PID 15348 cause is UNRESOLVED.

Before considering a new guarded derivative, the next bounded review should independently classify (a) generated JavaScript module/worker/WASM dependency and loader effects, (b) native reflection receiver and DLL/assembly identities, and (c) mutable runtime/provider inputs. Any later diagnostic adapters require privacy and pre-allocation bounds, not merely post-serialization slot caps. If those reviews remain unresolved, full integration remains blocked. Do not remove the guard, authorize runtime/browser work, or begin M2.2 from this result.

## Preservation

Created: this dated review report. Appended: `docs/CURRENT_STATUS.md` and `reports/latest-session.md`. Deleted: none. Modified product source/candidate/manifest/dependencies, `docs/DECISIONS.md`, API/schema/migrations, and milestone checkboxes: none. No historical suite was rerun and no user work was reverted.

**Status:** typed finite map reviewed and current pins verified; complete semantic closure rejected/unproved; guarded integration remains not ready.
