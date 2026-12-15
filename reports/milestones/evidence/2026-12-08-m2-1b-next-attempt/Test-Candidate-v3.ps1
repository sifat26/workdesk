$ErrorActionPreference='Stop';Set-StrictMode -Version 2.0
$here=Split-Path -Parent $MyInvocation.MyCommand.Path
$runner=Join-Path $here 'runner-0af24d4f-aa30-4657-bfc1-134a9784efbf'
$a=Get-Content (Join-Path $runner 'candidate-v3-attestation.json') -Raw|ConvertFrom-Json
$output=Join-Path $here 'candidate-v3-controls.json'
if(Test-Path $output){throw 'One-shot controls already exist'}
$budget=Join-Path $here 'Measure-Budget96-v3.ps1'
if((Get-FileHash $budget).Hash.ToLowerInvariant() -cne '87159abc5f73e3f034dca5ef4f192559d8d166249d14f583e6476e2337388f37'){throw 'Budget changed'}
$null=& $budget -ReserveBytes (5242880+65536)
$r=[ordered]@{outcome='BLOCKED';failure=$null;controls=@();browserStarted=$false}
$leases=New-Object 'Collections.Generic.List[IDisposable]'
function Reject([string]$Name,[scriptblock]$Action){
    $errorText=$null
    try{& $Action}catch{$errorText=$_.Exception.Message}
    if(-not $errorText){throw ('Negative control accepted: '+$Name)}
    $r.controls+=,[pscustomobject]@{name=$Name;outcome='PASS';rejection=$errorText}
}
try{
    foreach($s in $a.sources){$p=Join-Path $runner $s.name;if((Get-FileHash $p).Hash.ToLowerInvariant() -cne $s.sha256){throw ('Source changed: '+$s.name)};if($s.name.EndsWith('.ps1')){$t=$null;$e=$null;$null=[Management.Automation.Language.Parser]::ParseFile($p,[ref]$t,[ref]$e);if($e.Count){throw ('Syntax failed: '+$s.name)}}}
    . (Join-Path $runner 'CandidateGuard-v3.ps1')
    $hostPath=Join-Path $runner 'server.fixed-v1.mjs'
    $hostHash=($a.sources|Where-Object name -ceq 'server.fixed-v1.mjs').sha256
    Open-CandidateSource $hostPath $hostPath $hostHash $leases
    Assert-CandidateControl $a.control $a.control $a.runId
    Assert-CandidateOutputName 'browser-candidate-v3-result.json'
    $r.controls+=,[pscustomobject]@{name='valid-host-control-output';outcome='PASS'}
    Reject 'old-result-name' {Assert-CandidateOutputName 'browser-one-attempt-v1-result.json'}
    Reject 'missing-host' {$p=Join-Path $runner 'missing-host-negative-control.mjs';if(Test-Path $p){throw 'Negative fixture unexpectedly exists'};Open-CandidateSource $p $p $hostHash $leases}
    Reject 'changed-host-hash' {Open-CandidateSource $hostPath $hostPath ('0'*64) $leases}
    Reject 'wrong-host-path' {Open-CandidateSource $hostPath (Join-Path $runner 'wrong-host.mjs') $hostHash $leases}
    Reject 'old-control-path' {Assert-CandidateControl (Join-Path $a.root 'probe\control') $a.control $a.runId}
    Reject 'saved-failure-state' {$old=Join-Path $a.root 'probe\control';Assert-CandidateControl $old $old $a.runId}
    Reject 'wrong-run-marker' {Assert-CandidateControl $a.control $a.control '00000000-0000-0000-0000-000000000000'}
    $text=[IO.File]::ReadAllText((Join-Path $runner 'Browser.candidate-v3.ps1'))
    if($text.Contains('browser-one-attempt-v1') -or $text.Contains("`$control=Join-Path `$probe 'control'")){throw 'Historical output/control still targeted'}
    foreach($name in @('server.fixed-v1.mjs','asset-manifest.fixed-v1.json','Assert-HostReady-v1.ps1')){
        if(-not $text.Contains("Open-CandidateSource (Join-Path `$here '$name')")){throw ('Missing runtime guard: '+$name)}
    }
    if($text.IndexOf('Open-CandidateSource (Join-Path $here ''Assert-HostReady-v1.ps1'')') -gt $text.IndexOf('. (Join-Path $here ''Assert-HostReady-v1.ps1'')')){throw 'Readiness loaded before guard'}
    if($text.IndexOf("`$result['hostReadinessCheck']=Assert-WorkDeskHostReady") -gt $text.IndexOf('$chromePid=$job.Start')){throw 'Readiness after Chrome'}
    $oldArmed=Join-Path $a.root 'probe\control\armed.json'
    if((Get-FileHash $oldArmed).Hash.ToLowerInvariant() -cne $a.historicalArmedSha256){throw 'Historical failure-state changed'}
    $r.controls+=,[pscustomobject]@{name='candidate-wiring-and-history-preservation';outcome='PASS'}
    $r.outcome='PASS'
}catch{$r.failure=$_.Exception.ToString()}
finally{foreach($lease in $leases){$lease.Dispose()}}
$null=& $budget -ReserveBytes (5242880+65536)
$bytes=(New-Object Text.UTF8Encoding($false)).GetBytes(($r|ConvertTo-Json -Depth 6))
if($bytes.Length -gt 16384){throw 'Control evidence bound exceeded'}
$stream=[IO.File]::Open($output,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None)
try{$stream.Write($bytes,0,$bytes.Length)}finally{$stream.Dispose()}
[pscustomobject]@{outcome=$r.outcome;controls=$r.controls.Count;failure=$r.failure}|ConvertTo-Json -Compress
if($r.outcome -cne 'PASS'){exit 1}
