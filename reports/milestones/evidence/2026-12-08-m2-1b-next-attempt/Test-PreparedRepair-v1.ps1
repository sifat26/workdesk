$ErrorActionPreference='Stop'
Set-StrictMode -Version 2.0
$here=Split-Path -Parent $MyInvocation.MyCommand.Path
$runner=Join-Path $here 'runner-0af24d4f-aa30-4657-bfc1-134a9784efbf'
$output=Join-Path $here 'repair-preflight-v1.json'
if(Test-Path -LiteralPath $output){throw 'One-shot preflight result already exists'}
function Hash([string]$Path){(Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash.ToLowerInvariant()}
$budget=Join-Path $here 'Measure-Budget96-v2.ps1'
if((Hash $budget) -cne '3aa78fc333c8e3ed376a0cc540402f187b9353915a9217551fe3caa7316c9f24'){throw 'Budget helper changed'}
$offload='C:\Users\sifat\AppData\Local\Temp\1796743849171-copilot-tool-output-8148-7bc2cd14-7002-40b0-aeca-988f465a7ea0.txt'
$extra=(Get-Item -LiteralPath $offload).Length
$b=& $budget -ReserveBytes (5242880+262144+$extra)
$result=[ordered]@{outcome='BLOCKED';browserStarted=$false;browserChecks='NOT RUN';failure=$null;sources=@();ownership=$null;nativeCompilation=$false;emptyJobClosure=$false;rawBefore=($b.currentBytes+$extra);savedToolOutput=@{path=$offload;bytes=$extra;sha256=(Hash $offload)}}
$leases=New-Object 'Collections.Generic.List[IDisposable]'
try {
    $audit=Get-Content -LiteralPath (Join-Path $here 'prepared-run-static-preflight-v1.json') -Raw | ConvertFrom-Json
    foreach($s in $audit.sources){if((Hash (Join-Path $runner $s.name)) -cne $s.sha256){throw ('Original source changed: '+$s.name)}}
    $names=@('Browser.repair-v1.ps1','Verify-Workspace.repair-v1.ps1','SupervisorCleanup.repair-v1.ps1','Job.repaired.cs','Deadline.cs','Operator.cs','ReadOnlyProcess.cs','NoFollow.cs','SocketOwnership.cs','WorkspaceManifest.json')
    foreach($name in $names){
        $p=Join-Path $runner $name
        if((Get-Item -LiteralPath $p -Force).Attributes -band [IO.FileAttributes]::ReparsePoint){throw ('Reparse source: '+$name)}
        $leases.Add([IO.File]::Open($p,[IO.FileMode]::Open,[IO.FileAccess]::Read,[IO.FileShare]::Read))
        $result.sources+=,[pscustomobject]@{name=$name;bytes=(Get-Item -LiteralPath $p).Length;sha256=(Hash $p)}
        if($name.EndsWith('.ps1')){
            $tokens=$null;$errors=$null
            $ast=[Management.Automation.Language.Parser]::ParseFile($p,[ref]$tokens,[ref]$errors)
            if($errors.Count){throw ('Syntax error: '+$name)}
        }
    }
    $browser=[IO.File]::ReadAllText((Join-Path $runner 'Browser.repair-v1.ps1'))
    $verifier=[IO.File]::ReadAllText((Join-Path $runner 'Verify-Workspace.repair-v1.ps1'))
    foreach($text in @($browser,$verifier)){
        if(-not $text.Contains(("`$root='"+$audit.approvedRoot+"'")) -or -not $text.Contains(("`$run='"+$audit.runId+"'"))){throw 'Corrected root/run mismatch'}
    }
    if($browser.Contains("'Verify-Workspace-v2.ps1'") -or $browser.Contains("'SupervisorCleanup.ps1'")){throw 'Stale companion reference'}
    if((Hash (Join-Path $runner 'SupervisorCleanup.repair-v1.ps1')) -cne 'edf1504dfa4d93a820a94924ab118f38bd4be8eef3ac6f8479dac8b98855e7f4'){throw 'Cleanup differs from accepted source'}
    if((Hash (Join-Path $runner 'Job.repaired.cs')) -cne 'ca73f02b033066b05b4eeceded3d6acb51df84227a1b52e7281c310fd5dd8a04'){throw 'Job source changed'}
    if((Hash (Join-Path $runner 'SocketOwnership.cs')) -cne '4c42223953728f2a56a3db372d91a819e4abd84d4e43b769c6ef63a8fbc2c875'){throw 'Socket source changed'}
    $tokens=$null;$errors=$null
    $ast=[Management.Automation.Language.Parser]::ParseFile((Join-Path $runner 'Browser.repair-v1.ps1'),[ref]$tokens,[ref]$errors)
    $cases=$ast.Find({param($n) $n -is [Management.Automation.Language.FunctionDefinitionAst] -and $n.Name -ceq 'Cases'},$true)
    Invoke-Expression $cases.Extent.Text
    $allowed=@(Cases)
    if($allowed.Count -ne 119 -or @($allowed | Sort-Object -Unique).Count -ne 119){throw 'Case allowlist changed'}
    $result['staticControls']='PASS: syntax, root/run, companions, preserved sources, 119 unique case IDs'
    $result.ownership=& (Join-Path $runner 'Verify-Workspace.repair-v1.ps1') -CommandId 'repair-no-browser-preflight-v1'
    if($result.ownership.outcome -cne 'PASS' -or -not $result.ownership.reuseEligible){throw ('Ownership/inventory gate failed: '+$result.ownership.failure)}
    Add-Type -Path @((Join-Path $runner 'Job.repaired.cs'),(Join-Path $runner 'Deadline.cs'),(Join-Path $runner 'Operator.cs'),(Join-Path $runner 'SocketOwnership.cs')) -ReferencedAssemblies @('System.dll','System.Core.dll','System.Web.Extensions.dll','System.Windows.Forms.dll','System.Drawing.dll')
    $result.nativeCompilation=$true
    $job=New-Object WorkDeskRepairJob
    try{$job.VerifyLimits();$job.VerifyCleanup([Diagnostics.Stopwatch]::StartNew());$job.Dispose();if(-not $job.Closed){throw 'Empty job closure failed'};$result.emptyJobClosure=$true}
    finally{if(-not $job.Closed){$job.Force()}}
    foreach($s in $result.sources){if((Hash (Join-Path $runner $s.name)) -cne $s.sha256){throw ('Source changed during preflight: '+$s.name)}}
    $result.outcome='PASS'
} catch {$result.failure=$_.Exception.ToString()}
finally {for($i=$leases.Count-1;$i -ge 0;$i--){$leases[$i].Dispose()}}
$result['finishedAt']=(Get-Date -Format o)
$bytes=(New-Object Text.UTF8Encoding($false)).GetBytes(($result | ConvertTo-Json -Depth 10))
if($bytes.Length -gt 65536){throw 'Preflight evidence exceeds reserved bound'}
$stream=[IO.File]::Open($output,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None)
try{$stream.Write($bytes,0,$bytes.Length)}finally{$stream.Dispose()}
[pscustomobject]@{outcome=$result.outcome;failure=$result.failure;result=$output;browserStarted=$false}|ConvertTo-Json -Compress
if($result.outcome -cne 'PASS'){exit 1}
