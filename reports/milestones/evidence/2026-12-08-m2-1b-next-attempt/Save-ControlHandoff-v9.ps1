$ErrorActionPreference='Stop';Set-StrictMode -Version 2.0
$here=Split-Path -Parent $MyInvocation.MyCommand.Path
. (Join-Path $here 'WriterRuntime-v6.ps1')
$root='G:\WorkDesk_Project';$prefix='reports\milestones\evidence\2026-12-08-m2-1b-next-attempt\'
$report='reports\milestones\2026-12-09-m2-1b-browser-control-routing.md';$receipt=$prefix+'control-routing-closeout-v9.json';$stop=$prefix+'control-handoff-stop-v9.json'
$p=New-Object 'Collections.Generic.Dictionary[string,long]';$p.Add($report,12288);$p.Add($receipt,4096);$p.Add($stop,1024)
$broker=[WorkDeskBrokerV5]::new($root,$p,17408L,$stop,[string[]]@($receipt),[WorkDeskRawV5]::Reader(),[Func[string]]{return 'NO RUNTIME STARTED'})
try {
    $broker.RequireFullReservation()
    $text=@'
# M2.1b browser-control transport repair

Date: 2026-12-09. **PARTIAL: repaired transport passes focused checks; final runtime deployment is not complete.** Same run `0af24d4f-aa30-4657-bfc1-134a9784efbf`. No browser attempt, Chrome, new root/run, cap increase or historical evidence deletion. PID **15348's historical cause remains UNRESOLVED**.

Read the prior implementation report, actual controller, host, native broker, capture pipe and runtime; inspected Git diff/status. No prior completed outputs were rerun or overwritten. The 131,072-byte repair allowance passed the existing scanner: current 94,301,423 plus existing 29,582 and 29,325 charges, the 5,242,880 reserve and repair allowance left **929,014 bytes**. This small repair was not blocked by the full-run shortfall.

The user explicitly approved a versioned loopback transport and corresponding narrowly scoped CSP change, with no browser execution. No persistent browser policy, original extension manifest, personal profile or existing fixture asset was changed.

## Browser writer inventory and implemented change

All four controllers shared the same physical writers: exclusive creation of the transient file writer; request/completed file replacement; completion on pass/failure; explicit failure signal; and chunked exports through request files. Native ownership/armed creation, acknowledgment and reset already use the broker's `ReserveControls`/`WriteControl`. No append/sync-access/truncate writer was found in the four controller sources. Old versions remain historical.

`Convert-ControllerV8` removes the entire browser commit/failure implementation in memory and installs `BrowserControl-v8.mjs`. The transformed controller has **no createWritable/createSyncAccessHandle/truncate path**. All requests, completions, failure records and export chunks call fetch; there is no filesystem fallback. Read-only control/acknowledgment access and manual directory selection stay unchanged.

`ControlTransport-v9.mjs` handles authenticated, bounded HTTP requests on the existing host. It accepts exact loopback Host/remote address, exact approved Origin, fixed run identity, a 32-byte random capability and only request/completed names. Four in-flight requests maximum, 2,048-byte payload limit and five-second I/O bounds apply. Token values are not logged or saved. The bridge serializes requests to its single native pipe; native receipt precedes HTTP success. The server has no filesystem write API.

`New-ControlPipeV8` adapts the already retained same-user-only named pipe implementation in memory, calling **the same broker object's WriteControl**, not a new counter. Its exact path is `control-budget-v5\` plus either allowlisted request or completion. The native broker holds its shared lock across current raw measurement, per-file/aggregate check and commit. Native acknowledgments/reset and ordinary output share that same lock. A prior successful reservation never authorizes a later write without this check. Cleanup slots remain separate and writable after the normal-output latch.

The first HTTP concurrency test failed: the single-instance native pipe could reject parallel clients. Its source/result/files remain retained. V9 serializes transport delivery while retaining the broker's independent native lock. Child stderr is retained in V9 test results on failure rather than discarded. V9 passed.

`Host.control-v9.mjs` is generated via the broker. It imports the repaired route, transforms the ordinary controller in memory, and changes **only the controller page** HTTP CSP to connect-src self. Target/fault-page CSP remains unchanged. It requires explicitly supplied approved extension origins and a capability, removes those environment variables after loading, and has no new listener separate from the existing host. All source bytes/hashes are recorded in `control-host-sources-v9.json`. No four controller copies, native-job copy or policy copy was created.

## Focused no-browser evidence

`Test-ControlRouting-v9.ps1`: **21 checks PASS**, saved in `control-routing-checks-v9.json`. Included:

1. All four transformed controller sources have zero filesystem writers and route requests/completions/failure/exports through the native transport. This proves the transform, not that the old installed fixtures were replaced.
2. Actual client fetch -> owned local HTTP server -> named pipe -> shared broker -> saved control bytes. Seven Node assertions include real concurrent requests, exact encoded sizes, oversized client rejection, latch behavior, wrong-capability rejection and hash/content preservation.
3. After a successful reservation and first write, a modeled increase in current raw evidence makes the next native control write fail. Its original bytes remain unchanged. This is an injected current-accounting callback, not a manipulation of real cap or evidence.
4. Two actual native threads contend for one remaining 1,024-byte allocation. Exactly one succeeds; the other is refused, shared used bytes remain within 2,048 including emergency evidence.
5. A 2,049-byte control replacement is refused against 2,048; existing bytes remain unchanged. Later writes remain refused.
6. Reserved emergency and closure records remain writable after rejection. The owned Node job, pipes and local HTTP server settle; no historical PID is signaled.

Commands: budget scanner; read-only Git diff/status; V8 test (failed, retained); `Prepare-ControlChecks-v9.ps1`; V9 test (exit 0); `Prepare-ControlHost-v9.ps1`; `node --check Host.control-v9.mjs` (PASS). Generated native pipe compiled during the actual test. Product tests/lint/typecheck/build/database **NOT RUN**. Browser tests **NOT RUN**. No new cryptographic acceptance.

## Remaining bypasses and integration blocker

**The old runner still selects Host.budget-v6 and old controller sidecars.** The repaired host/client are not selected by Browser.integrated-v6. The installed extension manifests still use `connect-src 'none'`, and existing manifest paths cannot be overwritten under this task. The runner must start/dispose the control pipe, supply one fresh capability and exact extension origins, distribute endpoint/capability without logging, bind source hashes, update the controller-page readiness expectation, and install/select a compatible versioned extension CSP before runtime use. Ordinary page connect-src self is implemented in the new host; extension CSP deployment is **not implemented**.

Consequently every-browser-writer routing is **PASS for the transformed/tested transport, NOT COMPLETE for the selected runtime**. Historical direct writers remain reachable through legacy candidates. Do not remove the Verify-only gate or credit full routing based on these checks. No claim that the unrelated-machine filesystem is atomically quota-controlled: the lock serializes participating broker writers, not unrelated processes.

## Budget and handoff

All new sources/results/report/receipt remain counted; failed V8 evidence is not removed. The adjacent receipt gives exact post-write raw accounting plus the unchanged 5,242,880 reserve and the previously declared 2,857,988 remaining envelope (which already includes one 4,096-byte future runtime receipt). This is a **baseline declared-envelope calculation**, not a certified final full-run requirement: compatible extension CSP/deployment artifacts are not yet sized. The prior 102,461,198 requirement is therefore historical.

Created control transport/client/transform, small Node/native tests, bounded generators, versioned host, source attestation, failure/success records and this immutable handoff. Original runtime/evidence/index are preserved. CURRENT_STATUS/latest-session remain earlier snapshots because mutable publication is outside this narrow routing repair; this report is the latest handoff.

Next required step: complete the existing runner selection and compatible versioned extension CSP deployment under the approved loopback policy, without overwriting historical fixtures, then repeat focused end-to-end checks and calculate the completed envelope. This task remains partial; no cap change or browser use is authorized by this report.
'@
    $broker.WriteUtf8($report,$text+"`n")
    $raw=[WorkDeskRawV5]::Measure();$size=0
    for($i=0;$i -lt 10;$i++) {
        $r=[ordered]@{runId='0af24d4f-aa30-4657-bfc1-134a9784efbf';routing='TRANSFORM TESTED; RUNTIME SELECTION INCOMPLETE';rawAfterReceipt=($raw+$size);receiptBytes=$size;cap=100663296;reserve=5242880;baselineRemainingEnvelope=2857988;baselineRequiredCap=($raw+$size+5242880+2857988);baselineShortfall=($raw+$size+5242880+2857988-100663296);fullRequirementCertified=$false;pid15348Cause='UNRESOLVED'}
        $json=($r|ConvertTo-Json -Compress)+"`n";$next=[Text.Encoding]::UTF8.GetByteCount($json);if($next -eq $size){break};$size=$next
    }
    if($next -ne $r.receiptBytes){throw 'Receipt size failed to converge'}
    $broker.WriteClosure($receipt,[Text.Encoding]::UTF8.GetBytes($json))
    if([WorkDeskRawV5]::Measure() -ne $r.rawAfterReceipt){throw 'Accounting changed during closeout'}
    $json
} finally {$broker.Dispose()}
