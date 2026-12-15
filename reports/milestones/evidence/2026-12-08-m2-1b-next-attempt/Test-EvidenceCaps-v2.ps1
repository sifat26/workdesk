$ErrorActionPreference='Stop'
Set-StrictMode -Version 2.0
$here=Split-Path -Parent $MyInvocation.MyCommand.Path
$output=Join-Path $here 'caps-controls-v2.json'
if(Test-Path $output){throw 'One-shot cap controls already exist'}
$writer=Join-Path $here 'Write-BoundedEvidence-v2.ps1'
if((Get-FileHash $writer).Hash.ToLowerInvariant() -cne 'f63747577f9544aed3c665cae8c16b333009958ae3e60b2942f3408285e8ba22'){throw 'Writer identity changed'}
. $writer
$null=Get-WorkDeskRawBytesV2
Add-Type -TypeDefinition @'
using System;
using System.Reflection;
using System.Threading;
public static class WorkDeskCapsControlsV2 {
    public static int Stops;
    public static Func<string> IdleCleanup() {
        return delegate() { Interlocked.Increment(ref Stops); return "NO RUNTIME STARTED"; };
    }
    public static Func<string> OwnedCleanup(object job) {
        return delegate() {
            Interlocked.Increment(ref Stops); var type=job.GetType();
            type.GetMethod("Force").Invoke(job,null);
            if(!(bool)type.GetMethod("AwaitEmpty").Invoke(job,new object[]{5000,"output-limit-control-stop"}))
                throw new TimeoutException("Owned job not empty");
            type.GetMethod("VerifyCleanup",Type.EmptyTypes).Invoke(job,null);
            type.GetMethod("Dispose").Invoke(job,null);
            return (bool)type.GetProperty("Closed").GetValue(job,null) ? "VERIFIED" : "FAILED";
        };
    }
    public static int Race(object writer,string a,string b,int bytes) {
        int successes=0; var method=writer.GetType().GetMethod("WriteBytes");
        ThreadStart left=delegate() { try {method.Invoke(writer,new object[]{a,new byte[bytes]});Interlocked.Increment(ref successes);}catch(TargetInvocationException){} };
        ThreadStart right=delegate() { try {method.Invoke(writer,new object[]{b,new byte[bytes]});Interlocked.Increment(ref successes);}catch(TargetInvocationException){} };
        var first=new Thread(left);var second=new Thread(right);
        first.Start();second.Start();
        if(!first.Join(5000) || !second.Join(5000)) throw new TimeoutException("Writer concurrency control timed out");
        return successes;
    }
}
'@
$result=[ordered]@{runId='0af24d4f-aa30-4657-bfc1-134a9784efbf';outcome='BLOCKED';failure=$null;controls=@();ownedProcess=$null;ownedCleanup='NOT RUN';ownedPipes=@();maximumBytes=3054596;legacyProducerIntegration='NOT COMPLETE';browserStarted=$false;pid15348Cause='UNRESOLVED'}
$stores=New-Object 'Collections.Generic.List[IDisposable]'
$owned=$null
function Assert([bool]$Condition,[string]$Name){if(-not $Condition){throw $Name};$result.controls+=,[pscustomobject]@{name=$Name;outcome='PASS'}}
function Reject([scriptblock]$Action){$refused=$false;try{& $Action}catch{$refused=$true};return $refused}
function Store([string]$Prefix,[hashtable]$Limits,[long]$Maximum,[Func[string]]$Cleanup){
    $policy=New-Object 'Collections.Generic.Dictionary[string,long]' ([StringComparer]::OrdinalIgnoreCase)
    foreach($key in $Limits.Keys){$policy.Add(('caps-v2-'+$Prefix+'-'+$key),[long]$Limits[$key])}
    $policy.Add(('caps-v2-'+$Prefix+'-stop.json'),1024L)
    $raw=Get-WorkDeskRawBytesV2
    $store=[WorkDeskOutputBudgetV2]::new($here,$policy,$Maximum,$raw,('caps-v2-'+$Prefix+'-stop.json'),$Cleanup)
    $stores.Add($store)
    return $store
}
try{
    $policy=Get-WorkDeskOutputPolicyV2
    Assert ($policy.Count -eq 38 -and [WorkDeskOutputBudgetV2]::Sum($policy) -eq 3054596) 'all-proposed-output-slots-and-total-loaded'
    $s=Store 'utf8' @{ 'data.json'=8 } 1032 ([WorkDeskCapsControlsV2]::IdleCleanup())
    $text=([string][char]0xe9)*4
    $s.WriteUtf8('caps-v2-utf8-data.json',$text)
    Assert ((Get-Item (Join-Path $here 'caps-v2-utf8-data.json')).Length -eq 8 -and [IO.File]::ReadAllText((Join-Path $here 'caps-v2-utf8-data.json')) -ceq $text) 'exact-utf8-byte-limit-and-full-content-preserved'
    $duplicatePolicy=New-Object 'Collections.Generic.Dictionary[string,long]' ([StringComparer]::OrdinalIgnoreCase)
    $duplicatePolicy.Add('caps-v2-utf8-data.json',8L);$duplicatePolicy.Add('caps-v2-utf8-stop.json',1024L)
    $raw=Get-WorkDeskRawBytesV2
    Assert (Reject {$duplicate=[WorkDeskOutputBudgetV2]::new($here,$duplicatePolicy,1032L,$raw,'caps-v2-utf8-stop.json',[WorkDeskCapsControlsV2]::IdleCleanup());$duplicate.Dispose()}) 'second-broker-refused-by-exclusive-persistent-output-lease'
    $s=Store 'over' @{ 'data.json'=8 } 1032 ([WorkDeskCapsControlsV2]::IdleCleanup())
    Assert ((Reject {$s.WriteUtf8('caps-v2-over-data.json','123456789')}) -and -not(Test-Path (Join-Path $here 'caps-v2-over-data.json')) -and $s.EmergencySaved) 'one-byte-over-refused-before-file-create-cleanup-receipt-saved'
    $stops=[WorkDeskCapsControlsV2]::Stops
    Assert ((Reject {$s.WriteUtf8('caps-v2-over-data.json','ok')}) -and [WorkDeskCapsControlsV2]::Stops -eq $stops) 'limit-failure-latches-and-no-automatic-retry'
    $s=Store 'total' @{ 'a.txt'=1024;'b.txt'=1024 } 2048 ([WorkDeskCapsControlsV2]::IdleCleanup())
    $s.WriteBytes('caps-v2-total-a.txt',(New-Object byte[] 1024))
    Assert ((Reject {$s.WriteBytes('caps-v2-total-b.txt',(New-Object byte[] 1))}) -and $s.UsedBytes -le 2048 -and $s.EmergencySaved) 'aggregate-limit-retains-emergency-reservation'
    $s=Store 'escape' @{ 'allowed.txt'=16 } 1040 ([WorkDeskCapsControlsV2]::IdleCleanup())
    Assert ((Reject {$s.WriteUtf8('..\outside.txt','x')}) -and $s.EmergencySaved) 'unlisted-and-traversal-path-refused'
    $s=Store 'reserved' @{ 'allowed.txt'=16 } 1040 ([WorkDeskCapsControlsV2]::IdleCleanup())
    Assert ((Reject {$s.WriteUtf8('CAPS-V1-RESERVED-STOP.JSON','x')}) -and $s.EmergencySaved) 'reserved-cleanup-slot-cannot-be-used-as-normal-output'
    $s=Store 'existing' @{ 'data.txt'=16 } 1040 ([WorkDeskCapsControlsV2]::IdleCleanup())
    $s.WriteUtf8('caps-v2-existing-data.txt','retained')
    $oldHash=(Get-FileHash (Join-Path $here 'caps-v2-existing-data.txt')).Hash
    Assert ((Reject {$s.WriteUtf8('caps-v2-existing-data.txt','changed')}) -and (Get-FileHash (Join-Path $here 'caps-v2-existing-data.txt')).Hash -ceq $oldHash) 'one-shot-evidence-never-overwritten'
    $s=Store 'race' @{ 'a.txt'=1024;'b.txt'=1024 } 2048 ([WorkDeskCapsControlsV2]::IdleCleanup())
    $wins=[WorkDeskCapsControlsV2]::Race($s,'caps-v2-race-a.txt','caps-v2-race-b.txt',1024)
    Assert ($wins -eq 1 -and $s.EmergencySaved -and $s.UsedBytes -le 2048) 'concurrent-writers-share-one-atomic-total'
    $s=Store 'external' @{ 'data.txt'=16 } 1040 ([WorkDeskCapsControlsV2]::IdleCleanup())
    Assert ((Reject {$s.ObserveExternalRaw(100663296L-5242880L-1024L)}) -and $s.EmergencySaved) 'external-growth-blocks-before-protected-reserve'
    $s=Store 'partial' @{ 'missing\data.txt'=16 } 1040 ([WorkDeskCapsControlsV2]::IdleCleanup())
    Assert ((Reject {$s.WriteUtf8('caps-v2-partial-missing\data.txt','x')}) -and $s.EmergencySaved -and $s.UsedBytes -le 1040) 'io-failure-preserves-reservation-and-explicit-cleanup-record'
    $runner=Join-Path $here 'runner-0af24d4f-aa30-4657-bfc1-134a9784efbf'
    $native=Join-Path $runner 'Job.error5-diagnostic-v1.cs'
    $node='C:\nvm4w\nodejs\node.exe'
    if((Get-FileHash $native).Hash.ToLowerInvariant() -cne 'dbedb160f90df9044734c7d4ac6e1ae4cca3b9602a21b69c45f6a2e930f5c559'){throw 'Owned cleanup helper changed'}
    if((Get-FileHash $node).Hash.ToLowerInvariant() -cne 'b3094d0b49f9ad602262a9921551737bb97637c05dd357a06ae98188d7290aa3'){throw 'Pinned Node changed'}
    $identity=[Security.Principal.WindowsIdentity]::GetCurrent()
    try{if(([Security.Principal.WindowsPrincipal]::new($identity)).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)){throw 'Elevated control refused'}}finally{$identity.Dispose()}
    Add-Type -Path $native
    $owned=New-Object WorkDeskRepairJob
    $null=$owned.Start($node,'-e "setTimeout(()=>{},15000)"',$here,[string[]]@('SystemRoot=C:\Windows','WINDIR=C:\Windows','PATH=C:\Windows\System32','NO_COLOR=1'))
    $result.ownedProcess=@($owned.Members|Select-Object Pid,Creation,Image)
    $s=Store 'owned' @{ 'result.json'=262144 } 263168 ([WorkDeskCapsControlsV2]::OwnedCleanup($owned))
    Assert ((Reject {$s.WriteBytes('caps-v2-owned-result.json',(New-Object byte[] 262145))}) -and $s.CleanupStatus -ceq 'VERIFIED' -and $s.EmergencySaved -and $owned.Closed) 'real-output-overflow-stops-only-owned-job-and-saves-cleanup'
    $result.ownedCleanup=$s.CleanupStatus
    $result.ownedPipes=@($owned.Output()|Select-Object Name,Bytes,Eof,Completed,Closed,ReaderError)
    Assert (@($result.ownedPipes|Where-Object {-not $_.Eof -or -not $_.Completed -or -not $_.Closed -or $_.ReaderError}).Count -eq 0) 'owned-output-pipes-closed-after-limit-stop'
    $result.outcome='PASS'
}catch{$result.failure=$_.Exception.ToString()}
finally{
    if($owned -and -not $owned.Closed){
        try{$owned.Force();if(-not $owned.AwaitEmpty(5000,'caps-finally-stop')){throw 'Owned control cleanup timed out'};$owned.VerifyCleanup();$owned.Dispose();$result.ownedCleanup='VERIFIED'}catch{$result.outcome='BLOCKED';$result.failure=($result.failure+';cleanup: '+$_.Exception.ToString())}
    }
    foreach($s in $stores){try{$s.Dispose()}catch{$result.outcome='BLOCKED';$result.failure=($result.failure+';writer: '+$_.Exception.ToString())}}
    $null=Get-WorkDeskRawBytesV2
    $bytes=(New-Object Text.UTF8Encoding($false)).GetBytes(($result|ConvertTo-Json -Depth 6))
    if($bytes.Length -gt 16384){throw 'Cap controls exceed their own evidence slot'}
    $stream=[IO.File]::Open($output,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None)
    try{$stream.Write($bytes,0,$bytes.Length)}finally{$stream.Dispose()}
}
[pscustomobject]@{outcome=$result.outcome;controls=$result.controls.Count;ownedCleanup=$result.ownedCleanup;failure=$result.failure;producerIntegration=$result.legacyProducerIntegration}|ConvertTo-Json -Compress
if($result.outcome -cne 'PASS'){exit 1}
