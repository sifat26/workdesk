# M2.1b readiness diagnosis — CORRECTED: the host readiness contract passes; the earlier failure was a contaminated control

**Date:** 2026-12-10 (Asia/Dhaka). **Scope:** bounded, no-Chrome diagnosis of the pre-browser assertions. **No Chrome, no extension load, no directory grant, no cryptography, no new run/root, no evidence deletion.** The consumed one-shot directory was never written to or retried.

## Correction notice

The first version of this report (same date) concluded that the HTTP readiness contract **failed** and treated the host's `/page.html` handler as the likely defect. **That conclusion was wrong and is withdrawn.** It was produced by a control that reused the retained session directory `...\browser104-v11\`, which still contains the consumed attempt's `host-budget-v5-stop` file. The host polls that path every 100 ms and calls `close()` on sight, so it shut down immediately after publishing its listener frame. Every subsequent request therefore got `ECONNREFUSED` or a client timeout — a property of my harness, not of the candidate.

## Corrected method

[Diag-BrowserReadiness-v15.mjs](evidence/2026-12-08-m2-1b-next-attempt/Diag-BrowserReadiness-v15.mjs) orchestrates the whole check in one Node process: it clones the selection to a **fresh temp session directory containing no stop file**, spawns the host under the pinned Node with a synthetic in-process capability, waits for the listener frame, then issues the candidate's assertions, then kills the child and re-probes the port.

This replaced a PowerShell 5.1 `Start-Process` harness, which twice hung past its ceiling without reaching its own `finally` (leaving two orphaned `Host.isolated-v14-*.mjs` clones and no result file). The Node harness always writes its result before cleanup and exits 0.

## Results

**v11 baseline host** — [readiness-diagnosis-v15-v11baseline.json](evidence/2026-12-08-m2-1b-next-attempt/readiness-diagnosis-v15-v11baseline.json):

| Check | Result | Evidence |
| --- | --- | --- |
| **A** listener identity | **PASS** | `frame.pid=18932 child.pid=18932 port=14795 host=127.0.0.1` |
| **C** HTTP HEAD `/page.html` | **PASS** | `status=200 ctype=text/html; charset=utf-8 nosniff=nosniff cspConnectSrc=true ms=18` |
| **D** plain GET | **PASS** | `status=200 bytes=1449 ms=8` |
| Cleanup | VERIFIED | `portFreeAfter=true` |

**v14 instrumented host** — [readiness-diagnosis-v15-v14.json](evidence/2026-12-08-m2-1b-next-attempt/readiness-diagnosis-v15-v14.json):

| Check | Result | Evidence |
| --- | --- | --- |
| **A** listener identity | **PASS** | `frame.pid=18400 child.pid=18400` |
| **C** HTTP HEAD `/page.html` | **PASS** | `status=200 … cspConnectSrc=true ms=14` |
| **D** plain GET | **PASS** | `status=200 bytes=1449 ms=6` |
| Trace | INFO | `REQUEST HEAD → BEFORE_WRITEHEAD 200 → AFTER_END → FINISH 200 → CLOSE 200` (GET identical) |
| Cleanup | VERIFIED | `portFreeAfter=true` |

Both hosts return the identical CSP:

```
default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; object-src 'none'; worker-src 'self';
connect-src http://127.0.0.1:14795/broker-control/ http://127.0.0.1:14795/broker-bootstrap/;
style-src 'self'; img-src 'none'; frame-src 'self'; base-uri 'none'; form-action 'none';
```

## Bootstrap POST route (v16)

[Diag-BootstrapRoute-v16.mjs](evidence/2026-12-08-m2-1b-next-attempt/Diag-BootstrapRoute-v16.mjs) exercises the next readiness-path component on the shipped v11 host, using an in-memory capability that is never written to disk — [bootstrap-route-v16-v11.json](evidence/2026-12-08-m2-1b-next-attempt/bootstrap-route-v16-v11.json):

| Check | Result | Evidence |
| --- | --- | --- |
| B1 ordinary variant mints capability | **PASS** | `status=200 endpoint=http://127.0.0.1:14795/ acao=… tokenMatchesIssued=true runIdOk=true` |
| B2 replay of used Origin refused | **PASS** | `status=409` |
| B3 foreign Origin refused | **PASS** | `status=403` |
| B4 non-POST refused | **PASS** | `status=403` |
| B5 request body refused | **PASS** | `status=403` |
| B6 unverified extension refused | **PASS** | `status=403`, no capability minted |
| Cleanup | VERIFIED | `portFreeAfter=true` |

The capability token matched the one injected into the host environment, confirming end-to-end delivery through the route without persisting it.

## Bridge completion state machine (v17)

[Test-BridgeCompletion-v17.ps1](evidence/2026-12-08-m2-1b-next-attempt/Test-BridgeCompletion-v17.ps1) compiles the **shipped** `Deadline.integrated-v5.cs` with the **v11 handshake gate** applied and drives it against a writer stub. No process is spawned, no socket opened, no Chrome loaded, and the consumed one-shot directory is not touched. Result — [bridge-completion-v17.json](evidence/2026-12-08-m2-1b-next-attempt/bridge-completion-v17.json):

| Test | Result | Evidence |
| --- | --- | --- |
| T1a prearm arms | **PASS** | `armed.json status=armed`, `acknowledged=1` |
| T1b completion counted | **PASS** | `completed=1`, no failure |
| T1c completion accepted | **PASS** | `armed.json` rewritten `status=accepted seq=1` |
| T1d idle clean | **PASS** | `VerifyIdle` passes, no pending work |
| T2 gate blocks dispatch | **PASS** | `IOException: Real native browser handshake required before dispatch` |
| T3 dispatch after handshake | **PASS** | operation armed, `ack=2` |
| T3b operation counted | **PASS** | `completed=2` |
| T4 sequence gap refused | **PASS** | `Out-of-order or concurrent control request` |
| T5 identity mismatch refused | **PASS** | `Completion identity or sequence mismatch` |
| T6 explicit fail refused | **PASS** | `Controller explicitly stopped the owned run` |
| T7 readiness deadline | **PASS** | `TimeoutException: Native readiness deadline expired;sequence=1;case=bridge-handshake` |
| T7b watchdog forced | **PASS** | `Force()` called once |
| T7c completed stays zero | **PASS** | `completed=0` |
| T8 operation deadline | **PASS** | `Native operation deadline expired;sequence=2;case=crypto-kat` |
| T9 foreign control entry refused | **PASS** | `PrearmReadiness` throws |
| T10 ownership marker mismatch refused | **PASS** | construction throws |

**Scope limit that matters:** the owned job is a **stub** exposing only `Closed` and `Force()`. The real `WorkDeskRepairJob` — job object creation, native termination, pipe closure — is **not** exercised here. Three harness defects had to be fixed first and are recorded so they are not mistaken for product behaviour: the poll thread is only started by an explicit `Start()` (without it nothing is ever read, which looks exactly like `completed=0`); the watchdog runs on a plain .NET thread with **no PowerShell runspace**, so writer callbacks must be real C# delegates rather than script blocks; and `JavaScriptSerializer` must be loaded into the session with `Add-Type -AssemblyName`, not merely referenced for the compiler.

## What this establishes

- The readiness contract on `/page.html` — status, MIME, `nosniff`, and the two `connect-src` origins the bootstrap needs — **passes** for both the shipped v11 host and the instrumented v14 host.
- The handler runs to completion: `BEFORE_WRITEHEAD`, `AFTER_END`, `FINISH`, `CLOSE` all appear, and no `UNHANDLED_REJECTION` or `UNCAUGHT_EXCEPTION` is recorded.
- The v14 instrumentation is behaviour-neutral: identical assertions, identical body size (1,449 bytes), identical headers.

## What this does **not** establish

- **The cause of the 2026-12-10 one-attempt block is again unknown.** It is definitively *not* the listener-identity assertion or the `/page.html` HTTP contract under a clean session dir. The remaining candidates are the bootstrap POST path (extension-origin identity verification), bridge completion, and the in-run supervisor's own timing — none of which this no-Chrome control exercises.
- Whether the candidate's own 1,000 ms client timeout is adequate under real run conditions. Here the host answered in 14–18 ms, but that was without Chrome competing for the machine.
- Any assertion that requires Chrome, the extension, or the directory grant. Those remain **NOT RUN**.

## Checks run

| Item | Result |
| --- | --- |
| v11 baseline readiness (A/C/D) | PASS, cleanup VERIFIED |
| v14 instrumented readiness (A/C/D) | PASS, cleanup VERIFIED, no rejected promise |
| Chrome / extension / grant / handshake / crypto | **NOT RUN** |
| Browser acceptance | **0/84 normal, 0/9 failure** |
| Product tests / lint / typecheck / build / database | **NOT RUN** (product code unchanged) |

## Next recommended task

The bridge control is now **done** (v17, 16/16 PASS). Every readiness-path component that can be exercised without Chrome is proven: `/page.html`, the bootstrap route, and the deadline/completion state machine including the exact timeout classification. The 2026-12-10 signature — armed in 6 ms, acknowledged in 312 ms, `completed = 0`, `browserStarted = false` — matches `T7` precisely, which means the block is consistent with a **readiness deadline expiry during the real run**. That is a hypothesis, not a finding: the stub control cannot distinguish it from a failure in the one thing v17 does not cover, the real `WorkDeskRepairJob` (job object, native termination, pipe closure) and the in-run supervisor's interaction with it.

So the next step is no longer another no-Chrome control — it is a **new versioned one-attempt browser candidate** that records the *categorised* failure reason instead of only the exception type, so a second block is diagnosable rather than opaque. That needs, before any execution:

1. a fresh run identity and control directory (the current one-shot is consumed and correctly refuses reuse);
2. a fresh budget decision preserving cap **109,051,904** / reserve **5,242,880** / envelope **2,784,260** including one **4,096**-byte receipt;
3. your explicit approval for one further browser attempt.

Until those are supplied, M2.1b stays partial at **0/84 normal, 0/9 failure**. Do not start M2.2.
