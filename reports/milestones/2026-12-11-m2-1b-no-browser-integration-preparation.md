# M2.1b — Independent no-browser integration-preparation review

**Date:** 2026-12-11 (+06:00). **Status:** PARTIAL. This bounded source-review, static-validation and evidence-recording task completed; M2.1b integration acceptance and full M2 remain incomplete. The implementation candidate stays explicitly dormant. This review did not execute it or authorize browser/native work.

## Scope and verified state

Reviewed the current guarded v21 derivatives, attestor, source/provenance manifests, finite transformation port, binding-rejection and synthetic tests, writer/result projection, current status, reports, project docs and package manifests. Baseline HEAD was `5b462263326ad50f54c37ecc8fc1057a9510d309`; 438 worktree status entries were present. A read-only baseline inventory records 686 existing files. Existing modifications and staged entries were preserved; no source derivative, candidate, selection or manifest was edited. No deletion, staging, commit or push occurred.

The current evidence directory is [`integration preparation r3`](<evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r3/>). Reviewed source anchors include the [guarded candidate](<evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r3/Browser104-v21.pending.txt>), [attestor](<evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r3/Attest-Integration-v21.ps1>), [source manifest](<evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r3/integration-v21-sources.json>), [transformation port](<evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r3/TransformClosure-v21.ps1>), [writer bindings](<evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r3/WriterBindings-v21.ps1>) and [diagnostic projection](<evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r3/DiagnosticsProjection-v21.ps1>). Historical reports/results are not counted as freshly rerun unless named as such. No mandatory context document was missing.

## Four-gap assessment

### 1. Attest before evaluation — static ordering verified; runtime unverified

The candidate retains its unconditional first executable throw, and its dormant path places source attestation and transformation verification before downstream runtime adapter dot-sourcing. The independent byte attestor checks the declared manifest digest, strict UTF-8, manifest bounds/policy, node shape and unique IDs, canonicalized relative paths, allowed roots, alias collisions, exact byte lengths and SHA-256, declared edges, entries and reachability. Static mutation tests reject manifest tampering, missing/tampered bytes and a changed guard before an evaluation callback. Seven current PowerShell sources parsed with zero errors in this review; the integrated suite also parsed selected candidate sources before applying tests.

That evidence proves the tested source ordering and byte checks under the tested preparation inputs; it does not prove an invoked candidate runtime, race resistance, the trustworthiness of operating-system executables, or the full semantic dependency graph. The bootstrap attestor itself is evaluated after its separate caller-held hash check and before graph attestation; that independent pin is a trust assumption, and pathname reopening for dot-sourcing is not demonstrated race-safe. Leaf/ancestor reparse checks are source-reviewed, while the adversarial reparse rejection is a model only; no link or race fixture was created. The candidate's permanent guard was not removed.

### 2. Reachable dependency closure — unresolved; a concrete counterexample was reproduced

The current integrated suite freshly verified 114 declared nodes, 133 declared edges and 11 recomputed finite text transformations; tampered, omitted and rebound transformation records rejected. Those tests establish integrity for the pinned records, not that the manifest independently enumerates every evaluated, imported, dot-sourced, reflected/dynamic, compile, read, conditional-fallback, mutable-runtime or platform input.

The attestor compares `requiredIds` with the IDs in the same manifest; it does not derive the complete required set from an independently anchored execution/evaluation recipe. An isolated test removed the `Classify.integrated-v21.pending.txt` node and all its `requiredIds`, entry and edge references, then supplied a deliberately revised test digest. The attestor accepted the resulting 113-node manifest although the candidate text still references the classifier. The original caller-pinned digest was not bypassed; this controlled counterexample shows why digest integrity alone is not semantic closure. The production candidate remains pinned to its current manifest, but complete closure remains **PENDING**, so `fullSourceAttestation=false` is correct.

### 3. Candidate/selection/host/preflight/adaptor bindings — current set and stale-binding rejection verified statically

The independently rerun predicate accepted the current binding set and rejected six single-change mutants: stale candidate selection, stale runtime adapter, stale preflight selection, stale retained verifier, stale host selection and omission of the host inner-root correction (seven checks including the unmodified set). The current dormant candidate AST has two job-start call sites with four arguments each and a token-variable reference; the review did not execute either call or disclose any secret value. The selection remains `runtimeAuthorized=false` and `runnableCandidate=false`.

This is source-level/predicate coverage, not a proof of runtime compatibility among PowerShell, Node, native code, Chrome and MV3. No JavaScript parser, Node import, native compilation or browser loading was run.

### 4. Result-size, envelope and funding — scoped static/synthetic bounds verified

The fresh suite exercised the actual writer serialization function in isolated mocks. Its exact projected fixed-schema maximum is 119,568 UTF-8 bytes including the newline, below the 262,144-byte result slot; the conservative analytic ceiling is 182,272 bytes. Limit−1 and limit passed, limit+1 rejected, and serialization/Stop failure used a fixed 126-byte fallback while preserving the primary error. The inherited envelope is 2,784,260 bytes including a 4,096-byte receipt; the 109,051,904-byte cap and 5,242,880-byte reserve were unchanged. The previously recorded candidate preparation was 922,199 bytes, below its 1,048,576-byte allowance; previous raw accounting was 98,088,604 bytes with 2,936,160 bytes of headroom after reserve/envelope. The independent final preservation/budget check below recalculates accounting after this review's evidence and report are present.

These results cover the projected fixed schema and reviewed accounting model, not arbitrary inherited diagnostic sinks or runtime output. A complete independent review of all inherited native/host sinks and actual writer/broker behavior during an authorized runtime remains outstanding.

## Fresh validation and actual results

- PowerShell 5.1.26100.10248 parser run: **7 selected review/tooling scripts, 0 parse errors**.
- `Test-Integration-v21.ps1`, result [`validation-review-a1.json`](<evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r3/validation-review-a1.json>): **PASS, 49/49**. Includes exact declared bytes/graph, 11 transformations, stale-guard/manifest/source rejection, ownership/signature/parent/cleanup preservation, primary-error retention, adversarial diagnostic projection, exact result maximum and envelope checks. It records semantic closure as pending and native/browser as NOT RUN.
- [`Test-Review.ps1`](<evidence/2026-12-08-m2-1b-next-attempt/integration-review-20261211-a1/Test-Review.ps1>) and [`review-static-a1.json`](<evidence/2026-12-08-m2-1b-next-attempt/integration-review-20261211-a1/review-static-a1.json>): **PASS, 11/11**, including six binding mutants, pending-flag checks, candidate job-start AST, and the controlled dependency-omission counterexample.
- Initial review baseline: [`baseline.json`](<evidence/2026-12-08-m2-1b-next-attempt/integration-review-20261211-a1/baseline.json>) records HEAD, Git index/diff identities, status and hashes for 686 existing files before review edits.

Fresh run commands (both exited 0):

```powershell
& 'reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r3/Test-Integration-v21.ps1' -ExpectedManifestSha256 'aa3e86a5512930352b9cd637b49233924b7b2a77979caa470f6dcd7c1da3cfcb' -ExpectedToolingSha256 'a449749c9d3ee2ead116a596ae39ffcd8dcf03fabdf418a93a7e3887bf3cf022' -ResultName 'validation-review-a1.json'
& 'reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-review-20261211-a1/Test-Review.ps1' -ResultName 'review-static-a1.json'
```

Additional actual commands: `Get-Date -Format o` confirmed 2026-12-11 and +06:00; `git rev-parse HEAD`, `git status --porcelain=v1`, `git log`, `git ls-files --stage`, `git -c core.quotePath=false ls-files --cached --others --exclude-standard`, and `git diff --no-ext-diff --binary` were read-only inspections/baseline inputs. SHA-256/length inventories used `Get-FileHash` and strict UTF-8 byte reads. `[Management.Automation.Language.Parser]::ParseFile` checked the seven baseline scripts and the fresh review test before invocation. Two byte-appends added 2,432 bytes to current status and 2,816 bytes to latest session; their old prefixes are checked against baseline hashes. The first accounting command, `& 'reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-review-20261211-a1/Verify-Review.ps1' -ResultName 'preservation-review-a1.json'`, exited 1 on an ambiguous PowerShell 5.1 `Split` overload while validating links; no receipt was written. The source remains unchanged, and [the exact failure](<evidence/2026-12-08-m2-1b-next-attempt/integration-review-20261211-a1/preservation-review-a1-failure.txt>) is retained. The corrected fresh source uses `IndexOf`/`Substring`, parsed with zero errors, and is invoked as `& 'reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-review-20261211-a1/Verify-Review-r2.ps1' -ResultName 'preservation-review-a2.json'`; its receipt records the actual result, self-inclusive bytes, link count and inventory. The a2 rerun exited 0. The final invocation is `& 'reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-review-20261211-a1/Verify-Review-r2.ps1' -ResultName 'preservation-review-a3.json'` after this report update. No existing fixed-name result file was overwritten.

The 49-check and 11-check suites passed; the separate first preservation/link verifier failed as recorded above. An exploratory read of `apps/web/test/shell.test.ts` returned `filesystem_not_found`; the actual `.tsx` source was found and read. Existing Git CRLF warnings on `.gitignore` were observed without staging or changing it. Historical failures remain retained: the initial builder failed with `Cannot overwrite variable Host because it is read-only or constant`; the earlier r2 privacy regex failed after 40 checks because it matched `consoleImages`. Corrected historical 43/49-check runs and historical 7-binding results are not added to fresh counts. Prior PUBLIC-shell reporting records root lint failure (667 errors across 35 evidence files) and root formatting failure (seven evidence parse errors plus style warnings); neither was rerun or repaired here.

**Format checks:** NOT RUN (root Node-based tooling excluded). **Static link/preservation/accounting:** a1 FAIL as recorded; corrected a2 PASS, exit 0; final a3 result in the linked receipt. **Product unit/integration tests:** NOT RUN. **Lint:** NOT RUN. **Typecheck:** NOT RUN. **Product build:** NOT RUN. **Database tests:** NOT RUN. **Node/crypto harness, JavaScript execution/import, candidate Run/Verify, Chrome/browser/MV3, native compilation/job, host/listener/HTTP, consumed replay, process signals, installation, deployment, M2.2:** NOT RUN / excluded. No hosted or web checks were necessary for this PowerShell evidence-review task.

## Preservation, changes and durable status

The final read-only preservation/accounting result is recorded in [`preservation-review-a3.json`](<evidence/2026-12-08-m2-1b-next-attempt/integration-review-20261211-a1/preservation-review-a3.json>). The preceding successful a2 checkpoint recorded **684/684 unchanged files**, **two complete prior document prefixes preserved**, **0 deletions**, unchanged HEAD/index, all **438 baseline status entries retained**, and **440 current entries** (only the new report and review directory added). It validated **21 local links / eight exact-text passages** in the new report and appended sections. Untouched historical links were not rerun. The a2 inclusive accounting was **98,416,626 raw bytes**, leaving **2,608,138 bytes** after reserve/envelope. The final a3 command reruns the same reviewed verifier after this report update, with a fresh result name; its self-inclusive totals and link count are authoritative for final bytes. No files were deleted.

The three retained implementation-preparation directories total **930,177 bytes**, including the fresh integrated-test receipt, below their existing **1,048,576-byte** ceiling. That subtotal does not include the separate independent-review directory or durable report/status growth; those bytes are explicitly included in the aggregate raw accounting and do not enlarge cap, reserve or runtime envelope. This distinction prevents treating the old implementation subtotal as total new evidence.

Created:

- `reports/milestones/2026-12-11-m2-1b-no-browser-integration-preparation.md`.
- `reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-review-20261211-a1/baseline.json`.
- `reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-review-20261211-a1/Test-Review.ps1`.
- `reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-review-20261211-a1/review-static-a1.json`.
- `reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-review-20261211-a1/preservation-review-a2.json`.
- `reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-review-20261211-a1/preservation-review-a3.json`.
- `reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-review-20261211-a1/preservation-review-a1-failure.txt`.
- `reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-review-20261211-a1/Verify-Review-r2.ps1`.
- `reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-review-20261211-a1/Verify-Review.ps1`.
- `reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r3/validation-review-a1.json`.

Modified: `docs/CURRENT_STATUS.md` and `reports/latest-session.md` to record verified facts. No product source, generated derivative, package manifest, API/schema/migration, `docs/DECISIONS.md` or milestone checkbox was changed. Prior user and M3 files are within the preservation inventory. The limited PUBLIC M3 shell remains complete; full M3 remains open. No commit or push.

## Known limitations and next recommended task

- M2.1b remains **PARTIAL**; browser acceptance stays **0/84 normal, 0/9 failure**. Current runtime compatibility, native ownership/cleanup, listener identity, Chrome grant/handshake/lifecycle, CSP, RNG/WASM, crypto and full M2 are unverified.
- Full semantic dependency closure and independently anchored required-source enumeration remain the principal integration blocker. Mutable accounting/runtime inputs, conditional fallback, platform executables, all inherited native/host diagnostic sinks and parent-directory TOCTOU also need explicit, independently justified treatment.
- Job Object limits remain 1 GiB/32 processes; deadlines remain session 30 minutes, readiness 10 seconds, fault 15 seconds, group 60 seconds and operation 5 seconds. Synthetic ownership/cleanup checks and byte-identical sensitive classifier/supervisor functions do not establish live containment or fresh cleanup eligibility.
- The exact historical v20 throw and PID 15348 cause remain **UNKNOWN/UNRESOLVED**. Do not infer their cause from this review.
- Recommended next task: independently specify and verify the typed transitive source/dependency closure against the exact dormant candidate and transformation recipe, including all evaluation/import/reflection/dynamic-source/compile/read/fallback edges and mutable/platform inputs. Keep the existing candidate guard, caller-pinned anchors, ownership/signature/parent gates, caps/reserve/envelope and runtime exclusion; do not change completion metadata until that closure is independently demonstrated. Do not begin browser/runtime work or M2.2.

**Overall:** review and permitted checks are complete; integration acceptance is **partial**, not complete. No acceptance is inferred from metadata alone.
