# M2.1b standalone acknowledgment reader, v38

The [reader](evidence/2026-12-08-m2-1b-next-attempt/ack-reader-v38-20261214-a1/AckReader-v38.cs) implements the frame check from the [v37 proposal](2026-12-14-m2-1b-supervisor-review.md). One controller owns one instance per attempt and serializes all calls. It supplies a nonempty expected GUID and elapsed milliseconds from one monotonic clock. Time may stay constant. A backward step or reaching the deadline permanently rejects the attempt. The caller must enforce a timeout during silence.

`Feed` accepts positive slices within a 102-byte buffer. It copies the requested bytes before returning. `EndOfStream` requires a full frame. `SupervisorExit` requires code zero and may arrive before the last buffered input. Each event is allowed once. `Finish` consumes the reader even on failure. Only a successful Finish confirms a frame. It compares raw bytes against the lowercase D-format GUID, ASCII space, uppercase SHA-256 of the supplied 1 to 4,096 receipt bytes and LF. The caller must keep receipt bytes stable. The reader retains no receipt reference.

## Verification

Windows PowerShell 5.1 compiled only this standalone C# class via `Add-Type`. Run `powershell.exe -NoProfile -File ./reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/ack-reader-v38-20261214-a1/Test-AckReader-v38.ps1` from the repository root. The [test script](evidence/2026-12-08-m2-1b-next-attempt/ack-reader-v38-20261214-a1/Test-AckReader-v38.ps1) uses the known SHA-256 vector for `abc` and `Get-FileHash` on synthetic memory streams. The first 345 checks passed. The expanded [448 checks](evidence/2026-12-08-m2-1b-next-attempt/ack-reader-v38-20261214-a1/tests-v38.json) include the following groups.

| Cases | Coverage |
| ---: | --- |
| 102 | All 101 two-part splits and bytewise delivery with a reused buffer |
| 102 | Every short prefix including empty input |
| 108 | High bit changed at every position, casing, stale attempt, NUL, CRLF and duplicate frame |
| 16 | Ordering, missing or repeated events, trailing bytes, early finish and time |
| 21 | Invalid slices and contexts, deadline, null or changed receipt and size boundaries |
| 99 | Matching three-part frame and a one-bit change at each of 98 JSON receipt positions |

`Test-Terminal-v36.ps1` passed 51 checks and `Test-Supervisor-v37.ps1` passed 91. Those models ran separately. The [preservation receipt](evidence/2026-12-08-m2-1b-next-attempt/ack-reader-v38-20261214-a1/preservation-v38.json) includes its own length. Verification uses `git log --oneline -3`, `git --no-optional-locks status --porcelain=v1`, `git --no-optional-locks diff --check`, `Get-FileHash` and scoped `Measure33` accounting.

## Limits

The frame check can succeed for arbitrary receipt bytes matching the supplied digest. It establishes no sender identity, receipt semantics, durable write, process isolation, global replay protection or browser acceptance. The exit event and times are synthetic. The controller must prevent multiple instances for one attempt. The next recommended task is an independent offline validator for the v36 receipt fields and result binding using the same stable bytes. No candidate execution, browser, host or native workload ran. Product tests, lint, formatting, typecheck, database tests and product build were not run. M2.1b stays PARTIAL with 0/84 normal and 0/9 failure cases. See [status](../../docs/CURRENT_STATUS.md) and [handoff](../latest-session.md).
