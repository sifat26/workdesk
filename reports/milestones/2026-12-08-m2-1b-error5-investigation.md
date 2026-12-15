# M2.1b Windows error 5: native query identified, cause unresolved

Date: 2026-12-08 (Asia/Dhaka). Same existing run `0af24d4f-aa30-4657-bfc1-134a9784efbf`. **PARTIAL / BLOCKED on the historical denial's cause.** No Chrome, browser retry, new run/root, elevation or product change.

## Verified historical failure

Read the [saved runtime result](evidence/2026-12-08-m2-1b-next-attempt/runner-0af24d4f-aa30-4657-bfc1-134a9784efbf/browser-candidate-v3-result.json), full scoped failure events and hash-matched [original native source](evidence/2026-12-08-m2-1b-next-attempt/runner-0af24d4f-aa30-4657-bfc1-134a9784efbf/Job.repaired.cs). The source SHA-256 remains `ca73f02b033066b05b4eeceded3d6acb51df84227a1b52e7281c310fd5dd8a04`.

| Item | Evidence |
| --- | --- |
| API that denied access | `QueryFullProcessImageNameW(process, 0, image, ref length)`, initial capacity 32,768 characters; error 5, `Query owned executable 15348`. It was not an OpenProcess failure. |
| Native call path | `Observe -> Track -> Identify -> QueryFullProcessImageNameW`; the imported C# name omits the W suffix but uses Unicode. |
| Requested process access | `OpenProcess(0x00101000, false, 15348)`: `PROCESS_QUERY_LIMITED_INFORMATION` (0x1000) plus `SYNCHRONIZE` (0x100000). This is the source request, not an independently queried granted-access mask. |
| Scoped target identity | PID **15348**, creation FILETIME **134412224796157522**. The handle had already passed native job membership and creation queries before the image query. |
| State at failure | Event `owned-metadata-query-failure` at 16,746 ms records the identity and error 5. The following native wait returns **258 / timeout**, so the signaled-exit exception was correctly refused. Access denied was not classified as absence. |
| Historical caller user/token | **NOT RECORDED** in the saved failure. The current shell user's identity does not prove that historical process's token or elevation. |
| Historical target image/user | **NOT RECORDED**; image inspection failed and no target token was retained. No claim that this was a particular Chrome subprocess, sandbox type, user, ACL or integrity level is supported. |

**Correction to the earlier closeout:** creation identity is absent from the successful members list but **is present in the events list**. The [previous report](2026-12-08-m2-1b-candidate-v3-runtime.md) and receipt are preserved as historical records. Fresh native inspection of the recovered PID/creation identity now reports PID absent, with its inspection handle closed. A scoped current CIM query also found no PID 15348. The old executable/token/security descriptor cannot be recovered by querying a possibly reused PID. There is no verified basis for changing access rights, elevating, assuming an exit race or bypassing ownership.

## Small versioned diagnostic change

Created [Test-OwnershipError5-v1.ps1](evidence/2026-12-08-m2-1b-next-attempt/Test-OwnershipError5-v1.ps1), SHA-256 `728e1b8b0234872613857b42f132cb41686c381f0fad0df45fd8ab2512a473de`. It pins and read-leases the original source, performs exact single-occurrence transformations and creates [Job.error5-diagnostic-v1.cs](evidence/2026-12-08-m2-1b-next-attempt/runner-0af24d4f-aa30-4657-bfc1-134a9784efbf/Job.error5-diagnostic-v1.cs), SHA-256 `dbedb160f90df9044734c7d4ac6e1ae4cca3b9602a21b69c45f6a2e930f5c559`. Original helpers, candidate Browser, fixture, manifest and all previous results/control files are unchanged.

The versioned native helper records the image API, flags, requested access, PID/creation, caller name/SID, target token SID (or explicit token-query error), and original numeric image-query error. It captures that error immediately before further native calls. It distinguishes a CreateProcess-returned handle, whose granted mask was not queried, from the explicit OpenProcess mask. Token inspection is query-only, scoped to the same owned handle; temporary token handles close.

`Start` now calls `AssertOwnershipKnown` before creating any child. An unknown-membership failure latches launch refusal; restoring a query handle does not erase the failed gate. A live Track metadata denial also latches refusal. Existing same-handle signaled-exit/creation proof remains intact. The original termination and cleanup methods still work after a launch refusal. There is no access-denied-as-absent fallback, rights expansion, automatic elevation or browser retry.

This fixes the confirmed diagnostic/prelaunch gap, **not the unproven cause of historical API denial**. The new helper is tested separately; it is not silently substituted into the consumed Browser candidate or its pinned attestation. That original one-shot runtime still refuses replay. Future integration requires review and does not inherit permission to run Chrome from this investigation.

## Actual no-browser tests and cleanup

Executed `powershell.exe -NoProfile -ExecutionPolicy Bypass -File Test-OwnershipError5-v1.ps1` once after PowerShell parser validation. Exit **0**, [saved controls](evidence/2026-12-08-m2-1b-next-attempt/ownership-error5-controls-v1.json) **5 PASS**, cleanup **VERIFIED**. Bypass was process-only; no saved policy or administrator elevation changed.

1. Real owned Node child image inspection succeeds. Its job-contained conhost descendant also succeeds with the same 0x00101000 request used historically.
2. A duplicate of the test-owned child handle with deliberately insufficient `SYNCHRONIZE`-only access (0x00100000) causes a real `QueryFullProcessImageNameW` error 5. This negative control is **not a reproduction of the historical cause**, since the historical request included query access.
3. That failure retains the exact API, creation identity and numeric error in structured diagnostics; target-token lookup explicitly reports its separate error 5.
4. A real owned-job query handle lacking query rights makes the prelaunch ownership gate refuse.
5. After the normal query handle is restored, the latched gate still refuses a new child before `CreateProcess`; the created-process event count does not increase.

The actual test token is **TANVIR_SIFAT\sifat**, SID `S-1-5-21-1283324047-918713686-2587759462-1001`, with administrator role **false**. Successful target token queries match that SID. These are fresh test facts only, not inferred historical token facts.

Only the test-owned job was forced closed. PID/creation pairs: Node **8788 / 134412233554917335**, conhost **28040 / 134412233555157798**. Native zero-member verification and handle disposal passed; both output pipes have zero bytes and are EOF/completed/closed. Fresh hash-checked read-only inspection finds both identities absent, plus the recovered historical 15348 identity absent. No unrelated process was inspected or signaled. Existing 32-process/1-GiB and finite cleanup limits remain unchanged.

Other commands: scoped saved JSON/source reads, source/index SHA-256 checks, current WindowsIdentity/CIM inspection, parser check, Add-Type native compilation, and v3 budget gates. Main-workspace tests **NOT RUN**; lint **NOT RUN**; typecheck **NOT RUN**; product build **NOT RUN**; database **NOT RUN**. Browser checks/handshake/lifecycle **NOT RUN**; acceptance remains **0/84 normal / 0/9 failure**. No M2.2, dependencies/schema/CI changes, staging, commit or push. Git index remains `788a22da26aa32428700868be92cf8a8acf167a00cfc18c400fb107dab7acbdf`.

## Budget and closeout

Before first helper write, v3 accounting was 93,472,849 bytes. Adding the existing separately charged 29,582-byte tool output yields **93,502,431**. A 262,144-byte implementation/report allowance plus the 5,242,880-byte reserve projected **99,007,455**, below the unchanged **100,663,296-byte** cap. The generator checks the budget again before each source/result write, reserving 64 KiB for the next artifact and 64 KiB for closeout. Before this report/status batch, v3 plus the separate charge was **93,552,583**; with the 5 MiB reserve and 64 KiB report/receipt allowance, projection was **98,860,999**. This batch fits that bound.

All 373,128 previously missing bytes remain charged; contents not recovered. Continue v3 accounting **plus 29,582 bytes exactly once**. No new oversized tool output was created in this investigation. [Closeout receipt](evidence/2026-12-08-m2-1b-next-attempt/error5-budget-closeout-v1.json) records the later measurement and bounds its own bytes.

Created the test/generator, versioned diagnostic native helper, controls JSON, this report and closeout receipt. Updated current status, latest-session and the M2 plan with the identity correction and current blocker; no historical report was rewritten.

**Next smallest action:** review the diagnostic helper for future explicitly authorized integration. Establish the actual denied target's live token/security context if the failure is ever encountered in an authorized run; a generic child success does not resolve the old denial. This task stops without another browser attempt or a speculative access-policy fix. M2.1b remains incomplete.
