$ErrorActionPreference='Stop';Set-StrictMode -Version 2.0
$here=Split-Path -Parent $MyInvocation.MyCommand.Path
$runner=Join-Path $here 'Browser.ps1'
$t=$null;$e=$null;$ast=[Management.Automation.Language.Parser]::ParseFile($runner,[ref]$t,[ref]$e)
if($e.Count){throw 'Browser runner syntax failed'}
$function=$ast.Find({param($node) $node -is [Management.Automation.Language.FunctionDefinitionAst] -and $node.Name -ceq 'Cases'},$true)
Invoke-Expression $function.Extent.Text
$allowed=@(Cases)
if($allowed.Count -ne 119 -or @($allowed|Sort-Object -Unique).Count -ne 119){throw 'Case allowlist count/uniqueness failed'}
foreach($id in @('page-argon-tv21','dedicated-wrong-password-salt','mv3-wasm-csp','mv3-initial-no-rng','mv3-natural-wake','bridge-handshake')){if($id -notin $allowed){throw ('Missing gate: '+$id)}}
Add-Type -Path @((Join-Path $here 'Job.cs'),(Join-Path $here 'Deadline.cs'),(Join-Path $here 'Operator.cs')) -ReferencedAssemblies @('System.dll','System.Core.dll','System.Web.Extensions.dll','System.Windows.Forms.dll','System.Drawing.dll')
$j=New-Object WorkDeskRepairJob
try{$j.VerifyLimits();$j.VerifyCleanup([Diagnostics.Stopwatch]::StartNew());$j.Dispose();if(-not $j.Closed){throw 'Empty native job handles did not close'}}finally{if(-not $j.Closed){$j.Force()}}
$operatorChecks=@()
foreach($waitForReady in @($false,$true)){
    $ownedJob=New-Object WorkDeskRepairJob
    $operator=New-Object WorkDeskBrowserOperator($ownedJob)
    try{
        $operator.Start('disposable-control-test','disposable-control-test')
        if($waitForReady){$readyClock=[Diagnostics.Stopwatch]::StartNew();while(-not $operator.Ready){if($operator.Failure){throw $operator.Failure};if($readyClock.ElapsedMilliseconds -ge 5000){throw 'Operator UI readiness control exceeded five seconds'};Start-Sleep -Milliseconds 5}}
        $shared=[Diagnostics.Stopwatch]::StartNew();$operator.StopWithin($shared)
        $ownedJob.VerifyCleanup($shared);$ownedJob.Dispose()
        if($operator.Failure -or -not $ownedJob.Closed){throw 'Operator closure control failed'}
        $operatorChecks+=,[pscustomobject]@{waitedForReady=$waitForReady;closed=$true;elapsedMilliseconds=$shared.ElapsedMilliseconds}
    }finally{if(-not $ownedJob.Closed){$ownedJob.Force()}}
}
$result=[ordered]@{outcome='PASS';powershell=$PSVersionTable.PSVersion.ToString();runnerSyntax=$true;allowlistCount=$allowed.Count;allowlistUnique=119;requiredCaseIds=6;nativeCompilation=$true;finiteEmptyJobCleanupVerified=$j.Closed;browserStarted=$false;cryptoExecuted=$false;sources=@()}
$result['operatorClosureControls']=$operatorChecks
foreach($name in @('Browser.ps1','Job.cs','Deadline.cs','Operator.cs','Verify-Workspace.ps1','ReadOnlyProcess.cs','NoFollow.cs','WorkspaceManifest.json')){$file=Join-Path $here $name;$result.sources+=,[pscustomobject]@{name=$name;bytes=(Get-Item -LiteralPath $file).Length;sha256=(Get-FileHash -LiteralPath $file).Hash.ToLowerInvariant()}}
$output=Join-Path $here 'runner-controls-v2.json'
$stream=[IO.File]::Open($output,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None)
try{$bytes=(New-Object Text.UTF8Encoding($false)).GetBytes(($result|ConvertTo-Json -Depth 5));$stream.Write($bytes,0,$bytes.Length)}finally{$stream.Dispose()}
[pscustomobject]$result|ConvertTo-Json -Depth 5
