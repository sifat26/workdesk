# Synthetic events only. No processes, files or channels are opened by this model.
Set-StrictMode -Version 2.0
$ErrorActionPreference = 'Stop'
$counts = [ordered]@{order=0; isolation=0; binding=0; funding=0; ownership=0}
function Assert-Model37($group, [bool]$condition) {
    if (!$condition) { throw "Failed $group case $($counts[$group]+1)" }
    $counts[$group]++
}

# Child outstanding includes the emergency slot and all remaining controls once.
function Test-Funding37([long]$raw, [long]$child, [long]$held) {
    if ($raw -lt 0 -or $child -lt 0 -or $child -gt 2780164 -or $held -ne 4096) { return $false }
    return $raw -le (109051904 - 5242880 - $child - $held)
}

$attempt = '00000000-0000-4000-8000-000000000037'
$digest = 'A' * 64
$frame = $attempt + ' ' + $digest + "`n"
function Test-Trace37([string[]]$events, $facts, [string]$message, $ticket) {
    if ($ticket.used) { return $false }
    $ticket.used = $true
    if (!$facts.separateOwner -or !$facts.privateEndpoint -or !$facts.exclusiveDirectory) { return $false }
    $phase = 0
    $eof = $exited = $false
    foreach ($event in $events) {
        switch -CaseSensitive ($event) {
            'grant' {
                if ($phase -ne 0 -or $facts.childPolicy -or $facts.childClosure -or
                    !(Test-Funding37 $facts.startRaw 2780164 $facts.hold)) { return $false }
                $phase=1
            }
            'runnerExit' { if ($phase -ne 1 -or !$facts.observedExit) { return $false }; $phase=2 }
            'create' {
                if ($phase -ne 2 -or !(Test-Funding37 $facts.raw $facts.child 4096)) { return $false }
                $ticket.charged += 4096
                $phase=3
            }
            'write' { if ($phase -ne 3) { return $false }; $phase=4 }
            'flush' { if ($phase -ne 4) { return $false }; $phase=5 }
            'close' { if ($phase -ne 5) { return $false }; $phase=6 }
            'send' { if ($phase -ne 6) { return $false }; $phase=7 }
            'exit' { if ($exited -or $phase -ne 7) { return $false }; $exited=$true }
            'eof' { if ($eof -or $phase -ne 7) { return $false }; $eof=$true }
            default { return $false }
        }
    }
    # Read one bounded frame through EOF, even when exit was observed first.
    return ($exited -and $eof -and $facts.normalSupervisorExit -and $facts.trustedCleanup -and
        $facts.stableReadback -and $facts.validReceipt -and $message.Length -eq 102 -and $message.Equals($frame))
}

$facts = @{separateOwner=$true; privateEndpoint=$true; exclusiveDirectory=$true; observedExit=$true
    trustedCleanup=$true; stableReadback=$true; validReceipt=$true; normalSupervisorExit=$true
    raw=100334616; child=65536; startRaw=100334616; hold=4096; childPolicy=0; childClosure=0}
$sequence = 'grant runnerExit create write flush close send exit eof'.Split(' ')
function Assert-Trace37($group,$trace,$observations,$payload,$expected) {
    $ticket = @{used=$false; charged=0}
    $actual = Test-Trace37 $trace $observations $payload $ticket
    $before = $ticket.charged
    $retry = Test-Trace37 $sequence $facts $frame $ticket
    Assert-Model37 $group ($actual -eq $expected -and !$retry -and $ticket.charged -eq $before -and
        $before -le 4096 -and (!$expected -or $before -eq 4096))
}
Assert-Trace37 order $sequence $facts $frame $true
foreach ($i in 0..8) {
    $copy = [Collections.Generic.List[string]]::new([string[]]$sequence)
    $copy.RemoveAt($i)
    Assert-Trace37 order $copy $facts $frame $false
    $copy.Insert($i,$sequence[$i])
    $copy.Insert($i,$sequence[$i])
    Assert-Trace37 order $copy $facts $frame $false
    if ($i -lt 8) {
        $swap = $sequence.Clone()
        $swap[$i],$swap[$i+1] = $swap[$i+1],$swap[$i]
        Assert-Trace37 order $swap $facts $frame ($i -eq 7)
    }
}
foreach ($i in 0..7) {
    Assert-Trace37 order ($sequence[0..$i] + 'timeout') $facts $frame $false
}
foreach ($key in $facts.Keys) {
    if ($facts[$key] -isnot [bool]) { continue }
    $changed = $facts.Clone()
    $changed[$key]=$false
    Assert-Trace37 isolation $sequence $changed $frame $false
}
foreach ($bad in @('',($frame+$frame),$frame.Substring(0,101),$frame.Replace('037 ','036 '),
    $frame.Replace('A','B'),$frame.ToLowerInvariant(),$frame.Replace(' ',"`0"),($frame+' '),
    $frame.Replace("`n","`r`n"),$frame.Replace(' ','?'))) {
    Assert-Trace37 binding $sequence $facts $bad $false
}
foreach ($child in 2780164,737284,65536,0) {
    $limit = 109051904 - 5242880 - $child - 4096
    foreach ($delta in -1,0,1) {
        $changed=$facts.Clone()
        $changed.child=$child
        $changed.raw=$limit+$delta
        Assert-Trace37 funding $sequence $changed $frame ($delta -le 0)
    }
}
foreach ($hold in 0,4095,4097,8192) { Assert-Model37 funding (!(Test-Funding37 0 0 $hold)) }
foreach ($raw in -1,[long]::MaxValue) { Assert-Model37 funding (!(Test-Funding37 $raw 0 4096)) }
foreach ($child in -1,2780165,2784260) { Assert-Model37 funding (!(Test-Funding37 0 $child 4096)) }
foreach ($mask in 0..3) {
    $changed=$facts.Clone()
    $changed.childPolicy=$mask -band 1
    $changed.childClosure=$mask -band 2
    Assert-Trace37 ownership $sequence $changed $frame ($mask -eq 0)
}
foreach ($key in 'normalSupervisorExit','stableReadback','validReceipt','trustedCleanup') {
    $changed=$facts.Clone()
    $changed[$key]=$false
    $ticket=@{used=$false; charged=0}
    $accepted=Test-Trace37 $sequence $changed $frame $ticket
    Assert-Model37 ownership (!$accepted -and $ticket.charged -eq 4096)
}
foreach ($field in 'startRaw','hold') {
    $changed=$facts.Clone()
    $changed[$field]=0
    if ($field.Equals('startRaw')) { $changed.startRaw=101024765 }
    Assert-Trace37 ownership $sequence $changed $frame $false
}
foreach ($i in 0..6) {
    $ticket=@{used=$false; charged=0}
    $accepted=Test-Trace37 ($sequence[0..$i] + 'failure') $facts $frame $ticket
    $retry=Test-Trace37 $sequence $facts $frame $ticket
    $expectedCharge=if ($i -ge 2) { 4096 } else { 0 }
    Assert-Model37 ownership (!$accepted -and !$retry -and $ticket.charged -eq $expectedCharge)
}
[ordered]@{version=37;synthetic=$true;passed=($counts.Values | Measure-Object -Sum).Sum;groups=$counts
    frameBytes=$frame.Length;childMaximum=2780164;supervisorMaximum=4096;runtimeAuthorized=$false} | ConvertTo-Json -Compress
