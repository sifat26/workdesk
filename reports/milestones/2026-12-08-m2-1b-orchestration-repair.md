# M2.1b same-run orchestration repair

Date: 2026-12-08 (Asia/Dhaka). Outcome: **repair and no-browser preflight PASS; M2.1b incomplete**.

## Scope and evidence

The user approved a small versioned repair for existing run `0af24d4f-aa30-4657-bfc1-134a9784efbf`, without a new root, fixture copy, browser launch or automatic retry. Read AGENTS, required project context, the current status/plan/handoff, historical runtime report and prepared-run closeout. Inspected the actual sources, native ownership helpers, manifest, owner marker, saved controls and Git state. All inherited work is preserved. HEAD is `5b462263326ad50f54c37ecc8fc1057a9510d309`; index SHA-256 is `788a22da26aa32428700868be92cf8a8acf167a00cfc18c400fb107dab7acbdf`.

The actual files confirmed all three reported defects: Browser used the `reopen` prefix instead of the approved `browser` prefix; both original verifiers embedded prior run `f4bead4a-3a86-4e81-97a8-1897d3cb141f`; the cleanup companion was missing. The unchanged manifest already named the correct existing root and its owner marker hash matched. No baseline was regenerated.

Existing root, unchanged:

```text
C:\Users\sifat\AppData\Local\Temp\workdesk-m2-1b-browser-0af24d4f-aa30-4657-bfc1-134a9784efbf
```

## Small versioned change

The [repair generator](evidence/2026-12-08-m2-1b-next-attempt/Repair-Prepared-v1.ps1) creates only three new files alongside the original helpers, outside the inspected root:

- [Browser.repair-v1.ps1](evidence/2026-12-08-m2-1b-next-attempt/runner-0af24d4f-aa30-4657-bfc1-134a9784efbf/Browser.repair-v1.ps1): correct root and references to versioned verifier/cleanup sources.
- [Verify-Workspace.repair-v1.ps1](evidence/2026-12-08-m2-1b-next-attempt/runner-0af24d4f-aa30-4657-bfc1-134a9784efbf/Verify-Workspace.repair-v1.ps1): correct run/root only. Both Browser verification calls share this source; the two identical original verifier files remain unchanged.
- [SupervisorCleanup.repair-v1.ps1](evidence/2026-12-08-m2-1b-next-attempt/runner-0af24d4f-aa30-4657-bfc1-134a9784efbf/SupervisorCleanup.repair-v1.ps1): byte-identical copy of the accepted supervisor-repair companion, SHA-256 `edf1504dfa4d93a820a94924ab118f38bd4be8eef3ac6f8479dac8b98855e7f4`.

The generator checks source hashes, exact replacement counts, syntax and budget before creating those files. It uses CreateNew and refuses to overwrite them. Native containment, cleanup, CSP, allowlist, deadlines and ownership checks are unchanged. No new runtime/root/profile, fixture copy, dependency, product source, schema or CI change. No deletion, move, deduplication, staging, commit or push. No M2.2 or product cryptography adoption.

## Actual commands and results

| Command/check | Result |
| --- | --- |
| `git --no-pager status --short`, `git --no-pager log -3 --oneline`, index hash | Inherited changes preserved; index unchanged |
| Hash-verified `Measure-Budget96-v2.ps1` with reserved output/report capacity | PASS before writes and execution |
| PowerShell parser on generator/preflight driver and three generated scripts | PASS |
| `Repair-Prepared-v1.ps1` | PASS, exit 0; three helper files created, no fixture change |
| `Test-PreparedRepair-v1.ps1` | PASS, exit 0; one no-browser preflight, no retry |
| VS Code Problems on the two new driver scripts | No errors reported |
| Browser Verify/Run | **NOT RUN**; no browser result/ready/verify file created |

Script execution used Windows PowerShell with `-NoLogo -NoProfile -NonInteractive -ExecutionPolicy Bypass -File`, after hash checks. No saved policy changed. Generator SHA-256: `48f5e1c0b5f6f952b988780ad65b964c4a0b2cd653edc02c3074584c05127abd`; preflight driver: `1cbda00d6f82a3ce151620e5a98855d15a9f048e569d2ef292f159613f445778`.

The [saved preflight result](evidence/2026-12-08-m2-1b-next-attempt/repair-preflight-v1.json), finished at 21:34:38 +06:00, records:

- All eight original attested source hashes match; ten selected repair/native/manifest sources held under read leases and rehashed before release.
- Root/run/companion/syntax controls PASS; 119 unique case IDs preserved. These are static controls, not browser observations.
- **258 historical identities checked:** 248 absent, two exited/signaled, eight different reused PID identities. No process signaled or terminated.
- **Zero exact-root references; 35 files / 48 entries** match the unchanged manifest. Exclusive native no-follow proof PASS; ownership/inventory check took 2,021 ms.
- Native Job/Deadline/Operator/Socket source compilation PASS. Empty native job limits and cleanup PASS; job handles closed. No operator window or browser started. No child-process pipes were created by that empty-job control.

The original Test-Runner result and earlier 10-case/109-assertion supervisor controls remain historical PASS, not rerun here. Current inspection does not erase any historical failed closure. Live HTTP readiness, Chrome executable/signature acceptance and browser runtime cleanup are NOT RUN in this repair. No current listener port was started or claimed verified. Ownership proof is time-specific and must be refreshed before a future launch.

## Byte totals reconciled before writes

The current unchanged scanner returned **93,138,339 bytes** before repair writes. The older **93,135,767** was measured before the closeout receipt and two report additions. Exact difference: **2,572 bytes = 1,461-byte receipt + 1,111 report bytes** (paragraph text plus separating newlines). The scanner components also reconcile: legacy scope increased 1,111 bytes; supplemental evidence increased 1,461; document/log components were unchanged. Neither total used deduplication.

This task's initial context command produced one additional saved tool output outside the scanner's enumerated paths: **25,446 bytes**, SHA-256 `3847cbb3a6c36038a2d71f13edbdac9742435ec8055e0ce73c6da91b058ca389`. Its exact path is recorded in the preflight result. It is added explicitly to every current total/reservation; it is not excluded or reclassified. Starting aggregate including it was **93,163,785 bytes**. All new helper/report/result files fall in the existing scanner scope. No other output was intentionally saved outside that scope.

The approved cap remains **100,663,296 bytes** with **5,242,880 bytes reserved**. Before this report batch, scanner total was **93,181,653**, plus the 25,446-byte output = **93,207,099** aggregate raw bytes. A further 128 KiB report allowance plus the 5 MiB reserve projects **98,581,051 bytes**, below cap. The [repair closeout receipt](evidence/2026-12-08-m2-1b-next-attempt/repair-budget-closeout-v1.json) records the later scan, the extra saved output and an explicit allowance for its own bytes. Future accounting must continue adding that saved output to the unchanged scanner result.

## Acceptance and next action

| Gate | Result |
| --- | --- |
| Repair syntax/static/ownership/inventory/native compile/empty-job controls | PASS |
| Main-workspace tests | **NOT RUN** |
| Main-workspace lint | **NOT RUN** |
| Main-workspace typecheck | **NOT RUN** |
| Main-workspace build | **NOT RUN** |
| Database checks | **NOT RUN** |
| HTTP readiness, Chrome startup, manual folder permission, native handshake | **NOT RUN** |
| Browser normal / failure cases | **NOT RUN: 0/84 / 0/9** |
| MV3 loading/readiness/messaging; reset/debugger/explicit/natural lifecycle | **NOT RUN** |

Stop here and wait for the user before browser access. The next step needs permission to open this run's disposable Chrome window after fresh budget and browser preflight checks. No personal profile is needed. When the actual folder prompt is reached, the user must manually select the existing root's `probe\control` folder; no permission or handshake is assumed now. Unpacked-extension instructions come only at that later gate, one action at a time.

Created: generator, preflight driver, three versioned helpers, preflight result, this report and closeout receipt. Updated: current status, M2 plan and latest-session. No files deleted; original runner files/results, manifest, historical reports and roots are unchanged. Decisions unchanged: no architecture decision was made. Repair is complete; browser acceptance and M2.1b remain incomplete.
