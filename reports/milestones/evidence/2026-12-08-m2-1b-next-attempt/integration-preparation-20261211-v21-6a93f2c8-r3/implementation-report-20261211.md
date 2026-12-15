# M2.1b source integration preparation — December 11, 2026

Status: **PARTIAL**. The guarded source preparation, independent byte attestor, privacy projection and permitted tests exist. Complete reachable-source closure is still unproved. No browser acceptance or full M2 completion is claimed. No new authorization is requested for the remaining static work.

`runnableCandidate=false`, `runtimeAuthorized=false`, `fullSourceAttestation=false`. The first body statement of the PowerShell candidate is still the unconditional pending throw. The host wrapper also begins with a pending throw. Selection has no profile or session identity. No guard was removed or bypassed for validation.

## Verified implementation and four required gaps

| Gap | Verified result | Evidence |
| --- | --- | --- |
| Attest before downstream evaluation | Implemented in dormant candidate ordering and tested statically. Caller pins the attestor and generated manifest; declared files are length/hash verified and leased before adapters. The guard prevents reaching this design at runtime. | [Candidate](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r3/Browser104-v21.pending.txt>), [attestor](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r3/Attest-Integration-v21.ps1>), [49-check result](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r3/validation-r3-a1.json>) |
| Complete dependency/transformation closure and independent trust | **Unresolved integration gate.** Independent caller-pinned tooling and a fixed preservation baseline exist. All 114 declared nodes and 133 edges validate. Eleven finite transformation records are recomputed and mutations rejected. The graph is still a conservative review set: broad provenance edges and manifest-supplied requiredIds do not independently demonstrate complete semantic coverage. | [Manifest](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r3/integration-v21-sources.json>), [finite transformer](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r3/TransformClosure-v21.ps1>), [provenance](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r3/integration-v21-provenance.json>) |
| Candidate, selection, host, preflight and adaptor bindings | Fresh v21 bindings pass static checks and seven supplemental checks, including six explicit stale/omitted-binding mutants. Inner host filesystem roots are explicitly inherited; both preflight selection reads use v21; verifier is the fresh derivative. Runtime compatibility is unverified. | [Binding rejection result](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r3/binding-rejections-a1.json>), [builder](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r3/Build-Integration-v21.ps1>) |
| Whole-result diagnostic bytes and current funding | The exact allowlisted projected schema reaches **119,568 UTF-8 bytes**, including LF, below 262,144. Fixed fallback is 126 bytes. The actual writer function body passes mocked serialization/Stop failure checks. The inherited slots plus receipt sum to 2,784,260. Current accounting and original preservation are captured separately, including the final receipt's own bytes. This proves this schema and its tested writer boundary, not every unexecuted native/host transport. | [Projection](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r3/DiagnosticsProjection-v21.ps1>), [49-check result](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r3/validation-r3-a1.json>), [final preservation/accounting receipt](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r3/preservation-final-a2.json>) |

## Scope and preserved security behavior

Only fresh preparation derivatives were created. No preexisting source/evidence file was changed or deleted. No Git staging, commit, push, reset or deletion occurred. Project status, decisions and session documents were not edited, as expressly excluded for this phase. Application code, APIs, schema, migrations, infrastructure and dependencies were unchanged.

Classifier ownership, valid signature, single creation-ordered owned-parent and acceptance functions are byte-identical to the retained approved derivatives. Complete-WorkDeskSupervisor is byte-identical to its inherited source. Console hash equality remains observational. Primary ErrorRecord identity survives the isolated diagnostic copy and cleanup failure cases. Runtime C# sources remain pinned without compilation. Job Object 1 GiB/32-process limits and 30-minute/10-second/15-second/60-second/5-second deadlines were not changed.

The projection retains only bounded integers, strict booleans, finite ASCII enums and fixed failure categories. It drops arbitrary strings, command lines, argv, flag values, image paths, exceptions and unknown properties from the projected result. Maximum member count is 544: 128 each in two arrays, 32 each in eight arrays, plus 32 preflight references. Secondary failures are capped at 16. Stage history accumulation is capped at 32 in the newest candidate. Projection does not mutate the internal control object.

Preflight result projection now occurs before native preflight returns. Candidate result serialization uses the same projection. Cleanup diagnostic helpers return fixed categories. Host request method diagnostics are reduced to GET, HEAD or a fixed rejection category. Full independent audit of every inherited native/host diagnostic sink remains part of the unresolved semantic review; no runtime privacy certification is asserted.

## Serialized bound proof

All retained values are ASCII. Four member integers have a maximum 11-byte decimal representation; false is the longer boolean representation. Every member therefore has an exact maximum of 217 bytes including its fixed keys and punctuation. The maximum construction fills every array and secondary-failure entry, chooses every longest fixed enum, includes all fixed failure strings, sets every bounded root/preflight integer to the longest representation and every boolean to false. Arbitrary Unicode, controls, quotes and backslashes are supplied as canaries but are discarded before serialization. The serializer is compact ConvertTo-Json -Depth 24, strict UTF-8 without BOM, with exactly one final LF.

The measured exact schema maximum is 119,568 bytes. A separate conservative structural ceiling of 544*320+8192 = 182,272 bytes also remains below 262,144. Boundary checks cover 262,143 and 262,144 accepted and 262,145 rejected. The writer-body test uses the real generated function body with only its native broker parameter type relaxed to object, a mock broker, and a mocked evidence sink. It checks normal bytes against the exact maximum and forces both conversion and broker Stop to throw; the written fallback is the fixed 126-byte BLOCKED record. No compiler, process, browser or network call is reachable in this test.

## Eleven finite transformations

Recorded outputs cover the broker cap text, control-pipe text, deadline handshake text, composite native source, transformed native verifier, inner host module, served page controller, conditional control-controller helper and three conditional sidecar HTML variants. Each record includes exact UTF-8 byte count/hash, named inputs and consumer. Outputs are computed in memory and hashed; they are not imported, compiled or executed and are not persisted as executable generated source.

The conditional OutputBroker-v5 fallback, writer source manifest, old v11 selection, v19/v20 builders, external protocol, static assets and selected 21 fixture files are pinned. Immutable retained WorkspaceManifest files are conservatively included except declared control-output files. Mutable runtime profile/config/tmp/control/output data, accounting histories and platform binaries require a complete typed treatment; a conservative static source set is not that treatment. The finite JavaScript ports were reviewed against the wrapper but were not cross-checked by executing JavaScript, which is prohibited.

## Validation actually performed

- Current revision builder: PASS, exit 0.
- Current integrated parser/static/rejection/isolated suite: **49 PASS**, exit 0.
- Supplemental current/stale binding checks: **7 PASS**, exit 0.
- Tooling parsers before generation: five sources PASS, zero errors; generated selected PowerShell sources also parse in the 49-check suite. Supplemental binding and preservation scripts were parsed before invocation.
- The historical 15 diagnostic scenarios were re-exercised inside the isolated suite, together with helper argument, Chrome root and parent rejection cases. A historical saved PASS is not substituted for integration acceptance.
- Ancestor reparse rejection: model-only test. Real filesystem link/race tests: NOT RUN.
- Product unit/integration tests: **NOT RUN** — inspected scripts execute prohibited Node.
- Lint: **NOT RUN** — same constraint.
- Typecheck: **NOT RUN** — same constraint.
- Product build: **NOT RUN** — same constraint.
- Database tests: **NOT RUN**.
- Candidate Run/Verify, native/browser jobs, Chrome, Node, crypto harness, host/listeners, dev server, consumed replay and runtime cleanup: **NOT RUN**, excluded by authorization.

## Exact preparation invocations and outcomes

The paths below are workspace-relative and the invocations are the preparation commands, not captured process command lines. Read-only inspection additionally used git status/log/diff/ls-files, Get-Content, Get-FileHash, Select-String, Get-ChildItem and Parser::ParseInput/ParseFile; file/tool reads are not represented as runtime test commands.

```powershell
& 'reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8/Build-Integration-v21.ps1' -ExpectedToolingSha256 '15cf3ceafc864964165642a93fa32431fdb1b2b5c7e71ffac9bcea036c9ad98c'
```
FAIL: Cannot overwrite variable Host because it is read-only or constant. Partial files remain preserved. No retry in that directory.

```powershell
& 'reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r2/Build-Integration-v21.ps1' -ExpectedToolingSha256 'd977a3254e90e6d40c033bd33c992c8000ba83d79ddb968fdc272d75e724a0fb'
```
PASS. Manifest b7ab03a51c25a797bc8329eba4e1e7a04041f2de99fb6daa3e3706804b50c6e0. Guarded; full closure pending.

```powershell
& 'reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r2/Test-Integration-v21-r2.ps1' -ExpectedManifestSha256 'b7ab03a51c25a797bc8329eba4e1e7a04041f2de99fb6daa3e3706804b50c6e0' -ExpectedToolingSha256 'd977a3254e90e6d40c033bd33c992c8000ba83d79ddb968fdc272d75e724a0fb' -ResultName 'validation-r2-a1.json'
```
FAIL after 40 checks. The privacy regex wrongly matched the permitted consoleImages property. The failed result is preserved. Source was inspected before a fresh test correction.

```powershell
& 'reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r2/Test-Integration-v21-r3.ps1' -ExpectedManifestSha256 'b7ab03a51c25a797bc8329eba4e1e7a04041f2de99fb6daa3e3706804b50c6e0' -ExpectedToolingSha256 'd977a3254e90e6d40c033bd33c992c8000ba83d79ddb968fdc272d75e724a0fb' -ResultName 'validation-r3-a2.json'
```
PASS: 43 checks. Script hash e9b70bbca4d5c032ab26f28c37b8caa715350d0a033856e9e05413d835191c3c was checked before execution. This older stress result was 119,558 bytes; the later full maximum includes the longest preflight rootReferences integer.

```powershell
& 'reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r3/Build-Integration-v21.ps1' -ExpectedToolingSha256 'a449749c9d3ee2ead116a596ae39ffcd8dcf03fabdf418a93a7e3887bf3cf022'
& 'reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r3/Test-Integration-v21.ps1' -ExpectedManifestSha256 'aa3e86a5512930352b9cd637b49233924b7b2a77979caa470f6dcd7c1da3cfcb' -ExpectedToolingSha256 'a449749c9d3ee2ead116a596ae39ffcd8dcf03fabdf418a93a7e3887bf3cf022' -ResultName 'validation-r3-a1.json'
& 'reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r3/Test-BindingRejections-v21.ps1' -ExpectedManifestSha256 'aa3e86a5512930352b9cd637b49233924b7b2a77979caa470f6dcd7c1da3cfcb'
```
All three PASS, exit 0: builder, 49 checks, seven binding checks. Invoked separately, not as one chained runtime action.

```powershell
& 'reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r3/Verify-Preservation-v21.ps1' -ResultName 'preservation-final-a1.json'
```
PASS. All 439 originals unchanged; HEAD/index entries/unstaged diff unchanged. After its own receipt, preparation 873,653 bytes, raw 98,040,058, remaining funded headroom 2,984,706. The final a2 receipt includes later binding artifacts and this report; consult it for the final inclusive values.

Non-test tooling failures were also inspected: read-only exploratory PowerShell one-liners had empty-pipeline and unmatched-brace parser errors; corrected bounded commands later succeeded without writes. One TransformClosure write call was rejected for an unknown tool argument; directory inspection confirmed the target did not exist before the corrected creation. These failures are not suppressed or represented as successful validation.

## Preservation, funding and anchors

HEAD remains 5b462263326ad50f54c37ecc8fc1057a9510d309. Logical staged-entry SHA-256 is 312683e4500c283ea1faca584f37f9a61df6e4b1df196fcf6f48e36ba871a8c6. Unstaged binary-diff text SHA-256 is f9b7ebf93f605133ac6475220260cf25bc29296880e0bdd9db9bf2c80a6d5744. Hash input is UTF-8 joined by LF with no added terminal LF. All 435 baseline porcelain entries remain; only three preparation directories add entries. Physical .git/index stat-cache bytes are not the staged-entry identity claim.

All 439 original evidence file lengths and SHA-256 values match the captured baseline, including consumed v11/v18/v20 material, unspent v19 and the r2 diagnostic proposal. The previously missing integration-recovery-20261210-r3-9c42d6e1 directory is still absent.

Funding uses a reviewed read-only PowerShell port of RawAccounting-v5.cs with the same retained-history, temporary-tree exclusions, evidence, documentation and log accounting. It does not compile or run the historical accounting source. Cap 109,051,904, reserve 5,242,880, output envelope 2,784,260 including receipt 4,096 remain unchanged. The preparation ceiling is 1,048,576 bytes. No limits were expanded. Final receipt accounts for its own size; no later file should be added without re-accounting.

Independent anchors:

- Preservation baseline: 3a9e4b6fd1ec67af21fe177b5e5ec97f2077c62799b44db2051235381062890e.
- Current tooling manifest: a449749c9d3ee2ead116a596ae39ffcd8dcf03fabdf418a93a7e3887bf3cf022.
- Current generated source manifest: aa3e86a5512930352b9cd637b49233924b7b2a77979caa470f6dcd7c1da3cfcb.
- Supplemental binding script: 8bcc4aaf785ce06c4e28ebe3d34552b7ff7b2cb7f0f69b29b664d1b6e09d2b49.
- Preservation script: 2e6ada0fe2654437ce09e38977a634b536d60b1b5f3345c6c8cef42be1581302.

Caller-held expected digests are the bootstrap trust assumption. A digest copied from an attacker-controlled file is not independent trust. No product cryptography or external dependency was added.

## Known limitations and next authorized task

The next task is to finish the independent typed source audit and bind that audit to the builder and attestor before changing the source-attestation completion metadata. It must explicitly enumerate evaluation, compilation, import, read, transformation and fallback relationships, classify mutable runtime/accounting data and platform executables, and reject omissions against independently anchored expectations. The existing manifest's provenance fan-out and self-supplied requiredIds are insufficient proof. This report does not authorize changing security gates or performing runtime work.

Ancestor checks before and after file opening, plus retained FileShare.Read leases, do not eliminate parent-directory TOCTOU or prove handle-based no-follow behavior. Filesystem reparse behavior is modeled, not exercised with actual links. JavaScript has text review only; no JavaScript parser or Node was run. Native job ownership, cleanup, broker durability, listener identity, Chrome extension grant/handshake/lifecycle, CSP, RNG/WASM and crypto remain unverified. Historical v20 exact throw and PID 15348 cause remain UNKNOWN. Browser acceptance remains uncompleted; no M2.2 work began.

## Source references

- [Persistent project instructions](<AGENTS.md>), [Project Overview](<docs/PROJECT_OVERVIEW.md>), [Current Status](<docs/CURRENT_STATUS.md>), [Decisions](<docs/DECISIONS.md>), [PRD](<docs/PRD.md>), [Architecture](<docs/ARCHITECTURE.md>), [Security](<docs/SECURITY.md>), [Database Schema](<docs/DATABASE_SCHEMA.md>), [API Specification](<docs/API_SPECIFICATION.md>).
- [M2 phase boundary](<docs/M2_IMPLEMENTATION_PLAN.md#text=### M2.1b - Real browser/MV3 feasibility, before adoption>), [Latest Session](<reports/latest-session.md>), [Integration evidence and acceptance](<reports/milestones/2026-12-10-no-browser-integration-status.md#text=## Evidence and acceptance>).
- [Retained pending diagnostic candidate](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/diagnostics-proposal-20261210-r2-4b7e29c0/Browser.v2.pending.txt>), [historical runtime](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/Runtime104-v10.ps1>), [historical host wrapper](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/Host.browser104-v20.mjs>), [inner host](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/Host.control-v9.mjs>), [historical preflight](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/Preflight-Browser104-v11.ps1>), [writer policy/serialization](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/WriterBindings-v5.ps1>), [raw accounting](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/RawAccounting-v5.cs>).

## Exact file inventory

Every listed file is newly created during this preparation, including retained failed revisions. Modified preexisting files: **none**. Deleted files: **none**. Builder, test and transformer corrections were made only to newly owned sources before their current tooling anchor was generated; pinned derivatives were not overwritten. No helper files are delivered.
- Created: [item](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8/Attest-Integration-v21.ps1>)
- Created: [item](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8/browser104-v21-selection.json>)
- Created: [item](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8/Build-Integration-v21.ps1>)
- Created: [item](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8/Classify.integrated-v21.pending.txt>)
- Created: [item](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8/ControlRouting-v21.ps1>)
- Created: [item](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8/Deadline104-v21.ps1>)
- Created: [item](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8/DiagnosticsProjection-v21.ps1>)
- Created: [item](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8/integration-v21-tooling.json>)
- Created: [item](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8/Preflight-Browser104-v21.ps1>)
- Created: [item](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8/preservation-baseline.json>)
- Created: [item](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8/Runtime104-v21.ps1>)
- Created: [item](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8/SupervisorCleanup-v21.ps1>)
- Created: [item](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8/Test-Integration-v21.ps1>)
- Created: [item](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8/Verify-Workspace-v21.pending.txt>)
- Created: [item](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8/WriterBindings-v21.ps1>)
- Created: [item](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8/WriterRuntime-v21.ps1>)
- Created: [item](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r2/Attest-Integration-v21.ps1>)
- Created: [item](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r2/Browser104-v21.pending.txt>)
- Created: [item](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r2/browser104-v21-selection.json>)
- Created: [item](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r2/Build-Integration-v21.ps1>)
- Created: [item](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r2/Classify.integrated-v21.pending.txt>)
- Created: [item](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r2/ControlRouting-v21.ps1>)
- Created: [item](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r2/Deadline104-v21.ps1>)
- Created: [item](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r2/DiagnosticsProjection-v21.ps1>)
- Created: [item](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r2/Host.browser104-v21.mjs>)
- Created: [item](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r2/integration-v21-provenance.json>)
- Created: [item](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r2/integration-v21-sources.json>)
- Created: [item](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r2/integration-v21-tooling.json>)
- Created: [item](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r2/Preflight-Browser104-v21.ps1>)
- Created: [item](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r2/preservation-baseline.json>)
- Created: [item](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r2/Runtime104-v21.ps1>)
- Created: [item](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r2/SupervisorCleanup-v21.ps1>)
- Created: [item](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r2/Test-Integration-v21.ps1>)
- Created: [item](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r2/Test-Integration-v21-r2.ps1>)
- Created: [item](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r2/Test-Integration-v21-r3.ps1>)
- Created: [item](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r2/validation-r2-a1.json>)
- Created: [item](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r2/validation-r3-a2.json>)
- Created: [item](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r2/Verify-Workspace-v21.pending.txt>)
- Created: [item](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r2/WriterBindings-v21.ps1>)
- Created: [item](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r2/WriterRuntime-v21.ps1>)
- Created: [item](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r3/Attest-Integration-v21.ps1>)
- Created: [item](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r3/binding-rejections-a1.json>)
- Created: [item](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r3/Browser104-v21.pending.txt>)
- Created: [item](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r3/browser104-v21-selection.json>)
- Created: [item](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r3/Build-Integration-v21.ps1>)
- Created: [item](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r3/Classify.integrated-v21.pending.txt>)
- Created: [item](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r3/ControlRouting-v21.ps1>)
- Created: [item](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r3/Deadline104-v21.ps1>)
- Created: [item](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r3/DiagnosticsProjection-v21.ps1>)
- Created: [item](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r3/Host.browser104-v21.mjs>)
- Created: [item](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r3/implementation-report-20261211.md>)
- Created: [item](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r3/integration-v21-provenance.json>)
- Created: [item](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r3/integration-v21-sources.json>)
- Created: [item](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r3/integration-v21-tooling.json>)
- Created: [item](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r3/Preflight-Browser104-v21.ps1>)
- Created: [item](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r3/preservation-final-a1.json>)
- Created: [item](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r3/preservation-final-a2.json>)
- Created: [item](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r3/Runtime104-v21.ps1>)
- Created: [item](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r3/SupervisorCleanup-v21.ps1>)
- Created: [item](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r3/Test-BindingRejections-v21.ps1>)
- Created: [item](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r3/Test-Integration-v21.ps1>)
- Created: [item](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r3/TransformClosure-v21.ps1>)
- Created: [item](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r3/validation-r3-a1.json>)
- Created: [item](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r3/Verify-Preservation-v21.ps1>)
- Created: [item](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r3/Verify-Workspace-v21.pending.txt>)
- Created: [item](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r3/WriterBindings-v21.ps1>)
- Created: [item](<reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r3/WriterRuntime-v21.ps1>)
