# M2.1b authority storage and recovery options, 2026-12-14

## Recommendation

For a controller restart while PostgreSQL stays current, evaluate a single PostgreSQL writer first. WorkDesk already has the transaction plumbing. For a restore that can also rewind the database, keep issuance suspended unless a source outside that restore can establish the latest committed history. The [v49 review](2026-12-14-m2-1b-restore.md) explains why an operator's approval cannot recover missing spends.

This is a proposal for the evaluation controller. No product architecture decision, persistent database, identity provider or new service follows from it.

## Tradeoffs

| Storage option | Competing controllers | Restore and failover | Implementation and operation |
| --- | --- | --- | --- |
| Local files and backups | Current locks are per instance. A shared host would need crash-safe serialization across files. | A machine restore can rewind every local copy. | Low setup cost for offline fixtures. High cost to prove safe recovery. |
| One PostgreSQL writer in the application database | One transaction can combine conditional ownership changes and uniqueness checks. | Survives controller loss if the writer remains current. A database restore rewinds the ledger too. | Lowest additional complexity for a shared prototype. Requires reviewed schema, permissions, history retention and recovery procedures. |
| Dedicated PostgreSQL authority outside application restores | Keep all issuance and fencing decisions on that writer. | Survives application rollback only if history and writer identity remain independent. Loss of that authority still requires a hold. | Additional access controls, backup policy, availability monitoring and failover testing. A second schema on the same restored cluster offers no such isolation. |
| PostgreSQL plus an independent witness | The witness must participate in a reviewed commit protocol or block admission while outcomes disagree. | A periodic copy can miss a committed spend. A witness that stores only a revision cannot reconstruct the missing entries. | Highest coordination cost. Requires handling partial commits, partitions, conflicting histories and witness recovery. |

## PostgreSQL findings

The [pool and transaction helper](../../apps/api/src/database/database.service.ts#L73) uses one checked-out client through `BEGIN`, the callback and `COMMIT`. It attempts rollback after an error. The [integration tests](../../apps/api/test/integration/database.test.ts#L178) cover SQL rollback, reuse and release. The [migration lock](../../apps/api/src/database/migrations.ts#L60) coordinates migration runners. The [current schema](../../apps/api/migrations/1796544000000_identity_metadata.sql) contains users and devices only. The [local configuration](../../apps/api/README.md#environment-and-target-validation) restricts targets to loopback. Hosted trust and failover are unverified.

In a future disposable test, serialize changes for one authority by conditionally updating its current row against the expected epoch, revision, generation, owner, phase and attempt. Require exactly one affected row. Record approval consumption, attempt uniqueness and request binding in the same transaction. Roll back every write on conflict. Keep authorization and generation checks at admission as described in [v48](2026-12-14-m2-1b-authority-protocol.md). A database transaction alone cannot make external execution atomic.

If the server commits before the connection fails, a later rollback attempt cannot undo that commit. The helper's `operation` and `rollback` errors leave that possibility open. Resolve an uncertain outcome using the original request ID and exact binding on the current writer. A matching record returns status only. An absent record while the transaction could still finish, an unreachable writer or uncertain failover leaves the attempt on hold. Avoid issuing a second permit.

## Recovery ownership

For a personal deployment, the owner could authorize a named successor through an independently authenticated channel. This minimizes staffing but concentrates restore and approval powers. If separation of duties is required, a restore operator stages the copy and a distinct reviewer approves the exact replacement. That adds reviewer availability and revocation requirements. In either model the controller cannot approve itself. Database access and a device UUID alone supply no recovery authorization.

Bind approval to the issuer, epoch, revision, outgoing owner, generation, attempt and successor. Fence the old owner and retain the outstanding attempt until independently verified closure. After failover, require evidence that the former writer can no longer admit work and the promoted writer contains every acknowledged transition. An asynchronous replica may lag. If both histories can rewind, suspend recovery.

## Verification and next decision

The offline v49 regression returned 70 holds and one reconciliation-only replacement. No live PostgreSQL, product tests, lint, typecheck, build or browser execution ran. M2.1b remains PARTIAL.

Before selecting storage, decide whether recovery must continue after database rollback. If a hold is acceptable, the smallest next experiment is two clients against a separately approved disposable PostgreSQL fixture. Race one approval and two replacements, lose the commit response, then check that one spend survives, stale owners are denied and no retry executes. If continued recovery is required, first identify the independently surviving writer and test a restore with an acknowledged transition missing. A successful stale promotion would disqualify that design.
