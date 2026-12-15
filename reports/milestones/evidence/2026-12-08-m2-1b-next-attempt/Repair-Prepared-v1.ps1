$ErrorActionPreference='Stop'
Set-StrictMode -Version 2.0
$here=Split-Path -Parent $MyInvocation.MyCommand.Path
$runner=Join-Path $here 'runner-0af24d4f-aa30-4657-bfc1-134a9784efbf'
$audit=Get-Content -LiteralPath (Join-Path $here 'prepared-run-static-preflight-v1.json') -Raw | ConvertFrom-Json
$budget=Join-Path $here 'Measure-Budget96-v2.ps1'
function Assert-Hash([string]$Path,[string]$Expected) {
    if((Get-Item -LiteralPath $Path -Force).Attributes -band [IO.FileAttributes]::ReparsePoint){throw ('Reparse source: '+$Path)}
    if((Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash.ToLowerInvariant() -cne $Expected){throw ('Source changed: '+$Path)}
}
Assert-Hash $budget '3aa78fc333c8e3ed376a0cc540402f187b9353915a9217551fe3caa7316c9f24'
$savedOutput='C:\Users\sifat\AppData\Local\Temp\1796743849171-copilot-tool-output-8148-7bc2cd14-7002-40b0-aeca-988f465a7ea0.txt'
$extra=(Get-Item -LiteralPath $savedOutput).Length
$b=& $budget -ReserveBytes (5242880+262144+$extra)
foreach($source in $audit.sources){
    $path=Join-Path $runner $source.name
    Assert-Hash $path $source.sha256
    if((Get-Item -LiteralPath $path).Length -ne $source.bytes){throw 'Recorded length changed'}
}
Assert-Hash (Join-Path $runner 'Verify-Workspace-v2.ps1') 'fc1e63aadb862d664a697e74fb4d6034f6eea5f262396257da197f6a18704887'
Assert-Hash (Join-Path $runner 'Job.repaired.cs') 'ca73f02b033066b05b4eeceded3d6acb51df84227a1b52e7281c310fd5dd8a04'
Assert-Hash (Join-Path $runner 'SocketOwnership.cs') '4c42223953728f2a56a3db372d91a819e4abd84d4e43b769c6ef63a8fbc2c875'
$cleanup=Join-Path (Split-Path -Parent $here) '2026-12-08-m2-1b-supervisor-repair\SupervisorCleanup.ps1'
Assert-Hash $cleanup 'edf1504dfa4d93a820a94924ab118f38bd4be8eef3ac6f8479dac8b98855e7f4'
$manifest=Get-Content -LiteralPath (Join-Path $runner 'WorkspaceManifest.json') -Raw | ConvertFrom-Json
if($manifest.runId -cne $audit.runId -or $manifest.root -cne $audit.approvedRoot){throw 'Approved manifest identity changed'}
Assert-Hash (Join-Path $manifest.root 'ownership.json') $manifest.ownerSha256
function Replace-Once([string]$Text,[string]$Old,[string]$New) {
    if(([regex]::Matches($Text,[regex]::Escape($Old))).Count -ne 1){throw ('Expected exactly one replacement: '+$Old)}
    $Text.Replace($Old,$New)
}
$browser=[IO.File]::ReadAllText((Join-Path $runner 'Browser.ps1'))
$browser=Replace-Once $browser ('workdesk-m2-1b-reopen-'+$audit.runId) ('workdesk-m2-1b-browser-'+$audit.runId)
if(([regex]::Matches($browser,[regex]::Escape("'SupervisorCleanup.ps1'"))).Count -ne 2){throw 'Cleanup call-site count changed'}
# Both verifier call sites and the read lease use the same corrected source.
if(([regex]::Matches($browser,[regex]::Escape("'Verify-Workspace-v2.ps1'"))).Count -ne 3){throw 'Verifier call-site count changed'}
$browser=$browser.Replace("'Verify-Workspace-v2.ps1'","'Verify-Workspace.repair-v1.ps1'")
$browser=$browser.Replace("'SupervisorCleanup.ps1'","'SupervisorCleanup.repair-v1.ps1'")
$verifier=[IO.File]::ReadAllText((Join-Path $runner 'Verify-Workspace.ps1'))
$verifier=Replace-Once $verifier "`$root='C:\Users\sifat\AppData\Local\Temp\workdesk-m2-1b-reopen-f4bead4a-3a86-4e81-97a8-1897d3cb141f'" ("`$root='"+$audit.approvedRoot+"'")
$verifier=Replace-Once $verifier "`$run='f4bead4a-3a86-4e81-97a8-1897d3cb141f'" ("`$run='"+$audit.runId+"'")
$outputs=[ordered]@{
    'Browser.repair-v1.ps1'=$browser
    'Verify-Workspace.repair-v1.ps1'=$verifier
    'SupervisorCleanup.repair-v1.ps1'=[IO.File]::ReadAllText($cleanup)
}
$utf8=New-Object Text.UTF8Encoding($false)
foreach($name in $outputs.Keys){
    if(Test-Path -LiteralPath (Join-Path $runner $name)){throw ('One-shot repair already exists: '+$name)}
    $tokens=$null;$errors=$null
    $null=[Management.Automation.Language.Parser]::ParseInput($outputs[$name],[ref]$tokens,[ref]$errors)
    if($errors.Count){throw ('Generated syntax failed: '+$name)}
}
foreach($name in $outputs.Keys){
    $bytes=$utf8.GetBytes($outputs[$name])
    $stream=[IO.File]::Open((Join-Path $runner $name),[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None)
    try{$stream.Write($bytes,0,$bytes.Length)}finally{$stream.Dispose()}
}
[pscustomobject]@{outcome='PASS';filesCreated=@($outputs.Keys);rawBeforeRepair=($b.currentBytes+$extra);additionalOutputBytes=$extra;browserStarted=$false;fixtureChanged=$false} | ConvertTo-Json -Compress
