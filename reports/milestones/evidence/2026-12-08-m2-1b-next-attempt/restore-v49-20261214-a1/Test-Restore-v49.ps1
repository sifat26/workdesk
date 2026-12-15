$ErrorActionPreference='Stop'
Set-StrictMode -Version 2

# One synthetic history. The caller models an independent current read and a
# serialized commit. Neither trust nor atomicity is implemented by this fixture.
function Resolve-Restore49($copy,$live,$approval,$independent) {
    if (!$true.Equals($independent) -or $live -isnot [hashtable] -or
        $copy -isnot [hashtable] -or $approval -isnot [hashtable]) { return 'Hold' }
    $expected=@{issuer='fixture';epoch=3;revision=10;generation=2;owner='B';phase='hold';
        attempt='X';spent='P,Q';seen='W,X';requests='issue,claim,replace'}
    if ($copy.Count -ne $expected.Count -or $live.Count -ne $expected.Count) { return 'Hold' }
    foreach ($key in $expected.Keys) {
        if (!$expected[$key].Equals($live[$key]) -or !$live[$key].Equals($copy[$key])) { return 'Hold' }
    }
    $binding=@{approver='reviewer';action='recover';issuer=$live.issuer;epoch=$live.epoch;
        revision=$live.revision;generation=$live.generation;owner=$live.owner;attempt=$live.attempt;successor='C'}
    if ($approval.Count -ne $binding.Count) { return 'Hold' }
    foreach ($key in $binding.Keys) {
        if (!$binding[$key].Equals($approval[$key])) { return 'Hold' }
    }
    $live.owner=$approval.successor
    $live.generation++
    $live.revision++
    $live.requests+=',recover'
    return 'ReconcileOnly'
}

$record=@{issuer='fixture';epoch=3;revision=10;generation=2;owner='B';phase='hold';
    attempt='X';spent='P,Q';seen='W,X';requests='issue,claim,replace'}
$grant=@{approver='reviewer';action='recover';issuer='fixture';epoch=3;revision=10;
    generation=2;owner='B';attempt='X';successor='C'}
function Assert-Hold49($copy,$live,$approval,$independent) {
    $before=ConvertTo-Json -InputObject $live -Compress
    if ((Resolve-Restore49 $copy $live $approval $independent) -ne 'Hold' -or
        $before -cne (ConvertTo-Json -InputObject $live -Compress)) { throw 'Unsafe recovery' }
    return 1
}
$held=0
foreach ($source in $false,$null,1,'true') {
    $held+=Assert-Hold49 ($record.Clone()) ($record.Clone()) $grant $source
}
$held+=Assert-Hold49 $record $null $grant $true
$held+=Assert-Hold49 $null $record $grant $true
$held+=Assert-Hold49 $record $record $null $true
foreach ($key in $record.Keys) {
    $partial=$record.Clone()
    $partial.Remove($key)
    $held+=Assert-Hold49 $partial $record $grant $true
    $held+=Assert-Hold49 $record $partial $grant $true
}
foreach ($change in @(@{revision=9},@{revision=11},@{revision='10'},@{epoch=2},@{issuer='other'},
    @{spent='Q'},@{seen='X'},@{requests='replace'},@{owner='A'},@{generation=1},@{phase='idle'},@{attempt='Y'})) {
    $other=$record.Clone()
    foreach ($key in $change.Keys) { $other[$key]=$change[$key] }
    $held+=Assert-Hold49 $other $record $grant $true
    $held+=Assert-Hold49 $record $other $grant $true
}
foreach ($key in $grant.Keys) {
    $bad=$grant.Clone()
    $bad.Remove($key)
    $held+=Assert-Hold49 $record $record $bad $true
    $bad[$key]='B'
    if ($key -eq 'owner') { $bad[$key]='A' }
    $held+=Assert-Hold49 $record $record $bad $true
}
$live=$record.Clone()
if ((Resolve-Restore49 $record $live $grant $true) -ne 'ReconcileOnly' -or
    $live.owner -cne 'C' -or $live.generation -ne 3 -or $live.revision -ne 11 -or
    $live.requests -cne 'issue,claim,replace,recover') { throw 'Replacement' }
foreach ($key in 'issuer','epoch','attempt','phase','spent','seen') {
    if (!$record[$key].Equals($live[$key])) { throw 'Lost history or hold' }
}
$held+=Assert-Hold49 $record $live $grant $true
if ($held -ne 70) { throw "Unexpected coverage $held" }
[ordered]@{held=$held;reconcileOnly=1;runtimeAuthorized=$false}|ConvertTo-Json -Compress
