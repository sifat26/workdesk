# M2.1b full-output dry run: does not fit

Date: 2026-12-08 (Asia/Dhaka). Outcome: **BLOCKED before any browser work**. Same existing run `0af24d4f-aa30-4657-bfc1-134a9784efbf`. No Chrome, new run/root, fixture copy, cap change, browser retry or production write. Historical PID **15348's denial remains UNRESOLVED**.

## Verified budget and scope

Starting aggregate raw evidence was verified as **93,587,884 bytes**: v3 accounting 93,558,302 plus the existing separately recorded 29,582-byte output charge. Cap **100,663,296**, protected reserve **5,242,880**. Therefore usable additional space was **1,832,532**, or **1,828,436 after reserving a 4,096-byte closeout receipt**. The previously missing 373,128 bytes remain charged; contents were not recovered. No deduplication, deletion, movement or reclassification.

Read actual current Browser/host/native job/deadline/operator/cleanup/verifier sources and controller code, the execution/lifecycle requirements, saved results/receipts, project instructions/docs and Git. All fourteen candidate attestation source hashes still match. The four installed controller scripts are each **19,363 bytes**, SHA-256 `6459d547109f0fb04355605fb219e6d8449b2ac5f51a32d2d11e0c19cb6c6411`.

The audit includes preparation of any versioned integration, readiness and real handshake, 84 normal and nine genuine failure checks, dedicated reset, three MV3 lifecycle modes, manual registration/permission/Network/CSP corroboration, process/listener/handle/pipe cleanup, error closeout, tool captures and report/receipt growth. Existing immutable builds/static assets are reused, not copied or rebuilt. Profile/cache exclusions remain the previously approved scope, not a new exclusion.

## What the actual formats establish

- `Browser.candidate-v3.ps1` has three `Save` outputs: Verify, ready and final result, each **262,144 encoded bytes maximum**. Cleanup, native events/members, all bridge snapshots, stream byte/closure metrics, readiness and errors are inside the final result; they are not extra complete duplicated files.
- There are **four controller instances** to retain: ordinary page, normal MV3, no-RNG MV3 and no-WASM MV3. Ordinary page owns its iframe/dedicated normal and fault groups. The no-RNG/no-WASM HTML pages in site are targets, not two additional controllers. Dedicated reset and lifecycle records stay in their controller's `results` array. Each controller checks a **262,144-byte compact export**.
- Seven file ceilings alone total **1,835,008**, exceeding the supplied after-receipt space by **6,572**, before control, host, observers, new sources or closeout report growth. These are allowed byte ceilings, not measured output sizes or proof every valid run will reach them.
- The control protocol has four retained files (`ownership`, `request`, `armed`, `completed`), reader/browser record guards at **2,048 bytes**, serial operations and repeated replacements. The proposed envelope additionally charges one transient replacement slot rather than ignoring possible File System Access temporary output. There is no unlimited archive of every replacement; the native bridge event history is already retained in the final result.
- Host listener/stop/closed records are direct writes outside Browser.Save. The stop literal is four bytes. Host requests have a 512-entry count bound, but rejected HTTP method strings have no explicit producer length cap. The closed record lacks a prewrite encoded-size guard.
- Four pipe captures are limited to **1 MiB each in memory**. Current cleanup intentionally retains byte counts/EOF/reader error/closed state, not raw stream text (`textRetained=false`). This proposal preserves that existing contract; it does not silently drop newly required stream logs. A future requirement to archive stream text would need separate allowance: up to **4,194,304 additional raw bytes** before JSON escaping, and is not included here.

## Why the current complete maximum is not proven

1. Controller export checks compact JSON, then `display` uses indented JSON; actual manually saved bytes have no corresponding native length gate. Intermediate display and repeated operations can grow `results` without a finite accepted action schedule or aggregate export count.
2. Native and bridge arrays have count checks, not a shared encoded-byte reservation. Native exception text, command-line/argument duplication, event details, operator failure accumulation, variant switches and bridge snapshots can make final serialization exceed Save's limit. Refusing the final write after cleanup does not preserve a complete failure record.
3. Manual UI/Network/CSP captures and tool output have no end-to-end aggregate limit in the runner. Existing native 128-member/2,048-event checks do not bound every final encoded string or number of bridge objects.
4. Control/host/manual writes bypass the cumulative Save check. Save reserves one next 256 KiB output plus 64 KiB reporting, not the complete remaining output set, and does not add the separately charged **29,582 bytes**. Its final PowerShell object print can also cause an additional saved tool-output copy.

Consequently **there is no verified finite exact additional-space requirement for the unchanged runner**. A historical small startup record or an invented full-run estimate cannot establish one. The finite arithmetic below is an explicit proposed set of ceilings, not a measured runtime need or an implemented safety guarantee.

## Small versioned cap proposal, not installed

Preserve all original sources/results. Introduce a versioned encoded-byte writer/policy and narrowly updated external runner/host/native/bridge/controller sources. Exact proposed names and per-file allowances are in the [38-slot manifest](evidence/2026-12-08-m2-1b-next-attempt/full-output-envelope-v1.json); no such runtime files/directories were created. Slots include ordinary files, one transient replacement and a combined report/document-growth allowance.

| Complete proposed category | Slots | Maximum bytes |
| --- | ---: | ---: |
| Runner Verify / ready / final including handshake, bridge, native diagnostics and cleanup | 3 | 786,432 |
| Four public controller exports, including case/fault/reset/lifecycle results | 4 | 1,048,576 |
| Four control files plus one transient replacement slot | 5 | 10,240 |
| Host listener / stop / complete closed-request log | 3 | 66,564 |
| Browser/extension observer, lifecycle observer, Network/CSP observer, UI capture bundle | 4 | 458,752 |
| Independent ownership closeout and report/status growth | 2 | 98,304 |
| Path/hash/byte/reservation ledger | 1 | 32,768 |
| Reserved emergency-stop record | 1 | 16,384 |
| Total saved tool/audit transcript allowance | 1 | 262,144 |
| Final receipt, counted exactly once | 1 | 4,096 |
| Versioned integration sources, controller copies, policy/attestation and cap tests | 13 | 270,336 |
| **Total** | **38** | **3,054,596** |

The integration allowances are explicit proposed hard ceilings, **not estimates derived from a completed implementation**. UI bundle/observer caps similarly prescribe limits; they do not prove required captures can be completed in that size. All UI/registration/error/network evidence remains mandatory. If required observations exceed a slot, acceptance must stop as BLOCKED, retaining previous records and a separate emergency receipt; never truncate, downsample or omit required evidence to call it passed. No tool output, manifest, second copy, unexpected log or new source file is free: it must have a charged slot or stop before creation. Any new category invalidates this envelope until recounted.

Required enforcement before this can be used:

- A finite allowlisted action/variant/export schedule covering all acceptance gates; unique new output identities and separate control state. Existing one-shot files remain consumed.
- Encode once to exact UTF-8 bytes and persist those exact bytes. Preserve the existing 256 KiB result ceilings; do not rely on compact-size checks for a pretty printed copy. Validate full public result shape/counts and keep actual fields, including faults and lifecycle witnesses.
- Pre-reserve the **entire** remaining output set before any launch, including 5 MiB untouchable reserve, receipt, emergency and closure records. Use a single shared atomic byte ledger for all producers, accounting retained copies and control transients. The 2 KiB control limit must be enforced before producer writes, not just on subsequent reads. Independent watchdog/limits remain active.
- Check exact encoded event/member/exception growth before adding it. If complete required diagnostics no longer fit, terminate only the owned job through its bounded protocol and explicitly record quota failure using the reserved closure/emergency slots. A partial record is never acceptance. Do not silently drop evidence or reset a baseline to regain space.
- Bound host serialized output, including rejected request method text, with a producer check. Retain the complete allowed request log; reject out-of-policy input visibly. Preserve errors in their allocated category instead of accumulating unbounded strings.
- Persist external sanitized UI/network/tool captures only through the same gate; no automatic full-object tool print or uncharged alternate path. Reconcile all charged paths, hashes and current raw accounting after closeout.
- Implement and regression-test writer boundary, concurrent reservation, over-quota termination, cleanup-reserve preservation and all required field retention **without a browser first**. The audit below tests only the proposed arithmetic/serializer, not these absent guards.

The finite proposal exceeds the original **1,828,436 after-receipt space** by **1,222,064 bytes** (proposal excluding its already-reserved receipt: 3,050,500). The receipt is not subtracted twice. This is the exact shortfall **for this explicit proposed envelope**, not the minimum actual browser footprint, and does not authorize increasing the cap.

## Actual dry run and preservation

Created [Measure-FullOutputEnvelope-v1.ps1](evidence/2026-12-08-m2-1b-next-attempt/Measure-FullOutputEnvelope-v1.ps1), SHA-256 `e9793a00ba81f8520b85dd1e4db921bf566cebe9202770c4b8f3267310afeb65`. Parser PASS. Executed once with process-only approved PowerShell bypass: exit **0**, **12 in-memory sizing checks PASS**. Eleven distinct byte ceilings were exercised at the limit and one byte over. The twelfth uses the actual saved native result schema with a synthetic failure string: UTF-8 serialization is exactly **262,144**, and adding one ASCII byte yields **262,145**. Samples stay in memory; no browser, helper child, listener, crypto or fixture was executed. This is a dry-run model, not native watchdog or production writer testing. [Structured audit](evidence/2026-12-08-m2-1b-next-attempt/full-output-envelope-v1.json) retains all 38 slots, cap reasons and unresolved gaps.

The script/result themselves added **34,093 bytes** (9,403 + 24,690). Before this documentation batch, corrected raw total was **93,621,977**, leaving **1,798,439** including any future receipt; the proposed envelope shortfall had therefore grown to **1,256,157**. Documentation/receipt consumes further bytes; [audit closeout receipt](evidence/2026-12-08-m2-1b-next-attempt/full-output-budget-closeout-v1.json) records the later current total, bounds its own size and gives a conservative exact deficit with that size bound. The audit's prewrite 64 KiB allowance and fresh report-batch 32 KiB gate both passed, preserving the 5 MiB reserve. No new oversized tool-output file was produced. Future accounting remains v3 **plus 29,582 bytes exactly once**, including prior missing-byte charges.

Created this audit script/result, report and receipt; updated current status, latest-session and M2 plan. No original runtime/helper/control or historical report changed. Index SHA-256 remains `788a22da26aa32428700868be92cf8a8acf167a00cfc18c400fb107dab7acbdf`; no staging/commit/push. Two read-only PowerShell metadata probes had pipeline syntax errors; they wrote nothing and their corrected reads succeeded. Main tests/lint/typecheck/product build/database each **NOT RUN**; browser/handshake/lifecycle **NOT RUN**, acceptance **0/84 normal / 0/9 failure**. No M2.2.

Stop here. The unchanged runner has no proven complete byte bound; the finite proposed envelope does not fit. PID 15348's cause is unresolved. The next possible task is review of the proposed caps and evidence scope; no launch, implementation of this proposal or cap increase is implied.
