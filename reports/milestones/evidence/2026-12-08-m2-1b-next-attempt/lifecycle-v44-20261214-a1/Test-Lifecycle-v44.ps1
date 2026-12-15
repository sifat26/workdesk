$ErrorActionPreference='Stop'
Set-StrictMode -Version 2.0
$previous44=Join-Path (Split-Path $PSScriptRoot) 'combined-v43-20261214-a1'
$script44=Join-Path $previous44 'Test-Combined-v43.ps1'
if ((Get-FileHash $script44).Hash -ne '73E5613812C72388A8A30F41DB03E7DF5BB1D40FC2557912BAC3376340BF8E6B') { throw 'Suite drift' }
$output44=. $script44
if (!($output44+"`n").Equals([IO.File]::ReadAllText((Join-Path $previous44 'tests-v43.json')))) { throw 'Regression' }

# A controller owns one issued attempt. A replacement controller starts empty.
function Invoke-Observation44($issued,[guid]$attempt,$stopAt) {
    if (!$issued.Remove($attempt)) { return 'Denied' }
    if ($stopAt -eq 'claim') { return 'Interrupted' }
    $reader=[AckReaderV38]::new($attempt,100)
    if ($stopAt -eq 'create') { return 'Interrupted' }
    if (!$reader.Feed($frame43,0,51,1)) { throw 'First half' }
    if ($stopAt -eq 'fragment') { return 'Interrupted' }
    if (!$reader.Feed($frame43,51,51,2)) { throw 'Second half' }
    if ($stopAt -eq 'frame') { return 'Interrupted' }
    if (!$reader.EndOfStream(3)) { throw 'EOF' }
    if ($stopAt -eq 'eof') { return 'Interrupted' }
    if (!$reader.SupervisorExit(0,4)) { throw 'Exit' }
    if ($stopAt -eq 'exit') { return 'Interrupted' }
    $elapsed=if ($stopAt -eq 'timeout') { 100 } else { 5 }
    if (!$reader.Finish($wire,$elapsed)) { return 'Unconfirmed' }
    if ($stopAt -eq 'ack') { return 'Interrupted' }
    $code=if ($stopAt -eq 'contradiction') { 1 } else { 2 }
    $verdict=[ValidationV42]::Validate($body,$wire,$attempt,'PARTIAL','OK',$code,100405957,65536)
    if ($stopAt -eq 'validated') { return 'Interrupted' }
    return $verdict.ToString()
}
$counts44=[ordered]@{readerOnly=0;first=0;retry=0;restart=0;unknown=0}
function Assert-Lifecycle44($group,$expected,$actual) {
    if (!$expected.Equals($actual)) { throw "Unexpected $group outcome" }
    $counts44[$group]++
}
# Control experiment: each call constructs an independent reader for the same fixture.
foreach ($trial44 in 1..2) {
    Assert-Combined43 protocol Partial
    $counts44.readerOnly++
}
$cases44=[ordered]@{claim='Interrupted';create='Interrupted';fragment='Interrupted';frame='Interrupted';eof='Interrupted';exit='Interrupted';ack='Interrupted';validated='Interrupted';timeout='Unconfirmed';contradiction='Invalid';complete='Partial'}
foreach ($case44 in $cases44.Keys) {
    $issued44=[Collections.Generic.HashSet[guid]]::new()
    if (!$issued44.Add($id)) { throw 'Issue' }
    Assert-Lifecycle44 unknown Denied (Invoke-Observation44 $issued44 $other43 complete)
    Assert-Lifecycle44 first $cases44[$case44] (Invoke-Observation44 $issued44 $id $case44)
    Assert-Lifecycle44 retry Denied (Invoke-Observation44 $issued44 $id complete)
    $replacement44=[Collections.Generic.HashSet[guid]]::new()
    Assert-Lifecycle44 restart Denied (Invoke-Observation44 $replacement44 $id complete)
}
[ordered]@{version=44;synthetic=$true;passed=($counts44.Values|Measure-Object -Sum).Sum;groups=$counts44;runtimeAuthorized=$false} | ConvertTo-Json -Compress
