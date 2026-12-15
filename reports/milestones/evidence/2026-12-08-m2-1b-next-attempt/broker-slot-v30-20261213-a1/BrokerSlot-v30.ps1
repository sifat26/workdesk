# Broker-slot receiver modeled on the inherited WorkDeskBrokerV5 write path.
# Standalone PowerShell contract only: it never writes to disk or controls a
# process. It is not the compiled C# broker; that execution remains unproven.
class BrokerSlot30 {
    [int] $OrdinaryLeft
    [int] $CleanupLeft
    [bool] $Attempted
    [bool] $Copied
    [bool] $Committed
    [bool] $StopAttempted
    [bool] $StopFailed
    [bool] $CleanupAttempted
    [bool] $CleanupFailed
    [bool] $ReceiptAttempted
    [bool] $ReceiptCommitted
    [bool] $ReceiptFailed
    [int] $SecondaryCount
    [Management.Automation.ErrorRecord] $PrimaryError
    [byte[]] $Bytes
    [byte[]] $Receipt
    hidden [scriptblock] $StopAction
    hidden [scriptblock] $CleanupAction

    BrokerSlot30([scriptblock] $StopAction, [scriptblock] $CleanupAction) {
        if ($null -eq $StopAction -or $null -eq $CleanupAction) { throw 'broker-callback30' }
        $this.StopAction = $StopAction
        $this.CleanupAction = $CleanupAction
        $this.OrdinaryLeft = 65536
        $this.CleanupLeft = 16384
    }

    [void] AddSecondary() {
        if ($this.SecondaryCount -lt 16) { $this.SecondaryCount++ }
    }

    # Slot rules mirror the inherited broker with the ordering defect corrected.
    # The inherited broker clones the input first (OutputBroker-integrated-v6.cs
    # line 112), then checks the declared slot (line 116), and charges only at
    # line 124. Here name/limit/size and aggregate reserve are all checked
    # BEFORE the retained copy is allocated or charged.
    # The input parameter is deliberately untyped so PowerShell cannot silently
    # coerce a hostile object[] into byte[] at binding. Type is checked below.
    [void] Commit([string] $Name, [object] $InputBytes, [int] $Limit, [bool] $Closure) {
        if ($Name -cnotin @('result','verify')) { throw 'broker-slot-name30' }
        if ($Limit -ne 1024 -and $Limit -ne 126) { throw 'broker-slot-limit30' }
        if ($Closure -isnot [bool]) { throw 'broker-slot-mode30' }
        if ($null -eq $InputBytes -or $InputBytes -isnot [byte[]]) { throw 'broker-input30' }
        if ($InputBytes.Length -gt $Limit -or $InputBytes.Length -lt 1) { throw 'broker-slot-size30' }
        $left = if ($Closure) { $this.CleanupLeft } else { $this.OrdinaryLeft }
        if ($InputBytes.Length -gt $left) { throw 'broker-slot-reserve30' }
        if ($Closure) { $this.CleanupLeft -= $InputBytes.Length }
        else { $this.OrdinaryLeft -= $InputBytes.Length }
        $copy = [byte[]]::new($InputBytes.Length)
        [Array]::Copy($InputBytes, $copy, $InputBytes.Length)
        $this.Copied = $true
        if ($Closure) { $this.Receipt = $copy; $this.ReceiptCommitted = $true }
        else { $this.Bytes = $copy; $this.Committed = $true }
    }

    [void] Stop() {
        if ($this.StopAttempted) { throw 'broker-stop-repeated30' }
        $this.StopAttempted = $true
        $null = & $this.StopAction
    }

    [void] Cleanup() {
        if ($this.CleanupAttempted) { throw 'broker-cleanup-repeated30' }
        $this.CleanupAttempted = $true
        $null = & $this.CleanupAction
    }
}

function Write-BrokerFailure30 {
    [CmdletBinding()]
    param($Sink, $State, $Primary)
    $ErrorActionPreference = 'Stop'
    if ($Primary -isnot [Management.Automation.ErrorRecord]) { throw 'broker-primary30' }
    if ($Sink -isnot [BrokerSlot30] -or -not [object]::ReferenceEquals($Sink.GetType(), [BrokerSlot30])) { throw 'broker-receiver30' }
    if ($Sink.Attempted) { throw 'broker-consumed30' }
    $Sink.Attempted = $true
    $Sink.PrimaryError = $Primary
    # Distinct name: PowerShell variables are case-insensitive, so a local
    # `$state` would overwrite the `$State` parameter under any spelling.
    $validated = $null
    try {
        try { $validated = Get-ValidatedState26 $State }
        catch { $Sink.AddSecondary() }
        if ($null -ne $validated) {
            $validated[0] = $true
            try {
                $bytes = Convert-BoundedJson26 $validated 1024
                $Sink.Commit('result', $bytes, 1024, $false)
            } catch {
                $Sink.AddSecondary()
                try {
                    $fallback = Get-BoundedFallback26 126
                    $Sink.Commit('result', $fallback, 126, $false)
                } catch { $Sink.AddSecondary() }
            }
        }
    } finally {
        # The inherited broker replaces the original error when its Stop call
        # fails (line 130 rethrows from inside the same catch). Here Stop and
        # Cleanup each have their own catch, so neither can supersede Primary.
        try { $Sink.Stop() }
        catch { $Sink.StopFailed = $true; $Sink.AddSecondary() }
        try { $Sink.Cleanup() }
        catch { $Sink.CleanupFailed = $true; $Sink.AddSecondary() }
        # Final receipt is serialized AFTER callbacks and therefore carries the
        # observed cleanup outcome instead of a pre-callback snapshot.
        if ($null -ne $validated) {
            $Sink.ReceiptAttempted = $true
            if ($Sink.CleanupFailed) { $validated[1] = 2 }
            $validated[2] = $Sink.SecondaryCount
            try {
                $receipt = Convert-BoundedJson26 $validated 1024
                $Sink.Commit('verify', $receipt, 1024, $true)
            } catch { $Sink.ReceiptFailed = $true; $Sink.AddSecondary() }
        }
    }
    $PSCmdlet.ThrowTerminatingError($Primary)
}
