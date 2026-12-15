$ErrorActionPreference='Stop';Set-StrictMode -Version 2.0
$here=Split-Path -Parent $MyInvocation.MyCommand.Path
. (Join-Path $here 'WriterRuntime-v6.ps1')
$workspace='G:\WorkDesk_Project'
$prefix='reports\milestones\evidence\2026-12-08-m2-1b-next-attempt\'
$report='reports\milestones\2026-12-09-m2-1b-writer-integration-v6.md'
$receipt=$prefix+'writer-integration-closeout-v6.json'
$stop=$prefix+'writer-integration-handoff-stop-v6.json'
$policy=New-Object 'Collections.Generic.Dictionary[string,long]'
$policy.Add($report,16384);$policy.Add($receipt,4096);$policy.Add($stop,1024)
$broker=[WorkDeskBrokerV5]::new($workspace,$policy,21504L,$stop,[string[]]@($receipt),[WorkDeskRawV5]::Reader(),[Func[string]]{return 'NO RUNTIME STARTED'})
try {
    $broker.RequireFullReservation()
    $text=@'
# M2.1b writer integration v6: implementation advanced, full routing not proven

Date: 2026-12-09. Same run `0af24d4f-aa30-4657-bfc1-134a9784efbf`. **PARTIAL**, not complete. No Chrome, new root/run, cap increase, evidence deletion, staging or commit. Historical PID **15348 remains UNRESOLVED**. Working Copilot used; port 1343 was not checked.

## Actual implementation

Versioned broker checks encoded byte limits, aggregate capacity, actual retained bytes and the 5 MiB reserve before native writes. It keeps cleanup capacity separate from normal output, allows reserved closure writes after normal output latches, refuses existing files, and releases its lock before invoking owned cleanup. A native accounting callback matches the original v3 scope plus the existing 29,582 and 29,325 tool-output charges. Missing historical outputs remain charged.

The latest candidate is `Browser.integrated-v6.ps1`, loading `WriterRuntime-v6.ps1`, `OutputBroker-integrated-v6.cs`, the existing native job helper, `Deadline.integrated-v5.cs`, `Host.budget-v6.mjs`, `SupervisorCleanup.budget-v5.ps1` and four `controller-*-budget-v6.js` sources. The original native job and policy are reused, not copied. Failed intermediate generated sources remain preserved and counted. The entry point permits Verify only; no Chrome Run mode is enabled.

| Writer | Implemented route | Remaining proof/gap |
| --- | --- | --- |
| Runner Verify, ready, final results | Shared JSON/byte writer; closure reservation for Verify/final | Full candidate no-browser execution blocked by funding |
| Control initialization/reset and native acknowledgment | Reserved native control writer and native callback | Actual bridge thread/controller exchange not exercised end-to-end |
| Four controllers: requests/completions | Bounded control lease with exclusive transient writer | **Direct File System Access commits remain; no fresh native accounting check before each commit** |
| Four test/fault/reset/lifecycle exports | Chunked requests, native assembled result, broker commit then acknowledgment | Transport implemented but full controller/bridge protocol not tested |
| Host listener/closed log | Bounded stdout frames, native receiver, normal/closure broker slots | Only synthetic frames tested; actual host with final runner not executed |
| Host/supervisor stop | Reserved broker closure slot | Real full supervisor composition not tested |
| External capture | Same-user-only named pipe, bounded frames, broker commit before response | Actual pipe persistence and closure tested |
| Test results | New suites use broker for retained results | Old suites remain historical and must not be used as broker-integrated runners |
| Ownership closeout, ledger, receipt | Reserved broker writers; ledger hashes actual committed paths | Runtime ownership record describes owned job only; independent root-wide proof still required |
| Reports | Immutable report bundle/handoff through broker | Mutable project-document publication adapter not implemented |
| Preparation | New generators write CreateNew through bounded construction broker | These are separate implementation allowances, not proof of one runtime authority |

The candidate preserves the original static asset checks and builds new extension controller sidecars only through allocated broker slots. No sidecars, control directory or browser profile were actually created. Generated sidecar code and manifest routing therefore remain unexecuted. Retained old writers are not retroactively protected by the new API.

## Validation

- `Test-WriterBindings-v5.ps1`: **33 controls PASS**, covering persisted runner slots, native control callbacks, capture slots, partial/complete host frames, per-file/aggregate overflow, latching and reserved closure after failure. These are adapter-level controls, not full runtime integration.
- Sealed broker/accounting/callback/capture pipe and actual job/deadline/operator/socket sources: **C# compilation PASS**. Latest runner/runtime/supervisor: **PowerShell parser PASS**. Latest host and all four controllers: **Node syntax PASS**.
- `Test-SealedWriters-v6.ps1`: **12 controls PASS**, saved in `sealed-writer-checks-v6.json`. Actual named-pipe submission persisted via the shared broker; pipe shutdown passed. A real owned Node process was stopped after a 9-byte write exceeded its 8-byte slot. Normal and control writes stayed refused, earlier control bytes stayed unchanged, reserved cleanup/closeout records survived, and native handles/two pipes closed. Full runtime reservation was refused and its cleanup receipt saved.
- Fresh process check: test identity **19384:134412695681413036 absent**. No historical PID was signaled.
- Full all-writers routing and all-writers live-accounting proof: **NOT PASSED**. Do not relabel adapter tests as this acceptance.
- Product tests, lint, typecheck, product build and database: **NOT RUN**. Browser/crypto/handshake/lifecycle acceptance: **NOT RUN**, 0/84 normal and 0/9 failure.

Initial generated integrated C# had a path-escape compile error. A new sealed version fixes it; the failed source remains untouched. The first validation command failed; only the subsequent successful native compile/parser command establishes the PASS above. Git index SHA-256 remains `788a22da26aa32428700868be92cf8a8acf167a00cfc18c400fb107dab7acbdf`.

## Verified budget method

Cap remains **100,663,296**; reserve remains **5,242,880**. Future runtime policy totals **2,857,988 bytes / 31 slots**, below the 3,054,596 ceiling. Existing integration sources and test results are already charged in retained raw bytes, so their unused future-copy allowances are no longer reserved again. This does not discount any existing file. Three 24,576-byte extension-controller allocations are split into 23,552-byte JS plus 1,024-byte HTML allocations without increasing their total. No native job/policy copies are created.

The adjacent closeout receipt measures all current files after this report and includes its own exact byte length. Required cap = post-receipt retained raw + 5,242,880 + 2,857,988. The future runtime 4,096-byte receipt stays included exactly once inside that remaining envelope. This is a reservation calculation, **not certification of a completed full-run maximum**, because the controller live-accounting gap remains.

## Persistent handoff and next work

Created versioned broker/accounting/adapters, controller transport, generators, runner/host/deadline/supervisor/controller candidates, capture-pipe/native callbacks, tests, source manifests and small retained test/cleanup records under the existing evidence directory. This report and its closeout receipt are new immutable files. No historical file was deleted or overwritten. CURRENT_STATUS/latest-session remain older snapshots; this report is the current handoff. Their publication through the runtime report slot is unfinished.

The requested task is **partial**, not finished. Next work must replace or formally complete the browser control transport so every physical commit obtains the shared broker check, and test the actual bridge/controller/supervisor composition. Required evidence cannot be silently reduced to hide a shortfall. Safe budget options are further proven avoidance of future copies or a separately approved larger cap; neither permits deleting history or launching Chrome now.
'@
    $broker.WriteUtf8($report,$text+"`n")
    $raw=[WorkDeskRawV5]::Measure();$size=0
    for($i=0;$i -lt 10;$i++) {
        $r=[ordered]@{runId='0af24d4f-aa30-4657-bfc1-134a9784efbf';integration='PARTIAL';rawAfterReceipt=($raw+$size);receiptBytes=$size;approvedCap=100663296;reserveBytes=5242880;remainingEnvelope=2857988;requiredCap=($raw+$size+5242880+2857988);shortfall=($raw+$size+5242880+2857988-100663296);runtimeReceiptIncludedOnce=$true;pid15348Cause='UNRESOLVED';browserStarted=$false}
        $json=($r|ConvertTo-Json -Compress)+"`n";$next=[Text.Encoding]::UTF8.GetByteCount($json)
        if($size -eq $next){break};$size=$next
    }
    if($r.receiptBytes -ne $next){throw 'Receipt length did not converge'}
    $broker.WriteClosure($receipt,[Text.Encoding]::UTF8.GetBytes($json))
    if([WorkDeskRawV5]::Measure() -ne $r.rawAfterReceipt){throw 'Concurrent accounting growth; retained receipt not overwritten'}
    $json
} finally {$broker.Dispose()}
