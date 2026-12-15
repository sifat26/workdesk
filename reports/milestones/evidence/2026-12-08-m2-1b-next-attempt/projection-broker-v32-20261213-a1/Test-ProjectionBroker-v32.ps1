$ErrorActionPreference = 'Stop'
Set-StrictMode -Version 2.0
$base = Split-Path $PSScriptRoot -Parent
$slice = Join-Path $base 'guarded-integration-v28-20261212-a1/FiniteSlice-v28.ps1'
if ((Get-FileHash -LiteralPath $slice).Hash.ToLowerInvariant() -cne '8b974efadd59c005ad10b4d4801f630d04c54eba1ce405669dc233f267df3ce1') { throw 'slice-pin32' }
# Pinned pure definitions only; this import builds no candidate and writes nothing.
. $slice
$source = Join-Path $PSScriptRoot 'ProjectionBroker-v32.cs'
if (-not ('WorkDeskProjectionV32' -as [type])) { Add-Type -Path $source -ErrorAction Stop }
$script:passed32 = 0; $script:failed32 = 0; $script:parity32 = 0
$script:checks32 = [Collections.Generic.List[string]]::new()
function Check32($Name, [scriptblock] $Body) {
    try { & $Body; $script:passed32++; $script:checks32.Add($Name) }
    catch { $script:failed32++; Write-Output ('FAIL ' + $Name + ': ' + $_.Exception.Message + ' at ' + $_.ScriptStackTrace) }
}
function Eq32($Actual, $Expected) { if ($Actual -cne $Expected) { throw ('assert32: ' + [string]$Actual + ' ne ' + [string]$Expected) } }
function Unwrap32($ErrorRecord) {
    $e = $ErrorRecord.Exception
    if ($e -is [Management.Automation.MethodInvocationException] -and $null -ne $e.InnerException) { return $e.InnerException }
    return $e
}
function Reject32([scriptblock] $Body, [string] $Code) {
    $caught = $false
    try { $null = & $Body } catch { $caught = $true; $m = (Unwrap32 $_).Message; if ($m -cne $Code) { throw ('wrong-code32: ' + $m) } }
    if (-not $caught) { throw 'missing-rejection32' }
}
function State32 {
    param($Primary = $false, $Cleanup = 0, $Secondary = 0, $Overflow = $false, $Normal = 0, $Failure = 0,
          $Closed = $false, $Started = $false, $Roots = 0, $Exclusive = $false, $Members = 0, $Events = 0)
    return ,([object[]]@([bool]$Primary, [int]$Cleanup, [int]$Secondary, [bool]$Overflow, [int]$Normal, [int]$Failure,
        [bool]$Closed, [bool]$Started, [int]$Roots, [bool]$Exclusive, [int]$Members, [int]$Events))
}
function New32([scriptblock] $Stop, [scriptblock] $Cleanup) {
    $b = [WorkDeskProjectionV32]::new()
    $b.StopAction = $Stop
    $b.CleanupAction = $Cleanup
    return $b
}

Check32 'compiled source defines the expected public contract' {
    $t = 'WorkDeskProjectionV32' -as [type]
    Eq32 ($null -ne $t) $true
    Eq32 ($null -ne $t.GetMethod('Commit')) $true
    Eq32 ($null -ne $t.GetMethod('WriteProjection')) $true
    Eq32 ($null -ne $t.GetMethod('WriteFailure')) $true
    Eq32 ($null -ne $t.GetMethod('ValidateState')) $true
}

# The decisive check: compiled output must be byte-identical to the pinned
# PowerShell projection for every representative state, not merely valid JSON.
Check32 'compiled projection matches the pinned v28 bytes exactly' {
    $cases = @(
        (State32),
        (State32 -Primary $true -Cleanup 2 -Secondary 16 -Overflow $true -Normal 84 -Failure 9 -Closed $true -Started $true -Roots 128 -Exclusive $true -Members 128 -Events 32),
        (State32 -Primary $true -Cleanup 1 -Secondary 7 -Normal 3 -Failure 2 -Roots 5 -Members 12 -Events 4),
        (State32 -Cleanup 2 -Secondary 1 -Normal 84 -Failure 0 -Events 1),
        (State32 -Secondary 16 -Overflow $true -Members 128 -Roots 128),
        (State32 -Primary $true -Cleanup 1 -Normal 1)
    )
    foreach ($state in $cases) {
        $expected = Convert-BoundedJson26 $state 1024
        $b = New32 {} { 'VERIFIED' }
        $b.WriteProjection($state, 1024, 126)
        $actual = $b.LastProjected
        Eq32 $actual.Length $expected.Length
        $same = $true
        for ($i = 0; $i -lt $expected.Length; $i++) { if ($actual[$i] -ne $expected[$i]) { $same = $false; break } }
        Eq32 $same $true
        $script:parity32++
    }
}

Check32 'compiled fallback matches the pinned 126-byte fallback exactly' {
    $expected = Get-BoundedFallback26 126
    $actual = [WorkDeskProjectionV32]::Fallback()
    Eq32 $expected.Length 126
    Eq32 $actual.Length $expected.Length
    $same = $true
    for ($i = 0; $i -lt $expected.Length; $i++) { if ($actual[$i] -ne $expected[$i]) { $same = $false; break } }
    Eq32 $same $true
}

Check32 'sweep of states agrees with the pinned projection in length and bytes' {
    $checked = 0
    foreach ($cleanup in 0..2) {
        foreach ($secondary in 0..16) {
            foreach ($roots in @(0, 1, 128)) {
                $over = ($secondary -eq 16)
                $state = State32 -Primary $true -Cleanup $cleanup -Secondary $secondary -Overflow $over -Normal 84 -Failure 9 -Roots $roots -Members 128 -Events 32
                $expected = Convert-BoundedJson26 $state 1024
                $b = New32 {} { 'VERIFIED' }
                $b.WriteProjection($state, 1024, 126)
                Eq32 $b.LastProjected.Length $expected.Length
                $same = $true
                for ($i = 0; $i -lt $expected.Length; $i++) { if ($b.LastProjected[$i] -ne $expected[$i]) { $same = $false; break } }
                Eq32 $same $true
                $checked++
            }
        }
    }
    Eq32 $checked 153
    $script:parity32 += $checked
}

Check32 'repeated name is refused before any clone or charge' {
    $b = New32 {} {}
    $b.Commit('result', [byte[]]::new(10), 1024, $false)
    Eq32 $b.Copies 1
    Eq32 $b.ChargedCount 1
    $usedAfterFirst = $b.Used
    Reject32 {$b.Commit('result', [byte[]]::new(10), 1024, $false)} 'slot-repeat32'
    Eq32 $b.Copies 1
    Eq32 $b.Used $usedAfterFirst
    Eq32 $b.RemainingOrdinary (65536 - 10)
    Eq32 $b.ChargedBytes('result') 10
}

Check32 'repeated name refusal is case-insensitive like the inherited dictionary' {
    $b = New32 {} {}
    $b.Commit('result', [byte[]]::new(5), 1024, $false)
    Reject32 {$b.Commit('RESULT', [byte[]]::new(5), 1024, $false)} 'slot-repeat32'
    Eq32 $b.ChargedCount 1
    Eq32 $b.Copies 1
}

Check32 'repeated verify slot is refused independently of result' {
    $b = New32 {} {}
    $b.Commit('verify', [byte[]]::new(3), 126, $true)
    Reject32 {$b.Commit('verify', [byte[]]::new(3), 126, $true)} 'slot-repeat32'
    Eq32 $b.RemainingCleanup (16384 - 3)
    Eq32 $b.Copies 1
}

Check32 'repeated projection is refused before projection work' {
    $b = New32 {} { 'VERIFIED' }
    $state = State32 -Primary $true -Cleanup 1
    $b.WriteProjection($state, 1024, 126)
    $projections = $b.Projections
    Reject32 {$b.WriteProjection($state, 1024, 126)} 'slot-repeat32'
    Eq32 $b.Projections $projections
    Eq32 $b.RemainingOrdinary (65536 - 1024)
    Eq32 $b.RemainingCleanup (16384 - 126)
}

Check32 'state shape and types reject before reservation or projection' {
    $b = New32 {} {}
    Reject32 {$b.WriteProjection([object[]]@(1, 2, 3), 1024, 126)} 'state-shape32'
    Reject32 {$b.WriteProjection($null, 1024, 126)} 'state-shape32'
    $bad = State32
    $bad[0] = 'not-a-bool'
    Reject32 {$b.WriteProjection($bad, 1024, 126)} 'state-type32'
    $bad2 = State32
    $bad2[4] = '84'
    Reject32 {$b.WriteProjection($bad2, 1024, 126)} 'state-type32'
    Eq32 $b.Projections 0
    Eq32 $b.RemainingOrdinary 65536
    Eq32 $b.ChargedCount 0
}

Check32 'out-of-range and inconsistent states reject before reservation' {
    $b = New32 {} {}
    Reject32 {$b.WriteProjection((State32 -Cleanup 3), 1024, 126)} 'state-range32'
    Reject32 {$b.WriteProjection((State32 -Secondary 17), 1024, 126)} 'state-range32'
    Reject32 {$b.WriteProjection((State32 -Normal 85), 1024, 126)} 'state-range32'
    Reject32 {$b.WriteProjection((State32 -Failure 10), 1024, 126)} 'state-range32'
    Reject32 {$b.WriteProjection((State32 -Roots 129), 1024, 126)} 'state-range32'
    Reject32 {$b.WriteProjection((State32 -Members 129), 1024, 126)} 'state-range32'
    Reject32 {$b.WriteProjection((State32 -Events 33), 1024, 126)} 'state-range32'
    # The pinned rule is one-directional: overflow true requires secondary 16.
    # Secondary 16 with overflow false is valid and must NOT be rejected.
    Reject32 {$b.WriteProjection((State32 -Secondary 3 -Overflow $true), 1024, 126)} 'state-overflow32'
    Eq32 $b.Projections 0
    Eq32 $b.RemainingOrdinary 65536
}

Check32 'slot name, closure flag and limit must agree' {
    $b = New32 {} { 'VERIFIED' }
    Reject32 {$b.Commit('result', [byte[]]::new(8), 1024, $true)} 'slot-closure32'
    Reject32 {$b.Commit('verify', [byte[]]::new(8), 126, $false)} 'slot-closure32'
    Reject32 {$b.Commit('result', [byte[]]::new(8), 126, $false)} 'slot-limit32'
    Reject32 {$b.Commit('verify', [byte[]]::new(8), 1024, $true)} 'slot-limit32'
    Eq32 $b.Copies 0
    Eq32 $b.ChargedCount 0
    Eq32 $b.RemainingOrdinary 65536
    Eq32 $b.RemainingCleanup 16384
    $b.Commit('result', [byte[]]::new(8), 1024, $false)
    $b.Commit('verify', [byte[]]::new(8), 126, $true)
    Eq32 $b.RemainingOrdinary (65536 - 8)
    Eq32 $b.RemainingCleanup (16384 - 8)
}

Check32 'reservation happens before projection and encoding' {
    # Drain the ordinary budget through the exact projection path by refilling a
    # fresh receiver 64 times is impossible now that a name cannot repeat, so the
    # reserve boundary is proved directly through Commit plus one projection.
    $b = New32 {} { 'VERIFIED' }
    $b.WriteProjection((State32), 1024, 126)
    Eq32 $b.RemainingOrdinary (65536 - 1024)
    Eq32 $b.RemainingCleanup (16384 - 126)
    Eq32 $b.Projections 1
    # A repeated call is refused before any further reservation is charged.
    $priorOrdinary = $b.RemainingOrdinary
    $priorCleanup = $b.RemainingCleanup
    Reject32 {$b.WriteProjection((State32 -Cleanup 1), 1024, 126)} 'slot-repeat32'
    Eq32 $b.RemainingOrdinary $priorOrdinary
    Eq32 $b.RemainingCleanup $priorCleanup
    Eq32 $b.Projections 1
    # Independent slot capacity still refuses an over-large single payload.
    $c = New32 {} { 'VERIFIED' }
    Reject32 {$c.Commit('result', [byte[]]::new(1025), 1024, $false)} 'slot-size32'
    Eq32 $c.RemainingOrdinary 65536
    Eq32 $c.ChargedCount 0
}

Check32 'reservation arguments are exact and cannot be widened' {
    $b = New32 {} { 'VERIFIED' }
    Reject32 {$b.WriteProjection((State32), 2048, 126)} 'reserve-args32'
    Reject32 {$b.WriteProjection((State32), 1024, 256)} 'reserve-args32'
    Reject32 {$b.WriteProjection((State32), 0, 0)} 'reserve-args32'
    Eq32 $b.Projections 0
    Eq32 $b.RemainingOrdinary 65536
    Eq32 $b.RemainingCleanup 16384
}

Check32 'no projection or charge survives a failed state validation in WriteFailure' {
    $primary = [InvalidOperationException]::new('synthetic-primary32a')
    $b = New32 {} { 'NO RUNTIME STARTED' }
    $caught = $null
    try { $b.WriteFailure($primary, [object[]]@(1, 2)) } catch { $caught = $_ }
    Eq32 ([object]::ReferenceEquals((Unwrap32 $caught), $primary)) $true
    Eq32 $b.Projections 0
    Eq32 $b.ChargedCount 0
    Eq32 $b.RemainingOrdinary 65536
    Eq32 $b.Secondary.Contains('serialization-failure') $true
}

Check32 'valid failure projects, charges result and writes a post-callback receipt' {
    $primary = [InvalidOperationException]::new('synthetic-primary32b')
    $b = New32 { } { 'VERIFIED' }
    $caught = $null
    try { $b.WriteFailure($primary, (State32 -Primary $true -Cleanup 1 -Secondary 2)) } catch { $caught = $_ }
    Eq32 ([object]::ReferenceEquals((Unwrap32 $caught), $primary)) $true
    Eq32 $b.Copies 1
    Eq32 $b.ChargedCount 1
    Eq32 $b.Projections 1
    Eq32 $b.LastReceipt.Cleanup 'VERIFIED'
    Eq32 $b.LastReceipt.Outcome 'BLOCKED'
    Eq32 $b.LastReceipt.PrimaryPreserved $true
    Eq32 $b.LastProjected.Length ($b.ChargedBytes('result'))
    Eq32 ($b.LastProjected.Length -le 1024) $true
}

Check32 'primary exception survives Stop failure with a post-cleanup receipt' {
    $primary = [InvalidOperationException]::new('synthetic-primary32c')
    $b = New32 { throw [ApplicationException]::new('stop32') } { 'VERIFIED' }
    $caught = $null
    try { $b.WriteFailure($primary, (State32 -Primary $true -Cleanup 1)) } catch { $caught = $_ }
    Eq32 ([object]::ReferenceEquals((Unwrap32 $caught), $primary)) $true
    Eq32 $b.StopThrew $true
    Eq32 $b.StopAttempts 1
    Eq32 $b.CleanupAttempts 1
    Eq32 $b.LastReceipt.Cleanup 'VERIFIED'
}

Check32 'all four Stop/Cleanup combinations preserve the original exception' {
    foreach ($stop in @($false, $true)) {
        foreach ($clean in @($false, $true)) {
            $primary = [InvalidOperationException]::new('synthetic-primary32d')
            $s = if ($stop) { { throw [ApplicationException]::new('s') } } else { {} }
            $c = if ($clean) { { throw [ApplicationException]::new('c') } } else { { 'VERIFIED' } }
            $b = New32 $s $c
            $caught = $null
            try { $b.WriteFailure($primary, (State32 -Primary $true -Cleanup 1)) } catch { $caught = $_ }
            Eq32 ([object]::ReferenceEquals((Unwrap32 $caught), $primary)) $true
            Eq32 $b.StopThrew $stop
            Eq32 $b.CleanupThrew $clean
            Eq32 $b.LastReceipt.Cleanup $(if ($clean) { 'FAILED' } else { 'VERIFIED' })
        }
    }
}

Check32 'null primary rejects before projection, callbacks or charge' {
    $b = New32 { throw [ApplicationException]::new('s') } { throw [ApplicationException]::new('c') }
    $caught = $null
    try { $b.WriteFailure($null, (State32)) } catch { $caught = $_ }
    Eq32 ($null -ne $caught) $true
    Eq32 ((Unwrap32 $caught).GetType().FullName) 'System.ArgumentNullException'
    Eq32 $b.StopAttempts 0
    Eq32 $b.CleanupAttempts 0
    Eq32 $b.Projections 0
    Eq32 $b.ChargedCount 0
}

Check32 'hostile non-object[] input is refused by the compiled contract' {
    $b = New32 {} { 'VERIFIED' }
    $caught = $false
    try { $b.WriteProjection([Collections.Generic.List[object]]::new(), 1024, 126) } catch { $caught = $true }
    Eq32 $caught $true
    Eq32 $b.Projections 0
    Eq32 $b.ChargedCount 0
}

[ordered]@{version=32;passed=$script:passed32;failed=$script:failed32;parityCases=$script:parity32;checks=$script:checks32.ToArray();compiled=$true;sourceSha256=(Get-FileHash -LiteralPath $source -Algorithm SHA256).Hash.ToLowerInvariant();pinnedSliceSha256='8b974efadd59c005ad10b4d4801f630d04c54eba1ce405669dc233f267df3ce1';parity='exact bytes vs pinned Convert-BoundedJson26';runtime='in-memory control only';browserStarted=$false;fullSourceAttestation=$false;allDiagnosticSinksBounded=$false;runtimeAuthorized=$false;runnableCandidate=$false} | ConvertTo-Json -Depth 4 -Compress
if ($script:failed32) { exit 1 }
