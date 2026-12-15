# M2.1b authority and replacement review, 2026-12-14

The [v47 freshness review](2026-12-14-m2-1b-freshness.md) identified the needed independent history anchor and serialized compare-and-replace operation. This review inspected the connected v21 preparation candidate, its integrated broker and the actual WorkDesk product sources. Neither capability is implemented.

## Connected candidate

The connected entry point remains preparation-only: `integration-preparation-20261211-v21-6a93f2c8-r3/Browser104-v21.pending.txt` denies runtime authorization and assigns a fixed run identity. Its closeout writes ownership, ledger and budget receipts. Those artifacts bind a run and accounting facts, but do not record an issuer epoch, current revision, consumed approval, persistent attempt history, controller generation, lifecycle phase or conditional replacement result.

`OutputBroker-integrated-v6.cs` has an instance-local lock and in-memory charged dictionary. `FileMode.CreateNew` protects creation of one filename, not an expected revision or generation. Independently constructed brokers have independent locks and dictionaries. `Deadline.integrated-v5.cs` orders messages within one bridge instance; its counters are not a persistent controller generation. No connected v38-v47 reader or authority binding appears in the v21 source manifest.

## Product sources

The repository has `apps/api` and `apps/web`; `apps/extension` does not exist. The API registers configuration, database and health modules only. The implemented identity migration contains users and devices metadata, not issuance history, approvals, attempt ownership, revisions or generations. The database advisory lock is used by the migration runner and is not an application ownership transaction. The web shell has no controller authority or recovery implementation.

The project plan and security requirements agree with this boundary: authentication, device trust, recovery, replay protection and freshness are future gates. A valid old record can remain valid without a trusted freshness anchor. No product schema, route, dependency or runtime source was changed.

## Finding

The v47 control is decisive: after a live authority advances, a restored snapshot and matching cached record still agree. Supplying the cached copy permits the synthetic reconciliation path, while the current record holds. Therefore hashes, timestamps, receipts and mutually consistent restored files cannot establish current history. The v45-v47 scripts model serialization but do not implement process-shared locking, durable compare-and-replace or atomic approval consumption.

Required before this property can be claimed:

- An independently current authority with stable identity and an advancing epoch or revision.
- Durable spent-approval and attempt uniqueness history.
- An atomic compare-expected-revision-and-replace-generation operation.
- Persistent stale-owner rejection across controller restart and replacement.
- Explicit ambiguous-commit and history-loss recovery that fails closed.
- Connected tests with competing controllers against the same authoritative state.

The existing candidate cannot supply these inputs. M2.1b remains PARTIAL; runtime authorization remains disabled; browser acceptance remains 0/84 normal and 0/9 failure.

## Verification and accounting

Read-only source inspection covered the v21 candidate, OutputBroker-integrated-v6.cs, Deadline.integrated-v5.cs, the API module and migration, database lock tests, web shell tests, M2 plan and security requirements. The v47 suite was rerun: 55/55 passed and matched `tests-v47.json`. No candidate, browser, service, network, profile or product test execution was performed.

The hash-checked v33 `Measure33` definitions were loaded with the exact scoped `$base`, but the attempted fresh measurement was incomplete: both configured Copilot history/session roots were absent and enumeration failed. The emitted zero fields and partial raw total are not a valid full measurement. The previously recorded v47 task charge of 2,053,132 bytes and conservative raw total of 100,469,998 bytes are carried forward; neither the absent session roots nor the absent recorded browser temp path is treated as a saving. Preservation checks confirm the prior 498 Git status rows, HEAD, index, the status-document prefixes and unchanged DECISIONS hash. `git --no-optional-locks diff --check` passes with existing line-ending warnings.

Next, obtain explicit approval for a written authority/replacement protocol or keep M2.1b blocked at the evidence boundary. Do not add product schema or runtime implementation under this review.
