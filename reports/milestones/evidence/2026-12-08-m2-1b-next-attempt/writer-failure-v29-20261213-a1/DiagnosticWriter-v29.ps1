# Diagnostic result failure route only. This receiver retains bytes in memory;
# it is not an adapter for the inherited filesystem/native broker.
class DiagnosticSink29 {
    [int] $OrdinaryUsed
    [int] $CleanupUsed
    [bool] $Attempted
    [bool] $Reserved
    [bool] $Committed
    [bool] $Fallback
    [bool] $StopAttempted
    [bool] $StopFailed
    [bool] $CleanupAttempted
    [bool] $CleanupFailed
    [bool] $SerializationFailed
    [bool] $WriteFailed
    [bool] $ReservationFailed
    [int] $SecondaryCount
    [Management.Automation.ErrorRecord] $PrimaryError
    [object[]] $State
    [byte[]] $Bytes
    # Trusted owner callbacks, not content supplied by a diagnostic producer.
    hidden [scriptblock] $StopAction
    hidden [scriptblock] $CleanupAction

    DiagnosticSink29([scriptblock] $StopAction, [scriptblock] $CleanupAction) {
        if ($null -eq $StopAction -or $null -eq $CleanupAction) { throw 'writer-callback29' }
        $this.StopAction = $StopAction
        $this.CleanupAction = $CleanupAction
    }

    [void] Reserve() {
        if ($this.Reserved -or $this.OrdinaryUsed -lt 0 -or $this.CleanupUsed -lt 0 -or
            $this.OrdinaryUsed -gt 64512 -or $this.CleanupUsed -gt 16258) { throw 'writer-reservation29' }
        # Charge full 1,024 + 126 maxima before validation, projection or encoding.
        $this.OrdinaryUsed += 1024
        $this.CleanupUsed += 126
        $this.Reserved = $true
    }

    [void] Commit([byte[]] $InputBytes, [bool] $IsFallback) {
        $limit = 1024
        if ($IsFallback) { $limit = 126 }
        if (-not $this.Reserved -or $this.Committed -or $null -eq $InputBytes -or
            $InputBytes.Length -gt $limit -or $InputBytes.Length -lt 1) { throw 'writer-commit29' }
        # This class receives only bytes returned by the pinned finite encoder.
        # Validate before copying, unlike the inherited broker's pre-check Clone.
        $copy = [byte[]]::new($InputBytes.Length)
        [Array]::Copy($InputBytes, $copy, $InputBytes.Length)
        $this.Bytes = $copy
        $this.Fallback = $IsFallback
        $this.Committed = $true
    }

    [void] AddSecondary() {
        if ($this.SecondaryCount -lt 16) { $this.SecondaryCount++ }
        if ($null -ne $this.State) {
            if ($this.State[2] -eq 16) { $this.State[3] = $true } else { $this.State[2]++ }
        }
    }

    [void] Stop() {
        if ($this.StopAttempted) { throw 'writer-stop-repeated29' }
        $this.StopAttempted = $true
        $null = & $this.StopAction
    }

    [void] Cleanup() {
        if ($this.CleanupAttempted) { throw 'writer-cleanup-repeated29' }
        $this.CleanupAttempted = $true
        $null = & $this.CleanupAction
        # Completion of a callback does not establish native cleanup acceptance.
    }
}

function Write-DiagnosticFailure29 {
    [CmdletBinding()]
    param($Sink, $State, $Primary)
    $ErrorActionPreference = 'Stop'
    if ($Primary -isnot [Management.Automation.ErrorRecord]) { throw 'writer-primary29' }
    if ($Sink -isnot [DiagnosticSink29] -or
        -not [object]::ReferenceEquals($Sink.GetType(), [DiagnosticSink29])) { throw 'writer-receiver29' }
    if ($Sink.Attempted) { throw 'writer-consumed29' }
    $Sink.Attempted = $true
    # Keep the exact incoming ErrorRecord; never stringify, project or serialize it.
    $Sink.PrimaryError = $Primary
    $bytes = $null
    $fallback = $false
    try {
        try { $Sink.Reserve() }
        catch { $Sink.ReservationFailed = $true; $Sink.AddSecondary() }
        if ($Sink.Reserved) {
            try {
                $Sink.State = Get-ValidatedState26 $State
                # The caller supplied a caught primary error. Do not allow its
                # presence to disappear because the producer's summary bit is false.
                $Sink.State[0] = $true
                $bytes = Convert-BoundedJson26 $Sink.State 1024
            } catch {
                $Sink.SerializationFailed = $true
                $Sink.AddSecondary()
                $fallback = $true
                try { $bytes = Get-BoundedFallback26 126 }
                catch { $Sink.AddSecondary() }
            }
            if ($null -ne $bytes) {
                try { $Sink.Commit($bytes, $fallback) }
                catch { $Sink.WriteFailed = $true; $Sink.AddSecondary() }
            }
        }
    } finally {
        # A Stop failure must not skip cleanup or supersede PrimaryError.
        try { $Sink.Stop() }
        catch { $Sink.StopFailed = $true; $Sink.AddSecondary() }
        try { $Sink.Cleanup() }
        catch {
            $Sink.CleanupFailed = $true
            if ($null -ne $Sink.State) { $Sink.State[1] = 2 }
            $Sink.AddSecondary()
        }
    }
    # PowerShell can wrap the ErrorRecord at a function boundary. The retained
    # record is reference-identical; terminating output preserves its exception,
    # error ID, category and target, verified independently by the caller tests.
    $PSCmdlet.ThrowTerminatingError($Primary)
}
