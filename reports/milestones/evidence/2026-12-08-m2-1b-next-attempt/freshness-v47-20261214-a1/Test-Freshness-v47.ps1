$ErrorActionPreference='Stop'
Set-StrictMode -Version 2.0
$prior47=Join-Path (Split-Path $PSScriptRoot) 'recovery-v46-20261214-a1'
$suite47=Join-Path $prior47 'Test-Recovery-v46.ps1'
if ((Get-FileHash $suite47).Hash -ne 'F3B39E9A7C7FE20D237A63457F989099B7B9ED3886E8A9D8B8C04B9BA5E4EA03') { throw 'Fixture drift' }
$output47=. $suite47
if (!($output47+"`n").Equals([IO.File]::ReadAllText((Join-Path $prior47 'tests-v46.json')))) { throw 'Regression' }

# One issuance only. The independent fixture names the approval that was spent.
function New-Record47 {
    return @{issuer='fixture';epoch=3;revision=7;generation=1;approval=1;attempt=$a;phase='Issued';remaining=2;seen=$a}
}
function Test-Current47($state,$record) {
    if ($null -eq $state -or $null -eq $record) { return $false }
    foreach ($field in 'generation','active','phase','seen','approvals','available') {
        if (!$state.ContainsKey($field) -or $null -eq $state[$field]) { return $false }
    }
    if ($state.seen.Count -ne 1 -or $state.approvals.Count -ne 1) { return $false }
    $local=@{issuer='fixture';epoch=3;revision=7;generation=$state.generation;approval=1;attempt=$state.active
        phase=$state.phase;remaining=$state.approvals[0];seen=@($state.seen)[0]}
    foreach ($key in $local.Keys) {
        if (!$record.ContainsKey($key) -or !$local[$key].Equals($record[$key])) { return $false }
    }
    return $true
}
function Resolve-Current47($state,$authority) {
    # Simulate one serialized comparison and replacement using the live record.
    $match=Test-Current47 $state $authority
    $result=Resolve-Issue46 $state $match
    if ($result -eq 'Reconcile') {
        $authority.revision++
        $authority.generation=$state.generation
        $authority.phase=$state.phase
    }
    return $result
}
$groups47=[ordered]@{controls=0;record=0;partial=0;timing=0;recovery=0}
function Assert-Freshness47($group,$expected,$actual) {
    if (!$expected.Equals($actual)) { throw "Failed $group case $($groups47[$group]+1)" }
    $groups47[$group]++
}
$live47=New-Record47
$cached47=$live47.Clone()
$snapshot47=New-Snapshot46 15
Assert-Freshness47 timing $true (Test-Current47 $snapshot47 $live47)
$live47.revision++
$live47.phase='Claimed'
Assert-Freshness47 timing Hold (Resolve-Current47 $snapshot47 $live47)
Assert-Freshness47 timing $false $snapshot47.available
# A matching copy restored alongside the snapshot gives the same answer as before.
Assert-Freshness47 controls $true (Test-Current47 (New-Snapshot46 15) $cached47)
Assert-Freshness47 controls Reconcile (Resolve-Current47 (New-Snapshot46 15) $cached47)
Assert-Freshness47 controls Reconcile (Resolve-Issue46 (New-Snapshot46 15) $true)
Assert-Freshness47 record Hold (Resolve-Current47 (New-Snapshot46 15) $null)
$changes47=@{issuer='other';epoch=4;revision=8;generation=2;approval=2;attempt=$b;phase='Closed';remaining=1;seen=$b}
foreach ($key47 in $changes47.Keys) {
    $record47=New-Record47
    $record47[$key47]=$changes47[$key47]
    Assert-Freshness47 record Hold (Resolve-Current47 (New-Snapshot46 15) $record47)
    $record47.Remove($key47)
    Assert-Freshness47 record Hold (Resolve-Current47 (New-Snapshot46 15) $record47)
}
foreach ($revision47 in 6,'7',$null) {
    $record47=New-Record47
    $record47.revision=$revision47
    Assert-Freshness47 record Hold (Resolve-Current47 (New-Snapshot46 15) $record47)
}
Assert-Freshness47 partial Hold (Resolve-Current47 $null (New-Record47))
foreach ($field47 in 'generation','active','phase','seen','approvals','available') {
    $snapshot47=New-Snapshot46 15
    $snapshot47.Remove($field47)
    Assert-Freshness47 partial Hold (Resolve-Current47 $snapshot47 (New-Record47))
}
foreach ($mask47 in 0..14) {
    Assert-Freshness47 partial Hold (Resolve-Current47 (New-Snapshot46 $mask47) (New-Record47))
}
$live47=New-Record47
Assert-Freshness47 recovery Reconcile (Resolve-Current47 (New-Snapshot46 15) $live47)
Assert-Freshness47 recovery 8 $live47.revision
Assert-Freshness47 recovery 2 $live47.generation
Assert-Freshness47 recovery Closed $live47.phase
Assert-Freshness47 recovery Hold (Resolve-Current47 (New-Snapshot46 15) $live47)
[ordered]@{version=47;synthetic=$true;passed=($groups47.Values|Measure-Object -Sum).Sum;groups=$groups47;runtimeAuthorized=$false} | ConvertTo-Json -Compress
