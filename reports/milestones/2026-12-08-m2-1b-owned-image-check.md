# M2.1b own-process image check

Date: 2026-12-08 (Asia/Dhaka). Outcome: **requested no-browser check PASS**, cleanup **VERIFIED**. This confirms only that the current helper can inspect its own test process. It does **not** explain historical PID 15348's access denial. M2.1b remains incomplete.

Used the same existing `Job.error5-diagnostic-v1.cs` helper under existing run `0af24d4f-aa30-4657-bfc1-134a9784efbf`. Its SHA-256 remained `dbedb160f90df9044734c7d4ac6e1ae4cca3b9602a21b69c45f6a2e930f5c559`; it was read-leased during the test. Pinned Node SHA-256 remained `b3094d0b49f9ad602262a9921551737bb97637c05dd357a06ae98188d7290aa3`. Original helper, browser candidate, fixture, control state and historical evidence are unchanged. No new run/root, browser, administrator access or retry.

## Saved observation

[Exact structured result](evidence/2026-12-08-m2-1b-next-attempt/owned-image-101000-v1.json):

| Field | Verified value |
| --- | --- |
| Caller | `TANVIR_SIFAT\sifat` |
| Caller SID | `S-1-5-21-1283324047-918713686-2587759462-1001` |
| Administrator role | `false`; elevated execution is refused by the test |
| Test process | Helper-started Node, PID **18768** |
| Process token user | `TANVIR_SIFAT\sifat`, same SID as caller; obtained from that process's token, not inferred from caller |
| Creation FILETIME | **134412248819943790** |
| Start time UTC | **2026-12-08T17:34:41.9943790Z** |
| Explicit open | `OpenProcess(0x00101000, false, 18768)`; success, error **0** |
| Requested rights | `PROCESS_QUERY_LIMITED_INFORMATION` plus `SYNCHRONIZE` |
| Image query | Existing helper's `QueryFullProcessImageNameW`, flags **0**; success, Windows error **0** |
| Returned image | `C:\Users\sifat\AppData\Local\nvm\v24.16.0\node.exe` |

The helper starts one Node root with a ten-second self-exit timer under the unchanged 32-process/1-GiB job limits. The test reopens only that known PID, verifies creation time on the same handle before and after the image query, and invokes the existing helper query method. It saves the helper's exact API/access/caller/target-SID event. Success has error 0; a native failure would retain its actual error and stop without retry. Root identification during `Start` uses its CreateProcess-returned handle; the recorded positive check above separately uses the explicit 0x00101000 open.

No unrelated or historical process was queried. The test does not call live descendant metadata observation. Cleanup enumerates only its owned job's membership until empty after forced shutdown; it does not inspect unrelated system processes or command lines. Existing native cleanup verifies the retained test root's creation identity and signaled handle. Query handle, owned job/process handles and both zero-byte pipes closed; both pipes are EOF/completed/closed with no reader error. Saved root-signaled and query-handle-closed fields are true. Cleanup **VERIFIED**; no evidence or scratch root was deleted.

## Commands, files and validation

Created [Test-OwnedImage101000-v1.ps1](evidence/2026-12-08-m2-1b-next-attempt/Test-OwnedImage101000-v1.ps1), SHA-256 `2fa496f586212af404f09f08268b33189c19048aa8c886c8accbb4b6d9404923`. It reuses the unchanged helper APIs through reflection; no new native implementation or product dependency. Parsed the script with the PowerShell parser: **PASS**. Executed once:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File Test-OwnedImage101000-v1.ps1
```

Exit **0**, actual explicit-mask process check **1 PASS**, cleanup **VERIFIED**. Native helper compilation via Add-Type passed. Process-only bypass was already authorized; no saved policy or elevation changed. Other commands were Git status/log/index hash, bounded document/source reads, SHA-256 checks, saved JSON validation and hash-verified v3 budget measurements. No package installation.

Created the test script, exact result JSON, this report and [closeout receipt](evidence/2026-12-08-m2-1b-next-attempt/owned-image-budget-closeout-v1.json). Updated current status, latest-session and M2 plan with the scoped result. No original source/helper or historical report changed. Index SHA-256 remains `788a22da26aa32428700868be92cf8a8acf167a00cfc18c400fb107dab7acbdf`; no staging, commit or push.

Main-workspace tests **NOT RUN**; lint **NOT RUN**; typecheck **NOT RUN**; product build **NOT RUN**; database **NOT RUN**. Chrome, browser checks, permission, handshake and lifecycle **NOT RUN**. Browser acceptance remains **0/84 normal / 0/9 failure**. No product source/dependency/schema/CI changes or M2.2.

## Budget and limits

Before preparation, corrected raw accounting was **93,567,594 bytes** (v3 93,538,012 plus the existing separate 29,582-byte output charge). With the 5,242,880-byte reserve and a 65,536-byte test/report/receipt allowance, projection was **98,876,010**, below the unchanged **100,663,296-byte** cap. Before saving the result the script rechecked budget, with 64 KiB reserved for closeout. Before this report/status batch, corrected raw total was **93,577,142**; reserve plus 32,768-byte report/receipt allowance projected **98,852,790**. This batch fits that bound; the receipt records the later measurement and bounds its own size.

Continue v3 accounting **plus 29,582 bytes exactly once**. The previously missing 373,128 bytes remain charged; their contents are unrecovered. No deletion, movement, deduplication, reclassification or extra large saved tool output.

This requested current-helper test is complete. The old PID's cause remains unknown because its historical token/image context was not captured. Next recommended task is review of the diagnostic helper for any separately authorized future integration; this positive control is not browser continuation authority or proof of historical cause. Do not retry Chrome automatically.
