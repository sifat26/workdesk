# M2.1b single attempt under one-time 84 MiB approval

Outcome: **BLOCKED at ownership preflight; attempt stopped without retry.** Date: 2026-12-08. This supplemental report preserves all earlier reports and evidence unchanged.

## Authorization and accounting

The user explicitly approved aggregate raw public/sanitized evidence of **84 MiB / 88,080,384 bytes for one fresh attempt only**. All new audit artifacts, reports, saved tool output, logs and test evidence count. No deduplication, deletion, movement or reclassification is authorized. All prior process/memory/deadline/security bounds remain. A prerequisite or manual-permission failure ends this attempt without retry.

Rehashed all 2,077 ledger files; every size/hash matched. Prior audit artifacts and two automatically saved tool outputs bring the starting raw total to **69,052,252 bytes**, matching the approved baseline. Chrome and Node match their approved executable hashes. Reserved **7 MiB** for preparation and **2 MiB** for cleanup/final reporting. Budget checks preceded preparation, native controls, preflight and this report. Actual total before this report: **74,917,785 bytes**. Reserving 32,768 bytes for this report gives **74,950,553 bytes**, below the cap. No oversized tool output was saved during this attempt.

## Preparation and commands

New run ID: `8e9256d8-e00b-471e-9a0b-9132f62e79dc`.

Owned root: `C:\Users\sifat\AppData\Local\Temp\workdesk-m2-1b-attempt-8e9256d8-e00b-471e-9a0b-9132f62e79dc`.

The new runner is its `runner` child; new control directory is its `probe\control` child. Profile was newly created and remains empty. No historical root was altered.

Temporary preparation source and one-shot result are in `C:\Users\sifat\.copilot\session-state\03aea6ad-3a03-446d-af12-d2f2c3b78564\files`, named `prepare-one-attempt-84mib.ps1` and `one-attempt-84mib-preparation.json`.

- `git status --short`, index SHA-256, full existing ledger rehash and executable hash checks: PASS. Index remains `788a22da26aa32428700868be92cf8a8acf167a00cfc18c400fb107dab7acbdf`.
- Preparation parser/hash checks and execution: exit 0 / PASS. Copied **388** verified fixture/package files and rebased owned junctions. Existing source/asset identities matched the prior manifest. Only the exact public run ID and owned paths were substituted in copied text. This is normalized build-evidence reuse, not a fresh compile result.
- Reverified **18 retained build command records**: four strict checks, four emissions and ten bundles, result/source hashes, exit 0 and recorded cleanup VERIFIED. No install or build repeated.
- `powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File <new runner>\Test-Runner.ps1`: exit 0 / PASS. Syntax, 119 unique allowed IDs, native compilation, empty-job cleanup and two operator closure controls pass (220 / 20 ms). No browser started.
- Same PowerShell command with `Browser.ps1 -CommandId canonical-browser-verify-01 -Mode Verify`: shell exit 0 but structured **BLOCKED**. Signed Chrome verification passed. Static ownership preflight checked **175 recorded identity entries**, then reported **two live root references** and stopped before inventory/no-follow proof. Native/browser runtime was never started. No second preflight was attempted.

## Exact blocker and resource state

Failure: `Current static reuse failed: Live process references fresh root`.

Record: `<new root>\runner\browser-shell-live-verify.json`, SHA-256 `3b80b00844d908c26f23df5e8a0270269cbedbd2da220c28a77f8a2537adb09c`.

The new preparation placed the runner inside the root, unlike the predecessor's separate helper directory. Its invocation therefore references the inspected root and is a likely explanation for the self-reference failure. The failed record retained only the count, not the two identities; their attribution is not independently proven. This orchestration error must be corrected and reviewed before any separately authorized future attempt. Do not waive ownership checking or interpret shell exit 0 as a passing gate.

Fresh scoped WMI inspection after the verifier exited: **zero current exact-root process references**. New profile and runtime-evidence directories: **zero entries**. No listener or browser was created, so no browser-job shutdown was necessary. Test control jobs closed successfully. Whole-root deletion eligibility is not claimed. All roots/files remain retained, zero deletion or signaling.

## Acceptance and next action

HTTP readiness, directory permission, native handshake, normal cases **0/84**, failure cases **0/9**, MV3 messaging/loading and all lifecycle tests: **NOT RUN**. The previously aborted directory permission remains ungranted; no handshake is credited.

Main-workspace tests, lint, typecheck, build, install and schema/CI execution: **NOT RUN**. No product file, dependency, schema or CI changed. No staging, commit or push.

Only this supplemental repository report was added. Existing CURRENT_STATUS, M2 plan, DECISIONS and latest-session documents were not rewritten because this approval explicitly preserves retained evidence; this report records the newer approval and failed attempt without altering their historical text.

The one-attempt authorization has been used and the prerequisite failed. **Stop here.** Next decision: whether to authorize a separately reviewed correction to helper placement and another attempt. The 84 MiB increase does not automatically authorize retries or subsequent runs.
