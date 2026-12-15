# M2.1b - Verified source recovery and guarded source capsule

**Date:** 2026-12-07 (Asia/Dhaka)
**Outcome:** This bounded source-recovery/control stage is COMPLETE. M2.1b remains PARTIAL: browser acceptance, lifecycle, fresh retained-root ownership and a complete operational preparation/runner/closeout set are not complete.

## 1. Requested stage, plan and unchanged boundaries

The user asked the agent to analyze, plan and implement the next stage directly. The agent read mandatory context, inspected actual Git/manifests/tests/evidence and explained this implementation before writing:

1. Recover public helper source from task-owned recorded write operations and compare with independently recorded execution hashes.
2. Keep recovered originals distinct from new control code and empty historical paths.
3. Implement a bounded manifest/read-lock guard and exercise meaningful positive/negative cases.
4. Preserve verified source bytes durably, read them back and update status/reporting.

This follows [the preceding reconciliation](2026-12-07-m2-1b-recovery-reconciliation.md), [agent instructions](../../AGENTS.md), [M2 plan](../../docs/M2_IMPLEMENTATION_PLAN.md), [security requirements](../../docs/SECURITY.md) and original [browser proposal](2026-12-07-m2-1b-browser-preparation.md). It is a source-recovery/control stage, not permission to bypass the explicit stop on recurring unexplained changes. No native ownership retry, native process signaling, cleanup/deletion, browser launch/loading, cryptography, installation, adoption or M2.2 occurred.

Repository baseline before these edits: **107 files**, index empty, published HEAD **5b462263326ad50f54c37ecc8fc1057a9510d309**. Inherited source, documents and earlier reports are preserved. Runtime helpers live only in an exact task-owned temporary directory; repository additions are a report and a non-executable JSON source/evidence archive.

## 2. Source recovery actually implemented

Public tool-write records for this same WorkDesk task contain the runner/build source and the runner's later precise update. The recovery code interprets only Add/Update patch data, requires each update to match exactly once, and does not execute historical commands. Both LF and CRLF representations were calculated; the CRLF bytes match independent historical execution identities.

| Recovered source | Bytes | Matching historical execution SHA-256 |
| --- | ---: | --- |
| m2-1b-reconciled-command.ps1 | 8,972 | 8b54b7cfeef006e014e7c2c44efcadd6132a8770a4ce14ee477d494bd8ee5bd6 |
| m2-1b-reconciled-build.mjs | 7,873 | 7f49e1ae94f6dc50a77d6db3aa22e4b983f2de4bacd4e9005e9f3c6976d945d8 |

Runner provenance: Add operation **custom_call_725a3a1eb7f24ec497a5fe803d4152a3**, then the exact root-epoch correction **custom_call_4bcd8950904c46ceb79683ba2ab8c22f**. Build provenance: **custom_call_09b7017f31b94e3aa0a4e25da45d6bd3**. These are historical task tool-call identities, not new executions.

The [source archive](evidence/2026-12-07-m2-1b-source-capsule.json) preserves the recovered bytes as bounded base64 data alongside their SHA-256 values, provenance and acceptance evidence. It also preserves the newly authored guard, test harness and benign fixture as explicitly new code. Source content is not dynamically loaded or executed from the JSON archive.

Replaying the closeout's recorded edits also reproduced its frozen failed-02 source identity **6ea933cc46c68851d10cfdc718854861635256cd2097b7394d6a1b8f11fbdecd**, confirming that intermediate patch reconstruction. The later closeout candidate has no independently established accepted execution identity here; it was not promoted or executed. Seven newer diagnostic/integrity/recovery helpers remain empty at their historical paths. Missing source was not called recovered merely because a result says PASS.

The truncation's writer/cause remains UNKNOWN. These source copies were recovered from nonempty recorded write data and then hash-verified, not invented from result metadata. No monitoring, system-setting changes, unrelated-history inspection or timestamp-based attribution was used.

## 3. Guard/control implementation

Exact owned task root:
`C:\Users\sifat\AppData\Local\Temp\workdesk-m2-1b-source-recovery-Il0XNo`.

Run identity: **eb00ebe5-82d7-4c64-8dab-348b701d5f0a**.
Working capsule: the root's **capsule-v1** directory.

Created runtime/control files:

- Invoke-SealedSources.ps1: new manifest/source inspection guard; optionally executes only a benign synthetic fixture.
- Test-SealedSources.ps1: positive/negative acceptance harness.
- fixtures/probe.ps1: benign structured-result identity fixture.
- sources/m2-1b-reconciled-command.ps1 and sources/m2-1b-reconciled-build.mjs: exact recovered originals.
- Owner/manifest, bounded test cases, provenance, baseline, structured results and archive round-trip evidence.

The guard checks run/command identity, an externally supplied manifest digest, exact owned-root marker/creation identity, relative paths, existing reparse attributes, duplicate paths and size/count bounds. It holds **FileShare.Read** streams for the manifest, owner and each verified source through inspection/synthetic execution and post-hash verification; streams are released in finally. PowerShell source is parsed before the synthetic fixture can execute. Result identity is checked afterward.

Bounds: **64 sources**, **2 MiB/source**, **16 MiB/source set**, **128 KiB manifest**, **4 KiB owner**, a checked **five-second verification budget**. The budget is checked at bounded stages; it is not an independent preemptive native watchdog. The existing browser/native deadline requirements are unchanged.

Guard SHA-256:
**f11f28bad3ebba2498c2e5b884f1833a076ca575270ed3933cb595690e3d52a0**.

Canonical source manifest SHA-256:
**83411bba8607739030a1b0ef27efb43d9e0b4bf781e698055cc581cfecce7ccf**.

The guard/test source bytes were compared with the exact authored payload before use. The test harness and guard were held under read-sharing locks during execution. Microsoft documents [FileShare semantics](https://learn.microsoft.com/dotnet/api/system.io.fileshare) and [PowerShell ParseFile](https://learn.microsoft.com/dotnet/api/system.management.automation.language.parser.parsefile). Those API descriptions support the implementation choice; the actual controls below establish the observed behavior on this host.

## 4. Actual acceptance

**16 cases / 84 assertions PASS**, uncached, structured outcome PASS. Expected negative cases are successful guard tests, not successful workload executions.

| Case | Observed boundary |
| --- | --- |
| Valid inspection | PASS; sources checked, no fixture executed |
| Valid synthetic execution | PASS; structured run/command result matched |
| Write attempted while locked | PASS; actual writer rejected with a sharing error, bytes unchanged |
| Empty source | Rejected before execution |
| Changed source | Rejected before execution |
| Missing source | Rejected before execution |
| Unsafe relative path | Rejected before execution |
| Duplicate path | Rejected before execution |
| Wrong manifest digest | Rejected before execution |
| Wrong run identity | Rejected before execution |
| Invalid PowerShell syntax | Rejected before execution |
| Wrong synthetic result identity | Rejected after the intentionally benign malformed-result fixture executed |
| Wrong root identity | Rejected before execution |
| Wrong owner digest | Rejected before execution |
| Missing synthetic fixture | Rejected before execution |
| Too many sources | Rejected before execution |

Every case verifies stream release afterward by reopening available source files for read/write without modifying them. Positive cases verify post hashes. The longest case was **414 ms**; all cases were below the guard's checked budget.

A separate canonical capsule inspection also passed: **three source entries**, no fixture execution, post hashes verified, all leases released, **363 ms**.

Syntax checks actually run: **four PowerShell ParseFile checks** (guard, harness, recovered runner, fixture) and **one Node --check** (recovered build helper), all PASS. These are source syntax checks, not TypeScript application compilation.

Archive verification decoded all **five sources / 25,976 bytes** to a new owned round-trip directory and independently compared byte counts/SHA-256. All matched; no restored runtime source executed. The archive is retained in the repository, so verified copies no longer depend solely on Copilot's helper paths or a single temporary directory.

## 5. Limits and next operational gate

This stage does not establish a complete working browser supervisor or cleanup tool. The recovered runner expects companion owner/spec/native files relative to its location; it was parsed but not executed. The recovered build was syntax-checked, not invoked for packaging or target rebuilds. A future operational set must bind every companion input and preserve historical evidence separately.

The new guard is a cooperative integrity control, not an OS security sandbox, an atomic native no-follow proof, a persistent lock between sessions or a replacement for the native Job Object/deadline supervisor. Its files are verified during observed checks; no long-term immunity to deletion/truncation is claimed. The cause of prior loss remains unresolved. Restoring to a different directory requires fresh ownership/creation identities and a fresh manifest; old root ownership must not be reused.

The original retained root and marker are unchanged. This task rehashed **20 prior recovery files** and the marker; no native process/root-reference/exclusive inspection or deletion occurred. Earlier historical eligibility is not current deletion/reuse authorization. Original failed closure remains FAILED / NOT VERIFIED.

Browser **0/84 normal / 0/9 genuine failure** and all lifecycle gates remain NOT RUN. Next operational work is to establish an attested non-destructive ownership/closeout set, prove current eligibility, and finish reproducible fixture/fault-MV3 orchestration before any browser launch or manual grant. M2.1b and overall M2 remain incomplete; M2.2 is not started. M1/M1.4b's independent hosted-Actions blocker remains.

## 6. Validation commands, errors and evidence budget

| Category | Actual result this stage |
| --- | --- |
| Exact recovered-source hashes | PASS: two matches |
| Guard acceptance | PASS: 16 cases / 84 assertions |
| Canonical source inspection | PASS |
| PowerShell syntax | PASS: four checks |
| Node source syntax | PASS: one check |
| Source archive round-trip | PASS: five sources |
| Targeted evidence JSON formatting | PASS: Prettier 3.10.2 write/check, exit 0 |
| Documentation/preservation/read-back | PASS, exit 0: 45 Markdown files / 691 local links / 11 fragments; 103 baseline files unchanged |
| Main installation | NOT RUN |
| Main application/configuration/API/PostgreSQL tests | NOT RUN |
| Main formatting / lint / typecheck / build | NOT RUN / NOT RUN / NOT RUN / NOT RUN |
| Native ownership/containment/cleanup suites | NOT RUN |
| Browser / lifecycle / hosted CI | NOT RUN / NOT RUN / NOT RUN |

Commands actually run include mandatory-context Get-Content/rg/Git reads; bounded pinned-Node readers of this task's public tool-write records; exact patch reconstruction and SHA-256 comparison; PowerShell ParseFile; node --check; locked invocation of Test-SealedSources.ps1; locked canonical guard inspection; Node archive decoding and independent byte/hash checks. No installation or dependency command ran.

Three setup errors are preserved as tooling errors, not passing acceptance: a first Node reader mixed CommonJS require with top-level await and was corrected with an async wrapper; an initial candidate filter omitted pure Update patches and was broadened; a source-generation command used a JavaScript replacement string whose dollar sequences corrupted the generated command. That command failed parsing before execution and wrote no helper files. The corrected command used literal concatenation and verified authored bytes before tests. This last local quoting error does not establish the cause of the earlier Copilot truncation.

The read-only pre-closeout accounting found **34,446,023 bytes / 1,166** existing session evidence files, plus **557,884 bytes / 93** task-owned files, **35,003,907 bytes combined**, without following links. The compact repository archive and final reports/checker outputs fit within the unchanged **48 MiB / 50,331,648-byte** public/sanitized allowance. No browser profile, generated key, plaintext canary or whole transcript was archived. Task-owned source/control directories are intentionally retained as reproducible public evidence; no false zero-resource-cleanup claim is made.

Final documentation checker verified **109 files: 103 baseline files unchanged / four modified / two created / zero deleted**, preserved all **63,703** earlier decision bytes, the Git index/HEAD/upstream, four historical result hashes, 20 prior recovery file hashes, the original marker and five capsule/archive/round-trip source identities. Empty staging remains. Its conservative evidence upper bound was **35,963,254 bytes**, below **50,331,648 bytes**, including a 1 MiB task-work reservation. Final metadata/read-back can increase it slightly; the final checker recomputes it.

Raw git diff --check exits **2** on **11 inspected Markdown two-space hard-break findings**. No blanket suppression or unrelated formatting was applied. This does not change the separately reported application categories, all NOT RUN.

## 7. Repository inventory

Modified:

- docs/CURRENT_STATUS.md
- docs/DECISIONS.md (append ADR-026 only after preserved prior bytes)
- docs/M2_IMPLEMENTATION_PLAN.md
- reports/latest-session.md

Created this report and [its source/evidence archive](evidence/2026-12-07-m2-1b-source-capsule.json). No repository files deleted. All main source/dependencies/compiler/schema/CI and earlier reports remain preserved. Nothing staged, committed or pushed.
