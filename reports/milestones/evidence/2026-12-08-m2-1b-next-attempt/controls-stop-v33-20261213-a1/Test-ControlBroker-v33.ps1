$ErrorActionPreference = 'Stop'
Set-StrictMode -Version 2.0
$source = Join-Path $PSScriptRoot 'ControlBroker-v33.cs'
if (-not ('ControlBrokerV33' -as [type])) { Add-Type -Path $source -ErrorAction Stop }
$script:passed33 = 0; $script:failed33 = 0
$script:checks33 = [Collections.Generic.List[string]]::new()
function Check33($Name, [scriptblock] $Body) {
    try { & $Body; $script:passed33++; $script:checks33.Add($Name) }
    catch { $script:failed33++; Write-Output ('FAIL ' + $Name + ': ' + $_.Exception.Message + ' at ' + $_.ScriptStackTrace) }
}
function Eq33($Actual, $Expected) { if ($Actual -cne $Expected) { throw ('assert33: ' + [string]$Actual + ' ne ' + [string]$Expected) } }
function Unwrap33($ErrorRecord) {
    $e = $ErrorRecord.Exception
    if ($e -is [Management.Automation.MethodInvocationException] -and $null -ne $e.InnerException) { return $e.InnerException }
    return $e
}
function Reject33([scriptblock] $Body, [string] $Code) {
    $caught = $false
    try { $null = & $Body } catch { $caught = $true; $m = (Unwrap33 $_).Message; if ($m -cne $Code) { throw ('wrong-code33: ' + $m) } }
    if (-not $caught) { throw 'missing-rejection33' }
}
function New33 { return [ControlBrokerV33]::new() }

Check33 'compiled source defines the expected public contract' {
    $t = 'ControlBrokerV33' -as [type]
    Eq33 ($null -ne $t) $true
    Eq33 ($null -ne $t.GetMethod('ReserveControls')) $true
    Eq33 ($null -ne $t.GetMethod('WriteControl')) $true
    Eq33 ($null -ne $t.GetMethod('Write')) $true
    Eq33 ($null -ne $t.GetMethod('Stop')) $true
    Eq33 ($null -ne $t.GetProperty('EmergencySaved')) $true
}

Check33 'exact-2048 control allocation charges used and aggregates correctly' {
    $b = New33
    $b.ReserveControls([string[]]@('a', 'b', 'c'))
    Eq33 $b.ControlsCount 3
    Eq33 $b.ChargedCount 3
    Eq33 $b.Used 6144
    Eq33 $b.ChargedBytes('a') 2048
    Eq33 $b.RemainingCleanup 16384
}

Check33 'duplicate control names are refused before any charge' {
    $b = New33
    Reject33 {$b.ReserveControls([string[]]@('x', 'x'))} 'control-duplicate33'
    Eq33 $b.ChargedCount 0
    Eq33 $b.Used 0
}

Check33 'duplicate detection is case-insensitive like the inherited dictionary' {
    $b = New33
    Reject33 {$b.ReserveControls([string[]]@('Ctrl', 'CTRL'))} 'control-duplicate33'
    Eq33 $b.ChargedCount 0
}

Check33 'reserved, result, verify and empty names are refused' {
    $b = New33
    Reject33 {$b.ReserveControls([string[]]@('result'))} 'control-policy33'
    Reject33 {$b.ReserveControls([string[]]@('verify'))} 'control-policy33'
    Reject33 {$b.ReserveControls([string[]]@('emergency'))} 'control-policy33'
    Reject33 {$b.ReserveControls([string[]]@(''))} 'control-policy33'
    Reject33 {$b.ReserveControls([string[]]@('a', ''))} 'control-policy33'
    Eq33 $b.ChargedCount 0
    Eq33 $b.Used 0
}

Check33 'a control that is not yet reserved cannot be written' {
    $b = New33
    Reject33 {$b.WriteControl('never-reserved', [byte[]]::new(10))} 'control-allocation33'
    Eq33 $b.ChargedCount 0
}

Check33 'oversize control payload is refused without changing the reservation' {
    $b = New33
    $b.ReserveControls([string[]]@('c'))
    Reject33 {$b.WriteControl('c', [byte[]]::new(2049))} 'control-size33'
    Eq33 $b.Used 2048
    Eq33 $b.ChargedBytes('c') 2048
}

Check33 'control write records actual bytes without changing reservation accounting' {
    $b = New33
    $b.ReserveControls([string[]]@('c'))
    Eq33 $b.Used 2048
    $b.WriteControl('c', [byte[]]::new(64))
    Eq33 $b.ChargedBytes('c') 64
    Eq33 $b.Used 2048
    Eq33 $b.ChargedCount 1
}

Check33 'an already-reserved control cannot be reserved again' {
    $b = New33
    $b.ReserveControls([string[]]@('c'))
    Reject33 {$b.ReserveControls([string[]]@('c'))} 'control-policy33'
    Eq33 $b.Used 2048
}

Check33 'control aggregate cannot exceed the maximum' {
    $b = New33
    $batch = [string[]]@(1..1400 | ForEach-Object { 'ctrl-' + $_ })
    $b.ReserveControls($batch)
    Eq33 $b.ControlsCount 1400
    Eq33 $b.Used 2867200
    Reject33 {$b.ReserveControls([string[]]@(1..100 | ForEach-Object { 'more-' + $_ }))} 'control-aggregate33'
    Eq33 $b.ControlsCount 1400
    Eq33 $b.Used 2867200
}

Check33 'ordinary result write and repeated-name refusal' {
    $b = New33
    Reject33 {$b.Write('result', [byte[]]::new(0))} 'slot-size33'
    $b.Write('result', [byte[]]::new(300))
    Eq33 $b.Used 300
    Reject33 {$b.Write('result', [byte[]]::new(100))} 'slot-repeat33'
    Reject33 {$b.Write('verify', [byte[]]::new(100))} 'slot-name33'
    Eq33 $b.Used 300
}

Check33 'stop runs cleanup and normalizes its status' {
    $b = New33
    $b.Cleanup = { 'VERIFIED' }
    $b.Stop('synthetic-stop33')
    Eq33 $b.IsStopped $true
    Eq33 $b.CleanupStatus 'VERIFIED'
    Eq33 $b.EmergencySaved $true
    Eq33 $b.Reason 'synthetic-stop33'
}

Check33 'cleanup status outside the accepted set becomes FAILED' {
    $b = New33
    $b.Cleanup = { 'PARTIAL' }
    $b.Stop('x')
    Eq33 $b.CleanupStatus 'FAILED'
    Eq33 $b.EmergencySaved $true
}

Check33 'cleanup exception becomes FAILED' {
    $b = New33
    $b.Cleanup = { throw [ApplicationException]::new('boom33') }
    $b.Stop('x')
    Eq33 $b.CleanupStatus 'FAILED'
    Eq33 $b.EmergencySaved $true
}

Check33 'null cleanup is treated as NO RUNTIME STARTED' {
    $b = New33
    $b.Stop('x')
    Eq33 $b.CleanupStatus 'NO RUNTIME STARTED'
    Eq33 $b.EmergencySaved $true
}

Check33 'receipt is refused if a lease is already present' {
    $b = New33
    $b.Cleanup = { 'VERIFIED' }
    $b.EmergencyLeasePresent = $true
    Reject33 {$b.Stop('x')} 'reserved-receipt33'
    Eq33 $b.EmergencySaved $false
    Eq33 $b.CleanupStatus 'VERIFIED'
}

Check33 'receipt is refused when used plus receipt exceeds the maximum' {
    $b = New33
    $b.Cleanup = { 'VERIFIED' }
    $b.ReserveControls([string[]]@('a'))
    # used is 2048; lowering the maximum to exactly 2048 makes any positive
    # receipt length push used+receipt>maximum, so the branch is always reached.
    $b.Maximum = 2048
    Reject33 {$b.Stop('x')} 'reserved-receipt33'
    Eq33 $b.EmergencySaved $false
}

Check33 'receipt bytes stay within the emergency limit and charge cleanup' {
    $b = New33
    $b.Cleanup = { 'VERIFIED' }
    $b.Stop('writer-refused')
    Eq33 $b.EmergencySaved $true
    Eq33 ($b.Used -le 4096) $true
    Eq33 ($b.RemainingCleanup -lt 16384) $true
    Eq33 ($b.Used -gt 0) $true
}

Check33 'a second stop does not double-write or change the reason' {
    $b = New33
    $b.Cleanup = { 'VERIFIED' }
    $b.Stop('first')
    $usedAfterFirst = $b.Used
    $b.Stop('second')
    Eq33 $b.Used $usedAfterFirst
    Eq33 $b.Reason 'first'
    Eq33 $b.EmergencySaved $true
}

Check33 'writes are latched after a successful stop' {
    $b = New33
    $b.Cleanup = { 'VERIFIED' }
    $b.Stop('latched')
    Reject33 {$b.Write('result', [byte[]]::new(10))} 'stopped-latch33'
    Reject33 {$b.ReserveControls([string[]]@('z'))} 'stopped-latch33'
    Reject33 {$b.WriteControl('z', [byte[]]::new(10))} 'stopped-latch33'
}

Check33 'funding refusal happens before the receipt is written' {
    $b = New33
    $b.Cleanup = { 'VERIFIED' }
    $b.Raw = { 200 * 1024 * 1024 }
    Reject33 {$b.Stop('x')} 'reserve-funding33'
    Eq33 $b.EmergencySaved $false
}

[ordered]@{version=33;passed=$script:passed33;failed=$script:failed33;checks=$script:checks33.ToArray();compiled=$true;sourceSha256=(Get-FileHash -LiteralPath $source -Algorithm SHA256).Hash.ToLowerInvariant();runtime='in-memory control only';browserStarted=$false;fullSourceAttestation=$false;allDiagnosticSinksBounded=$false;runtimeAuthorized=$false;runnableCandidate=$false} | ConvertTo-Json -Depth 4 -Compress
if ($script:failed33) { exit 1 }
