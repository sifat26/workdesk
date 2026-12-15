param([ValidateSet('original','fixed')][string]$Mode='original')
$ErrorActionPreference='Stop';Set-StrictMode -Version 2.0
$here=Split-Path -Parent $MyInvocation.MyCommand.Path
$runner=Join-Path $here 'runner-0af24d4f-aa30-4657-bfc1-134a9784efbf'
function Hash([string]$p){(Get-FileHash -LiteralPath $p).Hash.ToLowerInvariant()}
$budget=Join-Path $here 'Measure-Budget96-v3.ps1'
if((Hash $budget) -cne '87159abc5f73e3f034dca5ef4f192559d8d166249d14f583e6476e2337388f37'){throw 'Budget source changed'}
$null=& $budget -ReserveBytes (5242880+131072)
$output=Join-Path $here ('host-only-'+$Mode+'-v1.json')
if(Test-Path $output){throw 'One-shot diagnostic already exists'}
$m=Get-Content (Join-Path $runner 'WorkspaceManifest.json') -Raw|ConvertFrom-Json
$root=$m.root;$probe=Join-Path $root 'probe'
if((Hash (Join-Path $root 'ownership.json')) -cne $m.ownerSha256){throw 'Owner changed'}
foreach($name in @('Job.repaired.cs','SocketOwnership.cs','SupervisorCleanup.repair-v1.ps1')){
    $expected=@{'Job.repaired.cs'='ca73f02b033066b05b4eeceded3d6acb51df84227a1b52e7281c310fd5dd8a04';'SocketOwnership.cs'='4c42223953728f2a56a3db372d91a819e4abd84d4e43b769c6ef63a8fbc2c875';'SupervisorCleanup.repair-v1.ps1'='edf1504dfa4d93a820a94924ab118f38bd4be8eef3ac6f8479dac8b98855e7f4'}[$name]
    if((Hash (Join-Path $runner $name)) -cne $expected){throw ('Companion changed: '+$name)}
}
foreach($entry in $m.entries|Where-Object kind -ceq 'file'){
    $p=Join-Path $root $entry.path
    if($entry.path -ceq 'probe/control/armed.json'){
        $expected='{"version":1,"runId":"'+$m.runId+'","sequence":1,"kind":"readiness","caseId":"host-initial-ready","status":"armed"}'
        if([IO.File]::ReadAllText($p) -cne $expected){throw 'Retained failed-run readiness acknowledgment changed'}
        continue
    }
    if((Hash $p) -cne $entry.sha256){throw ('Fixture changed: '+$entry.path)}
}
$node='C:\nvm4w\nodejs\node.exe'
if((Hash $node) -cne 'b3094d0b49f9ad602262a9921551737bb97637c05dd357a06ae98188d7290aa3'){throw 'Node identity changed'}
$hostScript=Join-Path $probe 'dist-host\host\server.js'
$listener=Join-Path $root 'evidence\listener.json'
$stop=''
if($Mode -ceq 'fixed'){
    $hostScript=Join-Path $runner 'server.fixed-v1.mjs'
    $listener=Join-Path $runner 'host-fixed-v1-listener.json'
    $stop=Join-Path $runner 'host-fixed-v1-stop'
    $attestation=Get-Content (Join-Path $runner 'host-fix-v1.json') -Raw|ConvertFrom-Json
    foreach($s in $attestation.sources){if((Hash (Join-Path $runner $s.name)) -cne $s.sha256){throw 'Fixed source changed'}}
    foreach($p in @($listener,$stop,(Join-Path $runner 'host-fixed-v1-closed.json'))){if(Test-Path $p){throw 'Fixed helper one-shot output exists'}}
}
Add-Type -Path @((Join-Path $runner 'Job.repaired.cs'),(Join-Path $runner 'SocketOwnership.cs'))
. (Join-Path $runner 'SupervisorCleanup.repair-v1.ps1')
$r=[ordered]@{outcome='BLOCKED';failure=$null;secondaryFailures=@();mode=$Mode;browserStarted=$false;hostScript=$hostScript;cwd=$probe;exitCode=$null;ready=$false;port=$null;cleanup='NOT RUN';handlesClosed=$false;pipes=@();capturedOutput=@()}
$job=New-Object WorkDeskRepairJob;$child=0;$port=0;$clock=[Diagnostics.Stopwatch]::StartNew()
try{
    $job.VerifyLimits()
    $environment=[string[]]@('SystemRoot=C:\Windows','WINDIR=C:\Windows','PATH=C:\nvm4w\nodejs;C:\Windows\System32',('LOCALAPPDATA='+$root+'\config'),('APPDATA='+$root+'\config'),('USERPROFILE='+$root+'\profile'),('TEMP='+$root+'\tmp'),('TMP='+$root+'\tmp'),'NO_COLOR=1')
    $arguments='"'+$hostScript+'"'
    if($Mode -ceq 'fixed'){$arguments+=' --diagnostic'}
    $child=$job.Start($node,$arguments,$probe,$environment)
    do{
        $null=$job.Observe($clock,10000)
        if($job.RootExited($child)){$r.exitCode=$job.ExitCode($child);break}
        if(Test-Path $listener){
            if($Mode -ceq 'original'){throw 'Original helper unexpectedly became ready; stop diagnosis'}
            $l=Get-Content $listener -Raw|ConvertFrom-Json
            if($l.pid -ne $child -or $l.host -cne '127.0.0.1'){throw 'Listener identity mismatch'}
            $port=[int]$l.port;$r.port=$port
            $sockets=@([WorkDeskSocketOwnership]::ForPort($port))
            if($sockets.Count -ne 1 -or $sockets[0].Pid -ne $child -or $sockets[0].Address -cne '127.0.0.1'){throw 'Listener not exclusively owned'}
            . (Join-Path $runner 'Assert-HostReady-v1.ps1')
            $r['http']=Assert-WorkDeskHostReady -Port $port
            $r.ready=$true
            [IO.File]::WriteAllText($stop,'stop')
            while(-not $job.RootExited($child)){$null=$job.Observe($clock,10000);Start-Sleep -Milliseconds 10}
            $r.exitCode=$job.ExitCode($child)
            break
        }
        Start-Sleep -Milliseconds 10
    }while($clock.ElapsedMilliseconds -lt 10000)
    if($null -eq $r.exitCode){throw 'Ten-second helper diagnostic deadline exceeded'}
    $r.outcome='OBSERVED'
}catch{$r.failure=$_.Exception.ToString()}
finally{
    $null=Complete-WorkDeskSupervisor -Job $job -Result $r -VerifyListeners {param($shared) if($port -and @([WorkDeskSocketOwnership]::ForPort($port)|Where-Object Pid -eq $child).Count){throw 'Owned helper listener remains'}}
    foreach($pipe in $job.Output()){
        if($pipe.Bytes -gt 4096){throw 'Diagnostic text exceeds 4 KiB bound; refusing unreviewed output'}
        $r.capturedOutput+=,[pscustomobject]@{name=$pipe.Name;bytes=$pipe.Bytes;text=$pipe.Text}
    }
    $r['members']=$job.Members.ToArray();$r['elapsedMilliseconds']=$clock.ElapsedMilliseconds
    $r['peakCommitBytes']=$job.PeakCommit
    $bytes=(New-Object Text.UTF8Encoding($false)).GetBytes(($r|ConvertTo-Json -Depth 8))
    if($bytes.Length -gt 16384){throw 'Diagnostic record exceeds 16 KiB bound'}
    $stream=[IO.File]::Open($output,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None)
    try{$stream.Write($bytes,0,$bytes.Length)}finally{$stream.Dispose()}
}
[pscustomobject]@{outcome=$r.outcome;exitCode=$r.exitCode;ready=$r.ready;cleanup=$r.cleanup;failure=$r.failure;capturedOutput=$r.capturedOutput}|ConvertTo-Json -Depth 4
if($r.failure -or $r.cleanup -cne 'VERIFIED'){exit 1}
