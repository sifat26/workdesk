# M2.1b final publication and consumer review (2026-12-13)

**Review complete. The existing broker cannot currently provide a single authoritative post-cleanup result.** It has reserved slots large enough for a final result and a receipt, but it has no implemented commit protocol or reader. Its result is written before closeout, broker disposal and source lease release. A flush failure after all JSON bytes were written leaves a complete-looking payload without a recorded commit acknowledgement.

This was a read-only review of the exact v21 r3 pinned source set and the inherited v6 broker. A five-case `MemoryStream` model checked create, write and flush boundaries using synthetic JSON. No candidate, filesystem writer, broker method, browser or native component ran. See [test results](evidence/2026-12-08-m2-1b-next-attempt/final-publication-v35-20261213-a1/tests-v35.json).

## Ownership and slot order

The [candidate](evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r3/Browser104-v21.pending.txt) owns the `Run` state. Its `finally` first calls `Save` for `browser-budget-v5-result.json`, then calls `Complete-WriterCloseoutV5`, and disposes the broker in a `finally`. The caller releases attestation leases only after broker disposal returns. The explicit process exit is 1 only when the original `$result.outcome` is `BLOCKED`. A clean `PARTIAL` run does not select that explicit exit branch.

`Write-WriterJsonV5` projects the result, then `Write-WriterEvidenceV5` calls the broker. The configured result slot is a 262,144-byte closure slot. The closure list reserves eight slots totaling 724,996 bytes: Verify 262,144; result 262,144; stop 4; host closed 65,536; ownership 32,768; ledger 32,768; closeout receipt 4,096; and closeout growth 65,536. The emergency slot adds 16,384 bytes separately. These values are from the existing envelope; this review allocates nothing.

Closeout writes ownership, then the ledger, then the closeout receipt. `EvidenceEntries()` is passed to the ledger writer after the result and ownership writes. The later receipt includes funding values and `rawBeforeReceipt`, not the result hash or outcome. The emergency Stop record contains a blocked outcome, a reason and cleanup status. It also contains no result hash, exit status or serialized `committed` field. The broker's private `saved` boolean is assigned only after `emergencyLease.Flush(true)` returns. It is not persisted as an independent marker.

## Publication semantics

For an ordinary slot, `Commit` checks the declared slot, one-shot state, size, aggregate allocation and disk funding. It inserts the name into `charged` and increments `used` before opening a `FileMode.CreateNew` stream. It writes and calls `Flush(true)`. Any exception calls `Stop("writer-refused")` and rethrows. The method does not remove the charge, delete a partial file, roll back a file, rename a temporary file or expose a result commit flag. A second write is rejected as a repeat.

Stop uses the separate pre-created emergency lease. It validates emergency byte limits, current usage, an empty lease and disk funding; then charges the receipt before writing and flushing it. A flush failure leaves the private `saved` flag false. `Dispose` refuses a stopped broker without a saved receipt. After successful disposal, `Open()` rejects all further broker writes. Thus a candidate using this same broker has no writer after `Dispose()` through which to publish a terminal record.

There are 21 result/receipt filename references in the 114 pinned inputs, including the producer, policy and tests. The source scan found no result/receipt reader or `committed` marker in that set. This finding is limited to these inputs; it says nothing about an external operator inspecting files manually. A valid JSON parse alone is insufficient to distinguish a completed write from every failed publication.

| Synthetic memory-model case | Charged | File exists | Bytes | Valid JSON | Flush acknowledged |
| --- | --- | --- | ---: | --- | --- |
| Create failure after reservation | Yes | No | 0 | No | No |
| Failure before first written byte | Yes | Yes | 0 | No | No |
| Failure after partial write | Yes | Yes | 31 | No | No |
| All bytes written, flush fails | Yes | Yes | 92 | Yes | No |
| Write and flush succeed | Yes | Yes | 92 | Yes | Yes |

The two final rows contain byte-identical JSON. No commit field or consumer rule distinguishes them. The model reproduces call ordering and byte visibility only. It does not establish Windows `FileStream`, NTFS, hardware cache or power-loss behavior.

## Feasibility and boundary

A 4,096-byte closeout receipt could hold a finite completion record without increasing the current envelope, and the 262,144-byte result slot is also large enough. Neither capacity makes it the single authority today. The current writer emits both slots in a fixed order and the receipt does not bind the result by hash. Both occur before broker disposal and lease release. The exact pinned set has no consumer that selects one record or verifies a completed commit.

Using the existing receipt as a last-write commit marker would require a specified reader, exact result length/hash and outcome binding, and changed writer ownership/order. To certify disposal and source-lease release too, publication would also require a trusted post-disposal owner; the disposed broker itself cannot serve that write. An independent parent writer or a different completion boundary would be an architectural change, not demonstrated by this review. No new sink, slot, path, API or implementation was authorized or added. This work does not recommend guarded integration.

The v34 control's independent in-memory publication interface does not map to the integrated broker. It proves neither an atomic file sink nor post-disposal publication. The remaining design prerequisite is to define one reader-verifiable terminal record and its owner after every included cleanup step, then account for that writer within the existing cap before any separately authorized implementation.

## Verification and preservation

- The v22 recipe, source list, evaluation and historical v21 source manifest were read as data. All **114/114** source hashes, **33** edge strings and **30** PowerShell/pending-text parses matched.
- Static sequence checks confirmed result-before-closeout, ownership-before-ledger-before-receipt, broker disposal before lease release, pre-write charging, write-before-flush, one-shot rejection and no rollback/rename path.
- The memory model passed all five rows. The full-write/flush-failure bytes equaled the successful bytes. One initial inline model failed before assertions because the PowerShell 5.1 harness converted an empty buffer to null; the corrected model passed. No filesystem output was created by either attempt.
- An initial accounting invocation omitted the verifier's `$base` variable and consequently included the repository as a second measurement root. It reported 714,359,424 raw bytes. The corrected invocation supplied the pinned base and exactly matched the v34 receipt: 100,267,940 raw bytes and 6,147 log bytes. This is a harness error, not evidence growth. No source or output file was changed by the measurement.
- A recursive path-only glob briefly listed names under the retained profile root. No profile file content was read or modified. Profile inspection stopped immediately; this was outside the intended review scope.
- HEAD remains `5b462263326ad50f54c37ecc8fc1057a9510d309`; `.git/index` remains SHA-256 `C578EF0F5C293CEB0542C4A5AFEF857F556424F42D32755DD784093A35FF9566`. The 472 pre-existing status entries are preserved. Original status document prefixes and the decision log were checked before appending. The legacy diff check emits the same line-ending warnings.
- Product unit/integration tests **NOT RUN**; lint **NOT RUN**; formatter **NOT RUN**; typecheck **NOT RUN**; product build **NOT RUN**; database tests **NOT RUN**; candidate and native/browser runtimes **NOT RUN**.

Created this report, the [test receipt](evidence/2026-12-08-m2-1b-next-attempt/final-publication-v35-20261213-a1/tests-v35.json), the [preservation receipt](evidence/2026-12-08-m2-1b-next-attempt/final-publication-v35-20261213-a1/preservation-v35.json), and append-only updates to `docs/CURRENT_STATUS.md` and `reports/latest-session.md`. No source, decision, milestone checkbox, dependency, API, schema, Git index or historical evidence file was changed. The final preservation receipt records self-inclusive growth against the 2,150,000-byte M2.1b task ceiling and protected output envelope.

M2.1b remains **PARTIAL**, all 15 historical obligations remain `REJECT_UNPROVED`, runtime authorization and runnable-candidate status remain false, and browser acceptance remains **0/84 normal and 0/9 failure**. The next task is to propose a concrete single-record ownership/order and reader contract for review. Do not implement it or start guarded integration without separate authorization.
