# M2.1b writer integration and safe-copy budget review

Date: 2026-12-09. Status: **BLOCKED / integration incomplete**. Same run `0af24d4f-aa30-4657-bfc1-134a9784efbf`. No Chrome, new run/root, cap change or deletion. The working Copilot connection was used; port 1343 was not checked. PID **15348 remains UNRESOLVED**.

## Verified writers

| Writer | Required outputs | Current binding |
| --- | --- | --- |
| Runner | Verify, ready, final results; control initialization/reset; host readiness completion and stop | Direct writes remain |
| Deadline bridge | Handshake/operation acknowledgment | v3 callback exists, but active runner still selects legacy bridge |
| Four controllers | Requests/completions, ordinary/MV3 test and fault results, dedicated reset and three lifecycle modes | Legacy direct writes; v3 lease is not installed |
| Host | Listener and complete closed-request log | v3 stdout transport has no active native broker consumer |
| Supervisor | Cleanup stop-server signal | Direct WriteAllText remains |
| Tests | Runner and cap-control result files | Legacy result writers bypass broker |
| External evidence | Browser/extension, lifecycle, network/CSP, UI and tool captures | Declared slots, no common submission path |
| Closeout | Ownership verification, ledger, report/status and receipt | Declared slots, no common submission path |
| Preparation | Versioned sources, policy and attestation | Generator has its own CreateNew writer |

This is not a completed integration. No legacy source was changed or silently credited as routed. Existing v3 mutable writes also lack the normal broker funding check. Completing producer bindings remains necessary even if funding is later available.

## Checks actually run

The fresh review script uses the existing hash-pinned broker for its result, report and receipt, with a separately bounded 53,248-byte review allowance. Its overflow control is bounded to 1,032 bytes. These are no-browser review/test allowances, not a reduced production cap or a new run. Each normal saved write refreshes raw accounting first. Test files use fresh one-shot names under the existing evidence directory.

- Every writer routed: **FAIL**; all-writer limit enforcement: **FAIL**.
- Actual 9-byte write against an 8-byte slot: **PASS**, refused before creating the data file.
- Later 2-byte write after the refusal: **PASS**, still refused.
- Reserved overflow/cleanup receipt: **PASS**, retained.
- Real owned Node cleanup: **PASS**. The broker invoked only its retained owned job authority, verified the empty job and closed its handles and both pipes. No saved historical PID was signaled.
- These controls prove broker failure behavior, not browser or complete writer integration.

## Safe output reduction

Two future source copies can be avoided: the existing hash-pinned native job helper (49,152-byte allowance) and the existing hash-pinned policy (8,192-byte allowance). The job helper has no persisted evidence writer; its data is returned to its caller. A future integration can load these originals directly. This saves **57,344 bytes of future reservation**, without removing or discounting any retained file, weakening required evidence or changing any runtime result limit.

The remaining declared reservation would therefore be **2,997,252 bytes**. This is a prospective reuse calculation, not a claim that an integrated candidate already implements it. No further reduction is certified: seven separate required result slots alone reserve **1,835,008 bytes**, before host/control/observer/cleanup evidence. Required captures and diagnostic content cannot safely be omitted or truncated to fit. Historical copies stay fully charged.

The adjacent receipt gives the exact post-report raw count and both cap requirements, including the receipt itself. The 4,096-byte future runtime receipt remains inside the runtime envelope exactly once. Accounting keeps v3 plus the existing 29,582-byte charge and the preceding 29,325-byte saved tool output; missing historical outputs stay charged.

## Files and validation boundary

Created the versioned review script, structured review, this report, review receipt, empty review lease and real-overflow cleanup record. No existing source, fixture, manifest, report, root or evidence was overwritten. Current-status/latest-session documents remain unchanged to avoid a separate unbrokered closeout write; this dated report is the new immutable handoff.

Commands: PowerShell parser for the review script; `Review-WriterBudget-v4.ps1`; pinned broker/native `Add-Type`; one owned `node -e` timeout control; read-only raw accounting. Product tests **NOT RUN**; lint **NOT RUN**; typecheck **NOT RUN**; product build **NOT RUN**; database **NOT RUN**. Browser/handshake/lifecycle acceptance remains **NOT RUN**, 0/84 normal and 0/9 failure.

The full task remains blocked. Next: review the remaining funding shortfall and unfinished bindings. Do not change the cap, launch Chrome, or treat the passing broker controls as full integration acceptance.
