$ErrorActionPreference='Stop';Set-StrictMode -Version 2.0
$here=Split-Path -Parent $MyInvocation.MyCommand.Path
. (Join-Path $here 'WriterRuntime-v6.ps1')
$runner=Join-Path $here 'runner-0af24d4f-aa30-4657-bfc1-134a9784efbf'
$native=Join-Path $runner 'Job.error5-diagnostic-v1.cs'
if((Get-FileHash $native).Hash.ToLowerInvariant() -cne 'dbedb160f90df9044734c7d4ac6e1ae4cca3b9602a21b69c45f6a2e930f5c559'){throw 'Native identity changed'}
Add-Type -Path $native
Add-Type -TypeDefinition @'
using System;
public static class SealedCleanupV6 {
    public static Func<string> Owned(object job) {
        return delegate {
            Type type=job.GetType();type.GetMethod("Force").Invoke(job,null);
            if(!(bool)type.GetMethod("AwaitEmpty").Invoke(job,new object[]{5000,"sealed-writer-overflow"})) throw new TimeoutException();
            type.GetMethod("VerifyCleanup",Type.EmptyTypes).Invoke(job,null);
            type.GetMethod("Dispose").Invoke(job,null);
            return (bool)type.GetProperty("Closed").GetValue(job,null)?"VERIFIED":"FAILED";
        };
    }
}
'@
function Policy([hashtable]$Values){$p=New-Object 'Collections.Generic.Dictionary[string,long]';foreach($n in $Values.Keys){$p.Add($n,[long]$Values[$n])};return ,$p}
$checks=New-Object 'Collections.Generic.List[string]'
function Check([bool]$Condition,[string]$Name){if(-not $Condition){throw $Name};$checks.Add($Name)}
function Reject([scriptblock]$Action){try{&$Action;return $false}catch{return $true}}
$audit=[WorkDeskBrokerV5]::new($here,(Policy @{'sealed-writer-checks-v6.json'=16384;'sealed-writer-checks-stop-v6.json'=1024}),17408L,'sealed-writer-checks-stop-v6.json',[string[]]@(),[WorkDeskRawV5]::Reader(),[Func[string]]{return 'NO RUNTIME STARTED'})
$job=$null;$store=$null;$pipe=$null;$funding=$null
$result=[ordered]@{runId='0af24d4f-aa30-4657-bfc1-134a9784efbf';outcome='BLOCKED';failure=$null;checks=@();fullIntegration='NOT PROVEN';pid15348Cause='UNRESOLVED';browserStarted=$false}
try {
    $audit.RequireFullReservation()
    $old=& (Join-Path $here 'Measure-Budget96-v3.ps1') -ReserveBytes (5242880+29582+29325+65536)
    Check ([WorkDeskRawV5]::Measure() -eq ([long]$old.currentBytes+29582+29325)) 'actual-accounting-matches-original-scope'
    $node='C:\nvm4w\nodejs\node.exe'
    if((Get-FileHash $node).Hash.ToLowerInvariant() -cne 'b3094d0b49f9ad602262a9921551737bb97637c05dd357a06ae98188d7290aa3'){throw 'Node identity changed'}
    $job=New-Object WorkDeskRepairJob
    $p=Policy @{'observer-lifecycle-v5.json'=65536;'bad'=8;'control'=2048;'closure'=1024;'stop'=1024}
    $store=[WorkDeskBrokerV5]::new($here,$p,69632L,'stop',[string[]]@('closure'),[WorkDeskRawV5]::Reader(),[SealedCleanupV6]::Owned($job),'sealed-test-v6-')
    $store.RequireFullReservation()
    $store.ReserveControls([string[]]@('control'))
    $store.WriteControl('control',[Text.Encoding]::UTF8.GetBytes('first'))
    $pipe=[WorkDeskCapturePipeV5]::new($store,'workdesk-capture-control-0af24d4f-v6',[string[]]@('observer-lifecycle-v5.json'))
    [WorkDeskCapturePipeV5]::Submit('workdesk-capture-control-0af24d4f-v6','observer-lifecycle-v5.json',[Text.Encoding]::UTF8.GetBytes('{"synthetic":true}'))
    Check ([IO.File]::ReadAllText((Join-Path $here 'sealed-test-v6-observer-lifecycle-v5.json')) -ceq '{"synthetic":true}') 'actual-pipe-capture-committed-by-single-broker'
    $pipe.Dispose();Check (-not $pipe.Failure) 'capture-pipe-shuts-down-without-reader-failure';$pipe=$null
    $null=$job.Start($node,'-e "setTimeout(()=>{},15000)"',$here,[string[]]@('SystemRoot=C:\Windows','WINDIR=C:\Windows','PATH=C:\Windows\System32','NO_COLOR=1'))
    $result.ownedIdentities=@($job.Members|Select-Object Pid,Creation,Image)
    Check (Reject {$store.Write('bad',(New-Object byte[] 9))}) 'actual-overflow-refused'
    Check ($store.Stopped -and $store.EmergencySaved -and $store.CleanupStatus -ceq 'VERIFIED' -and $job.Closed) 'overflow-stops-owned-job-and-retains-cleanup'
    Check (Reject {$store.Write('bad',[byte[]](1))}) 'later-normal-write-refused'
    Check (Reject {$store.WriteControl('control',[byte[]](1))}) 'later-control-write-refused'
    Check ([IO.File]::ReadAllText((Join-Path $here 'sealed-test-v6-control')) -ceq 'first') 'latched-control-content-preserved'
    $store.WriteClosure('closure',[Text.Encoding]::UTF8.GetBytes('{"cleanup":"VERIFIED"}'))
    Check ((Get-Item (Join-Path $here 'sealed-test-v6-closure')).Length -gt 0) 'reserved-closeout-saved-after-overflow'
    $result.pipes=@($job.Output()|Select-Object Name,Bytes,Eof,Completed,Closed,ReaderError)
    Check (@($result.pipes|Where-Object {-not $_.Eof -or -not $_.Completed -or -not $_.Closed -or $_.ReaderError}).Count -eq 0) 'owned-output-pipes-closed'
    $funding=[WorkDeskBrokerV5]::new($here,(Get-IntegratedPolicyV5),2857988L,'emergency-stop-v5.json',[string[]]@('browser-budget-v5-result.json'),[WorkDeskRawV5]::Reader(),[Func[string]]{return 'NO RUNTIME STARTED'},'sealed-funding-v6-')
    Check (Reject {$funding.RequireFullReservation()}) 'full-runtime-reservation-refused-under-unchanged-cap'
    Check ($funding.EmergencySaved) 'funding-refusal-receipt-retained'
    $result.outcome='PASS'
} catch {$result.failure=$_.Exception.ToString()}
finally {
    if($pipe){$pipe.Dispose()}
    if($job -and -not $job.Closed){$job.Force();if(-not $job.AwaitEmpty(5000,'sealed-finally')){throw 'Owned cleanup failed'};$job.VerifyCleanup();$job.Dispose()}
    if($store){$store.Dispose()};if($funding){$funding.Dispose()}
    $result.checks=$checks.ToArray()
    $audit.WriteUtf8('sealed-writer-checks-v6.json',(($result|ConvertTo-Json -Depth 8 -Compress)+"`n"));$audit.Dispose()
}
[pscustomobject]@{outcome=$result.outcome;checks=$checks.Count;failure=$result.failure}|ConvertTo-Json -Compress
if($result.outcome -cne 'PASS'){exit 1}
