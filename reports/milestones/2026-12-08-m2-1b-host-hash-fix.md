# M2.1b helper failure proved and fixed without Chrome

Date: 2026-12-08 (Asia/Dhaka). Outcome: **helper cause proved; versioned fix and helper-only readiness PASS**. M2.1b browser acceptance remains incomplete. No browser retry, new run or root.

## Proven cause

The prepared site files had their source run ID replaced with the current run ID, but Prepare-OneAttempt-v1.ps1 wrote the source hashes into asset-manifest.json. Five of twelve served files therefore failed the server's retained-static-hash gate. The first route checked is page.html. The server throws before server.listen, so this was not a port conflict or failed HTTP client.

The [original helper-only log](evidence/2026-12-08-m2-1b-next-attempt/host-only-original-v1.json) permanently saves the actual **exit code 1** and **761 bytes of stderr**, including `Error: retained-static-hash`, server.js line 19 and protocol.js line 3. Only public fixture paths/error text and synthetic process identities are recorded; no environment dump, keys or secrets. This reproduces the original attempt's failure with the same Node image, script, working directory and sanitized environment. It does not recover the discarded historical stderr; it supplies fresh reproducing evidence.

Verified prerequisites: pinned Node 24.16.0; existing probe working directory; original host path and shared protocol module present; twelve assets present. The server imports Node built-ins and the local protocol module only. Missing probe/package.json did not prevent Node's ESM execution and was not the cause. Port selection is ephemeral IPv4 loopback (`listen(0, '127.0.0.1')`). HTTP readiness was never reached by the broken helper.

Before launching the reproduction, the first diagnostic invocation stopped at the original inventory's empty armed.json expectation. No child started. The retained failed runtime had legitimately written the exact host-initial-ready sequence-1 acknowledgment, matching its saved bridge events. The diagnostic was narrowly updated to require those exact retained bytes; it did not reset the control directory or regenerate the manifest. The initial command failure is retained here, not called a passed test.

## Small permanent versioned fix

Original fixture files, asset list, host, WorkspaceManifest, Browser scripts and historical results remain unchanged. New helper files live beside the runner outside the inspected root. [Repair-Host-v1.ps1](evidence/2026-12-08-m2-1b-next-attempt/Repair-Host-v1.ps1) checks current assets against the unchanged inventory, reverses only the approved run-ID substitution in memory, and verifies every original hash. All twelve assets match this derivation; exactly five changed. This is an explained transformation, not a new baseline hiding changes.

The new [asset list](evidence/2026-12-08-m2-1b-next-attempt/runner-0af24d4f-aa30-4657-bfc1-134a9784efbf/asset-manifest.fixed-v1.json) has the proven current hashes. The [fixed server](evidence/2026-12-08-m2-1b-next-attempt/runner-0af24d4f-aa30-4657-bfc1-134a9784efbf/server.fixed-v1.mjs) uses the same existing site and original protocol module, validates the new asset list, and writes versioned listener/stop/closed records outside the inspected root. Diagnostic records are separate from future runtime records. This preserves the original stop-server and failed-run records. CSP, response limits, loopback binding and server behavior are unchanged.

[Assert-HostReady-v1.ps1](evidence/2026-12-08-m2-1b-next-attempt/runner-0af24d4f-aa30-4657-bfc1-134a9784efbf/Assert-HostReady-v1.ps1) checks actual HEAD /page.html within one second: status 200, exact HTML MIME, nosniff and unchanged CSP. It disposes the response and aborts the request. The [versioned Browser review candidate](evidence/2026-12-08-m2-1b-next-attempt/runner-0af24d4f-aa30-4657-bfc1-134a9784efbf/Browser.host-fixed-review-v2.ps1) uses the fixed host and calls this check before host readiness acknowledgment or Chrome start. Existing direct readiness checks also remain. It explicitly refuses the consumed attempt, so it cannot silently replay the original Browser command. It was syntax-checked, not executed. Future browser integration must separately attest/lease these new companions and reconcile the consumed one-shot/control state; this task does not authorize that work.

The [fix attestation](evidence/2026-12-08-m2-1b-next-attempt/runner-0af24d4f-aa30-4657-bfc1-134a9784efbf/host-fix-v1.json) records all original/current asset hashes and new source identities. The historical preparation generator was not rerun or overwritten.

## Actual checks and cleanup

All helper execution used inspected/hash-checked Windows PowerShell with process-only bypass. No saved policy changes. [Test-HostOnly-v1.ps1](evidence/2026-12-08-m2-1b-next-attempt/Test-HostOnly-v1.ps1) uses the accepted native supervisor with suspended assignment, 32-process/1-GiB limits and a ten-second diagnostic bound. Only owned jobs were cleaned up. No Browser command or Chrome process was started.

| Command/check | Result |
| --- | --- |
| v3 budget, with 5 MiB reserve and 128 KiB work allowance | PASS before writes/execution |
| Initial original diagnostic | BLOCKED before child start at retained armed.json; reconciled as described above |
| `Test-HostOnly-v1.ps1 -Mode original` | Expected reproduced exit 1 / retained-static-hash; 582 ms; cleanup VERIFIED |
| `Repair-Host-v1.ps1` | Exit 0 / PASS; twelve derived hashes, five explained changes |
| `Test-HostOnly-v1.ps1 -Mode fixed` | Exit 0, readiness true, stderr empty; 696 ms; cleanup VERIFIED |
| Actual fixed HTTP readiness | HEAD 200, exact MIME/nosniff/CSP; 118 ms; actual owned 127.0.0.1:5268 listener |
| Closed HTTP record | closed true, one HEAD /page.html request with status 200 |
| PowerShell parser | Diagnostic, generator and generated Browser candidate PASS |
| VS Code Problems | No errors for diagnostic/generator/fixed server/readiness helper |
| Fresh native identity/reference/port checks | PASS at 22:41:02 +06:00; three diagnostic identities absent, one PID reused by another identity; zero exact-root references and no test-owned listener |

[Fixed diagnostic log](evidence/2026-12-08-m2-1b-next-attempt/host-only-fixed-v1.json) records the readiness response, exit code, bounded stdout/stderr and owned PID/creation identities. Both tests have closed handles and EOF/completed/closed pipes. Peak job private commit: original 29,102,080 bytes; fixed 34,779,136 bytes. A reused PID was not signaled. The native helper's diagnostic records retain `unclassified` role labels; cleanup authority is retained native job membership plus creation identity, not a claim that Browser classification ran.

Original reproduction diagnostic hash was `887101bf6ffab75e41db330c48251e70c4585e0e2fbf58a2f3ae1cded922de4a`. It was then updated to pass `--diagnostic` only to the fixed host; final driver hash `df4062cb9b7c8be4e0f8947752a1496422fb6a607996c19eb517b1f9473b05dd`. Repair generator hash `25b9f9de2e41b5e473e3dae5169780d497602e8a130095ee4afcc610cdec5e6d`. Logs are create-new, bounded to 16 KiB with at most 4 KiB per output stream; they are repository files, not ephemeral tool outputs.

## Budget, files and remaining work

Before report writes, raw total was **93,349,448 bytes**, including **373,128 missing evidence bytes charged from verified recorded sizes; contents not recovered**. With 5 MiB reserve and 64 KiB closeout allowance, projected total was 98,657,864, below the 100,663,296 cap. [Closeout receipt](evidence/2026-12-08-m2-1b-next-attempt/host-fix-budget-closeout-v1.json) records the later bound including its own bytes. No deletion/deduplication/reclassification.

Created: two PowerShell drivers; original/fixed diagnostic JSON logs; fixed server, asset list, attestation, readiness helper and Browser review candidate; fixed listener/stop/closed diagnostic files; this report and closeout receipt. Updated: current status, latest-session and M2 plan. No existing fixture or historical report changed. Git index unchanged (`788a22da26aa32428700868be92cf8a8acf167a00cfc18c400fb107dab7acbdf`). No product source/dependencies/schema/CI changes, staging, commits, pushes or M2.2. No new architectural decision.

Main tests, lint, typecheck, build and database: **NOT RUN**. Browser checks **NOT RUN: 0/84 normal, 0/9 failure**; manual grant, native bridge handshake and lifecycle **NOT RUN**. The helper-only regression passes and the cause is fixed in persistent versioned files. Full browser integration/acceptance remains incomplete; do not run the consumed attempt again automatically.
