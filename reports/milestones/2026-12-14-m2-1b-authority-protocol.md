# M2.1b authoritative issuance and controller replacement protocol proposal, 2026-12-14

**Status: proposal only. Not approved for implementation.** This design review defines security properties and test gates; it does not select an authority host, authentication or trust-anchor mechanism, storage schema, API, cryptographic protocol or recovery owner. No product source, migration, route, dependency or runtime behavior changed.

## Motivation and verified boundary

The [authority review](2026-12-14-m2-1b-authority-review.md) found no independently current issuance history or serialized compare-and-replace in the connected v21 preparation candidate or product. The [v47 freshness control](2026-12-14-m2-1b-freshness.md) demonstrates that a restored snapshot and a matching cached authority record can agree while both are stale. An instance-local lock, matching hashes, timestamps, a local receipt or two restored copies do not establish which history is current.

The current product identity migration contains only users and devices metadata. The database advisory lock currently configures the migration runner; it is not an application ownership transaction. A future trusted authority and durable transaction boundary are therefore prerequisites, not properties already supplied by these sources.

## Security objective

For one authority identity, approval consumption, attempt issuance and controller replacement must be serialized against one independently current durable state. Across concurrent requests, process restart, delayed or duplicated messages and uncertain responses:

- Each approval is consumed at most once and each attempt identifier is globally unique within its authority epoch.
- At most one controller generation is current. Every state-changing operation checks the authoritative revision, generation, owner and active attempt inside its atomic transition.
- A replaced generation cannot issue, claim, finish, reconcile or renew work, even if its process or cached files survive.
- An uncertain outcome blocks new execution. Local evidence and restored backups cannot resolve uncertainty unless a separately trusted current authority confirms the committed state.
- Loss, rollback or contradiction of authoritative history fails closed; it never resets spent approvals, attempt uniqueness or the generation counter.

This proposal does not protect against compromise of the selected authority or its trust root. Selecting and reviewing that trust boundary is an open decision.

## Required authoritative state

The representation is intentionally schema-agnostic. The durable authority must be able to establish, for each authority identity and epoch, a monotonic revision, current controller owner and generation, lifecycle phase, optional active approval and attempt, and durable uniqueness history for consumed approvals and issued attempts. Epoch changes, if allowed, require a separately authorized and auditable recovery or authority-rotation ceremony; restoring an old database snapshot must not silently make its epoch current.

The authoritative comparison and mutation must share one serialization boundary with durable commit. It must atomically enforce the expected authority identity, epoch, revision, owner, generation, phase and active attempt; uniqueness of approval and attempt; and the next revision/generation. Separate per-process locks, a local file lock, `CreateNew` on one unrelated filename, or a check followed by an independent write are insufficient.

## Proposed operation contract

1. **Issue.** Require an authenticated, authorized approval bound to one authority, operation and intended owner. In one durable transaction, verify the current revision/generation, require no unresolved active attempt, consume the approval exactly once, record a fresh unique attempt, bind it to the current owner/generation, advance the revision and enter `Issued`. No execution permit may be minted from stale local state.
2. **Claim.** Require the matching current owner, generation, attempt and revision. Atomically transition `Issued` to `Claimed` once. A duplicate operation identifier with different request contents is rejected. After an uncertain response, a retry may learn authoritative status but must not mint a second runnable permit or create another attempt.
3. **Finish.** Permit only an authenticated current owner and the matching attempt/generation. Accept a terminal state only from the separately reviewed, attempt-bound closeout evidence source. Atomically persist the terminal result, close the active attempt and advance the revision. A controller's own local assertion is not independent closeout evidence.
4. **Replace.** Compare the expected current authority revision, owner and generation while atomically fencing the old owner and installing exactly one successor owner with a strictly increased generation and revision. Do not reopen or duplicate the previous attempt. Normal replacement requires verified terminal closeout. If work or cleanup is uncertain, enter a durable recovery hold and deny issuance and execution until an explicitly authorized recovery procedure resolves it.
5. **Observe.** Status reads are authorized, bounded and non-mutating. They identify the authority epoch/revision and current owner/generation without exposing secrets or private content. A status response does not itself grant execution authority.

Every mutation advances the revision once and records its request identifier and exact binding in the same commit. Only issuance introduces a new approval and attempt. Later transitions must match the existing pair. An authorized retry with the same binding returns status only. Reject changed bindings and stale mutations.

The executor must check current ownership and consume the claim once at the point of admission, serialized with replacement. A delayed claim response cannot start work after replacement. If admission wins first, record the work as outstanding until independent closeout. A generation change alone cannot stop work already in progress.

When a controller disappears mid-attempt, an authorized recovery replacement must atomically advance generation and revision, fence the old controller and retain the attempt in `RecoveryHold`. The successor may only reconcile. Releasing the hold requires independently verified closure of that exact attempt and its resources, current history and a conditional commit by the authorized successor. Preserve the spent approval and attempt, advance revision and return to idle. No prior claim can resume.

## Ambiguous commits and history loss

If a request times out or the connection fails around commit, report `OutcomeUnknown`; do not assume failure, assume success, retry under a fresh approval, or allow execution from a local receipt. After connectivity returns, query the independently current authority using the same operation identifier. Proceed only if the authority confirms one unambiguous committed state and the protocol's one-use execution handoff remains valid. A conflicting revision, missing authority, unavailable freshness anchor, restored stale copy, missing history or contradictory record enters `RecoveryHold`.

Recovery must preserve spent-approval and attempt history and fence all prior generations. It needs a separately approved authority identity, authorization, evidence and operator procedure. A database restore, matching backup, timestamp or hash alone cannot prove freshness. If current history cannot be established, the safe outcome is to deny new work and require an explicitly governed re-establishment ceremony; there is no automatic reset or silent history reconstruction.

## Required competing-controller acceptance

Standalone in-memory models are useful for enumerating state transitions but cannot satisfy these acceptance criteria. After a trust boundary and persistence mechanism are separately approved, tests must exercise the actual shared authoritative state from at least two independent controller processes:

- Race two issuers using the same approval: exactly one commits; the approval is never reusable and one attempt is recorded.
- Race distinct valid issuance requests against the same revision: compare-and-replace permits only a valid serialized winner; the loser reloads current state and cannot proceed on stale state.
- Race claim, finish and two replacements against one revision. At most one mutation commits. If claim or finish wins, both replacements must reload. If replacement wins, reject old-owner mutations even after restart.
- Delay a successful claim response across replacement and require zero admissions from that response. Reverse the order and require the outstanding attempt to block new issuance until reconciliation. Reject missing, stale or mismatched closure evidence.
- Restart each process between transitions and verify current revision, consumed approvals, attempt uniqueness and stale-owner fencing survive.
- Inject termination and dropped responses before transaction start, during transition, immediately before commit and after commit but before response. Verify `OutcomeUnknown` handling, query-based recovery, no duplicate execution permit and no second attempt.
- Exercise unavailable authority, transaction abort, serialization conflict, failover, backup restore, stale snapshots, missing history, revision contradiction, duplicate operation identifiers and recovery-hold release. No failure may silently reset history or authorize work.
- Verify authorized ownership checks, bounded requests, sanitized diagnostics, content/identifier redaction and denial of stale or unauthenticated operations.

Acceptance requires reproducible commands and retained synthetic-only evidence; tests must not use real activity, secrets or production data. A passing model suite is not connected concurrency evidence. Actual runtime, browser and candidate integration remain separately gated by the existing M2.1b requirements. Until every applicable gate is met, `runtimeAuthorized` and `runnableCandidate` remain false and browser acceptance remains 0/84 normal, 0/9 failure.

## Decisions still required

Before implementation, explicitly select and review: the authority identity and trust anchor; who may issue, revoke, rotate and recover authority; where the authority runs and how it authenticates controllers; the persistence mechanism and its atomicity/durability/failover guarantees; retention and uniqueness scope for approval/attempt history; how cleanup and terminal evidence is independently attested; how ambiguous commits and disaster recovery are governed; and the exact competing-controller test environment and acceptance evidence. This proposal adopts none of these choices and authorizes no schema, route, migration, dependency or runtime change.

## Verification performed for this proposal

The v47 regression passed 55/55 with `powershell.exe -NoProfile -File Test-Freshness-v47.ps1`. Comparing its single output line with one LF matched the saved fixture. Product tests, lint, typecheck, build and browser execution were not run.

`powershell.exe -NoProfile -File Test-Admission-v48.ps1` passed both sequential orderings. Replacement first prevented admission. Admission first allowed one start and retained the attempt through replacement. Both rejected invalid release requests without changing state. The model assumes serialized operations and represents independent closure with a Boolean. Actual concurrency, durability and independent observation remain unverified.

The [v48 receipt](evidence/2026-12-08-m2-1b-next-attempt/authority-v48-20261214-a1/preservation-v48.json) covers both reports and the two append-only updates since v47. The previous review observed 48,070,590 bytes after a 52,363,503-byte decrease. The browser fixture was absent. Two additional session directories were unavailable at closeout. Strict measurement failed. Carry forward the entire v47 charge plus verified growth. Remaining budget is an accounting estimate and gives no clearance for execution.

**Outcome:** a reviewable requirements proposal is recorded. M2.1b remains PARTIAL and implementation remains blocked on explicit trust, authority, persistence and recovery decisions plus the required connected acceptance evidence.
