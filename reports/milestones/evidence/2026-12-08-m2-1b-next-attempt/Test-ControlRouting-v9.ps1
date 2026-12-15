$ErrorActionPreference='Stop';Set-StrictMode -Version 2.0
$here=Split-Path -Parent $MyInvocation.MyCommand.Path
. (Join-Path $here 'ControlRouting-v8.ps1')
Initialize-ControlPipeV8
Add-Type -TypeDefinition @'
using System;
using System.Reflection;
using System.Threading;
public static class ControlTestV9 {
    public static long Raw;
    public static int CleanupCalls;
    public static Func<long> Reader() {return delegate {return Interlocked.Read(ref Raw);};}
    public static Func<string> Cleanup() {return delegate {Interlocked.Increment(ref CleanupCalls);return "NO RUNTIME STARTED";};}
    public static int Race(object broker) {
        int successes=0;
        ThreadStart action=delegate {
            try {broker.GetType().GetMethod("Write").Invoke(broker,new object[]{Thread.CurrentThread.Name,new byte[1024]});Interlocked.Increment(ref successes);}
            catch(TargetInvocationException) {}
        };
        Thread a=new Thread(action),b=new Thread(action);a.Name="a";b.Name="b";a.Start();b.Start();
        if(!a.Join(5000)||!b.Join(5000)) throw new TimeoutException();return successes;
    }
}
'@
function Policy([hashtable]$Values){$p=New-Object 'Collections.Generic.Dictionary[string,long]';foreach($n in $Values.Keys){$p.Add($n,[long]$Values[$n])};return ,$p}
function Reject([scriptblock]$Action){try{&$Action;return $false}catch{return $true}}
$checks=New-Object 'Collections.Generic.List[string]'
function Check([bool]$Value,[string]$Name){if(-not $Value){throw $Name};$checks.Add($Name)}
$audit=[WorkDeskBrokerV5]::new($here,(Policy @{'control-routing-checks-v9.json'=16384;'control-routing-checks-stop-v9.json'=1024}),17408L,'control-routing-checks-stop-v9.json',[string[]]@(),[WorkDeskRawV5]::Reader(),[ControlTestV9]::Cleanup())
$stores=New-Object 'Collections.Generic.List[IDisposable]'
$job=$null;$pipe=$null
$result=[ordered]@{runId='0af24d4f-aa30-4657-bfc1-134a9784efbf';outcome='BLOCKED';failure=$null;checks=@();browserStarted=$false;pid15348Cause='UNRESOLVED';fullRuntimeIntegration='NOT PROVEN'}
try {
    $audit.RequireFullReservation()
    $transport=[IO.File]::ReadAllText((Join-Path $here 'BrowserControl-v8.mjs'))
    foreach($variant in @('ordinary','mv3-normal','mv3-no-rng','mv3-no-wasm')) {
        $source=[IO.File]::ReadAllText((Join-Path $here ('controller-'+$variant+'-budget-v6.js')))
        $converted=Convert-ControllerV8 $source $transport
        Check ($converted -notmatch 'createWritable|createSyncAccessHandle|\.truncate\(') ($variant+'-all-file-writes-removed')
        Check ($converted.Contains('await evidenceLease.writeControl(name, value)') -and $converted.Contains('await this.commit(name, bytes)') -and $converted.Contains('await fetch(')) ($variant+'-requests-completions-failure-exports-route-to-native')
    }
    $p=Policy @{'control-budget-v5\request.json'=2048;'control-budget-v5\completed.json'=2048;'stop'=1024;'closure'=1024}
    $http=[WorkDeskBrokerV5]::new($here,$p,6144L,'stop',[string[]]@('closure'),[WorkDeskRawV5]::Reader(),[ControlTestV9]::Cleanup(),'control-http-v9-');$stores.Add($http)
    $http.ReserveControls([string[]]@('control-budget-v5\request.json','control-budget-v5\completed.json'))
    $pipe=New-ControlPipeV8 $http
    $native=Join-Path $here 'runner-0af24d4f-aa30-4657-bfc1-134a9784efbf\Job.error5-diagnostic-v1.cs'
    if((Get-FileHash $native).Hash.ToLowerInvariant() -cne 'dbedb160f90df9044734c7d4ac6e1ae4cca3b9602a21b69c45f6a2e930f5c559'){throw 'Native helper changed'}
    Add-Type -Path $native
    $node='C:\nvm4w\nodejs\node.exe'
    if((Get-FileHash $node).Hash.ToLowerInvariant() -cne 'b3094d0b49f9ad602262a9921551737bb97637c05dd357a06ae98188d7290aa3'){throw 'Node changed'}
    $job=New-Object WorkDeskRepairJob
    $pidOwned=$job.Start($node,('"'+(Join-Path $here 'Test-ControlHttp-v9.mjs')+'"'),$here,[string[]]@('SystemRoot=C:\Windows','WINDIR=C:\Windows','PATH=C:\Windows\System32','NO_COLOR=1'))
    $result.identities=@($job.Members|Select-Object Pid,Creation)
    $clock=[Diagnostics.Stopwatch]::StartNew()
    while(-not $job.RootExited($pidOwned)){if($clock.ElapsedMilliseconds -gt 15000){throw 'HTTP control test timed out'};Start-Sleep -Milliseconds 20}
    $job.Force();if(-not $job.AwaitEmpty(5000,'control-http-test-close')){throw 'Test job did not close'};$job.VerifyCleanup();$job.Dispose()
    $outputs=@($job.Output());$stdout=($outputs|Where-Object Name -like 'stdout-*').Text
    $result.childOutput=$outputs|Select-Object Name,Text,Bytes,Eof,Closed,ReaderError
    if(-not $stdout){throw ('HTTP child failed: '+(($outputs|Where-Object Name -like 'stderr-*').Text))}
    $result.http=$stdout|ConvertFrom-Json
    Check ($result.http.outcome -ceq 'PASS') 'actual-browser-fetch-http-pipe-broker-write-path'
    Check (@($outputs|Where-Object {-not $_.Closed -or -not $_.Eof -or -not $_.Completed -or $_.ReaderError}).Count -eq 0) 'owned-node-and-output-pipes-cleaned'
    $pipe.Dispose();Check (-not $pipe.Failure) 'native-control-pipe-cleaned';$pipe=$null
    Check ($http.Used -le 6144) 'concurrent-http-control-writes-remain-in-shared-total'

    $p=Policy @{'control'=2048;'stop'=1024;'closure'=1024}
    [ControlTestV9]::Raw=[WorkDeskRawV5]::Measure()
    $stale=[WorkDeskBrokerV5]::new($here,$p,4096L,'stop',[string[]]@('closure'),[ControlTestV9]::Reader(),[ControlTestV9]::Cleanup(),'control-stale-v9-');$stores.Add($stale)
    $stale.RequireFullReservation();$stale.ReserveControls([string[]]@('control'))
    $stale.WriteControl('control',[Text.Encoding]::UTF8.GetBytes('preserved'))
    $before=(Get-FileHash (Join-Path $here 'control-stale-v9-control')).Hash
    [ControlTestV9]::Raw=100663296L-5242880L-2048L
    Check (Reject {$stale.WriteControl('control',[Text.Encoding]::UTF8.GetBytes('replace'))}) 'stale-reservation-cannot-authorize-new-write'
    Check ((Get-FileHash (Join-Path $here 'control-stale-v9-control')).Hash -ceq $before) 'budget-rejection-preserves-existing-control'
    Check ($stale.Stopped -and $stale.EmergencySaved) 'stale-budget-latches-and-saves-cleanup'
    $stale.WriteClosure('closure',[Text.Encoding]::UTF8.GetBytes('cleanup'))
    Check ((Get-Item (Join-Path $here 'control-stale-v9-closure')).Length -eq 7) 'cleanup-reservation-usable-after-rejection'
    Check (Reject {$stale.WriteControl('control',[byte[]](1))}) 'later-control-write-remains-refused'

    $over=[WorkDeskBrokerV5]::new($here,$p,4096L,'stop',[string[]]@('closure'),[WorkDeskRawV5]::Reader(),[ControlTestV9]::Cleanup(),'control-over-v9-');$stores.Add($over)
    $over.ReserveControls([string[]]@('control'));$over.WriteControl('control',[Text.Encoding]::UTF8.GetBytes('original'))
    Check (Reject {$over.WriteControl('control',(New-Object byte[] 2049))}) 'control-per-file-limit-refuses-one-byte-over'
    Check ([IO.File]::ReadAllText((Join-Path $here 'control-over-v9-control')) -ceq 'original') 'oversize-rejection-preserves-existing-control'
    $race=[WorkDeskBrokerV5]::new($here,(Policy @{'a'=1024;'b'=1024;'stop'=1024}),2048L,'stop',[string[]]@(),[WorkDeskRawV5]::Reader(),[ControlTestV9]::Cleanup(),'control-race-v9-');$stores.Add($race)
    Check ([ControlTestV9]::Race($race) -eq 1) 'two-native-threads-cannot-spend-same-remaining-byte-budget'
    Check ($race.Used -le 2048 -and $race.EmergencySaved) 'concurrent-rejection-retains-cleanup-within-total'
    $result.outcome='PASS'
} catch {$result.failure=$_.Exception.ToString()}
finally {
    if($pipe){$pipe.Dispose()}
    if($job -and -not $job.Closed){$job.Force();if(-not $job.AwaitEmpty(5000,'control-test-finally')){throw 'Test cleanup failed'};$job.VerifyCleanup();$job.Dispose()}
    foreach($s in $stores){$s.Dispose()}
    $result.checks=$checks.ToArray()
    $audit.WriteUtf8('control-routing-checks-v9.json',(($result|ConvertTo-Json -Depth 8 -Compress)+"`n"));$audit.Dispose()
}
[pscustomobject]@{outcome=$result.outcome;checks=$checks.Count;failure=$result.failure}|ConvertTo-Json -Compress
if($result.outcome -cne 'PASS'){exit 1}
