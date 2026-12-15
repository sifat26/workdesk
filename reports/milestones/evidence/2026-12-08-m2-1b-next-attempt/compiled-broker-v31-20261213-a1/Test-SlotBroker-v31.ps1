$ErrorActionPreference = 'Stop'
Set-StrictMode -Version 2.0
$source = Join-Path $PSScriptRoot 'SlotBroker-v31.cs'
$script:passed31 = 0; $script:failed31 = 0
$script:checks31 = [Collections.Generic.List[string]]::new()
function Check31($Name, [scriptblock] $Body) {
    try { & $Body; $script:passed31++; $script:checks31.Add($Name) }
    catch { $script:failed31++; Write-Output ('FAIL ' + $Name + ': ' + $_.Exception.Message + ' at ' + $_.ScriptStackTrace) }
}
function Eq31($Actual, $Expected) { if ($Actual -cne $Expected) { throw ('assert31: ' + [string]$Actual + ' ne ' + [string]$Expected) } }
# PowerShell wraps .NET method exceptions in MethodInvocationException; the
# actual contract exception is its InnerException.
function Unwrap31($ErrorRecord) {
    $e = $ErrorRecord.Exception
    if ($e -is [Management.Automation.MethodInvocationException] -and $null -ne $e.InnerException) { return $e.InnerException }
    return $e
}
function Reject31([scriptblock] $Body, [string] $Code) {
    $caught = $false
    try { $null = & $Body } catch { $caught = $true; $m = (Unwrap31 $_).Message; if ($m -cne $Code) { throw ('wrong-code31: ' + $m) } }
    if (-not $caught) { throw 'missing-rejection31' }
}
# Compile the exact pinned source; any compiler error fails the run.
if (-not ('WorkDeskSlotV31' -as [type])) {
    Add-Type -Path $source -ErrorAction Stop
}
function New31([scriptblock] $Stop, [scriptblock] $Cleanup) {
    $b = [WorkDeskSlotV31]::new()
    $b.StopAction = $Stop
    $b.CleanupAction = $Cleanup
    return $b
}
$payload = [byte[]]::new(300)

Check31 'compiled source defines the expected public contract' {
    $t = 'WorkDeskSlotV31' -as [type]
    Eq31 ($null -ne $t) $true
    Eq31 ($null -ne $t.GetMethod('Commit')) $true
    Eq31 ($null -ne $t.GetMethod('WriteFailure')) $true
    Eq31 ($null -ne $t.GetProperty('RemainingOrdinary')) $true
    Eq31 ($null -ne $t.GetProperty('RemainingCleanup')) $true
}
Check31 'valid commit charges slots and retains a real copy' {
    $b = New31 {} {}
    $b.Commit('result', $payload, 1024, $false)
    Eq31 $b.Copies 1
    Eq31 $b.RemainingOrdinary (65536 - 300)
    Eq31 $b.RemainingCleanup 16384
}
Check31 'oversize and empty payloads reject before any copy' {
    $b = New31 {} {}
    Reject31 {$b.Commit('result', [byte[]]::new(1025), 1024, $false)} 'slot-size31'
    Reject31 {$b.Commit('result', [byte[]]::new(0), 1024, $false)} 'slot-size31'
    Eq31 $b.Copies 0
    Eq31 $b.RemainingOrdinary 65536
}
Check31 'slot name and limit reject before any copy' {
    $b = New31 {} {}
    Reject31 {$b.Commit('other', $payload, 1024, $false)} 'slot-name31'
    Reject31 {$b.Commit('RESULT', $payload, 1024, $false)} 'slot-name31'
    Reject31 {$b.Commit('result', $payload, 2048, $false)} 'slot-limit31'
    Eq31 $b.Copies 0
}
Check31 'null and aggregate reserve reject before copy' {
    $b = New31 {} {}
    Reject31 {$b.Commit('result', $null, 1024, $false)} 'slot-input31'
    Eq31 $b.Copies 0
    # Per-call limits are 1024/126, so the 65536 ordinary budget drains in
    # 64 exactly-sized calls; the 65th must reject on reserve, not size.
    $full = [byte[]]::new(1024)
    for ($i = 0; $i -lt 64; $i++) { $b.Commit('result', $full, 1024, $false) }
    Eq31 $b.Copies 64
    Eq31 $b.RemainingOrdinary 0
    Reject31 {$b.Commit('result', $full, 1024, $false)} 'slot-reserve31'
    Eq31 $b.Copies 64
}
Check31 'ordinary and cleanup slots are independent' {
    $b = New31 {} {}
    $b.Commit('result', [byte[]]::new(1020), 1024, $false)
    $b.Commit('verify', [byte[]]::new(126), 126, $true)
    Eq31 $b.Copies 2
    Eq31 $b.RemainingOrdinary (65536 - 1020)
    Eq31 $b.RemainingCleanup (16384 - 126)
}
Check31 'primary exception object is rethrown even when Stop fails' {
    $primary = [InvalidOperationException]::new('synthetic-primary31')
    $b = New31 { throw [ApplicationException]::new('synthetic-stop31') } { 'VERIFIED' }
    $caught = $null
    try { $b.WriteFailure($primary, $payload) } catch { $caught = $_ }
    if ($null -eq $caught) { throw 'not-thrown31' }
    Eq31 ([object]::ReferenceEquals((Unwrap31 $caught), $primary)) $true
    Eq31 $b.StopThrew $true
    Eq31 $b.StopAttempts 1
    Eq31 $b.CleanupAttempts 1
    Eq31 $b.LastReceipt.Cleanup 'VERIFIED'
    Eq31 $b.LastReceipt.PrimaryPreserved $true
}
Check31 'primary exception is rethrown when Cleanup fails after Stop' {
    $primary = [InvalidOperationException]::new('synthetic-primary31b')
    $b = New31 {} { throw [ApplicationException]::new('synthetic-cleanup31') }
    $caught = $null
    try { $b.WriteFailure($primary, $payload) } catch { $caught = $_ }
    Eq31 ([object]::ReferenceEquals((Unwrap31 $caught), $primary)) $true
    Eq31 $b.CleanupThrew $true
    Eq31 $b.LastReceipt.Cleanup 'FAILED'
    Eq31 $b.Secondary.Contains('cleanup-failure') $true
}
Check31 'all stop and cleanup combinations preserve the original exception' {
    foreach ($stop in @($false, $true)) {
        foreach ($clean in @($false, $true)) {
            $primary = [InvalidOperationException]::new('synthetic-primary31c')
            $s = if ($stop) { { throw [ApplicationException]::new('s') } } else { {} }
            $c = if ($clean) { { throw [ApplicationException]::new('c') } } else { { 'VERIFIED' } }
            $b = New31 $s $c
            $caught = $null
            try { $b.WriteFailure($primary, $payload) } catch { $caught = $_ }
            Eq31 ([object]::ReferenceEquals((Unwrap31 $caught), $primary)) $true
            Eq31 $b.StopThrew $stop
            Eq31 $b.CleanupThrew $clean
            Eq31 $b.StopAttempts 1
            Eq31 $b.CleanupAttempts 1
            Eq31 $b.LastReceipt.Cleanup $(if ($clean) { 'FAILED' } else { 'VERIFIED' })
        }
    }
}
Check31 'cleanup status outside the accepted set becomes FAILED' {
    $b = New31 {} { 'PARTIAL' }
    $primary = [InvalidOperationException]::new('synthetic-primary31d')
    try { $b.WriteFailure($primary, $payload) } catch {}
    Eq31 $b.LastReceipt.Cleanup 'FAILED'
    Eq31 $b.CleanupThrew $false
}
Check31 'receipt is written after callbacks with observed outcome and counts' {
    $b = New31 { throw [ApplicationException]::new('s') } { throw [ApplicationException]::new('c') }
    $primary = [InvalidOperationException]::new('synthetic-primary31e')
    try { $b.WriteFailure($primary, $payload) } catch {}
    $r = $b.LastReceipt
    Eq31 ($null -ne $r) $true
    Eq31 $r.Outcome 'BLOCKED'
    Eq31 $r.Cleanup 'FAILED'
    Eq31 $r.PrimaryPreserved $true
    Eq31 $r.Secondary $b.Secondary.Count
    Eq31 ($b.Secondary.Count -ge 2) $true
}
Check31 'oversized result is refused inside WriteFailure without losing primary' {
    $primary = [InvalidOperationException]::new('synthetic-primary31f')
    $b = New31 {} { 'NO RUNTIME STARTED' }
    $caught = $null
    try { $b.WriteFailure($primary, [byte[]]::new(5000)) } catch { $caught = $_ }
    Eq31 ([object]::ReferenceEquals((Unwrap31 $caught), $primary)) $true
    Eq31 $b.Copies 0
    Eq31 $b.Secondary.Contains('serialization-failure') $true
    Eq31 $b.LastReceipt.Cleanup 'NO RUNTIME STARTED'
}
Check31 'null primary rejects before any callback or copy' {
    $b = New31 { throw [ApplicationException]::new('s') } { throw [ApplicationException]::new('c') }
    $caught = $null
    try { $b.WriteFailure($null, $payload) } catch { $caught = $_ }
    Eq31 ($null -ne $caught) $true
    Eq31 ((Unwrap31 $caught).GetType().FullName) 'System.ArgumentNullException'
    Eq31 $b.StopAttempts 0
    Eq31 $b.CleanupAttempts 0
    Eq31 $b.Copies 0
}
# Observed binder behavior: PowerShell converts object[]/int[] to a fresh
# byte[] before C# sees it, so no out-of-range int reaches the contract.
# The honest checks are the in-range conversion and the out-of-range reject.
Check31 'in-range int array coerces to a charged byte copy' {
    $b = New31 {} {}
    $b.Commit('result', [object[]]@(65, 66), 1024, $false)
    Eq31 $b.Copies 1
    Eq31 $b.RemainingOrdinary (65536 - 2)
}
Check31 'out-of-range int array rejects before any copy' {
    $b = New31 {} {}
    $caught = $false
    try { $b.Commit('result', [object[]]@(65, 300), 1024, $false) } catch { $caught = $true }
    Eq31 $caught $true
    Eq31 $b.Copies 0
    Eq31 $b.RemainingOrdinary 65536
}
[ordered]@{version=31;passed=$script:passed31;failed=$script:failed31;checks=$script:checks31.ToArray();compiled=$true;sourceSha256=(Get-FileHash -LiteralPath $source -Algorithm SHA256).Hash.ToLowerInvariant();runtime='in-memory control only';browserStarted=$false;fullSourceAttestation=$false;allDiagnosticSinksBounded=$false;runtimeAuthorized=$false;runnableCandidate=$false} | ConvertTo-Json -Depth 4 -Compress
if ($script:failed31) { exit 1 }
