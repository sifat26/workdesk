Set-StrictMode -Version 2.0

function Get-WorkDeskNativeFailure {
    param([Parameter(Mandatory=$true)][Exception]$Exception)
    $current = $Exception
    for ($depth = 0; $current -and $depth -lt 8; $depth++) {
        if ($current -is [ComponentModel.Win32Exception]) {
            [pscustomobject]@{ type=$current.GetType().FullName; nativeErrorCode=$current.NativeErrorCode; message=$current.Message }
        }
        $current = $current.InnerException
    }
}

function Add-WorkDeskCleanupFailure {
    param([Collections.IDictionary]$Result, [string]$Stage, [Exception]$Exception)
    $Result.secondaryFailures += ,($Stage + ': ' + $Exception.ToString())
    $Result.nativeFailures += @(Get-WorkDeskNativeFailure $Exception)
    if (-not $Result.failure) { $Result.failure = $Stage + ': ' + $Exception.Message }
    # Cleanup diagnostics cannot turn a failed run into acceptance.
    $Result.outcome = 'BLOCKED'
}

function Complete-WorkDeskSupervisor {
    param(
        [Parameter(Mandatory=$true)]$Job,
        [Parameter(Mandatory=$true)][Collections.IDictionary]$Result,
        [AllowNull()]$Bridge = $null,
        [AllowNull()]$Operator = $null,
        [string]$BridgeName = '',
        [string]$RuntimeEvidence = '',
        [Parameter(Mandatory=$true)][WorkDeskBrokerV5]$EvidenceBroker,
        [scriptblock]$VerifyListeners = { param($shared) }
    )
    $Result.nativeFailures = @()
    $Result.cleanup = 'FAILED / RETAIN EXACT ROOT'
    $Result.handlesClosed = $false
    $bridgeSnapshots = @()
    $verified = $false
    $auxiliarySettled = $true

    # Notification and stop-file failures must never prevent owned-job termination.
    if ($Operator) {
        try { $Operator.Status('Closing the owned test run within existing shutdown deadlines.') }
        catch { Add-WorkDeskCleanupFailure $Result 'operator-notification' $_.Exception }
    }
    if ($RuntimeEvidence) {
        try { $EvidenceBroker.WriteClosure('host-budget-v5-stop',[Text.Encoding]::UTF8.GetBytes('stop')) }
        catch { Add-WorkDeskCleanupFailure $Result 'stop-file' $_.Exception }
    }

    $force = [bool]$Result.failure
    if (-not $force) {
        try { $force = -not $Job.AwaitEmpty(10000, 'browser-graceful-close') }
        catch {
            Add-WorkDeskCleanupFailure $Result 'graceful-inspection' $_.Exception
            $force = $true
        }
    }
    if ($force) {
        try {
            # The retained native job handle is the authority. Never signal a saved PID.
            $Job.Force()
            if (-not $Job.AwaitEmpty(5000, 'browser-failure-forced-close')) {
                throw 'Owned job did not close within the existing forced phase'
            }
        } catch { Add-WorkDeskCleanupFailure $Result 'forced-closure' $_.Exception }
    }

    $shared = [Diagnostics.Stopwatch]::StartNew()
    if ($Bridge) {
        try {
            $Bridge.StopWithin($shared)
            $bridgeSnapshots += ,[pscustomobject]@{ name=$BridgeName; failure=$Bridge.Failure; acknowledged=$Bridge.Acknowledged; completed=$Bridge.Completed; events=$Bridge.Events; elapsedMilliseconds=$Bridge.ElapsedMilliseconds }
        } catch { $auxiliarySettled=$false; Add-WorkDeskCleanupFailure $Result 'bridge-stop' $_.Exception }
    }
    if ($Operator) {
        try { $Operator.StopWithin($shared) }
        catch { $auxiliarySettled=$false; Add-WorkDeskCleanupFailure $Result 'operator-stop' $_.Exception }
    }
    try {
        $Job.VerifyCleanup($shared)
        & $VerifyListeners $shared
        if ($shared.ElapsedMilliseconds -ge 5000) { throw 'Shared verification deadline exceeded' }
        $verified = $true
    } catch { Add-WorkDeskCleanupFailure $Result 'native-verification' $_.Exception }

    if ($verified) {
        try {
            $Job.Dispose()
            $Result.handlesClosed = $Job.Closed
            if (-not $Result.handlesClosed) { throw 'Owned job handles did not close' }
            # Output() is a snapshot: obtain it AFTER Dispose closes the pipe streams.
            $Result.pipes = @($Job.Output() | ForEach-Object {
                [pscustomobject]@{ name=$_.Name; bytes=$_.Bytes; eof=$_.Eof; completed=$_.Completed; readerError=$_.ReaderError; closed=$_.Closed; textRetained=$false }
            })
            if (@($Result.pipes | Where-Object { -not $_.eof -or -not $_.completed -or -not $_.closed -or $_.readerError }).Count) {
                throw 'Owned pipe closure was not verified'
            }
            if ($auxiliarySettled) { $Result.cleanup = 'VERIFIED' }
        } catch { Add-WorkDeskCleanupFailure $Result 'handle-pipe-disposal' $_.Exception }
    }
    # A separate successful shutdown does not erase a failed runtime or cleanup step.
    if ($Result.failure) { $Result.outcome = 'BLOCKED' }
    [pscustomobject]@{ bridges=$bridgeSnapshots; verificationMilliseconds=$shared.ElapsedMilliseconds }
}
