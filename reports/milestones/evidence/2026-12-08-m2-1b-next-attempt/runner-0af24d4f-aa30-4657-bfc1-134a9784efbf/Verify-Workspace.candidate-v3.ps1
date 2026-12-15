param([Parameter(Mandatory=$true)][string]$CommandId)
$ErrorActionPreference='Stop';Set-StrictMode -Version 2.0
$here=Split-Path -Parent $MyInvocation.MyCommand.Path
$root='C:\Users\sifat\AppData\Local\Temp\workdesk-m2-1b-browser-0af24d4f-aa30-4657-bfc1-134a9784efbf'
$run='0af24d4f-aa30-4657-bfc1-134a9784efbf'
$clock=[Diagnostics.Stopwatch]::StartNew()
$r=[ordered]@{commandId=$CommandId;outcome='BLOCKED';reuseEligible=$false;failure=$null;files=0;entries=0;processes=0;processStates=@{};rootReferences=$null;exclusiveProof=$false;deletions=0;signals=0}
$leases=New-Object 'Collections.Generic.List[IDisposable]'
try{
    foreach($name in @('WorkspaceManifest.json','ReadOnlyProcess.cs','NoFollow.cs')){$leases.Add([IO.File]::Open((Join-Path $here $name),[IO.FileMode]::Open,[IO.FileAccess]::Read,[IO.FileShare]::Read))}
    $m=Get-Content -LiteralPath (Join-Path $here 'WorkspaceManifest.json') -Raw|ConvertFrom-Json
    if($m.runId -cne $run -or [IO.Path]::GetFullPath($m.root) -ine $root){throw 'Fresh manifest identity mismatch'}
    if((Get-FileHash -LiteralPath (Join-Path $root 'ownership.json')).Hash.ToLowerInvariant() -cne $m.ownerSha256){throw 'Fresh owner marker changed'}
    if(-not ('WorkDeskReadOnlyProcess' -as [type])){Add-Type -Path (Join-Path $here 'ReadOnlyProcess.cs')}
    if(-not ('WorkDeskNoFollowProof' -as [type])){Add-Type -Path (Join-Path $here 'NoFollow.cs')}
    $session=New-Object WorkDeskReadOnlyProcess+Session(5000)
    foreach($identity in $m.processes){$p=$session.Probe([uint32]$identity.pid,[string]$identity.creation);if(-not $p.Eligible){
    if($p.State -cne 'inspection-failed' -or $p.FailureApi -cne 'OpenProcess' -or $p.NativeError -ne 5){throw ('Prior fresh-run identity remains live/unverified: '+$p.Pid)}
    $found=@(Get-CimInstance Win32_Process -Filter ('ProcessId = '+[uint32]$identity.pid) -Property ProcessId,CreationDate -OperationTimeoutSec 3 -ErrorAction Stop)
    if($found.Count -ne 1 -or -not $found[0].CreationDate){throw 'Creation-only CIM did not provide exactly one current identity'}
    $saved=[DateTime]::FromFileTimeUtc([long]$identity.creation)
    $current=([DateTime]$found[0].CreationDate).ToUniversalTime()
    # CIM may round timestamps. Require a full second of separation; never infer equality/exit from access denial.
    if([Math]::Abs(($current-$saved).Ticks) -le 10000000){throw 'CIM identity cannot safely distinguish the saved process'}
    if(-not $r.Contains('creationOnlyFallbacks')){$r['creationOnlyFallbacks']=@()}
    $r['creationOnlyFallbacks']+=,[pscustomobject]@{pid=$identity.pid;savedCreation=$identity.creation;savedUtc=$saved.ToString('o');currentUtc=$current.ToString('o');nativeError=5;conclusion='different-reused-pid-identity';noSignaling=$true}
    $p.State='different-reused-pid-identity';$p.Eligible=$true
};$r.processes++;if(-not $r.processStates.ContainsKey($p.State)){$r.processStates[$p.State]=0};$r.processStates[$p.State]++}
    $references=@(Get-CimInstance Win32_Process -Filter "CommandLine LIKE '%$run%' OR ExecutablePath LIKE '%$run%'" -OperationTimeoutSec 3 -ErrorAction Stop|Where-Object {([string]$_.CommandLine).IndexOf($root,[StringComparison]::OrdinalIgnoreCase) -ge 0 -or ([string]$_.ExecutablePath).StartsWith($root+'\',[StringComparison]::OrdinalIgnoreCase)})
        $r.rootReferences=$references.Count
    $r['referenceIdentities']=@($references | ForEach-Object {
        $created=([DateTime]$_.CreationDate).ToUniversalTime().ToFileTimeUtc().ToString()
        [pscustomobject]@{pid=$_.ProcessId;creation=$created;image=$_.ExecutablePath;commandLine=$_.CommandLine;commandLineContainsExactRoot=(([string]$_.CommandLine).IndexOf($root,[StringComparison]::OrdinalIgnoreCase) -ge 0);imageUnderRoot=(([string]$_.ExecutablePath).StartsWith($root+'\',[StringComparison]::OrdinalIgnoreCase))}
    })
    if($references.Count){throw 'Live process references fresh root'}
    $paths=New-Object 'Collections.Generic.List[string]';$kinds=New-Object 'Collections.Generic.List[string]';$targets=New-Object 'Collections.Generic.List[string]'
    $map=@{};foreach($e in $m.entries){$map[([string]$e.path).Replace('/','\').ToLowerInvariant()]=$e}
    $stack=New-Object 'Collections.Generic.Stack[string]';$stack.Push($root)
    while($stack.Count){
        if($clock.ElapsedMilliseconds -ge 30000){throw 'Thirty-second preflight deadline exceeded'}
        $full=$stack.Pop();$rel=if($full -ieq $root){''}else{$full.Substring($root.Length+1).ToLowerInvariant()}
        if($rel -ceq 'evidence'){continue}
        if(-not $map.ContainsKey($rel)){throw ('Unexpected fresh-root entry: '+$rel)}
        $e=$map[$rel];$attributes=[IO.File]::GetAttributes($full)
        if($rel -ceq 'probe\control\armed.json'){
            if([IO.File]::ReadAllText($full) -cne '{"version":1,"runId":"0af24d4f-aa30-4657-bfc1-134a9784efbf","sequence":1,"kind":"readiness","caseId":"host-initial-ready","status":"armed"}'){throw 'Historical armed bytes changed'}
            $e=[pscustomobject]@{kind='file';bytes=139;sha256='aee40a852d15b4034381050a582a343d38653f2576048dcd372701eeb231e4b9'}
        }
        $kind=if($attributes -band [IO.FileAttributes]::ReparsePoint){'link'}elseif($attributes -band [IO.FileAttributes]::Directory){'directory'}else{'file'}
        if($kind -cne $e.kind){throw ('Fresh-root entry kind changed: '+$rel)}
        if($kind -ceq 'file'){if((Get-Item -LiteralPath $full).Length -ne $e.bytes -or (Get-FileHash -LiteralPath $full).Hash.ToLowerInvariant() -cne $e.sha256){throw ('Fresh file bytes changed: '+$rel)};$r.files++}
        elseif($kind -ceq 'directory'){foreach($child in [IO.Directory]::EnumerateFileSystemEntries($full)){$stack.Push($child)}}
        $target=if($kind -ceq 'link'){[IO.Path]::GetFullPath([string]$e.target)}else{''}
        if($target -and -not $target.StartsWith($root+'\',[StringComparison]::OrdinalIgnoreCase)){throw 'Fresh junction escapes root'}
        $paths.Add($full);$kinds.Add($kind);$targets.Add($target);$r.entries++
    }
    if($r.entries -ne $m.entries.Count){throw 'Fresh-root entry count changed'}
    $proof=@([WorkDeskNoFollowProof]::Exclusive($paths.ToArray(),$kinds.ToArray(),$targets.ToArray()))
    if($proof.Count -ne $paths.Count){throw 'No-follow result count mismatch'}
    $r.exclusiveProof=$true;$r.reuseEligible=$true;$r.outcome='PASS'
}catch{$r.failure=$_.Exception.ToString()}
finally{for($i=$leases.Count-1;$i -ge 0;$i--){$leases[$i].Dispose()}}
$r.elapsedMilliseconds=$clock.ElapsedMilliseconds
[pscustomobject]$r
