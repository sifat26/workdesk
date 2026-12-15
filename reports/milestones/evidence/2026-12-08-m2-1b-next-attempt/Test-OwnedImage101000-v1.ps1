$ErrorActionPreference='Stop'
Set-StrictMode -Version 2.0
$here=Split-Path -Parent $MyInvocation.MyCommand.Path
$runner=Join-Path $here 'runner-0af24d4f-aa30-4657-bfc1-134a9784efbf'
$source=Join-Path $runner 'Job.error5-diagnostic-v1.cs'
$budget=Join-Path $here 'Measure-Budget96-v3.ps1'
$output=Join-Path $here 'owned-image-101000-v1.json'
$node='C:\nvm4w\nodejs\node.exe'
function Budget {
    if((Get-FileHash $budget).Hash.ToLowerInvariant() -cne '87159abc5f73e3f034dca5ef4f192559d8d166249d14f583e6476e2337388f37'){throw 'Budget identity changed'}
    $null=& $budget -ReserveBytes (5242880+29582+65536)
}
if(Test-Path -LiteralPath $output){throw 'One-shot result already exists'}
Budget
$result=[ordered]@{
    runId='0af24d4f-aa30-4657-bfc1-134a9784efbf';outcome='BLOCKED';failure=$null
    caller=$null;target=$null;api='QueryFullProcessImageNameW';flags=0;requestedAccess='0x00101000'
    openProcessError=$null;imageQueryError=$null;image=$null;imageEvent=$null
    helperSha256='dbedb160f90df9044734c7d4ac6e1ae4cca3b9602a21b69c45f6a2e930f5c559'
    cleanup='NOT RUN';cleanupFailure=$null;queryHandleClosed=$false;rootSignaled=$false
    pipes=@();browserStarted=$false;historicalFailureExplained=$false
}
$job=$null;$handle=[IntPtr]::Zero;$lease=$null;$child=0
$instanceFlags=[Reflection.BindingFlags]'Instance,NonPublic'
$staticFlags=[Reflection.BindingFlags]'Static,NonPublic'
try{
    $lease=[IO.File]::Open($source,[IO.FileMode]::Open,[IO.FileAccess]::Read,[IO.FileShare]::Read)
    if((Get-FileHash $source).Hash.ToLowerInvariant() -cne $result.helperSha256){throw 'Existing helper changed'}
    if((Get-FileHash $node).Hash.ToLowerInvariant() -cne 'b3094d0b49f9ad602262a9921551737bb97637c05dd357a06ae98188d7290aa3'){throw 'Pinned Node changed'}
    $identity=[Security.Principal.WindowsIdentity]::GetCurrent()
    try{
        $admin=([Security.Principal.WindowsPrincipal]::new($identity)).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
        $result.caller=[pscustomobject]@{name=$identity.Name;sid=$identity.User.Value;administrator=$admin}
        if($admin){throw 'Elevated execution refused'}
    }finally{$identity.Dispose()}
    Add-Type -Path $source
    $type=[WorkDeskRepairJob]
    $job=New-Object WorkDeskRepairJob
    $environment=[string[]]@('SystemRoot=C:\Windows','WINDIR=C:\Windows','PATH=C:\Windows\System32','NO_COLOR=1')
    $child=$job.Start($node,'-e "setTimeout(()=>{},10000)"',$here,$environment)
    if($job.Members.Count -ne 1 -or $job.Members[0].Pid -ne $child){throw 'Expected only the helper-started root in tracked metadata'}
    $creation=[uint64]$job.Members[0].Creation
    $result.target=[pscustomobject]@{pid=$child;creationFileTime=$creation.ToString();startUtc=[DateTime]::FromFileTimeUtc([long]$creation).ToString('o');ownerSid=$null;ownerName=$null}
    $gate=[Diagnostics.Stopwatch]::StartNew()
    $handle=[IntPtr]$type.GetMethod('OpenProcess',$staticFlags).Invoke($null,[object[]]@([uint32]0x101000,$false,[uint32]$child))
    $result.openProcessError=if($handle -eq [IntPtr]::Zero){[Runtime.InteropServices.Marshal]::GetLastWin32Error()}else{0}
    if($handle -eq [IntPtr]::Zero){throw (New-Object ComponentModel.Win32Exception($result.openProcessError,'Open helper-started test process'))}
    $current=[uint64]$type.GetMethod('Created',$staticFlags).Invoke($null,[object[]]@($handle))
    if($current -ne $creation){throw 'Test process creation identity mismatch'}
    try{
        $result.image=[string]$type.GetMethod('QueryOwnedImage',$instanceFlags).Invoke($job,[object[]]@($handle,[uint32]$child,$creation,'0x00101000'))
        $result.imageQueryError=0
    }catch{
        $errorObject=$_.Exception
        while($errorObject.InnerException){$errorObject=$errorObject.InnerException}
        if($errorObject -is [ComponentModel.Win32Exception]){$result.imageQueryError=$errorObject.NativeErrorCode}
        throw
    }finally{
        $event=@($job.Events|Where-Object {$_.Name -ceq 'owned-image-query' -and $_.Identity -ceq ($child.ToString()+':'+$creation) -and $_.Detail.Contains('requestedProcessAccess=0x00101000;')})
        if($event.Count -eq 1){
            $result.imageEvent=$event[0]
            $owner=[regex]::Match($event[0].Detail,';targetSid=(S-[0-9-]+);')
            if($owner.Success){
                $result.target.ownerSid=$owner.Groups[1].Value
                $sid=New-Object Security.Principal.SecurityIdentifier($result.target.ownerSid)
                $result.target.ownerName=$sid.Translate([Security.Principal.NTAccount]).Value
            }
        }
    }
    if(-not $result.imageEvent -or $result.imageEvent.NativeError -ne 0 -or -not $result.target.ownerSid){throw 'Incomplete image/owner evidence'}
    if([uint64]$type.GetMethod('Created',$staticFlags).Invoke($null,[object[]]@($handle)) -ne $creation){throw 'Test process identity changed after inspection'}
    if($gate.ElapsedMilliseconds -ge 5000){throw 'Process inspection exceeded five-second bound'}
    $result.outcome='PASS'
}catch{$result.failure=$_.Exception.ToString()}
finally{
    if($job){
        try{
            if($handle -ne [IntPtr]::Zero){
                $null=$job.GetType().GetMethod('Close',$instanceFlags).Invoke($job,[object[]]@($handle,'single-owned-test-query'))
                $handle=[IntPtr]::Zero;$result.queryHandleClosed=$true
            }
            $job.Force()
            $clock=[Diagnostics.Stopwatch]::StartNew()
            do{
                $snapshot=[object[]]@($false)
                $pids=@($job.GetType().GetMethod('QueryPids',$instanceFlags).Invoke($job,$snapshot))
                if($snapshot[0] -and $pids.Count -eq 0){break}
                if($clock.ElapsedMilliseconds -ge 5000){throw 'Owned job closure exceeded five seconds'}
                Start-Sleep -Milliseconds 5
            }while($true)
            if($child -ne 0){$result.rootSignaled=$job.RootExited([uint32]$child);if(-not $result.rootSignaled){throw 'Test root is not signaled'}}
            $job.VerifyCleanup();$job.Dispose()
            $result.pipes=@($job.Output()|Select-Object Name,Bytes,Eof,Completed,Closed,ReaderError)
            if(@($result.pipes|Where-Object {-not $_.Eof -or -not $_.Completed -or -not $_.Closed -or $_.ReaderError}).Count){throw 'Output pipe closure failed'}
            $result.cleanup='VERIFIED'
        }catch{$result.outcome='BLOCKED';$result.cleanup='FAILED / RETAIN EVIDENCE';$result.cleanupFailure=$_.Exception.ToString()}
    }
    if($lease){$lease.Dispose()}
    Budget
    $bytes=(New-Object Text.UTF8Encoding($false)).GetBytes(($result|ConvertTo-Json -Depth 6))
    if($bytes.Length -gt 16384){throw 'Test result exceeds reserved size'}
    $stream=[IO.File]::Open($output,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None)
    try{$stream.Write($bytes,0,$bytes.Length)}finally{$stream.Dispose()}
}
[pscustomobject]@{outcome=$result.outcome;target=$result.target;openProcessError=$result.openProcessError;imageQueryError=$result.imageQueryError;cleanup=$result.cleanup;failure=$result.failure;cleanupFailure=$result.cleanupFailure}|ConvertTo-Json -Depth 3 -Compress
if($result.outcome -cne 'PASS' -or $result.cleanup -cne 'VERIFIED'){exit 1}
