$ErrorActionPreference='Stop';Set-StrictMode -Version 2.0
$here=Split-Path -Parent $MyInvocation.MyCommand.Path
$runner=Join-Path $here 'runner-0af24d4f-aa30-4657-bfc1-134a9784efbf'
$budget=Join-Path $here 'Measure-Budget96-v3.ps1'
function Hash([string]$p){(Get-FileHash -LiteralPath $p).Hash.ToLowerInvariant()}
function Budget {if((Hash $budget) -cne '87159abc5f73e3f034dca5ef4f192559d8d166249d14f583e6476e2337388f37'){throw 'Budget changed'};$null=& $budget -ReserveBytes (5242880+131072)}
function Save([string]$p,[string]$text){Budget;$bytes=(New-Object Text.UTF8Encoding($false)).GetBytes($text);$s=[IO.File]::Open($p,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None);try{$s.Write($bytes,0,$bytes.Length)}finally{$s.Dispose()}}
function Replace-Once([string]$text,[string]$old,[string]$new){if(([regex]::Matches($text,[regex]::Escape($old))).Count -ne 1){throw ('Source anchor mismatch: '+$old)};$text.Replace($old,$new)}
Budget
$att=Get-Content (Join-Path $runner 'host-fix-v1.json') -Raw|ConvertFrom-Json
foreach($s in $att.sources){if((Hash (Join-Path $runner $s.name)) -cne $s.sha256){throw ('Host source changed: '+$s.name)}}
$m=Get-Content (Join-Path $runner 'WorkspaceManifest.json') -Raw|ConvertFrom-Json
if((Hash (Join-Path $runner 'WorkspaceManifest.json')) -cne '5c63b249fe244fb2d49e777fc44de44e6aa78eaa4ea961e9871830a6b29a02cc'){throw 'Manifest changed'}
if((Hash (Join-Path $m.root 'ownership.json')) -cne $m.ownerSha256){throw 'Owner changed'}
$oldArmed=Join-Path $m.root 'probe\control\armed.json'
$armed='{"version":1,"runId":"'+$m.runId+'","sequence":1,"kind":"readiness","caseId":"host-initial-ready","status":"armed"}'
if([IO.File]::ReadAllText($oldArmed) -cne $armed){throw 'Historical armed state changed'}
$vpath=Join-Path $runner 'Verify-Workspace.repair-v1.ps1'
if((Hash $vpath) -cne 'da37f160867601801794708ff7ef22e91a7d5053e5bc74a32b808cda9d27cb35'){throw 'Verifier changed'}
$verify=[IO.File]::ReadAllText($vpath)
$override="`$e=`$map[`$rel];`$attributes=[IO.File]::GetAttributes(`$full)"
$replacement=@'
$e=$map[$rel];$attributes=[IO.File]::GetAttributes($full)
        if($rel -ceq 'probe\control\armed.json'){
            if([IO.File]::ReadAllText($full) -cne '__ARMED__'){throw 'Historical armed bytes changed'}
            $e=[pscustomobject]@{kind='file';bytes=139;sha256='__HASH__'}
        }
'@
$replacement=$replacement.Replace('__ARMED__',$armed).Replace('__HASH__',(Hash $oldArmed))
$verify=Replace-Once $verify $override $replacement
$browser=[IO.File]::ReadAllText((Join-Path $runner 'Browser.host-fixed-review-v2.ps1')).Replace("`r`n","`n")
$guard="if(Test-Path (Join-Path `$here 'browser-one-attempt-v1-result.json')){throw 'Consumed browser attempt: this candidate requires separate authorization and one-shot integration; do not retry.'}"
$browser=Replace-Once $browser $guard ''
$browser=$browser.Replace('browser-one-attempt-v1','browser-candidate-v3').Replace('Verify-Workspace.repair-v1.ps1','Verify-Workspace.candidate-v3.ps1')
$browser=Replace-Once $browser "`$control=Join-Path `$probe 'control'" "`$control=Join-Path `$here 'control-candidate-v3'"
$browser=Replace-Once $browser ". (Join-Path `$here 'SupervisorCleanup.repair-v1.ps1')" ''
$browser=Replace-Once $browser ". (Join-Path `$here 'Assert-HostReady-v1.ps1')" ''
$browser=Replace-Once $browser 'function Save([string]$name,$value) {' "function Save([string]`$name,`$value) {`n    Assert-CandidateOutputName `$name`n    if((Hash '$budget') -cne '87159abc5f73e3f034dca5ef4f192559d8d166249d14f583e6476e2337388f37'){throw 'Budget identity changed'}`n    `$null=& '$budget' -ReserveBytes (5242880+262144+65536)"
$browser=Replace-Once $browser "if(-not (Test-Path -LiteralPath `$control)){" "Assert-CandidateControl `$control (Join-Path `$here 'control-candidate-v3') `$run`n    if(-not (Test-Path -LiteralPath `$control)){"
# Suppress writes to historical runtime stop-server; the fixed host has its own stop path.
$browser=$browser.Replace('-RuntimeEvidence $runtimeEvidence','')
Save (Join-Path $runner 'Verify-Workspace.candidate-v3.ps1') $verify
$names=@('server.fixed-v1.mjs','asset-manifest.fixed-v1.json','Assert-HostReady-v1.ps1','SupervisorCleanup.repair-v1.ps1','Job.repaired.cs','Deadline.cs','Operator.cs','SocketOwnership.cs','Verify-Workspace.candidate-v3.ps1','WorkspaceManifest.json','ReadOnlyProcess.cs','NoFollow.cs')
$guardFile=Join-Path $runner 'CandidateGuard-v3.ps1'
$bootstrap=@"
`$candidateLeases=New-Object 'Collections.Generic.List[IDisposable]'
try {
    `$guardPath=Join-Path `$here 'CandidateGuard-v3.ps1'
    if((Get-Item `$guardPath -Force).Attributes -band [IO.FileAttributes]::ReparsePoint){throw 'Guard reparse point'}
    `$candidateLeases.Add([IO.File]::Open(`$guardPath,[IO.FileMode]::Open,[IO.FileAccess]::Read,[IO.FileShare]::Read))
    if((Hash `$guardPath) -cne '$(Hash $guardFile)'){throw 'Guard identity changed'}
    . `$guardPath
    if(`$here -cne '$runner' -or `$run -cne '$($m.runId)' -or `$root -cne '$($m.root)'){throw 'Candidate run/path mismatch'}
"@
foreach($name in $names){$p=Join-Path $runner $name;$bootstrap+="`n    Open-CandidateSource (Join-Path `$here '$name') '$p' '$(Hash $p)' `$candidateLeases"}
$protocol=Join-Path $m.root 'probe\dist-host\shared\protocol.js'
$bootstrap+="`n    if((Hash (Join-Path `$root 'ownership.json')) -cne '$($m.ownerSha256)'){throw 'Candidate owner changed'}`n    . (Join-Path `$here 'SupervisorCleanup.repair-v1.ps1')`n    . (Join-Path `$here 'Assert-HostReady-v1.ps1')`n    Assert-CandidateControl `$control (Join-Path `$here 'control-candidate-v3') `$run`n    foreach(`$name in @('browser-candidate-v3-result.json','browser-candidate-v3-ready.json','host-runtime-v2-listener.json','host-runtime-v2-stop','host-runtime-v2-closed.json')){if(Test-Path (Join-Path `$here `$name)){throw ('Candidate output exists: '+`$name)}}`n}catch{foreach(`$lease in `$candidateLeases){`$lease.Dispose()};throw}`n"
# Place guards after function definitions and before any source use in the runtime try block.
$browser=Replace-Once $browser "try {`n    if((`$Mode" ($bootstrap+"`ntry {`n    if((`$Mode")
$browser=Replace-Once $browser 'for($index=$resources.Count-1;' "foreach(`$lease in `$candidateLeases){`$resources.Add(`$lease)}`nfor(`$index=`$resources.Count-1;"
# Lease protocol after exclusive inventory proof, before Node can import it.
$browser=Replace-Once $browser '    $allowed=[string[]](Cases);' ("    Open-CandidateSource '$protocol' '$protocol' '$(Hash $protocol)' `$resources`n    `$allowed=[string[]](Cases);")
$tokens=$null;$errors=$null;$null=[Management.Automation.Language.Parser]::ParseInput($browser,[ref]$tokens,[ref]$errors)
if($errors.Count){throw ('Candidate syntax: '+$errors[0].Message)}
Save (Join-Path $runner 'Browser.candidate-v3.ps1') $browser
$control=Join-Path $runner 'control-candidate-v3'
if(Test-Path $control){throw 'Candidate control already exists'}
Budget;$null=New-Item -ItemType Directory -Path $control
Save (Join-Path $control 'ownership.json') ('{"runId":"'+$m.runId+'","purpose":"workdesk-m2-1b-browser-control"}')
foreach($name in @('request.json','armed.json','completed.json')){Save (Join-Path $control $name) ''}
$sources=@();foreach($name in @($names)+@('CandidateGuard-v3.ps1','Browser.candidate-v3.ps1')){$p=Join-Path $runner $name;$sources+=,[pscustomobject]@{name=$name;bytes=(Get-Item $p).Length;sha256=(Hash $p)}}
Save (Join-Path $runner 'candidate-v3-attestation.json') ([pscustomobject]@{runId=$m.runId;root=$m.root;control=$control;historicalArmedSha256=(Hash $oldArmed);sources=$sources}|ConvertTo-Json -Depth 5)
'Versioned candidate prepared; browser NOT RUN'
