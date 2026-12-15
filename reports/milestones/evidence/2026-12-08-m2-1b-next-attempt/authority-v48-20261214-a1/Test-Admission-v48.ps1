$ErrorActionPreference='Stop'
Set-StrictMode -Version 2

# Sequential model. The caller supplies independently verified closure as a Boolean.
function Invoke-Transition48($state,$action,$owner,$generation,$revision,$attempt,$closed) {
    foreach ($field in 'owner','generation','revision','attempt') {
        if (![object]::Equals($state[$field],(Get-Variable -Name $field -ValueOnly))) { return $false }
    }
    switch -CaseSensitive ($action) {
        'admit' {
            if ($state.phase -ne 'claimed') { return $false }
            $state.phase='running'
            $state.count++
        }
        'replace' {
            if ($state.phase -notin 'claimed','running') { return $false }
            $state.owner='B'
            $state.generation++
            $state.phase='hold'
        }
        'release' {
            if ($state.phase -ne 'hold' -or !$true.Equals($closed)) { return $false }
            $state.phase='idle'
            $state.attempt=$null
        }
        default { return $false }
    }
    $state.revision++
    return $true
}
function Assert-Denied48($state,$action,$owner,$generation,$revision,$attempt,$closed) {
    $before=$state.Clone()
    if (Invoke-Transition48 $state $action $owner $generation $revision $attempt $closed) { throw "Unexpected $action" }
    foreach ($key in $before.Keys) {
        if (![object]::Equals($before[$key],$state[$key])) { throw "Changed $key on denial" }
    }
}
foreach ($first in 'replace','admit') {
    $s=@{owner='A';generation=1;revision=8;attempt='X';phase='claimed';count=0}
    if (!(Invoke-Transition48 $s $first A 1 8 X $false)) { throw 'First transition' }
    Assert-Denied48 $s admit A 1 8 X $false
    Assert-Denied48 $s replace A 1 8 X $false
    if ($first -eq 'admit') {
        Assert-Denied48 $s admit A 1 9 X $false
        if (!(Invoke-Transition48 $s replace A 1 9 X $false)) { throw 'Recovery replacement' }
    }
    $rev=9+[int]($first -eq 'admit')
    if ($s.count -ne $rev-9 -or $s.phase -ne 'hold' -or $s.revision -ne $rev -or $s.attempt -ne 'X') { throw 'Hold' }
    Assert-Denied48 $s admit B 2 $rev X $false
    Assert-Denied48 $s release A 2 $rev X $true
    Assert-Denied48 $s release B 1 $rev X $true
    Assert-Denied48 $s release B 2 8 X $true
    Assert-Denied48 $s release B 2 $rev Y $true
    foreach ($invalid in $false,$null,'true',1) { Assert-Denied48 $s release B 2 $rev X $invalid }
    if (!(Invoke-Transition48 $s release B 2 $rev X $true)) { throw 'Reconciliation' }
    Assert-Denied48 $s release B 2 $rev X $true
    if ($s.phase -ne 'idle' -or $null -ne $s.attempt -or $s.revision -ne $rev+1) { throw 'Final state' }
    "first=$first admissions=$($s.count) final=$($s.phase)"
}
