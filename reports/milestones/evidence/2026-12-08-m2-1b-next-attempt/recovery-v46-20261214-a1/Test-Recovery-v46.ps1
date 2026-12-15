$ErrorActionPreference='Stop'
Set-StrictMode -Version 2.0
$prior46=Join-Path (Split-Path $PSScriptRoot) 'ownership-v45-20261214-a1'
$suite46=Join-Path $prior46 'Test-Ownership-v45.ps1'
if ((Get-FileHash $suite46).Hash -ne 'AF794CE8A772CCBFADF4A9F3760023125BC6594EBC274E57F52AEBC045B90AE7') { throw 'Fixture drift' }
$output46=. $suite46
if (!($output46+"`n").Equals([IO.File]::ReadAllText((Join-Path $prior46 'tests-v45.json')))) { throw 'Regression' }

# Fixed first issuance of approval 1 to generation 1. Each bit retains one v45 write.
function New-Snapshot46([int]$mask) {
    $state=New-Authority45
    if ($mask -band 1) { $null=$state.seen.Add($a) }
    if ($mask -band 2) { $state.approvals=@(2) }
    if ($mask -band 4) { $state.active=$a }
    if ($mask -band 8) { $state.phase='Issued' }
    return $state
}
function Resolve-Issue46($state,$currentHistory) {
    if ($null -eq $state) { return 'Hold' }
    $wasAvailable=$state['available']
    $state.available=$false
    if ($wasAvailable -isnot [bool] -or !$wasAvailable) { return 'Hold' }
    foreach ($key in 'generation','phase','active','seen','approvals') {
        if (!$state.ContainsKey($key) -or $null -eq $state[$key]) { return 'Hold' }
    }
    # The caller independently establishes freshness and the original request.
    if ($currentHistory -isnot [bool] -or !$currentHistory -or $state.generation -ne 1 -or
        !'Issued'.Equals($state.phase) -or $state.active -ne $a -or
        $state.seen.Count -ne 1 -or !$state.seen.Contains($a) -or $state.approvals.Count -ne 1 -or
        $state.approvals[0] -ne 2) { return 'Hold' }
    $state.available=$true
    if (!(Replace-Controller45 $state 1)) { $state.available=$false; return 'Hold' }
    return 'Reconcile'
}
$checks46=[ordered]@{controls=0;interrupted=0;history=0;lostReply=0}
function Assert-Recovery46($group,$expected,$actual) {
    if (!$expected.Equals($actual)) { throw "Failed $group case $($checks46[$group]+1)" }
    $checks46[$group]++
}
# Directly continuing after the ID-only write or from an empty replacement loses intent.
Assert-Recovery46 controls $true (Request-Issue45 (New-Snapshot46 1) 1 1 $b)
Assert-Recovery46 controls $true (Request-Issue45 (New-Authority45) 1 1 $a)
foreach ($mask46 in 0..14) {
    $snapshot46=New-Snapshot46 $mask46
    Assert-Recovery46 interrupted Hold (Resolve-Issue46 $snapshot46 $true)
    Assert-Recovery46 interrupted $false (Request-Issue45 $snapshot46 1 1 $b)
    Assert-Recovery46 interrupted $false (Request-Issue45 $snapshot46 1 2 $b)
    Assert-Recovery46 interrupted $false (Invoke-Transition45 $snapshot46 1 $a Claim)
    Assert-Recovery46 interrupted $false (Replace-Controller45 $snapshot46 1)
}
Assert-Recovery46 history Hold (Resolve-Issue46 $null $true)
foreach ($field46 in 'generation','phase','active','seen','approvals','available') {
    $snapshot46=New-Snapshot46 15
    $snapshot46.Remove($field46)
    Assert-Recovery46 history Hold (Resolve-Issue46 $snapshot46 $true)
}
$snapshot46=New-Snapshot46 15
$snapshot46.available=$false
Assert-Recovery46 history Hold (Resolve-Issue46 $snapshot46 $true)
Assert-Recovery46 history $false $snapshot46.available
foreach ($trust46 in $false,$null,'true') {
    $snapshot46=New-Snapshot46 15
    Assert-Recovery46 history Hold (Resolve-Issue46 $snapshot46 $trust46)
    Assert-Recovery46 history $false (Invoke-Transition45 $snapshot46 1 $a Claim)
}
foreach ($field46 in 'generation','active','seen','approvals') {
    $snapshot46=New-Snapshot46 15
    switch ($field46) {
        generation { $snapshot46.generation=2 }
        active { $snapshot46.active=$b }
        seen { $snapshot46.seen.Clear(); $null=$snapshot46.seen.Add($b) }
        approvals { $snapshot46.approvals=@(1) }
    }
    Assert-Recovery46 history Hold (Resolve-Issue46 $snapshot46 $true)
}
$snapshot46=New-Authority45
$null=Request-Issue45 $snapshot46 1 1 $a
Assert-Recovery46 lostReply Reconcile (Resolve-Issue46 $snapshot46 $true)
foreach ($owner46 in 1,2) {
    Assert-Recovery46 lostReply $false (Invoke-Transition45 $snapshot46 $owner46 $a Claim)
    Assert-Recovery46 lostReply $false (Request-Issue45 $snapshot46 $owner46 2 $b)
}
Assert-Recovery46 lostReply $false (Confirm-Reconciliation45 $snapshot46 $b $true)
Assert-Recovery46 lostReply $false (Confirm-Reconciliation45 $snapshot46 $a $false)
Assert-Recovery46 lostReply $true (Confirm-Reconciliation45 $snapshot46 $a $true)
Assert-Recovery46 lostReply $false (Request-Issue45 $snapshot46 2 1 $b)
Assert-Recovery46 lostReply $false (Request-Issue45 $snapshot46 2 2 $a)
Assert-Recovery46 lostReply $true (Request-Issue45 $snapshot46 2 2 $b)
[ordered]@{version=46;synthetic=$true;passed=($checks46.Values|Measure-Object -Sum).Sum;groups=$checks46;runtimeAuthorized=$false} | ConvertTo-Json -Compress
