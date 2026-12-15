# M2.1b bounded output candidate: broker tested, full integration incomplete

Date: 2026-12-09 (Asia/Dhaka). Outcome: **PARTIAL / BLOCKED before Chrome**. Implemented the per-file and aggregate writer plus a no-browser reservation preflight. **This is not yet a full replacement browser runner:** legacy host/control/controller/manual export producers are not connected to the broker. Their existing unbounded paths remain a blocker. Do not claim a globally enforced browser maximum from the broker tests alone.

Same existing run `0af24d4f-aa30-4657-bfc1-134a9784efbf`. No Chrome, new run/root, fixture copy, original-source change, cap increase, staging/commit/push or product change. PID **15348's historical denial cause remains UNRESOLVED**.

## Implemented code and exact enforced scope

- [Write-BoundedEvidence-v2.ps1](evidence/2026-12-08-m2-1b-next-attempt/Write-BoundedEvidence-v2.ps1) compiles the typed C# `WorkDeskOutputBudgetV2` broker. It loads the hash-pinned [38-slot manifest](evidence/2026-12-08-m2-1b-next-attempt/full-output-envelope-v1.json), renames its output identities from v1 to v2 and preserves all byte ceilings. Its candidate factory supplies **3,054,596 bytes aggregate**, including **16,384 emergency bytes** and the **4,096-byte future closeout receipt** exactly once. Native Verify/ready/final and four public result slots each remain 262,144 bytes; all other per-file ceilings remain listed in the manifest.
- The broker encodes UTF-8 once (including any serialized newline), copies caller buffers, validates the exact encoded byte length, permits only declared relative paths under an existing directory, rejects traversal/reparse paths, writes with CreateNew and never deletes, truncates or overwrites evidence. Repeated, oversized, unlisted, reserved-slot and I/O-failed writes stop normal output. A failed write is conservatively charged before I/O, so a partial file remains retained and cannot free allowance.
- A monitor protects the single broker's counter and simultaneous writes. **V2 also creates the empty emergency file as an exclusive, persistent one-shot lease.** A second broker with the same candidate output namespace cannot obtain a separate counter or replace the prior stop record. That empty reservation is not a fabricated failure; only a real failure fills it. Success-case test reservations remain empty and retained. The final candidate requires all producers to use this one broker; it is not an OS-wide filesystem quota or authority over unrelated shared-machine activity.
- Every broker write checks its aggregate allowance and the hard-coded **100,663,296-byte cap / 5,242,880-byte reserve**. It refuses normal writes if the entire configured maximum cannot be funded. External raw-accounting growth can be supplied and invalidates the reservation rather than silently accepting a smaller remaining reserve. The production accounting function pins v3 and includes the separate 29,582-byte charge. The existing 373,128 absent bytes remain charged, with contents unrecovered.
- On refusal, the broker latches BLOCKED, calls its supplied owned-cleanup authority, and fills the separately reserved small emergency file. Cleanup status can be VERIFIED, NO RUNTIME STARTED or FAILED; a failed/partial receipt is not silently retried or replaced. Required over-limit content is refused before a successful normal write; the small receipt is failure evidence, **never a substitute pass for missing required content**.
- [Browser.budget-v2.ps1](evidence/2026-12-08-m2-1b-next-attempt/Browser.budget-v2.ps1) verifies the existing run marker and writer hash, loads the exact policy and executes the full-output funding gate. **Its only mode is Preflight; it has no Chrome launch path.** A successful funding calculation would still not grant browser authorization or establish legacy producer integration.

[V1 source and results](evidence/2026-12-08-m2-1b-next-attempt/caps-controls-v1.json) are preserved. Review found its counter ownership was limited to one object; [Prepare-OutputLimits-v2.ps1](evidence/2026-12-08-m2-1b-next-attempt/Prepare-OutputLimits-v2.ps1) pins v1 sources, applies exact single-occurrence corrections and creates v2 with CreateNew and per-write budget checks. No original file or v1 record was rewritten. [Final source attestation](evidence/2026-12-08-m2-1b-next-attempt/source-attestation-budget-v2.json) identifies the policy, generator, writer, preflight and test hashes.

## No-browser validation actually executed

| Command/check | Result |
| --- | --- |
| Parser for writer/preflight/tests, v1 and v2 | PASS |
| Add-Type compilation of actual bounded writer | PASS |
| `Test-EvidenceCaps-v1.ps1` | Exit 0; 13 controls PASS; historical first implementation retained |
| `Browser.budget-v1.ps1 -Mode Preflight` | Expected exit 2; aggregate reservation refused; small stop receipt, NO RUNTIME STARTED |
| `Prepare-OutputLimits-v2.ps1` | Exit 0; three new versioned sources, originals preserved |
| `Test-EvidenceCaps-v2.ps1` | Exit 0; [14 controls PASS](evidence/2026-12-08-m2-1b-next-attempt/caps-controls-v2.json), including exclusive second-broker refusal |
| Focused exact v2 reserved-slot test | PASS; case-insensitive cleanup name cannot be consumed as normal output; [315-byte receipt](evidence/2026-12-08-m2-1b-next-attempt/caps-v2-reserved-exact-stop.json) retained |
| `Browser.budget-v2.ps1 -Mode Preflight` | Expected exit 2; full funding refused before runtime; [310-byte receipt](evidence/2026-12-08-m2-1b-next-attempt/emergency-stop-v2.json) retained |

Controls exercise real filesystem writes at an exact UTF-8 limit, a one-byte excess before file creation, latched refusal, aggregate/emergency reservation, path rejection, existing-file hash preservation, concurrent writers, modeled external-accounting growth, I/O failure and a real test-owned process stopped by overflow. These are implemented writer tests, not the previous in-memory arithmetic alone. The v2 suite's inherited uppercase legacy reserved-name control checks an unlisted v1 name; the separate focused test checks the **exact v2 cleanup slot**, avoiding crediting that inherited test as exact-v2 coverage.

Only two bounded non-browser Node jobs were started, one per suite, with the hash-pinned existing native helper and Node. No administrator access. The first is **23348:134412272631141308**, the final is **1712:134412277544770965**. Both actual 262,145-byte result attempts exceeded a 262,144-byte per-file ceiling; no oversized normal result was created. Their callback forced only its retained owned job, performed bounded native empty-job/creation-aware verification and closed handles/pipes. Both saved cleanup results are VERIFIED; each suite's two pipes have zero bytes, EOF/completed/closed with no reader error. Fresh read-only checks find **both exact identities absent**, with inspection handles closed. No unrelated process was inspected or signaled. Process/memory/deadline limits were unchanged.

The final candidate preflight measured raw **93,711,905 bytes** and calculated a declared-envelope funding requirement of **102,009,381**, above the unchanged cap by **1,346,085**. It saved the small refusal record and did not start runtime. Later report/receipt additions increase that funding amount; the final closeout receipt measures them.

Initial closeout attestation validation rejected a 65-character copied Browser hash in the new draft attestation. The actual 64-character hash matches the earlier execution measurement; source bytes did not drift. Corrected that draft typo and revalidated every attested hash. No original source, historical result or baseline was regenerated.

## Maximum, remaining gap and cap arithmetic

**Actually enforced through the new broker:** per-file manifest maxima and a **3,054,596-byte total**, including emergency and future receipt allowances. That bound applies only to its declared output namespace and mediated writes. It does not retroactively cap legacy Browser.ps1, Node direct writes, browser File System Access replacements or an independently saved manual/tool capture.

**Full-browser global maximum: NOT YET PROVEN.** Routing those existing producers through the shared authority, binding transient/replacement and external capture accounting, and proving required evidence retention are still incomplete. The retained legacy runner must not be used as if this library automatically protects it. There is no finite exact cap certified for that unchanged full runtime.

For the declared finite candidate envelope, the exact accounting formula is:

`current retained raw bytes + 5,242,880 reserve + 3,054,596 remaining-envelope allowance`.

The future 4,096-byte receipt is **already inside** 3,054,596. The implementation and all historical copies remain counted in current raw bytes; no deduplicated/source-reuse credit is subtracted. This is a conservative allocation for the full declared envelope, not proof the browser integration is finished or that every required observation will fit its individual slot. The [closeout receipt](evidence/2026-12-08-m2-1b-next-attempt/output-limits-budget-closeout-v1.json) records the current baseline and its own size bound; final read-only verification adds the receipt's actual bytes and reports the exact funded-envelope cap needed. The current cap is not changed.

## Accounting, changed files and status

At task start, raw **93,640,369** plus 5 MiB and a 262,144-byte implementation/report allowance projected **99,145,393**, below cap. V2 generation was separately gated with 131,072 bytes remaining-work allowance. Before documentation/attestation, current raw was **93,712,215**; 5 MiB plus 32,768 for this batch and receipt projected **98,987,863**, below cap. No deletion, movement, reclassification or extra large saved tool output.

Created seven versioned sources: writer/preflight/tests v1 and v2 plus the v2 generator. Created two suite JSON results, 28 small retained test data/reservation/stop files and two production funding-refusal receipts (39 files / 71,846 bytes before documentation). Added final source attestation, this dated report and closeout receipt. Updated CURRENT_STATUS, latest-session and M2 plan. No original helper, fixture, manifest, historical report or Git index changed. Index SHA-256 remains `788a22da26aa32428700868be92cf8a8acf167a00cfc18c400fb107dab7acbdf`.

Main-workspace tests **NOT RUN**; lint **NOT RUN**; typecheck **NOT RUN**; product build **NOT RUN**; database **NOT RUN**. Browser/permission/handshake/lifecycle **NOT RUN**, 0/84 normal and 0/9 failure. No M2.2.

The broker implementation/control stage is complete; the user's broader full-producer enforcement goal is **PARTIAL**, with missing producer routing explicitly retained as a blocker. Next task would bind and test those producers without Chrome before treating any funded envelope as globally enforced. Stop here before any cap change or browser access. PID 15348's cause remains unresolved.
