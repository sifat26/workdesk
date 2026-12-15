# M2.1b supervisor review, v37

The [v36 proposal](2026-12-13-m2-1b-terminal-protocol.md) can fit the current envelope if the controller assigns the receipt exclusively before launch and keeps it funded through the final create attempt. The existing candidate still owns the receipt. No real isolation or channel was established. This review proposes a contract for future work.

## Reservation ownership

`Browser104-v21.pending.txt` lines 125-144 and 246 give the child the full policy, eight closure entries and the final receipt call. `OutputBroker-integrated-v6.cs` lines 53-71 and 108-128 check membership in both the policy and the closure set. Removing only the closure entry leaves the name eligible for ordinary writes. Removing only the policy entry makes construction fail. Future integration must remove both entries and the receipt call, change the child total and retain a separate supervisor reservation. Verify still bypasses broker construction and needs its own controller path. No new disk marker is assumed.

| Allocation | Bytes |
| --- | ---: |
| Original selected envelope | 2,784,260 |
| Proposed child maximum | 2,780,164 |
| Supervisor receipt | 4,096 |
| Seven child closure entries within child maximum | 720,900 |
| Child closure plus emergency within child maximum | 737,284 |

The five 2,048-byte controls remain inside the child maximum. Broker lines 94-105 and 136-152 count controls against used and add back outstanding control capacity. Count each outstanding byte once. Runtime104-v21.ps1 lines 4-14 replace the inherited cap with 109,051,904 and check the separate 3,054,596 construction allowance. Keep that independent check.

Before grant, raw usage must be at most 101,024,764 bytes for the selected envelope and reserve. Through creation require `raw <= 109051904 - 5242880 - childOutstanding - 4096`. Apply the hold to construction of the child broker, ordinary writes, controls, closure and emergency checks. The current closure check alone cannot establish this invariant. Use a single accounting owner and serialized updates. Freeze further child writes before final measurement. Account for outstanding obligations including report growth, even after runner exit. Never subtract a failed write from measured usage. An attempted create spends the whole slot, including on failure. Preserve partial bytes and forbid retry. A refusal before creation ends that attempt without a write. Release unused capacity only after reconciliation. Sequential measurements alone cannot exclude concurrent external growth.

## Controller contract

1. The controller binds a fresh attempt, mode, expected supervisor and exclusive grant before launch. The supervisor must survive the runner job. Only the supervisor may create the receipt in a protected location. A broker allowlist alone cannot establish this. Require independent evidence that the runner and descendants have no receipt write access or completion endpoint. Separate process IDs alone provide insufficient evidence.
2. The supervisor observes the runner's exit and reconciles bounded cleanup observations. Use the v36 decision rules, including BLOCKED for incomplete cleanup. Create, write, flush and close before sending one frame. Do not infer flush success from valid bytes. The controller depends on an honest, isolated supervisor for this order.
3. The proposed private stream carries exactly 102 ASCII bytes comprising the expected 36-character attempt, one space, 64 uppercase hex digits for the receipt SHA-256 and LF. The digest binds the receipt bytes. The independently established channel supplies sender identity. Keep diagnostic output separate. A future reader must bound accumulation, reject any extra byte, require EOF and enforce an overall deadline. Read while waiting for supervisor termination. EOF and observed successful supervisor exit may arrive in either order.
4. Consume a single ticket even on rejection. Require stable readback and independent v36 validation of mode, funding, exit, cleanup interpretation and result binding. A trusted observation of failed cleanup may support BLOCKED. Missing trust in the observations prevents confirmation. A confirmed record never authorizes runtime. Losing controller state leaves files unconfirmed. No restart recovery is claimed.

## Offline evidence

Windows PowerShell 5.1 ran [Test-Supervisor-v37.ps1](evidence/2026-12-08-m2-1b-next-attempt/supervisor-review-v37-20261214-a1/Test-Supervisor-v37.ps1). The initial 74 checks grew to 87 with ownership cases. Review found that the model checked supervisor exit before recording the create charge. The final model checks it at completion and includes four late failure regressions. [All 91 checks passed](evidence/2026-12-08-m2-1b-next-attempt/supervisor-review-v37-20261214-a1/tests-v37.json). The v36 model also passed 51 checks.

The tests cover event omissions, duplication, adjacent swaps, timeouts, malformed or stale frames, one-use tickets, exact funding boundaries and failures around creation. They supply trust as booleans, use a fixed synthetic digest and compare whole strings. They cannot prove OS isolation, transport behavior, real cleanup, filesystem durability, concurrent allocation or independent v36 validation. No candidate, host, browser, native workload or network ran. Product tests, lint, formatter, typecheck, database tests and build were not run.

Preservation checks use `git log --oneline -3`, `git --no-optional-locks status --porcelain=v1`, `git --no-optional-locks diff --check`, `Get-FileHash` and scoped `Measure33` definitions. See the [preservation receipt](evidence/2026-12-08-m2-1b-next-attempt/supervisor-review-v37-20261214-a1/preservation-v37.json), [status](../../docs/CURRENT_STATUS.md) and [handoff](../latest-session.md). M2.1b remains PARTIAL with 0/84 normal and 0/9 failure browser cases. Historical ownership and existing integration blockers remain unresolved. The next recommended task is a standalone in-memory reader using bounded fragmented input and actual synthetic receipt digests. Guarded integration remains deferred.
