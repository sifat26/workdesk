param([Parameter(Mandatory=$true)][string]$ResultPath)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version 2.0
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
if (Test-Path -LiteralPath $ResultPath) { throw 'One-shot result already exists' }
. (Join-Path $here 'SupervisorCleanup.ps1')
$native = Join-Path $here 'Job.repaired.cs'
$node = 'C:\nvm4w\nodejs\node.exe'
if ((Get-FileHash -LiteralPath $node).Hash.ToLowerInvariant() -cne 'b3094d0b49f9ad602262a9921551737bb97637c05dd357a06ae98188d7290aa3') { throw 'Pinned Node changed' }
$sources = @(Get-ChildItem -LiteralPath $here -File | Where-Object {$_.Extension -in @('.ps1','.cs')})
$before = @{}; $leases = @()
try {
    foreach ($file in $sources) {
        if ($file.Length -eq 0) { throw 'Empty source rejected' }
        $leases += ,[IO.File]::Open($file.FullName, [IO.FileMode]::Open, [IO.FileAccess]::Read, [IO.FileShare]::Read)
        $before[$file.Name] = (Get-FileHash -LiteralPath $file.FullName).Hash.ToLowerInvariant()
    }
    Add-Type -Path @($native, (Join-Path $here 'NativeControls.cs'))
    $checks = 0; $cases = @()
    function Assert([bool]$condition, [string]$message) {
        $script:checks++
        if (-not $condition) { throw $message }
    }
    $envs = [string[]]@('SystemRoot=C:\Windows','WINDIR=C:\Windows','PATH=C:\Windows\System32','NO_COLOR=1')
    foreach ($name in @('graceful','runtime-failure','inspection-failure','graceful-timeout','stop-file-failure','operator-failure','bridge-failure','query-denied','exited-metadata','suspended-exit-rejected')) {
        $fault = switch ($name) { 'inspection-failure' {'inspection'} 'graceful-timeout' {'timeout'} default {''} }
        $control = New-Object WorkDeskCleanupControl($fault)
        $job = $control.Inner
        $result = [ordered]@{ outcome='PARTIAL';failure=$null;secondaryFailures=@();cleanup='NOT RUN';handlesClosed=$false;pipes=@() }
        $operator = $null; $bridge = $null; $evidence = ''
        $started = [Diagnostics.Stopwatch]::StartNew()
        try {
            $delay = if ($name -in @('graceful','exited-metadata','suspended-exit-rejected')) { 80 } else { 15000 }
            $child = $job.Start($node, ('-e "setTimeout(()=>{},'+$delay+')"'), $here, $envs)
            if ($name -in @('exited-metadata','suspended-exit-rejected')) {
                $exitClock=[Diagnostics.Stopwatch]::StartNew()
                while(-not $job.RootExited($child)) { if($exitClock.ElapsedMilliseconds -ge 5000){throw 'Owned exit control timed out'};Start-Sleep -Milliseconds 5 }
                $rejected=$false
                try { $control.CheckInspection($child,($name -ceq 'suspended-exit-rejected')) } catch { $rejected=$true }
                Assert ($rejected -eq ($name -ceq 'suspended-exit-rejected')) 'Exited metadata acceptance boundary incorrect'
                if($name -ceq 'exited-metadata') {
                    Assert (@($job.Events | Where-Object Name -ceq 'owned-exit-before-metadata').Count -eq 1) 'Actual exited process did not reach native exit proof'
                    Assert (@($job.Members | Where-Object Role -ceq 'native-signaled-owned-member-metadata-unavailable').Count -eq 1) 'Exited identity not retained'
                }
            }
            if ($name -ceq 'runtime-failure') { $result.failure='synthetic-runtime-inspection-failed';$result.outcome='BLOCKED' }
            if ($name -ceq 'stop-file-failure') { $evidence=Join-Path $here 'intentionally-absent-control-directory' }
            if ($name -ceq 'operator-failure') {
                $operator=New-Object PSObject
                $operator | Add-Member ScriptMethod Status { param($text) throw 'synthetic-notification-failure' }
                $operator | Add-Member ScriptMethod StopWithin { param($clock) }
            }
            if ($name -ceq 'bridge-failure') {
                $bridge=New-Object PSObject
                $bridge | Add-Member ScriptMethod StopWithin { param($clock) throw 'synthetic-bridge-stop-failure' }
                $result.failure='synthetic-run-failure';$result.outcome='BLOCKED'
            }
            if ($name -ceq 'query-denied') {
                $job.UseDeniedQueryControl()
                $result.failure='synthetic-run-failure';$result.outcome='BLOCKED'
            }
            $shutdown = Complete-WorkDeskSupervisor -Job $control -Result $result -Operator $operator -Bridge $bridge -RuntimeEvidence $evidence
            $termination = @($job.Events | Where-Object Name -ceq 'owned-job-termination-requested')
            if ($name -cne 'query-denied') { Assert ($job.Closed -or $job.RootExited($child)) 'Owned child did not exit' }
            # RootExited requires an open retained process handle, so closed jobs use native closure evidence below.
            if ($name -ceq 'query-denied') {
                Assert ($termination.Count -eq 1) 'Denied inspection prevented owned termination'
                Assert ($result.cleanup -ceq 'FAILED / RETAIN EXACT ROOT') 'Denied verification incorrectly passed'
                Assert (-not $job.Closed) 'Unverified handles were disposed'
                Assert (@($result.nativeFailures | Where-Object nativeErrorCode -eq 5).Count -ge 1) 'Numeric native failure was lost'
                $job.RestoreQueryControl()
                $job.VerifyCleanup([Diagnostics.Stopwatch]::StartNew());$job.Dispose()
            } else {
                $expectedCleanup=if($name -ceq 'bridge-failure'){'FAILED / RETAIN EXACT ROOT'}else{'VERIFIED'}
                Assert ($result.cleanup -ceq $expectedCleanup -and $result.handlesClosed) 'Native/auxiliary cleanup status incorrect'
                Assert (@($result.pipes).Count -eq 2) 'Expected exactly two owned output pipes'
                Assert (@($result.pipes | Where-Object {-not $_.closed -or -not $_.eof -or -not $_.completed -or $_.readerError}).Count -eq 0) 'Post-disposal pipe proof failed'
                Assert ($termination.Count -eq $(if ($name -in @('graceful','exited-metadata','suspended-exit-rejected')) {0} else {1})) 'Unexpected force path'
                if ($name -in @('inspection-failure','runtime-failure','stop-file-failure','operator-failure','bridge-failure')) {
                    Assert ($result.outcome -ceq 'BLOCKED' -and [bool]$result.failure) 'Failed runtime became acceptance'
                }
                if ($name -ceq 'inspection-failure') {
                    Assert (@($result.nativeFailures | Where-Object nativeErrorCode -eq 5).Count -eq 1) 'Inspection native error not retained'
                }
            }
            Assert ($job.Closed) 'Final native handles not closed'
            Assert (@($job.Output() | Where-Object {-not $_.Closed -or -not $_.Eof -or -not $_.Completed}).Count -eq 0) 'Final pipes not closed'
            Assert (@($job.Events | Where-Object Name -ceq 'cleanup-eligible').Count -ge 1) 'Missing native cleanup proof'
            Assert ($started.ElapsedMilliseconds -lt 25000) 'Finite control bound exceeded'
            $cases += ,[pscustomobject]@{name=$name;pass=$true;runtimeOutcome=$result.outcome;cleanup=$result.cleanup;handlesClosed=$job.Closed;pipesClosed=2;forceRequests=$termination.Count;nativeErrors=@($result.nativeFailures | ForEach-Object nativeErrorCode);elapsedMilliseconds=$started.ElapsedMilliseconds;verificationMilliseconds=$shutdown.verificationMilliseconds;recoveredQueryControl=($name -ceq 'query-denied')}
        } finally {
            if (-not $job.Closed) {
                if ($name -ceq 'query-denied') { try {$job.RestoreQueryControl()} catch {} }
                $job.Force()
                if (-not $job.AwaitEmpty(5000,'test-emergency-close')) { throw 'Emergency owned job closure failed' }
                $job.VerifyCleanup([Diagnostics.Stopwatch]::StartNew());$job.Dispose()
            }
        }
    }
    foreach ($file in $sources) { Assert ((Get-FileHash -LiteralPath $file.FullName).Hash.ToLowerInvariant() -ceq $before[$file.Name]) 'Source drift during controls' }
    $report=[ordered]@{outcome='PASS';cases=$cases;assertions=$checks;nativeCompilation=$true;powershell=$PSVersionTable.PSVersion.ToString();sourceHashes=$before;browserStarted=$false;cryptoExecuted=$false;historicalWrites=$false;deletedFiles=0}
    $stream=[IO.File]::Open($ResultPath,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None)
    try {$bytes=(New-Object Text.UTF8Encoding($false)).GetBytes(($report|ConvertTo-Json -Depth 8 -Compress));$stream.Write($bytes,0,$bytes.Length)} finally {$stream.Dispose()}
    [pscustomobject]@{outcome=$report.outcome;cases=$cases.Count;assertions=$checks;nativeCompilation=$true;browserStarted=$false}|ConvertTo-Json -Compress
} finally { foreach($lease in $leases) {$lease.Dispose()} }
