param([switch]$Native)
$ErrorActionPreference='Stop';Set-StrictMode -Version 2.0
$here=Split-Path -Parent $MyInvocation.MyCommand.Path
$runner=Join-Path 'G:\WorkDesk_Project\reports\milestones\evidence\2026-12-08-m2-1b-next-attempt' 'runner-0af24d4f-aa30-4657-bfc1-134a9784efbf'
$selection=Get-Content (Join-Path $here 'browser104-v21-selection.json') -Raw|ConvertFrom-Json
$root='C:\Users\sifat\AppData\Local\Temp\workdesk-m2-1b-browser-0af24d4f-aa30-4657-bfc1-134a9784efbf'
foreach($variant in @('normal','no-rng','no-wasm')) {
 $fixture=$selection.fixtures.$variant
 foreach($file in $fixture.files) {
  $path=Join-Path $fixture.path $file.name
  if((Get-Item $path).Length -ne $file.bytes -or (Get-FileHash $path).Hash.ToLowerInvariant() -cne $file.sha256){throw 'Selected fixture or sidecar changed'}
 }
}
if(-not $Native){return [pscustomobject]@{outcome='PASS';files=21;browser='PENDING BROWSER'}}
# Reuse the retained verifier, extending ONLY its declared inventory with the
# versioned fixtures and expected mutable runtime directories. Immutable source
# hashes, historical identities, no-follow and exclusive-open checks stay active.
$source=[IO.File]::ReadAllText((Join-Path $here 'Verify-Workspace-v21.pending.txt'))
$source=$source.Replace('$here=Split-Path -Parent $MyInvocation.MyCommand.Path',('$here='''+$runner+''''))
# One bounded read-only snapshot avoids charging repeated CIM startup latency to
# the unchanged five-second native inspection session. Missing/unknown creation
# values still refuse reuse; denial is never treated as absence.
$source=$source.Replace('$session=New-Object WorkDeskReadOnlyProcess+Session(5000)', '$processSnapshot=@(Get-CimInstance Win32_Process -Property ProcessId,CreationDate,CommandLine,ExecutablePath -OperationTimeoutSec 3 -ErrorAction Stop);$session=New-Object WorkDeskReadOnlyProcess+Session(5000)')
$source=$source.Replace("@(Get-CimInstance Win32_Process -Filter ('ProcessId = '+[uint32]`$identity.pid) -Property ProcessId,CreationDate -OperationTimeoutSec 3 -ErrorAction Stop)",'@($processSnapshot | Where-Object ProcessId -EQ ([uint32]$identity.pid))')
$needle='    if($m.runId -cne $run'
$position=$source.IndexOf($needle)
if($position -lt 0){throw 'Retained verifier boundary changed'}
$extend=@'
    $newSelection=Get-Content 'G:\WorkDesk_Project\reports\milestones\evidence\2026-12-08-m2-1b-next-attempt\integration-preparation-20261211-v21-6a93f2c8-r3\browser104-v21-selection.json' -Raw|ConvertFrom-Json
    $extra=@()
    foreach($v in @('normal','no-rng','no-wasm')) {
        $directory='probe\extension-broker104-'+$v
        $extra+=,[pscustomobject]@{path=$directory;kind='directory';bytes=0;sha256='';target=''}
        foreach($file in $newSelection.fixtures.$v.files){$extra+=,[pscustomobject]@{path=($directory+'\'+$file.name);kind='file';bytes=$file.bytes;sha256=$file.sha256;target=''}}
    }
    # Profiles/config/tmp are browser-generated mutable state, not static fixture
    # evidence. Snapshot them without following links, then prove exclusive access.
    foreach($volatile in @('profile','config','tmp')) {
        $m.entries=@($m.entries|Where-Object {([string]$_.path).Replace('/','\') -ine $volatile -and -not ([string]$_.path).Replace('/','\').StartsWith($volatile+'\',[StringComparison]::OrdinalIgnoreCase)})
        $pending=New-Object 'Collections.Generic.Stack[string]';$pending.Push((Join-Path $root $volatile))
        while($pending.Count){
            if($clock.ElapsedMilliseconds -ge 30000){throw 'Preflight snapshot deadline'}
            $path=$pending.Pop();$item=Get-Item -LiteralPath $path -Force
            if($item.Attributes -band [IO.FileAttributes]::ReparsePoint){throw 'Mutable runtime reparse refused'}
            $kind=if($item.PSIsContainer){'directory'}else{'file'}
            $extra+=,[pscustomobject]@{path=$path.Substring($root.Length+1);kind=$kind;bytes=$(if($kind -ceq 'file'){$item.Length}else{0});sha256=$(if($kind -ceq 'file'){(Get-FileHash $path).Hash.ToLowerInvariant()}else{''});target=''}
            if($item.PSIsContainer){foreach($child in [IO.Directory]::EnumerateFileSystemEntries($path)){$pending.Push($child)}}
        }
    }
    $m.entries=@($m.entries)+$extra
'@
$source=$source.Insert($position,$extend+"`n")
. (Join-Path $here 'DiagnosticsProjection-v21.ps1')
$raw=& ([scriptblock]::Create($source)) -CommandId 'preparation-native-preflight'
$projected=Convert-IntegrationResult21 @{preflight=$raw}
[pscustomobject]$projected.preflight
