# M2.1b approved attempt stopped before Chrome

Date: 2026-12-08 (Asia/Dhaka). Outcome: **BLOCKED**, no retry. Existing run `0af24d4f-aa30-4657-bfc1-134a9784efbf` only. M2.1b remains incomplete.

The user approved opening the existing disposable Chrome window after budget reconciliation. The hash-verified v3 budget helper passed with the 5 MiB reserve, bounded runtime allowance and closeout allowance. Ten saved source identities matched; no one-shot browser output existed before execution. The missing **373,128 bytes** remain charged from verified recorded sizes; their contents were not recovered.

## Commands and saved results

Windows PowerShell was invoked with process-only `-NoLogo -NoProfile -NonInteractive -ExecutionPolicy Bypass -File`. No persistent policy changed.

| Command | Result |
| --- | --- |
| `Measure-Budget96-v3.ps1 -ReserveBytes 5832704` | PASS: current 93,276,119; projected 99,108,823 below 100,663,296 |
| `Browser.repair-v1.ps1 -CommandId canonical-browser-one-attempt-v1 -Mode Verify` | Exit 0, saved PASS; Google-signed pinned Chrome identity and two ownership/inventory checks passed |
| `Measure-Budget96-v3.ps1 -ReserveBytes 6356992` | PASS: current 93,278,369; projected 99,635,361, including 5 MiB reserve, 1 MiB runtime allowance and 64 KiB closeout allowance |
| `Browser.repair-v1.ps1 -CommandId m2-1b-browser-one-attempt-v1 -Mode Run` | Process exit 0, saved **BLOCKED**: `Loopback helper exited before readiness` |
| Fresh scoped native identity and exact-root reference inspection | PASS at 22:29:38 +06:00: both saved owned identities absent; zero exact-root references |

Shell exit 0 is not acceptance. Authoritative records are [saved Verify](evidence/2026-12-08-m2-1b-next-attempt/runner-0af24d4f-aa30-4657-bfc1-134a9784efbf/browser-one-attempt-v1-verify.json) and [saved Run](evidence/2026-12-08-m2-1b-next-attempt/runner-0af24d4f-aa30-4657-bfc1-134a9784efbf/browser-one-attempt-v1-result.json). These one-shot outputs must not be overwritten or reused for another attempt.

Chrome did not start. The Node loopback helper exited before producing a listener record or passing HTTP readiness. The saved result records 761 stderr bytes but deliberately does not retain their text; therefore the underlying Node error is **unknown**. No diagnostic relaunch was attempted. Reading the host source alone does not establish the cause.

## Cleanup and preservation

The repaired supervisor reports **cleanup VERIFIED**, all owned handles closed, two pipes at EOF/completed/closed, no reader errors and no secondary/native cleanup failures. Both owned identities were signaled during native closure; a later fresh scoped query found them absent:

- Node PID 11632, creation `134412209348937105`.
- Console PID 25824, creation `134412209349199932`.

The retained job was assigned before Node resumed. Limits remained 32 processes / 1 GiB, kill-on-close and no breakaway. Peak private commit was **29,147,136 bytes**; runtime result elapsed **654 ms**. No browser-ready file or listener record exists. The result's `ownedListeners=0` was recorded without a port-specific socket query because no port was established; do not treat that as independent network-table proof. Fresh root references were zero. Historical failed cleanup remains unchanged.

Existing root/profile/fixture and historical evidence retained; only expected runtime closeout evidence (including stop-server) was produced in the existing root. No new root/run, fixture copy, personal profile, product-source/dependency/schema/CI change, deletion, staging, commit or push. Git index remains `788a22da26aa32428700868be92cf8a8acf167a00cfc18c400fb107dab7acbdf`.

## Budget and acceptance

After the attempt and before report writes, raw accounting was **93,287,439 bytes**, including all missing-file charges. Reserving 5,242,880 bytes plus 65,536 reporting bytes projected **98,595,855**, leaving **2,067,441 bytes** below cap. The [attempt closeout receipt](evidence/2026-12-08-m2-1b-next-attempt/attempt-budget-closeout-v1.json) records the later measurement with its own allowance.

Browser normal/failure checks: **NOT RUN, 0/84 and 0/9**. Folder permission, native handshake, page/dedicated/MV3 cases, messaging/reset/debugger/explicit-stop/natural lifecycle: **NOT RUN**. Main tests, lint, typecheck, build and database checks: each **NOT RUN**. No M2.2.

Created: saved Verify/Run records, this report and budget receipt. Updated: current status, latest-session and M2 plan. Existing runner sources and historical reports unchanged. No new architectural decision.

Smallest next task: a separately approved, bounded no-browser investigation of why the loopback helper exited, with suitable sanitized failure diagnostics. This attempt has stopped; no automatic repair, replay or new run is authorized by this closeout.
