# M2.1b attempt issuance and controller ownership, 2026-12-14

Two independent issuers each accepted the same synthetic approval with a different attempt ID. Unique IDs alone therefore allow duplicate work. The [v44 review](2026-12-14-m2-1b-lifecycle.md) assumed one issuer. The [v45 test](evidence/2026-12-08-m2-1b-next-attempt/ownership-v45-20261214-a1/Test-Ownership-v45.ps1) explores how a shared issuer could preserve that assumption across controller replacement.

## Proposed model

Before launch, one authority serializes requests for a single active slot. Issuance consumes one approval, records the fresh ID and binds the slot to the current controller generation. Claim precedes validation and Finish closes a claimed slot. Replacement checks availability and the expected generation, advances the generation and closes outstanding work. Neither controller can resume that attempt. A trusted reconciliation for the closed ID frees the slot while preserving approval and ID history. A new issue needs both a distinct approval and a fresh ID.

The [182 checks](evidence/2026-12-08-m2-1b-next-attempt/ownership-v45-20261214-a1/tests-v45.json) cover two independent issues, 58 ordering checks, 82 replacement checks, 30 history checks and 10 availability checks. Both ID orders were tested with replacement before issue, after issue, after claim and after closure. The initial model allowed unconditional replacement. The revised model rejects stale replacement requests and replacement during an outage.

The test uses trusted numbers for approvals and owner generations, supplied GUIDs for issuer draws and a boolean for reconciliation. It assumes serialized actions and retained in-memory history. Real concurrent access, atomic updates, owner authentication, funding, supervisor binding and crash recovery remain unverified. An outage here denies the operation before any change. A lost response after a change is a separate case. Next, review ambiguous issuance outcomes and recovery after history loss offline.

## Verification

Ran `powershell.exe -NoProfile -File` with Test-Ownership-v45.ps1 and Test-Lifecycle-v44.ps1. All 46 v44 checks reproduced. Git status, log, `git --no-optional-locks diff --check`, Get-FileHash and sequential Measure33 checks support the [preservation record](evidence/2026-12-08-m2-1b-next-attempt/ownership-v45-20261214-a1/preservation-v45.json). Added this report, script, results and record. Appended [status](../../docs/CURRENT_STATUS.md) and [handoff](../latest-session.md). No deletions or product changes.

Product tests, lint, typecheck, build, database and browser checks were NOT RUN. No candidate execution. Runtime stays disabled. M2.1b remains PARTIAL with 0/84 normal and 0/9 failure browser cases.
