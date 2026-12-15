# M2.1b — v20 one-attempt run: BLOCKED at `host-start` again; my diagnostics did not fire

**Date:** 2026-12-10 (Asia/Dhaka). **Scope:** execute the single approved v20 attempt and analyse it. **The one-shot is now consumed; no retry is permitted.** v11 and v18 evidence untouched (12 files each).

## 1. Budget (measured immediately before launch)

| Component | Bytes |
| --- | --- |
| raw | 97,032,697 |
| reserve | 5,242,880 |
| envelope | 2,784,260 |
| **total** | **105,059,837** |
| cap | 109,051,904 |
| headroom | 3,992,067 |

Within limits. Cap, reserve and envelope unchanged.

## 2. Result

| Field | Value |
| --- | --- |
| `outcome` | **BLOCKED** |
| `failureClass` | `script-runtime` |
| `blockingStage` | **`host-start`** (last stage in the trace) |
| `browserStarted` | `false` |
| `cleanup` | **VERIFIED** |
| `handlesClosed` | `true` |
| `ownedListeners` | `0` |
| `nativeFailures` / `secondaryFailures` | `[]` / `[]` |
| `unmatchedMembers` | **`[]`** |
| `consoleImages` | **`[]`** |

Stage trace reached `host-start` at 19,049 ms; nothing after it.

## 3. The file timestamps are the real evidence

| File | Time | Note |
| --- | --- | --- |
| `emergency-stop-v5.json` | 15:21:02.735 | broker initialised |
| `host-budget-v5-stop` | **15:21:09.423** | written by the **cleanup** path |
| `host-budget-v5-listener.json` | 15:21:10.279 | host published **after** the stop file |
| `host-budget-v5-closed.json` | 15:21:10.990 | `{"closed":true,"requests":[],"identities":[]}` |
| `browser-budget-v5-result.json` | 15:21:11.948 | result written |

The stop file predates the listener frame by 0.86 s. That orders the run as: **the throw happened before any listener frame existed**, cleanup wrote the stop marker, and only then did the still-starting host come up, publish its frame, notice the stop file and close. `stdout-0` is 256 bytes — exactly two frames (`listener` + `closed`), consistent with that ordering.

Consequence: the guard `Selected host exited before readiness` did **not** fire (the host had not exited), and `Classify` had no chance to complete — PID 8404 is recorded `unclassified` while PID 21768 became `declared-loopback-static-helper`.

## 4. My diagnostics failed to fire — design flaw, not bad luck

`unmatchedMembers` and `consoleImages` are **empty**, and that is not evidence that `Classify` rejected nothing. Both arrays are copied into `$result` only by the statements immediately after `Mark 'listener-frame-read'`:

```powershell
Mark 'listener-frame-read'
if($script:classifyUnmatched ...){ $result.unmatchedMembers = ... }
if($script:consoleObservations ...){ $result.consoleImages = ... }
```

That mark was never reached, so the records were collected in memory and then discarded. **The instrumentation I added to make a recurrence legible was placed downstream of the failure it was meant to describe.** That is my error, and it is the reason this attempt produced less than it should have.

## 5. What is now known for certain

- The block is **not** the console hash pin: that gate was removed in v20 and the failure is unchanged in class and stage.
- The block is **not** the host exiting early: the host came up and closed only because the stop marker was already present.
- The throw is a PowerShell string `throw` (`script-runtime`) raised during `Observe`/`Classify` in the host-start window, **before** the listener frame was published.
- Three attempts (v11, v18, v20) have now blocked at this same window with three different code versions.

## 6. What is not known

Which statement threw. The remaining reachable string throws in that window are `'Unowned native member shape'` (v19's own new branch, hit when a member is not `AssignedBeforeResume` and does not have exactly one parent), `'HTTP root native argument mismatch'`, `'Unidentified native console ownership/signer'`, and `'Native evidence bound'`. Naming one without measurement would be a guess.

Note the v22 measurement is relevant: the owned `conhost.exe` member had `AssignedBeforeResume = false`. It escaped that risk only by matching the console image branch first. Any **other** early member with `AssignedBeforeResume = false` would hit `'Unowned native member shape'` directly. That is a lead, not a finding.

## 7. Recommended next step (no attempt required)

Two cheap, no-browser changes, both in the harness rather than the product:

1. **Persist the classification records in the failure path.** Copy `$script:classifyUnmatched` and `$script:consoleObservations` into `$result` inside the `catch` block as well, so a `host-start` failure still carries them.
2. **Replay `Classify` against a synthetic member set** — feed it recorded member shapes (helper, conhost with `AssignedBeforeResume=false`, an unknown extra process) without starting any host, and observe which branch throws. This costs no one-shot identity.

Only after both are done should a v21 identity be proposed, and that needs a fresh approval because the v20 one-shot is spent.

## 8. Checks

| Item | Result |
| --- | --- |
| Budget before launch | 105,059,837 ≤ 109,051,904 |
| v20 one-attempt Run | **BLOCKED** — `script-runtime` at `host-start` |
| Browser | **NOT RUN** (`browserStarted=false`) |
| Cleanup / containment | **VERIFIED** — 0 listeners, handles closed, no Chrome |
| `unmatchedMembers` / `consoleImages` | empty — **instrumentation did not fire** |
| Browser acceptance | **0/84 normal, 0/9 failure** |
| Product tests / lint / typecheck / build / database | **NOT RUN** (product code unchanged) |
| v11 / v18 evidence | untouched (12 files each) |
