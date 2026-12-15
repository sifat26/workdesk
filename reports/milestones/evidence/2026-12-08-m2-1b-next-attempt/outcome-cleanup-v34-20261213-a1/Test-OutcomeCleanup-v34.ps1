param([ValidateSet('Suite', 'Verify', 'Finish', 'Late', 'Fallback', 'Unsaved')][string]$Probe = 'Suite')
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version 2.0
$source = Join-Path $PSScriptRoot 'OutcomeCleanup-v34.cs'
$sourceHash = (Get-FileHash -LiteralPath $source).Hash
if ($sourceHash -cne '4F50AF27FB606A2DC228A0C63045ACF2E5D5FCAEA80E0EFB23FAA7E0B0B144C2') { throw 'source-drift34' }
Add-Type -Path $source -ReferencedAssemblies ([Management.Automation.ErrorRecord].Assembly.Location)

class SyntheticLease34 : System.IDisposable {
    [Collections.Generic.List[string]] $Trace
    [string] $Name
    [bool] $Fail
    [void] Dispose() {
        $this.Trace.Add($this.Name)
        if ($this.Fail) { throw [InvalidOperationException]::new('SYNTHETIC_LEASE') }
    }
}

function Assert-Contract34([bool]$Condition, [string]$Check) {
    if (-not $Condition) { throw ('contract34-' + $Check) }
}

$script:cases = 0
$script:maxResult = 0
$script:maxEmergency = 0
$utf8 = [Text.UTF8Encoding]::new($false, $true)
$runSteps = @('Pipe','CapturePipe','Stop','Supervisor','FinalJob','HostFrame','Closeout','BrokerDispose')

function Invoke-Scenario34 {
    param([string]$Phase = 'Run', [string[]]$Faults = @(), [bool]$Primary = $false,
        [bool]$Finished = $true, [int]$Reported = 0, [int]$Available = 17408,
        [string]$Supervisor = 'VERIFIED', [int]$LeaseCount = 3)
    $trace = [Collections.Generic.List[string]]::new()
    $owner = [OutcomeCleanupV34]::new($Phase, $Available, {
        param($step)
        $name = $step.ToString()
        $trace.Add($name)
        if ($owner.Saved) { $trace.Add('premature-publication') }
        if ($name -ceq 'Serialize' -and $owner.Reserved -ne 1024) { $trace.Add('missing-reservation') }
        if ($name -ceq 'EmergencyWrite' -and -not $owner.EmergencyAttempted) { $trace.Add('unreserved-receipt') }
        if ($name -cin $Faults) { throw [IO.IOException]::new('SYNTHETIC_CALLBACK') }
        if ($name -ceq 'Supervisor') { return $Supervisor }
        return 'OK'
    })
    for ($i = 0; $i -lt $LeaseCount; $i++) {
        $lease = [SyntheticLease34]::new()
        $lease.Trace = $trace
        $lease.Name = 'Lease' + $i
        $lease.Fail = $lease.Name -cin $Faults
        $owner.Hold($lease)
    }
    $record = $null
    if ($Primary) {
        $record = [Management.Automation.ErrorRecord]::new([Exception]::new('SYNTHETIC_PRIMARY'),
            'SYNTHETIC_ID', [Management.Automation.ErrorCategory]::InvalidData, 'SYNTHETIC_TARGET')
    }
    $result = $owner.Complete($Finished, $record, $Reported)
    Assert-Contract34 ($result.SecondaryCount -ge 0 -and $result.SecondaryCount -le 16 -and
        (-not $result.SecondaryOverflow -or $result.SecondaryCount -eq 16)) 'secondary-range'
    if ($Primary) {
        Assert-Contract34 ($owner.RetainedPrimary($record) -and $result.Failure -ceq 'Primary') 'primary-reference'
    }
    $order = @()
    if ($Phase -ceq 'Run') { $order += $runSteps }
    if ($LeaseCount) { $order += @(($LeaseCount - 1)..0 | ForEach-Object { 'Lease' + $_ }) }
    if ($Phase -ceq 'Run') {
        if ($Available -ge 17408) {
            $order += 'Serialize'
            if ('Serialize' -cnotin $Faults) {
                $order += 'Write'
                if ('Write' -cnotin $Faults) { $order += 'Flush' }
            }
        }
        $emergency = $Available -ge 16384 -and ($Available -lt 17408 -or
            'Serialize' -cin $Faults -or 'Write' -cin $Faults -or 'Flush' -cin $Faults)
        if ($emergency) {
            $order += 'EmergencyWrite'
            if ('EmergencyWrite' -cnotin $Faults) { $order += 'EmergencyFlush' }
        }
        $expectedBytes = 0
        if ($Available -ge 17408) { $expectedBytes += 1024 }
        if ($emergency) { $expectedBytes += 16384 }
        $saved = $Available -ge 16384 -and (-not $emergency -or
            ('EmergencyWrite' -cnotin $Faults -and 'EmergencyFlush' -cnotin $Faults))
        Assert-Contract34 ($owner.Reserved -eq $expectedBytes -and $owner.EmergencyAttempted -eq $emergency) 'reservations'
        Assert-Contract34 ($owner.Saved -eq $saved) 'commit-state'
    } else {
        Assert-Contract34 (-not $owner.Saved -and $owner.Reserved -eq 0) 'no-broker'
    }
    Assert-Contract34 (($trace -join ',') -ceq ($order -join ',')) 'attempt-order'
    $bytes = $owner.CopySaved()
    if ($owner.Saved) {
        $text = $utf8.GetString($bytes)
        $wire = ConvertFrom-Json -InputObject $text
        Assert-Contract34 ($text.EndsWith("`n") -and $text -cnotmatch 'SYNTHETIC|[^\x20-\x7E\n]' -and
            $wire.version -eq 34 -and $wire.runtimeAuthorized -is [bool] -and -not $wire.runtimeAuthorized) 'privacy'
        Assert-Contract34 ($wire.outcome -ceq $result.Outcome -and $wire.exitCode -eq $result.ExitCode -and
            $wire.cleanup -ceq $result.Cleanup -and $wire.failure -ceq $result.Failure) 'saved-decision'
        if ($owner.EmergencyAttempted) {
            Assert-Contract34 ($bytes.Length -le 126 -and $wire.outcome -ceq 'BLOCKED') 'fallback'
            $script:maxEmergency = [Math]::Max($script:maxEmergency, $bytes.Length)
        } else {
            Assert-Contract34 ($bytes.Length -le 1024 -and $wire.acceptance -ceq 'PENDING BROWSER' -and
                $wire.secondaryCount -eq $result.SecondaryCount -and $wire.secondaryOverflow -eq $result.SecondaryOverflow) 'ordinary'
            $script:maxResult = [Math]::Max($script:maxResult, $bytes.Length)
        }
        $bytes[0] = 0
        Assert-Contract34 ($owner.CopySaved()[0] -eq 123) 'saved-copy'
    } else {
        Assert-Contract34 ($null -eq $bytes -and ($Phase -cne 'Run' -or $result.Outcome -ceq 'BLOCKED')) 'no-stale-result'
    }
    $script:cases++
    return @{ Owner = $owner; Decision = $result; Trace = $trace }
}

if ($Probe -cne 'Suite') {
    $case = switch ($Probe) {
        'Verify'   { Invoke-Scenario34 -Phase Verify }
        'Finish'   { Invoke-Scenario34 }
        'Late'     { Invoke-Scenario34 -Faults Lease0 }
        'Fallback' { Invoke-Scenario34 -Faults Serialize }
        'Unsaved'  { Invoke-Scenario34 -Faults Write,EmergencyFlush }
    }
    [ordered]@{outcome=$case.Decision.Outcome; code=$case.Decision.ExitCode; saved=$case.Owner.Saved} | ConvertTo-Json -Compress
    exit $case.Decision.ExitCode
}

function Assert-Decision34($Case, [string]$Outcome, [int]$Code, [string]$Cleanup, [string]$Failure) {
    $d = $Case.Decision
    Assert-Contract34 ($d.Outcome -ceq $Outcome -and $d.ExitCode -eq $Code -and
        $d.Cleanup -ceq $Cleanup -and $d.Failure -ceq $Failure) ('decision-' + $Failure)
}

Assert-Decision34 (Invoke-Scenario34 -Phase Verify) PASS 0 'NO RUNTIME STARTED' None
Assert-Decision34 (Invoke-Scenario34 -Phase Verify -Faults Lease1) BLOCKED 1 FAILED Lease
Assert-Decision34 (Invoke-Scenario34 -Phase BeforeBroker -Primary $true) BLOCKED 1 'NO RUNTIME STARTED' Primary
Assert-Decision34 (Invoke-Scenario34 -Phase BeforeBroker -Primary $true -Faults Lease2,Lease0) BLOCKED 1 FAILED Primary
Assert-Decision34 (Invoke-Scenario34 -Phase BeforeBroker) BLOCKED 1 'NO RUNTIME STARTED' Incomplete
Assert-Decision34 (Invoke-Scenario34 -Finished $false) BLOCKED 1 VERIFIED Incomplete
Assert-Decision34 (Invoke-Scenario34 -LeaseCount 0) PARTIAL 2 VERIFIED None
Assert-Decision34 (Invoke-Scenario34 -Reported 1) BLOCKED 1 VERIFIED Reported
Assert-Decision34 (Invoke-Scenario34 -Reported -1) BLOCKED 1 VERIFIED InvalidCount
Assert-Decision34 (Invoke-Scenario34 -Reported ([int]::MinValue) -Primary $true) BLOCKED 1 VERIFIED Primary
foreach ($bad in @('verified', 'VERIFIED ', '', 'SYNTHETIC_STATUS', "VER`0IFIED", 'NO RUNTIME STARTED')) {
    Assert-Decision34 (Invoke-Scenario34 -Supervisor $bad) BLOCKED 1 FAILED Supervisor
}
foreach ($step in ($runSteps + @('Serialize','Write','Flush'))) {
    $cleanup = if ($step -cin @('HostFrame','Closeout','Serialize','Write','Flush')) { 'VERIFIED' } else { 'FAILED' }
    Assert-Decision34 (Invoke-Scenario34 -Faults $step) BLOCKED 1 $cleanup $step
}
foreach ($amount in @(-1,0,16383,16384,17407,17408,17409,[int]::MaxValue)) {
    $case = Invoke-Scenario34 -Available $amount
    if ($amount -lt 17408) { Assert-Decision34 $case BLOCKED 1 VERIFIED Funding }
    else { Assert-Decision34 $case PARTIAL 2 VERIFIED None }
}
$saturated = Invoke-Scenario34 -Reported ([int]::MaxValue) -Faults Lease2,Lease1,Lease0 -Primary $true
Assert-Contract34 ($saturated.Decision.SecondaryCount -eq 16 -and $saturated.Decision.SecondaryOverflow) 'saturation'
$edge = Invoke-Scenario34 -Reported 16
Assert-Contract34 ($edge.Decision.SecondaryCount -eq 16 -and -not $edge.Decision.SecondaryOverflow) 'exact-secondary'
Assert-Decision34 (Invoke-Scenario34 -LeaseCount 1024 -Faults Lease512) BLOCKED 1 FAILED Lease

$guard = [OutcomeCleanupV34]::new('BeforeBroker', 0, { throw 'unexpected-step34' })
$single = [SyntheticLease34]::new()
$single.Trace = [Collections.Generic.List[string]]::new()
$single.Name = 'accepted'
$guard.Hold($single)
$rejected = $false
try { $guard.Hold($single) } catch { $rejected = $_.Exception.InnerException.Message -ceq 'lease-repeat34' }
Assert-Contract34 $rejected 'duplicate-lease'
$early = $guard.Complete($false, $null, 0)
Assert-Contract34 ($early.ExitCode -eq 1 -and $single.Trace.Count -eq 1 -and -not $guard.Saved) 'release-once'
$rejected = $false
try { $guard.Hold($single) } catch { $rejected = $_.Exception.InnerException.Message -ceq 'lease34' }
Assert-Contract34 $rejected 'lease-after-finalization'

# Vary a prior exception and nine independent failure switches. Write and flush
# can fail only when the earlier steps in the same attempt succeeded.
$switches = @('Stop','Supervisor','BrokerDispose','Lease1','Serialize','Write','Flush','EmergencyWrite','EmergencyFlush')
for ($mask = 0; $mask -lt 1024; $mask++) {
    $faults = @(for ($i = 0; $i -lt $switches.Count; $i++) {
        if ($mask -band (1 -shl $i)) { $switches[$i] }
    })
    $primary = [bool]($mask -band 512)
    $case = Invoke-Scenario34 -Faults $faults -Primary $primary
    $observed = @($case.Trace | Where-Object { $_ -cin $faults })
    $failure = if ($primary) { 'Primary' } elseif (-not $observed.Count) { 'None' }
        elseif ($observed[0] -ceq 'Lease1') { 'Lease' } else { $observed[0] }
    $cleanup = if ($mask -band 15) { 'FAILED' } else { 'VERIFIED' }
    if ($failure -ceq 'None') { Assert-Decision34 $case PARTIAL 2 VERIFIED None }
    else { Assert-Decision34 $case BLOCKED 1 $cleanup $failure }
    $count = [Math]::Max(0, $observed.Count + [int]$primary - 1)
    Assert-Contract34 ($case.Decision.SecondaryCount -eq $count -and -not $case.Decision.SecondaryOverflow) 'secondary-count'
}

foreach ($faultSet in @('','Write','Write,EmergencyWrite','Flush,EmergencyFlush')) {
    $case = Invoke-Scenario34 -Faults ($faultSet.Split(','))
    $previous = $case.Trace.Count
    $reserved = $case.Owner.Reserved
    $rejected = $false
    try { $null = $case.Owner.Complete($true, $null, 0) }
    catch { $rejected = $_.Exception.InnerException.Message -ceq 'consumed34' }
    Assert-Contract34 ($rejected -and $previous -eq $case.Trace.Count -and $reserved -eq $case.Owner.Reserved) 'no-retry'
}

$exits = [ordered]@{}
foreach ($row in @(@('Verify','PASS',0,$false), @('Finish','PARTIAL',2,$true), @('Late','BLOCKED',1,$true),
                  @('Fallback','BLOCKED',1,$true), @('Unsaved','BLOCKED',1,$false))) {
    $mode, $expected, $code, $saved = $row
    $output = & (Join-Path $PSHOME 'powershell.exe') -NoProfile -NonInteractive -File $PSCommandPath -Probe $mode
    $actual = $LASTEXITCODE
    $child = ConvertFrom-Json -InputObject $output
    Assert-Contract34 ($actual -eq $code -and $child.code -eq $actual -and $child.outcome -ceq $expected -and
        $child.saved -eq $saved) ('process-' + $mode)
    $exits[$mode] = $actual
}
[ordered]@{version=34; compiled=$true; sourceSha256=$sourceHash; scenarios=$script:cases; combinations=1024;
    processExits=$exits; largestResult=$script:maxResult; largestEmergency=$script:maxEmergency; failed=0;
    browserStarted=$false; runtimeAuthorized=$false; runnableCandidate=$false;
    fullSourceAttestation=$false; allDiagnosticSinksBounded=$false} | ConvertTo-Json -Depth 4 -Compress
