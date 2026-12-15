$ErrorActionPreference='Stop'
Set-StrictMode -Version 2.0
$here=Split-Path -Parent $MyInvocation.MyCommand.Path
$workspace='G:\WorkDesk_Project'
$runner=Join-Path $here 'runner-0af24d4f-aa30-4657-bfc1-134a9784efbf'
function Pinned([string]$Path,[string]$Hash) {
    if((Get-FileHash -LiteralPath $Path).Hash.ToLowerInvariant() -cne $Hash){throw ('Source identity changed: '+$Path)}
}
Pinned (Join-Path $here 'Write-BoundedEvidence-v2.ps1') 'f63747577f9544aed3c665cae8c16b333009958ae3e60b2942f3408285e8ba22'
Pinned (Join-Path $here 'Measure-Budget96-v3.ps1') '87159abc5f73e3f034dca5ef4f192559d8d166249d14f583e6476e2337388f37'
Pinned (Join-Path $here 'full-output-envelope-v1.json') '9e115867da4bbb864af36e2bef87c60f4baa4b0af4e1e540375584f45cf808a0'
. (Join-Path $here 'Write-BoundedEvidence-v2.ps1')
function Raw {
    $m=& (Join-Path $here 'Measure-Budget96-v3.ps1') -ReserveBytes (5242880+29582+29325+65536)
    [long]$m.currentBytes+29582+29325
}
function Policy([hashtable]$Values) {
    $p=New-Object 'Collections.Generic.Dictionary[string,long]' ([StringComparer]::OrdinalIgnoreCase)
    foreach($key in $Values.Keys){$p.Add($key,[long]$Values[$key])}
    return ,$p
}
function Save($Store,[string]$Name,[string]$Text) {
    $Store.ObserveExternalRaw((Raw))
    $Store.WriteUtf8($Name,$Text)
}
$prefix='reports\milestones\evidence\2026-12-08-m2-1b-next-attempt\'
$reportName='reports\milestones\2026-12-09-m2-1b-writer-budget-review.md'
$resultName=$prefix+'writer-budget-review-v4.json'
$receiptName=$prefix+'writer-budget-receipt-v4.json'
$stopName=$prefix+'writer-budget-review-stop-v4.json'
$auditPolicy=Policy @{$reportName=16384;$resultName=16384;$receiptName=4096;$stopName=16384}
$audit=[WorkDeskOutputBudgetV2]::new($workspace,$auditPolicy,53248L,(Raw),$stopName,[Func[string]]{return 'NO RUNTIME STARTED'})
$test=$null;$owned=$null
try {
    $audit.RequireFullReservation()
    $manifest=Get-Content (Join-Path $here 'full-output-envelope-v1.json') -Raw|ConvertFrom-Json
    $slots=@($manifest.proposedFiles)
    $sum=[long](($slots|Measure-Object maximumBytes -Sum).Sum)
    if($slots.Count -ne 38 -or $sum -ne 3054596){throw 'Declared envelope changed'}
    $seven=@($slots|Where-Object {$_.proposedRelativePath -match '^(browser-budget-v1-(verify|ready|result)|public-.+-budget-v1)\.json$'})
    $sevenBytes=[long](($seven|Measure-Object maximumBytes -Sum).Sum)
    if($seven.Count -ne 7 -or $sevenBytes -ne 1835008){throw 'Required result reservation changed'}

    $inventory=@(
        @{writer='runner';source='Browser.candidate-v3.ps1';outputs='Verify, ready, final result, control initialization/reset, host readiness completion, host stop';status='BYPASS';evidence='Save opens files directly; WriteAllText writes control and stop files'},
        @{writer='deadline';source='Deadline.cs / Deadline.budget-v3.cs';outputs='armed acknowledgment';status='PARTIAL';evidence='Versioned callback exists; active legacy runner still loads Deadline.cs'},
        @{writer='controllers';source='site/page.js and three extension page.js files; controller-*-budget-v3.js';outputs='request, completion, test/fault/reset/lifecycle exports';status='PARTIAL';evidence='Legacy controllers write directly; v3 lease still commits File System Access writes and is not installed'},
        @{writer='host';source='server.fixed-v1.mjs / Host.budget-v3.mjs';outputs='listener and closed request log';status='PARTIAL';evidence='Versioned stdout transport exists; no active native frame-to-broker consumer'},
        @{writer='supervisor';source='SupervisorCleanup.repair-v1.ps1';outputs='cleanup stop-server signal';status='BYPASS';evidence='WriteAllText remains'},
        @{writer='runner tests';source='Test-Runner.ps1 / Test-EvidenceCaps-v2.ps1';outputs='test results';status='BYPASS';evidence='Legacy test result serializers open their own output files'},
        @{writer='external and closeout';source='external capture/import and closeout callers';outputs='browser/extension, lifecycle, network/CSP and UI captures; tool capture; ownership closeout; ledger; report/status; receipt';status='UNBOUND';evidence='Slots are declared but the current browser candidate has no common broker-backed submission path'},
        @{writer='preparation';source='Prepare-WriterBindings-v3.ps1 / Continue-WriterBindings-v3.ps1';outputs='versioned sources and policy/attestation';status='BYPASS';evidence='Generator Save has a separate direct CreateNew writer'}
    )
    $browser=[IO.File]::ReadAllText((Join-Path $runner 'Browser.candidate-v3.ps1'))
    $supervisor=[IO.File]::ReadAllText((Join-Path $runner 'SupervisorCleanup.repair-v1.ps1'))
    $lease=[IO.File]::ReadAllText((Join-Path $here 'Evidence.browser-v3.mjs'))
    if(-not $browser.Contains('[IO.File]::WriteAllText') -or -not $supervisor.Contains('[IO.File]::WriteAllText') -or -not $lease.Contains('createWritable')){throw 'Writer inventory requires a fresh review'}
    $native=Join-Path $runner 'Job.error5-diagnostic-v1.cs'
    Pinned $native 'dbedb160f90df9044734c7d4ac6e1ae4cca3b9602a21b69c45f6a2e930f5c559'
    $nativeText=[IO.File]::ReadAllText($native)
    if($nativeText -match 'WriteAll(Text|Bytes)|FileMode\.(Create|Append)|FileAccess\.Write'){throw 'Native helper has an unexpected persisted writer'}
    # These are prospective copies only. Every retained original remains charged.
    $avoidedCopies=49152L+8192L
    $remainingEnvelope=$sum-$avoidedCopies
    $node='C:\nvm4w\nodejs\node.exe'
    Pinned $node 'b3094d0b49f9ad602262a9921551737bb97637c05dd357a06ae98188d7290aa3'
    Add-Type -Path $native
    Add-Type -TypeDefinition @'
using System;
public static class WorkDeskWriterReviewV4 {
    public static int Calls;
    public static Func<string> Cleanup(object job) {
        return delegate {
            Calls++;
            Type type=job.GetType();
            type.GetMethod("Force").Invoke(job,null);
            if(!(bool)type.GetMethod("AwaitEmpty").Invoke(job,new object[]{5000,"writer-review-overflow"}))
                throw new TimeoutException("Owned job did not empty");
            type.GetMethod("VerifyCleanup",Type.EmptyTypes).Invoke(job,null);
            type.GetMethod("Dispose").Invoke(job,null);
            return (bool)type.GetProperty("Closed").GetValue(job,null)?"VERIFIED":"FAILED";
        };
    }
}
'@
    $owned=New-Object WorkDeskRepairJob
    $testPolicy=Policy @{'writer-review-data-v4.json'=8;'writer-review-overflow-v4.json'=1024}
    $test=[WorkDeskOutputBudgetV2]::new($here,$testPolicy,1032L,(Raw),'writer-review-overflow-v4.json',[WorkDeskWriterReviewV4]::Cleanup($owned))
    $test.RequireFullReservation()
    $null=$owned.Start($node,'-e "setTimeout(()=>{},15000)"',$here,[string[]]@('SystemRoot=C:\Windows','WINDIR=C:\Windows','PATH=C:\Windows\System32','NO_COLOR=1'))
    $identities=@($owned.Members|Select-Object Pid,Creation,Image)
    $test.ObserveExternalRaw((Raw))
    $refused=$false
    try{$test.WriteUtf8('writer-review-data-v4.json','123456789')}catch{$refused=$true}
    if(-not $refused -or -not $test.Stopped -or -not $test.EmergencySaved -or $test.CleanupStatus -cne 'VERIFIED' -or -not $owned.Closed){throw 'Real overflow cleanup invariant failed'}
    $latched=$false
    try{$test.WriteUtf8('writer-review-data-v4.json','ok')}catch{$latched=$true}
    if(-not $latched -or [WorkDeskWriterReviewV4]::Calls -ne 1 -or (Test-Path (Join-Path $here 'writer-review-data-v4.json'))){throw 'Latched refusal invariant failed'}
    $pipes=@($owned.Output()|Select-Object Name,Bytes,Eof,Completed,Closed,ReaderError)
    if(@($pipes|Where-Object {-not $_.Eof -or -not $_.Completed -or -not $_.Closed -or $_.ReaderError}).Count){throw 'Owned pipes were not closed'}
    $test.Dispose()
    $result=[ordered]@{
        runId='0af24d4f-aa30-4657-bfc1-134a9784efbf';outcome='BLOCKED';writerInventory=$inventory
        checks=@{everyWriterUsesBroker='FAIL';everyWriterHasLimits='FAIL';overflowRefusesWrite='PASS';laterWritesLatched='PASS';reservedCleanupRetained='PASS';realOwnedCleanup='PASS'}
        scope='Overflow controls prove the existing broker, not complete producer integration'
        ownedIdentities=$identities;ownedPipes=$pipes;ownedCleanup='VERIFIED';browserStarted=$false
        totalMaximum=3054596;protectedReserve=5242880;approvedCap=100663296
        prospectiveCopiesAvoidable=$avoidedCopies;remainingEnvelope=$remainingEnvelope;sevenResultSlots=$sevenBytes
        pid15348Cause='UNRESOLVED';originalEvidenceDeleted=$false
    }
    Save $audit $resultName (($result|ConvertTo-Json -Depth 8 -Compress)+"`n")
    $report=@'
# M2.1b writer integration and safe-copy budget review

Date: 2026-12-09. Status: **BLOCKED / integration incomplete**. Same run `0af24d4f-aa30-4657-bfc1-134a9784efbf`. No Chrome, new run/root, cap change or deletion. The working Copilot connection was used; port 1343 was not checked. PID **15348 remains UNRESOLVED**.

## Verified writers

| Writer | Required outputs | Current binding |
| --- | --- | --- |
| Runner | Verify, ready, final results; control initialization/reset; host readiness completion and stop | Direct writes remain |
| Deadline bridge | Handshake/operation acknowledgment | v3 callback exists, but active runner still selects legacy bridge |
| Four controllers | Requests/completions, ordinary/MV3 test and fault results, dedicated reset and three lifecycle modes | Legacy direct writes; v3 lease is not installed |
| Host | Listener and complete closed-request log | v3 stdout transport has no active native broker consumer |
| Supervisor | Cleanup stop-server signal | Direct WriteAllText remains |
| Tests | Runner and cap-control result files | Legacy result writers bypass broker |
| External evidence | Browser/extension, lifecycle, network/CSP, UI and tool captures | Declared slots, no common submission path |
| Closeout | Ownership verification, ledger, report/status and receipt | Declared slots, no common submission path |
| Preparation | Versioned sources, policy and attestation | Generator has its own CreateNew writer |

This is not a completed integration. No legacy source was changed or silently credited as routed. Existing v3 mutable writes also lack the normal broker funding check. Completing producer bindings remains necessary even if funding is later available.

## Checks actually run

The fresh review script uses the existing hash-pinned broker for its result, report and receipt, with a separately bounded 53,248-byte review allowance. Its overflow control is bounded to 1,032 bytes. These are no-browser review/test allowances, not a reduced production cap or a new run. Each normal saved write refreshes raw accounting first. Test files use fresh one-shot names under the existing evidence directory.

- Every writer routed: **FAIL**; all-writer limit enforcement: **FAIL**.
- Actual 9-byte write against an 8-byte slot: **PASS**, refused before creating the data file.
- Later 2-byte write after the refusal: **PASS**, still refused.
- Reserved overflow/cleanup receipt: **PASS**, retained.
- Real owned Node cleanup: **PASS**. The broker invoked only its retained owned job authority, verified the empty job and closed its handles and both pipes. No saved historical PID was signaled.
- These controls prove broker failure behavior, not browser or complete writer integration.

## Safe output reduction

Two future source copies can be avoided: the existing hash-pinned native job helper (49,152-byte allowance) and the existing hash-pinned policy (8,192-byte allowance). The job helper has no persisted evidence writer; its data is returned to its caller. A future integration can load these originals directly. This saves **57,344 bytes of future reservation**, without removing or discounting any retained file, weakening required evidence or changing any runtime result limit.

The remaining declared reservation would therefore be **2,997,252 bytes**. This is a prospective reuse calculation, not a claim that an integrated candidate already implements it. No further reduction is certified: seven separate required result slots alone reserve **1,835,008 bytes**, before host/control/observer/cleanup evidence. Required captures and diagnostic content cannot safely be omitted or truncated to fit. Historical copies stay fully charged.

The adjacent receipt gives the exact post-report raw count and both cap requirements, including the receipt itself. The 4,096-byte future runtime receipt remains inside the runtime envelope exactly once. Accounting keeps v3 plus the existing 29,582-byte charge and the preceding 29,325-byte saved tool output; missing historical outputs stay charged.

## Files and validation boundary

Created the versioned review script, structured review, this report, review receipt, empty review lease and real-overflow cleanup record. No existing source, fixture, manifest, report, root or evidence was overwritten. Current-status/latest-session documents remain unchanged to avoid a separate unbrokered closeout write; this dated report is the new immutable handoff.

Commands: PowerShell parser for the review script; `Review-WriterBudget-v4.ps1`; pinned broker/native `Add-Type`; one owned `node -e` timeout control; read-only raw accounting. Product tests **NOT RUN**; lint **NOT RUN**; typecheck **NOT RUN**; product build **NOT RUN**; database **NOT RUN**. Browser/handshake/lifecycle acceptance remains **NOT RUN**, 0/84 normal and 0/9 failure.

The full task remains blocked. Next: review the remaining funding shortfall and unfinished bindings. Do not change the cap, launch Chrome, or treat the passing broker controls as full integration acceptance.
'@
    Save $audit $reportName ($report+"`n")
    $raw=Raw
    # Find the exact receipt size, including the digits in its own final budget.
    $size=0L
    for($i=0;$i -lt 8;$i++){
        $receipt=[ordered]@{runId=$result.runId;outcome='BLOCKED';rawAfterReceipt=($raw+$size);receiptBytes=$size;approvedCap=100663296;reserveBytes=5242880;originalEnvelope=3054596;originalRequiredCap=($raw+$size+5242880+3054596);avoidableFutureCopies=57344;remainingEnvelope=2997252;reducedRequiredCap=($raw+$size+5242880+2997252);remainingShortfall=($raw+$size+5242880+2997252-100663296);integration='INCOMPLETE';pid15348Cause='UNRESOLVED'}
        $text=($receipt|ConvertTo-Json -Compress)+"`n"
        $next=[Text.Encoding]::UTF8.GetByteCount($text)
        if($next -eq $size){break};$size=$next
    }
    if($next -ne $receipt.receiptBytes){throw 'Receipt size did not converge'}
    Save $audit $receiptName $text
    if((Raw) -ne $receipt.rawAfterReceipt){throw 'Accounting changed during closeout; saved receipt remains unchanged'}
    [pscustomobject]$receipt|ConvertTo-Json -Compress
} finally {
    if($owned -and -not $owned.Closed){
        $owned.Force()
        if(-not $owned.AwaitEmpty(5000,'writer-review-finally')){throw 'Owned cleanup did not finish'}
        $owned.VerifyCleanup();$owned.Dispose()
    }
    if($test){$test.Dispose()}
    $audit.Dispose()
}
