$ErrorActionPreference='Stop';Set-StrictMode -Version 2.0
$here=Split-Path -Parent $MyInvocation.MyCommand.Path
. (Join-Path $here 'Runtime104-v10.ps1')
$workspace='G:\WorkDesk_Project';$prefix='reports\milestones\evidence\2026-12-08-m2-1b-next-attempt\'
$report='reports\milestones\2026-12-09-m2-1b-selected-runtime104.md';$receipt=$prefix+'selected-runtime104-closeout-v10.json';$stop=$prefix+'selected-runtime104-closeout-stop-v10.json'
$p=New-Object 'Collections.Generic.Dictionary[string,long]';$p.Add($report,16384);$p.Add($receipt,4096);$p.Add($stop,1024)
$broker=[WorkDeskBrokerV5]::new($workspace,$p,21504L,$stop,[string[]]@($receipt),[WorkDeskRawV5]::Reader(),[Func[string]]{return 'NO RUNTIME STARTED'})
try {
    $broker.RequireFullReservation()
    $text=@'
# M2.1b selected runtime under approved 104 MiB evidence cap

2026-12-09. Same run `0af24d4f-aa30-4657-bfc1-134a9784efbf`. **No-browser host/controller/broker composition PASS; browser-ready integration remains PARTIAL.** PID 15348's historical cause remains **UNRESOLVED**.

The user explicitly approved **109,051,904 retained bytes** for this existing run only. Reserve stays **5,242,880**, broker aggregate stays **3,054,596**, all other resource/deadline limits stay unchanged. Runtime104-v10 checks the original ownership-marker hash and changes the retained broker cap declaration in memory in a fresh process. Old cap/source/result files remain untouched. Raw accounting still includes all historical/missing-byte charges and both later tool-output charges exactly once.

## Implemented and measured

- Created exactly three approved versioned extension directories **inside the existing run**, named extension-broker104-normal, extension-broker104-no-rng and extension-broker104-no-wasm. Fifteen files total **1,826,398 bytes**, all broker-written with CreateNew and current budget checks. New fixture inventory/hashes are in the run's evidence/fixtures104-v10.json. Original hashes were checked before and after copying; original fixtures were not overwritten.
- Each new page.js is the transformed controller with no browser filesystem writer. Service-worker and stylesheet contents are unchanged. Only the versioned manifest's connect-src changes to **http://127.0.0.1:***. Script/worker/object policies remain unchanged, including no wasm-unsafe-eval in the no-WASM variant. The wildcard port is restricted to loopback; the host requires exact current Origin/Host, run ID and in-memory capability. CSP does not permit remote hosts.
- SelectedRuntime104-v10.ps1 is the new **Check-only** entry point. It selects Host.control-v9.mjs, the retained native job helper, New-ControlPipeV8 and the single shared broker under the new cap. It verifies all original/new fixture hashes and loads actual selected controller source. It has no Chrome launch path.
- Capability generated with platform RNG, passed only to owned process environments, not saved in output or command arguments. The loopback port is dynamic. The test uses an explicitly allowlisted synthetic extension origin to exercise HTTP/CORS transport; it does not claim Chrome assigned that origin.

## Checks actually executed

Prepare-Fixtures104-v10.ps1: exit 0; 15 files created, originals preserved. The interrupted response did not repeat fixture creation.

SelectedRuntime104-v10.ps1: exit 0, **PASS**, cleanup **VERIFIED**. Check-SelectedControllers104-v10.mjs performed **18 assertions** against the actual selected host and actual four controller source prefixes using Node VM, not a mock write function:

- ordinary page CSP permits self connection; genuine no-WASM target still forbids connection and unsafe WASM;
- all four transformed sources contain no createWritable, sync-access or truncate bypass;
- every versioned extension has the intended loopback CSP and retains its normal/no-WASM distinction;
- actual controller request/completion methods reach HTTP -> same-user native pipe -> shared broker -> retained control files;
- wrong capability receives 403;
- completion contents are independently checked from the broker's saved file.

Both owned Node roots and console child closed; two stdout/stderr pairs report EOF/completed/closed with no reader error. Fresh creation-aware checks find **15820:134412825949121550**, **2560:134412825949531982**, **15164:134412825963104368** absent. No historical PID signaled. Git index remains `788a22da26aa32428700868be92cf8a8acf167a00cfc18c400fb107dab7acbdf`.

Prior 21 routing/stale-budget/concurrency/rejection/cleanup checks were **not rerun**. Product tests, lint, typecheck, product build, database and browser acceptance: **NOT RUN**. Node VM checks are not Chrome CSP/extension loading proof. No browser retry, new top-level root/run, administrator access or evidence deletion.

## Remaining integration limits

The new Check-only runner selects the actual repaired components, so the previous no-browser selection gap is closed. However **Browser.integrated-v6 remains an older, Verify-only candidate** and has not become a usable browser launch workflow. Its manual operator URL/capability handoff, dynamically obtained real extension origins, and native deadline/handshake lifecycle are not exercised or connected by the new check. The extension worker/controller UI was not executed in Chrome. The full browser orchestration therefore remains **PARTIAL**, rather than claiming all integration complete from successful transport tests. Only the selected controller source prefix is evaluated in Node VM; the full DOM/worker lifecycle is outside that evidence.

## Budget, files and next step

All new copies now occur once in raw accounting. The prior 2,857,988 remaining envelope included three 24,576-byte JS/HTML sidecar reservations. Those are no longer needed because the complete selected versioned extension fixtures are already created and charged. Remaining declared future envelope is therefore **2,784,260 bytes** (2,857,988 minus 73,728), including one 4,096-byte future runtime receipt. No retained byte is deducted, and the old 1,813,649-byte copy estimate is not added a second time. This is a declared-envelope budget, not a guarantee that unfinished browser orchestration introduces no further artifacts.

Adjacent selected-runtime104-closeout-v10.json records exact post-report/post-receipt raw bytes, reserve, remaining envelope, required cap and headroom under 109,051,904. Its own exact size is included; future receipt appears once inside the future envelope. No unused duplicate report/source reservation is reintroduced.

Created Runtime104-v10.ps1, Prepare-Fixtures104-v10.ps1, the three fixture directories/15 files, fixture inventory/lease, SelectedRuntime104-v10.ps1, Check-SelectedControllers104-v10.mjs, small composition outputs/lease, this closeout script/report/receipt. Existing evidence was not modified. Earlier status/latest-session remain historical; this immutable report is the current handoff.

Next task: reconcile the browser orchestration with the now-tested selected components, including real extension identity and secure manual capability handoff, without launching Chrome. Do not call the entire browser integration complete until that connection and no-browser verification exist. Browser use still requires separate authorization.
'@
    $broker.WriteUtf8($report,$text+"`n")
    $raw=[WorkDeskRawV5]::Measure();$size=0
    for($i=0;$i -lt 10;$i++) {
        $r=[ordered]@{runId='0af24d4f-aa30-4657-bfc1-134a9784efbf';selectedComposition='PASS';browserOrchestration='PARTIAL';capBytes=109051904;rawAfterReceipt=($raw+$size);receiptBytes=$size;reserveBytes=5242880;remainingEnvelope=2784260;requiredCap=($raw+$size+5242880+2784260);headroom=109051904-($raw+$size+5242880+2784260);futureReceiptIncludedOnce=$true;pid15348Cause='UNRESOLVED';browserStarted=$false}
        $json=($r|ConvertTo-Json -Compress)+"`n";$next=[Text.Encoding]::UTF8.GetByteCount($json);if($next -eq $size){break};$size=$next
    }
    if($next -ne $r.receiptBytes){throw 'Receipt size did not converge'}
    $broker.WriteClosure($receipt,[Text.Encoding]::UTF8.GetBytes($json))
    if([WorkDeskRawV5]::Measure() -ne $r.rawAfterReceipt){throw 'Accounting changed during closeout'}
    $json
} finally {$broker.Dispose()}
