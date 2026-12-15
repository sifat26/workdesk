$ErrorActionPreference='Stop'
Set-StrictMode -Version 2.0

# Each call models one serialized action by a shared authority. Numbers stand for
# preapproved work and trusted controller generations. IDs are synthetic draws.
function New-Authority45 {
    return @{generation=1; approvals=@(1,2); seen=[Collections.Generic.HashSet[guid]]::new()
        active=[guid]::Empty; phase='Idle'; available=$true}
}
function Request-Issue45($state,[int]$owner,[int]$approval,[guid]$draw) {
    if (!$state.available -or $owner -ne $state.generation -or $state.phase -ne 'Idle' -or
        $approval -notin $state.approvals -or $draw -eq [guid]::Empty -or !$state.seen.Add($draw)) { return $false }
    $state.approvals=@($state.approvals | Where-Object { $_ -ne $approval })
    $state.active=$draw
    $state.phase='Issued'
    return $true
}
function Invoke-Transition45($state,[int]$owner,[guid]$attempt,$action) {
    if (!$state.available -or $owner -ne $state.generation -or $attempt -eq [guid]::Empty -or
        $attempt -ne $state.active) { return $false }
    if ($action -eq 'Claim' -and $state.phase -eq 'Issued') { $state.phase='Claimed'; return $true }
    if ($action -eq 'Finish' -and $state.phase -eq 'Claimed') { $state.phase='Closed'; return $true }
    return $false
}
function Replace-Controller45($state,[int]$expectedGeneration) {
    if (!$state.available -or $expectedGeneration -ne $state.generation) { return $false }
    $state.generation++
    if ($state.phase -ne 'Idle') { $state.phase='Closed' }
    return $true
}
function Confirm-Reconciliation45($state,[guid]$attempt,$verified) {
    if (!$state.available -or $state.phase -ne 'Closed' -or $state.active -ne $attempt -or
        $verified -isnot [bool] -or !$verified) { return $false }
    $state.active=[guid]::Empty
    $state.phase='Idle'
    return $true
}
$counts=[ordered]@{independent=0;ordering=0;replacement=0;history=0;unavailable=0}
function Assert-Ownership45($group,[bool]$expected,$actual) {
    if ($actual -isnot [bool] -or $expected -ne $actual) { throw "Failed $group case $($counts[$group]+1)" }
    $counts[$group]++
}
$a=[guid]'abcdef00-0000-4000-8000-000000000045'
$b=[guid]'abcdef00-0000-4000-8000-000000000046'
foreach ($draw in $a,$b) {
    Assert-Ownership45 independent $true (Request-Issue45 (New-Authority45) 1 1 $draw)
}
foreach ($first in $a,$b) {
    $second=if ($first -eq $a) { $b } else { $a }
    foreach ($cut in 'Idle','Issued','Claimed','Closed') {
        $s=New-Authority45
        Assert-Ownership45 ordering $false (Request-Issue45 $s 2 1 $second)
        Assert-Ownership45 ordering $false (Request-Issue45 $s 1 3 $first)
        Assert-Ownership45 ordering $false (Request-Issue45 $s 1 1 ([guid]::Empty))
        if ($cut -ne 'Idle') {
            Assert-Ownership45 ordering $true (Request-Issue45 $s 1 1 $first)
            Assert-Ownership45 ordering $false (Request-Issue45 $s 1 1 $second)
            Assert-Ownership45 ordering $false (Invoke-Transition45 $s 1 $first Finish)
            Assert-Ownership45 ordering $false (Invoke-Transition45 $s 1 $second Claim)
        }
        if ($cut -in 'Claimed','Closed') {
            Assert-Ownership45 ordering $true (Invoke-Transition45 $s 1 $first Claim)
            Assert-Ownership45 ordering $false (Invoke-Transition45 $s 1 $first Claim)
        }
        if ($cut -eq 'Closed') { Assert-Ownership45 ordering $true (Invoke-Transition45 $s 1 $first Finish) }
        Assert-Ownership45 replacement $true (Replace-Controller45 $s 1)
        Assert-Ownership45 replacement $false (Replace-Controller45 $s 1)
        Assert-Ownership45 replacement $false (Request-Issue45 $s 1 2 $second)
        foreach ($owner in 1,2) {
            foreach ($action in 'Claim','Finish') { Assert-Ownership45 replacement $false (Invoke-Transition45 $s $owner $first $action) }
        }
        if ($cut -eq 'Idle') {
            Assert-Ownership45 replacement $true (Request-Issue45 $s 2 1 $first)
        } else {
            Assert-Ownership45 replacement $false (Confirm-Reconciliation45 $s $first $false)
            Assert-Ownership45 replacement $false (Confirm-Reconciliation45 $s $second $true)
            Assert-Ownership45 replacement $false (Request-Issue45 $s 2 2 $second)
            Assert-Ownership45 replacement $true (Confirm-Reconciliation45 $s $first $true)
            Assert-Ownership45 history $false (Request-Issue45 $s 2 1 $second)
            Assert-Ownership45 history $false (Request-Issue45 $s 2 2 $first)
            Assert-Ownership45 history $true (Request-Issue45 $s 2 2 $second)
            Assert-Ownership45 history $false (Invoke-Transition45 $s 1 $second Claim)
            Assert-Ownership45 history $true (Invoke-Transition45 $s 2 $second Claim)
        }
    }
}
$s=New-Authority45
$s.available=$false
Assert-Ownership45 unavailable $false (Replace-Controller45 $s 1)
Assert-Ownership45 unavailable $false (Request-Issue45 $s 1 1 $a)
$s.available=$true
Assert-Ownership45 unavailable $true (Request-Issue45 $s 1 1 $a)
foreach ($action in 'Claim','Finish') {
    $s.available=$false
    Assert-Ownership45 unavailable $false (Invoke-Transition45 $s 1 $a $action)
    $s.available=$true
    Assert-Ownership45 unavailable $true (Invoke-Transition45 $s 1 $a $action)
}
$s.available=$false
Assert-Ownership45 unavailable $false (Confirm-Reconciliation45 $s $a $true)
$s.available=$true
Assert-Ownership45 unavailable $true (Confirm-Reconciliation45 $s $a $true)
Assert-Ownership45 unavailable $false (Request-Issue45 $s 1 1 $b)
[ordered]@{version=45;synthetic=$true;passed=($counts.Values|Measure-Object -Sum).Sum;groups=$counts;runtimeAuthorized=$false} | ConvertTo-Json -Compress
