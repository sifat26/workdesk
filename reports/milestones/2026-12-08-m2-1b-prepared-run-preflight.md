# M2.1b prepared-run preflight - blocked before browser execution

**Date:** 2026-12-08 (Asia/Dhaka)  
**Outcome:** **BLOCKED** at prepared-source consistency. M2.1b remains incomplete: **0/84 normal / 0/9 failure** browser observations, all lifecycle gates **NOT RUN**. No browser, new root or runtime started by this continuation. [Static audit](evidence/2026-12-08-m2-1b-next-attempt/prepared-run-static-preflight-v1.json).

## Authority and preserved state

The latest explicit user instruction approves **96 MiB / 100,663,296 raw public/sanitized evidence bytes**, retaining at least **5 MiB / 5,242,880 bytes** for runtime results, cleanup and reporting. This supersedes the pending-approval wording in the [historical budget proposal](2026-12-08-m2-1b-next-attempt-budget-review.md). It authorizes only the existing prepared run `0af24d4f-aa30-4657-bfc1-134a9784efbf`; no replacement root or automatic browser retry. Process-only policy bypass is approved for inspected, hash-verified helpers; no saved policy changed.

Approved existing root:

```text
C:\Users\sifat\AppData\Local\Temp\workdesk-m2-1b-browser-0af24d4f-aa30-4657-bfc1-134a9784efbf
```

The [runner](evidence/2026-12-08-m2-1b-next-attempt/runner-0af24d4f-aa30-4657-bfc1-134a9784efbf), its manifest, root, profile and historical failures are unchanged. HEAD remains `5b462263326ad50f54c37ecc8fc1057a9510d309`; index SHA-256 remains `788a22da26aa32428700868be92cf8a8acf167a00cfc18c400fb107dab7acbdf`. Inherited tracked/untracked work was preserved. No product-source, dependency, lockfile, schema or CI changes; no staging, commits, pushes, installation, deletion, movement or deduplication. No M2.2 or product cryptography adoption.

## Passed saved controls and uncovered prerequisites

The completed [runner result](evidence/2026-12-08-m2-1b-next-attempt/runner-0af24d4f-aa30-4657-bfc1-134a9784efbf/runner-controls-v2.json) says **PASS**. Its eight source lengths and SHA-256 identities were freshly checked and all match. It records PowerShell 5.1.26100.10068, runner syntax, 119 unique case IDs, six required IDs, native compilation, empty-job cleanup and two operator-closure controls (202 ms / 30 ms). This result was read, not rerun or overwritten. The earlier supervisor result remains separate: **10 controls / 109 assertions PASS**, not browser acceptance.

Three concrete preparation defects stop this continuation:

1. [Browser.ps1](evidence/2026-12-08-m2-1b-next-attempt/runner-0af24d4f-aa30-4657-bfc1-134a9784efbf/Browser.ps1), line 6, embeds `workdesk-m2-1b-reopen-0af24d4f-aa30-4657-bfc1-134a9784efbf`. That root does not exist; the approved root uses `browser`. Browser contains directory-creation logic before mode dispatch, so invoking it is unsafe under the no-new-root instruction.
2. Both [Verify-Workspace.ps1](evidence/2026-12-08-m2-1b-next-attempt/runner-0af24d4f-aa30-4657-bfc1-134a9784efbf/Verify-Workspace.ps1) and [Verify-Workspace-v2.ps1](evidence/2026-12-08-m2-1b-next-attempt/runner-0af24d4f-aa30-4657-bfc1-134a9784efbf/Verify-Workspace-v2.ps1), lines 4-5, retain run `f4bead4a-3a86-4e81-97a8-1897d3cb141f` and its `reopen` root. The manifest correctly names the current approved run/root. Static comparison therefore deterministically rejects with `Fresh manifest identity mismatch` before native inspection. **No Verify command was executed and no Verify failure result is fabricated.**
3. Browser line 8 dot-sources `SupervisorCleanup.ps1` before its `try` and result initialization. That required companion is absent from this runner. Execution would fail outside its structured-result path.

[Prepare-OneAttempt-v1.ps1](evidence/2026-12-08-m2-1b-next-attempt/Prepare-OneAttempt-v1.ps1) explains the defects: verifier rebasing replaces the `942debd9...` source identity, whereas the copied verifiers embed `f4bead4a...`; Browser rebasing replaces the prior UUID but leaves its `reopen` prefix; the cleanup companion was omitted. Syntax/case controls do not cover run/root consistency or companion presence. Unchanged saved hashes attest unchanged flawed preparation, not runtime eligibility. Preparation was not rerun and no baseline was regenerated.

The manifest has 48 entries and 258 recorded historical PID/creation identities. The owner marker matches SHA-256 `dcf12d0761db75d18f687e261510a10e5454e3c6732e6c2de7bf38d39fbf880e`. Those facts do not prove current resource ownership. Fresh native identity/reference/listener and exclusive no-follow checks are **NOT RUN**. No unrelated processes or command lines were inspected.

## Raw accounting and focused helper correction

The original [Measure-Budget96.ps1](evidence/2026-12-08-m2-1b-next-attempt/Measure-Budget96.ps1) invokes the legacy scanner, whose obsolete 84 MiB gate throws before returning its measurement. The first in-memory workaround also failed because the scanner uses its own invocation path. A subsequent in-memory correction measured successfully. An avoidable in-place wrapper edit was then restored to the original 1,916 bytes / SHA-256 `a8054a2ef98cf4e19076b5fc6dbc9b512800a7e3e9ba1de2fd953cf2cf1eead0`.

The new [Measure-Budget96-v2.ps1](evidence/2026-12-08-m2-1b-next-attempt/Measure-Budget96-v2.ps1) pins the unchanged legacy scanner SHA-256 `d772563ba8154220599033b3899ece5bc256270b7e8a6acb5580bd3d72706138`, supplies its invocation directory in memory and adapts only the obsolete cap in memory. It retains the established raw scan/supplement scope and requires at least the 5 MiB reserve. No evidence is rewritten or excluded to fit. The legacy source remains unchanged.

Accounting covers retained historical/current session evidence, public/sanitized files under existing M2.1b temporary roots, milestone artifacts, both supplemental workspace evidence trees, four full status/decision/plan/handoff documents, six workspace logs and the two previously enumerated offloaded outputs. Duplicate copies count separately. Existing temp profile/dependency/store/cache/config/tmp exclusions remain unchanged; raw browser-profile state is outside the established public/sanitized scope. Newly saved reports, audit results, helper sources and any saved tool output are counted.

Before saving this report/audit/handoff batch:

| Component | Bytes |
| --- | ---: |
| Legacy scope | 92,515,201 |
| Supplemental workspace evidence (34 files) | 346,429 |
| Four full documents | 247,996 |
| Six workspace logs | 6,057 |
| **Measured raw total** | **93,115,683** |
| Runtime/cleanup minimum reserve | 5,242,880 |
| Closeout artifact allowance | 131,072 |
| **Projected total** | **98,489,635** |
| **Remaining beyond reservations** | **2,173,661** |
| Approved cap | 100,663,296 |

The [closeout budget receipt](evidence/2026-12-08-m2-1b-next-attempt/budget-closeout-v1.json) records the later measurement and a bound including its own bytes. Stop safely if that projection exceeds the unchanged cap. No fixture copy was needed or made.

Closeout measurement at 20:50:01 +06:00: **93,135,767 raw bytes**, before the receipt and this addendum. The hash-verified versioned helper exited 0 with `-ReserveBytes 5259264`: 5 MiB retained reserve plus 16 KiB for the receipt/final report. Projected upper bound **98,395,031 bytes**, leaving **2,268,265 bytes**. This bound includes the receipt and addendum provided their combined additions stay within 16 KiB. Final read-only validation checks that bound, local handoff links, the eight attested sources and unchanged Git index. No browser command is part of closeout.

## Commands and results in this continuation

| Actual command or operation | Result |
| --- | --- |
| Required document/source/result reads; scoped `Test-Path`, file length and SHA-256 checks | PASS for reads, eight saved source identities and owner marker; the three static blockers above confirmed |
| `git --no-pager status --short`; `git --no-pager log -3 --format='%h %s'`; index `Get-FileHash -Algorithm SHA256` | PASS; inherited changes and index preserved |
| Original `Measure-Budget96.ps1` invocation | FAILED at legacy 84 MiB gate; original helper restored and retained |
| First in-memory legacy-scanner invocation | FAILED because invocation-path context was absent; no browser/root or evidence result created |
| Corrected in-memory accounting | PASS; earlier measured totals 93,111,291 and 93,111,607 bytes at their respective stages |
| PowerShell `Parser.ParseFile` on original/versioned accounting helpers | PASS, zero syntax errors |
| `powershell.exe -NoLogo -NoProfile -NonInteractive -ExecutionPolicy Bypass -File <Measure-Budget96-v2.ps1> -ReserveBytes 5373952` after SHA-256 check | PASS / exit 0; measured 93,113,877, then 93,115,683 bytes as files changed |
| Same helper with `-ReserveBytes 100663296`, in an expected-error control | PASS / exit 0 for the control; helper explicitly rejected projected 193,777,173 bytes against cap 100,663,296 |
| VS Code Problems for the accounting helpers | No reported errors; not a runtime test |
| `Browser.ps1 -Mode Verify -CommandId canonical-browser-one-attempt-v1` | **NOT RUN**, stopped at static prerequisites |
| `Browser.ps1 -Mode Run -CommandId m2-1b-browser-one-attempt-v1` | **NOT RUN**, no browser retry |

The versioned accounting helper hash checked before execution is `3aa78fc333c8e3ed376a0cc540402f187b9353915a9217551fe3caa7316c9f24` (2,586 bytes). All helper execution used process-only bypass in child Windows PowerShell; no persistent policy change.

## Acceptance, cleanup and next action

| Check | This continuation |
| --- | --- |
| Temporary accounting syntax / budget / over-cap rejection | PASS |
| Temporary runner/native controls | Saved PASS revalidated by source hashes; **NOT RERUN** |
| Main-workspace tests | **NOT RUN** |
| Main-workspace lint | **NOT RUN** |
| Main-workspace typecheck | **NOT RUN** |
| Main-workspace build | **NOT RUN** |
| Database checks / installation | **NOT RUN** |
| Actual loopback readiness / Chrome preflight | **NOT RUN** |
| Directory grant / native bridge handshake | **NOT RUN** |
| Page / dedicated worker / unpacked MV3 crypto cases | **0/84 normal / 0/9 failure** |
| Messaging / reset / debugger / explicit stop-restart / natural lifecycle | **NOT RUN** |
| Current runtime process/listener/handle/pipe closure | **NOT RUN**; no runtime started here |

No owned browser/HTTP/job runtime was created, so no runtime cleanup or termination was performed. Accounting child commands returned exit 0; that is not a native handle/pipe closure proof. Historical failed cleanup remains FAILED; later absence evidence does not retroactively prove it. All roots and failed records remain retained. No directory picker, security prompt or extension loader was automated or reached.

**Smallest next action:** a separately bounded versioned orchestration correction for this same existing approved root: correct Browser's root and both verifier identities, include/hash-attest the cleanup companion, add root/companion regression controls, then recheck full ownership/inventory/limits/budget. Preserve the original helpers/results/manifest. The failed-prerequisite stop means this continuation does not apply that repair or launch another browser. A resumed attempt requires explicit continuation authority and must still obtain manual permission and a verified native handshake before any crypto case. Do not create another root or begin M2.2.

**Files:** added this report, the versioned accounting helper, static audit and closeout budget receipt; updated [current status](../../docs/CURRENT_STATUS.md), [M2 plan](../../docs/M2_IMPLEMENTATION_PLAN.md) and [latest handoff](../latest-session.md). Restored only this agent's temporary edit to the original accounting wrapper. No files deleted. Decisions unchanged because no architecture/product decision was made.

Final validation: **131 local links PASS**, all **eight source identities PASS**, Git index unchanged, and no VS Code problems reported for the receipt/report. After saving the receipt and first addendum, raw accounting measured **93,137,804 bytes** (exit 0); the additions were **2,037 bytes**, within the reserved 16 KiB. With 5 MiB plus a renewed 16 KiB allowance, projected total was **98,397,068 bytes**, leaving **2,266,228 bytes**. This final paragraph is covered by that allowance. No runtime or acceptance checks were added.
