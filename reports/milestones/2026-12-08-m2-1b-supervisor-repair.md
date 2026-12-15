# M2.1b supervisor repair and native regression controls

Date: 2026-12-08 (Asia/Dhaka). **Repair/control stage COMPLETE; M2.1b PARTIAL.** The linked chat `01a24798-7aaa-7b90-bb7f-da57fb97a96b` was accessible. Its final user request was to fix the supervisor. This session implements that bounded task; it does not start the next browser attempt or milestone.

## Verified starting state

Git HEAD is `5b462263326ad50f54c37ecc8fc1057a9510d309`. Eight tracked documentation files and numerous reports/evidence were already modified/untracked. No existing change was reset. Product code, dependencies, lockfile, compiler, schema and CI were not changed. Mandatory project context, relevant security/browser requirements, manifests, tests, Git status and commit were inspected. No mandatory referenced file was missing. Older status documents did not include the linked chat's newest browser attempt.

The latest recovered run is `f4bead4a-3a86-4e81-97a8-1897d3cb141f`. Its helper directory is `C:\Users\sifat\AppData\Local\Temp\workdesk-m2-1b-completion-hCAXQ7\reopen-runner-f4bead4a-3a86-4e81-97a8-1897d3cb141f`. The saved runtime reports a `Query owned executable 25180` error; graceful cleanup then throws the same operation for PID 22200 before reaching forced shutdown. Its cleanup remains **FAILED / RETAIN EXACT ROOT**, `handlesClosed: false`. The later saved fresh-closeout record establishes later absence separately; it cannot retroactively close historical handles. Original native error codes were not retained, so the original numeric cause remains unknown.

The prior `failure-cleanup-regression-v1.json` also remains BLOCKED: it took its pipe snapshot before disposal and then required that stale snapshot to show closed streams. None of those historical files were edited or re-executed.

## Implemented repair

All new executable sources live in [the versioned evidence directory](evidence/2026-12-08-m2-1b-supervisor-repair/SupervisorCleanup.ps1), outside the inspected fixture/profile root.

- `Job.baseline.cs` is an exact copy of the retained native source, SHA-256 `7f460de72ae79316f3d42060cff41d94c61d260a7b373cac2d73fc63227ebc08`.
- `Repair-Native.ps1` produces `Job.repaired.cs`, SHA-256 `ca73f02b033066b05b4eeceded3d6acb51df84227a1b52e7281c310fd5dd8a04`. On native metadata failure, retain an incomplete **exited** identity only if that same owned handle signals and its creation identity is unchanged. Suspended roots never receive this exception; a live/unverified process fails. Numeric native failures and exit evidence are recorded. No invented executable/parent/argument identity is claimed for an exited process.
- `SupervisorCleanup.ps1` requests termination through the retained owned job control handle after runtime/inspection failure. Operator notification and stop-file errors do not prevent termination. Native ownership/closure verification remains mandatory before disposal. Pipe snapshots are taken after disposal. A failed bridge/operator stop keeps overall cleanup FAILED even if native process resources close. Cleanup never converts a failed runtime to acceptance.
- `Repair-Supervisor.ps1` applies exact source/hash-checked edits and emits the final `Browser.repaired-review-v3.ps1`. It integrates the shared cleanup function and repaired native source/hash, preserving retained companion guards, case allowlist and resource limits. The generated candidate deliberately throws before execution: a fresh owned root, rebased identity and reverified companions are required. It must not execute against the consumed historical run.
- `NativeControls.cs` and `Test-Supervisor.ps1` exercise the actual cleanup function and native job. Tests lock nonempty sources against writing and verify their hashes afterward. Reflection in the test companion duplicates only its test-owned handle to reproduce inspection after actual process exit; no production reflection or unrelated process inspection is introduced.

The same 32-process / 1-GiB private-commit limits, suspended assignment, kill-on-close, no breakaway, 10-second graceful / 5-second forced / shared 5-second verification bounds remain. CSP, dependencies, crypto, browser permissions and case allowlists were not relaxed. No saved policy change, global process termination or evidence deletion occurred.

## Validation and actual commands

| Category | Command / actual result |
| --- | --- |
| Inspection | `git status --short`, `git log -6 --oneline`, `rg --files`, scoped `Get-Content`, `Get-FileHash`, parser checks and linked-chat reads: completed; inherited work preserved |
| Generation | `Repair-Native.ps1 -DestinationPath <new Job.repaired.cs>`: exit 0; `Repair-Supervisor.ps1 -SourcePath <retained Browser.ps1> -DestinationPath <new candidate>`: exits 0; three distinct review candidates retained |
| Supervisor tests | `powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File <Test-Supervisor.ps1> -ResultPath <controls-final.json>`: **exit 0, 10 cases / 109 assertions PASS**, actual native compilation, no browser/crypto |
| Earlier controls | Same explicit Windows PowerShell 5.1 command with unique result paths: v1 **8/83 PASS**; v2 **10/108 PASS**. These describe earlier source versions; final source identities are in `controls-final.json` |
| PowerShell syntax | `Parser.ParseFile` for all seven new `.ps1` files: PASS; candidate syntax also checked before writing |
| Unit tests, restricted | `pnpm exec turbo run test --force`: exit 1; configuration 4 PASS; API 37 PASS / 4 Windows ownership-closure failures / 3 Linux skips |
| Restriction diagnosis | `Get-CimInstance Win32_Process -Filter ProcessId=<current owned PowerShell PID> ... -OperationTimeoutSec 3`: structured failure, `CimException`, "Access to a CIM resource was not available to the client." No unrelated command lines read |
| Unit tests, approved host access | `pnpm exec turbo run test --force` with approved sandbox escalation for required CIM: **exit 0**, configuration **4 PASS**, API **41 PASS / 0 failures / 3 Linux-only skips**, all four Turbo tasks forced, zero cached. Windows descendant/closure controls pass |
| Lint | `pnpm lint`: **exit 0 / PASS** |
| Typecheck | `pnpm typecheck`: **exit 0 / PASS**; tooling/API executed, shared check/build cache hits |
| Build | `pnpm build`: **exit 0 / PASS**, two cache hits after actual shared/API emissions during forced tests |
| Formatting | Initial `pnpm format:check` flags inherited evidence plus three new compact JSON files. Raw new results preserved in separate `.raw.txt` copies; `pnpm exec prettier --write <the three new controls JSON paths>` exits 0. Repeated root `pnpm format:check`: **exit 1**, solely inherited `2026-12-08-m2-1b-copilot-runtime.json`. No historical evidence rewritten |
| Database integration | **NOT RUN**; no database/schema change |
| Browser/MV3/crypto/lifecycle | **NOT RUN this session**, no new launch or grant; existing acceptance remains **0/84 normal + 0/9 failure** |
| Source/preservation checks | All final-control source hashes still match; retained Browser/Job hashes match baseline; product/tooling tracked diff empty; Git index SHA-256 unchanged: `788a22da26aa32428700868be92cf8a8acf167a00cfc18c400fb107dab7acbdf` |

Final controls cover graceful close, runtime failure, graceful inspection failure, forced fallback after synthetic timeout, stop-file failure, operator-notification failure, bridge-stop failure, a real query-denied native handle, metadata inspection after actual process exit, and rejection of the same exit exception for suspended-root handling. Every synthetic process/job/pipe/handle closes. In the deliberately denied-query case the production cleanup result stays FAILED; only the synthetic test restores its deliberately restricted query handle to release its resources. There is no production retry/waiver. Bridge-stop failure similarly retains FAILED even though native resources close.

The original browser error is consistent with an exit race but is not proven to have that cause. No live Chrome, renderer sandbox compatibility, real directory grant, native handshake or extension lifecycle result follows from these controls. A browser using this repair must still fail on a live metadata error and shut down safely.

## Files and handoff

Modified: `docs/CURRENT_STATUS.md`, `docs/DECISIONS.md`, `docs/M2_IMPLEMENTATION_PLAN.md`, `reports/latest-session.md`.

Created: this report; `evidence/2026-12-08-m2-1b-supervisor-repair/` containing `SupervisorCleanup.ps1`, `Repair-Supervisor.ps1`, `Repair-Native.ps1`, `NativeControls.cs`, `Test-Supervisor.ps1`, baseline/repaired native sources, three separately named browser review candidates, three structured control results and their three raw copies. The final candidate is **Browser.repaired-review-v3.ps1**; earlier variants are retained intermediate evidence. The adjacent final inventory records every new evidence file's bytes/hash. Deleted: **none**.

Budget: legacy accounting measured **87,155,217 bytes**. That old helper does not recurse into this new evidence subdirectory; new bytes must be added explicitly, without deduplication or reclassification. Final counts, documentation/link validation and inventory hashes are recorded by the closeout below. The unchanged cap is **88,080,384 bytes**. Nothing was deleted/moved to fit; no cap increase or automatic retry is implied.

Known limitations: fresh-root/companion integration and browser validation remain unexecuted; original numeric failure cause is unknown; inherited evidence formatting remains red; actual Linux/hosted and database integration were not rerun. Source hashes/leases protect this cooperative execution only, not a compromised host or browser. M1 hosted acceptance and M2 remain incomplete.

Next recommended task: prepare a fresh uniquely owned runtime using the final repaired sources and attested companions, rebase its run identity and hashes, reconstruct current raw budget including this evidence directory, and pass static/native/ownership preflight. Only then start the bounded browser attempt with attended manual grant/native handshake before crypto/MV3/lifecycle cases. Do not reuse old roots or begin M2.2. This session stops after the supervisor repair and handoff.

## Closeout validation

The new evidence inventory verifies **16 files** by size and SHA-256 (the seventeenth file is the inventory itself). All final-control sources still match execution hashes. Seven PowerShell parser checks pass. The five changed/new Markdown documents pass strict UTF-8, conflict-marker and **145 local-link** checks. Targeted `pnpm exec prettier --check <new evidence directory>/*.json` passes. Retained original Browser/Job identities and the Git index match the starting values. Main product/tooling tracked files remain unchanged.

Final pre-closeout accounting: legacy helper **87,165,468**, additional new evidence directory **167,232**, conservatively adding the complete four modified status/decision/plan/handoff files **243,268**, and all six current workspace log files **6,057** bytes gives **87,582,025 bytes**. Adding **65,536 bytes** for this closeout/final reporting gives **87,647,561 / 88,080,384 bytes**, below the cap. The report is already counted by the legacy helper; no content is subtracted or deduplicated. This full-file conservative addition avoids inventing unavailable initial documentation deltas. Historical profiles/dependency stores retain the inherited accounting boundary; no deletion or reclassification was introduced. A future run must recount current bytes and reserve its complete work before launch.

Unit tests are **PASS with required approved Windows CIM access** (45 pass, 3 platform skips); restricted failures remain documented above. Lint **PASS**; typecheck **PASS**; build **PASS**; global formatting **FAIL on one inherited evidence file**, targeted new JSON formatting **PASS**; database integration/browser/MV3/crypto/hosted/Linux acceptance **NOT RUN**. No staging, commit, push, production/resource modification or next milestone.

`git diff --check -- docs/CURRENT_STATUS.md docs/DECISIONS.md reports/latest-session.md` exits 2 on retained Markdown hard-break spaces relative to HEAD. New hard-break spaces were removed; inherited document lines were preserved. Final Git status retains the existing eight tracked documentation modifications plus preexisting reports and this session's new evidence/report. Git index remains unchanged.
