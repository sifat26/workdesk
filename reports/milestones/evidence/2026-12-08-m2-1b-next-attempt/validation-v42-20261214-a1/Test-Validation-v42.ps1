$ErrorActionPreference='Stop'
Set-StrictMode -Version 2.0
$encoder=Join-Path (Split-Path $PSScriptRoot) 'result-v41-20261214-a1/Result-v41.cs'
if ((Get-FileHash $encoder).Hash -ne 'B3D94DEC240BCFECB5A38644F51DF94C892927036BC614DC368EA82E046548E6') { throw 'Fixture drift' }
Add-Type -Path (Join-Path $PSScriptRoot 'Validation-v42.cs')
Add-Type -Path $encoder
$groups=[ordered]@{decisions=0;schema=0;binding=0;receipt=0;limits=0}
$utf=[Text.UTF8Encoding]::new($false,$true)
$id=[guid]'abcdef00-0000-4000-8000-000000000042'
function New-Receipt42([byte[]]$body,$work='PARTIAL',$cleanup='OK',$code=2,$decision='PARTIAL',[long]$raw=100405957) {
    $stream=[IO.MemoryStream]::new($body)
    try { $digest=(Get-FileHash -InputStream $stream -Algorithm SHA256).Hash } finally { $stream.Dispose() }
    $fields=[ordered]@{version=36;attempt=$id.ToString();mode='RUN';work=$work;cleanup=$cleanup;runnerExit=$code
        decision=$decision;resultState='BOUND';resultName='browser-budget-v5-result.json';bytes=$body.Length;sha256=$digest
        cap=109051904;reserve=5242880;remainingEnvelope=2784260;rawBeforeReceipt=$raw;receiptAllowance=4096
        receiptIncludedOnce=$true;pid15348Cause='UNRESOLVED';runtimeAuthorized=$false}
    return ,$utf.GetBytes(($fields|ConvertTo-Json -Compress)+"`n")
}
function Assert-Validation42($group,$expected,$body,$wire,$work='PARTIAL',$cleanup='OK',$code=2,[long]$raw=100405957,[long]$child=65536) {
    $actual=[ValidationV42]::Validate($body,$wire,$id,$work,$cleanup,$code,$raw,$child)
    if (!$actual.ToString().Equals($expected)) { throw "Failed $group case $($groups[$group]+1), got $actual" }
    $groups[$group]++
}
$s=[ResultV41]::new()
$s.Attempt=$id
$s.Work='PARTIAL'
$s.BrowserStarted=$true
$s.HandlesClosed=$true
$s.Cleanup='VERIFIED'
$body=$s.Encode()
$wire=New-Receipt42 $body
foreach ($cleanup in 'OK','LEASE','DISPOSE','FAILED','UNKNOWN') {
    foreach ($code in -1,0,1,2) {
        $expected=if ($cleanup.Equals('OK') -and $code -eq 2) { 'Partial' } else { 'Blocked' }
        $other=if ($expected.Equals('Partial')) { 'BLOCKED' } else { 'PARTIAL' }
        Assert-Validation42 decisions $expected $body (New-Receipt42 $body PARTIAL $cleanup $code $expected.ToUpperInvariant()) PARTIAL $cleanup $code
        Assert-Validation42 decisions Invalid $body (New-Receipt42 $body PARTIAL $cleanup $code $other) PARTIAL $cleanup $code
    }
}
foreach ($status in 'FAILED','NOT_RUN','VERIFIED') {
    $s.Cleanup=$status
    $s.HandlesClosed=$false
    $changed=$s.Encode()
    Assert-Validation42 decisions Invalid $changed (New-Receipt42 $changed)
    Assert-Validation42 decisions Blocked $changed (New-Receipt42 $changed PARTIAL FAILED 1 BLOCKED) PARTIAL FAILED 1
}
$s.HandlesClosed=$true
$s.SecondaryCount=1
$changed=$s.Encode()
Assert-Validation42 decisions Invalid $changed (New-Receipt42 $changed)
Assert-Validation42 decisions Blocked $changed (New-Receipt42 $changed PARTIAL OK 2 BLOCKED)
$s.Work='BLOCKED'
$s.PrimaryFailure=$true
$s.BrowserStarted=$false
$s.HandlesClosed=$false
$s.SecondaryCount=16
$s.NormalCases=84
$s.FailureCases=9
$s.RootReferences=128
$s.MemberCount=128
$s.EventCount=32
$largest=$s.Encode()
if ($largest.Length -ne 438) { throw 'Maximum fixture drift' }
Assert-Validation42 decisions Blocked $largest (New-Receipt42 $largest BLOCKED OK 1 BLOCKED) BLOCKED OK 1
$s.SecondaryOverflow=$true
$changed=$s.Encode()
Assert-Validation42 decisions Blocked $changed (New-Receipt42 $changed BLOCKED LEASE 1 BLOCKED) BLOCKED LEASE 1
$text=$utf.GetString($body)
foreach ($pair in @(@('41,','40,'),@('41,','42,'),@('41,','041,'),@('none','primary-failure'),@('VERIFIED','ok'),
    @('browserStarted":true','browserStarted":false'),@('secondaryOverflow":false','secondaryOverflow":true'),
    @('secondaryCount":0','secondaryCount":17'),@('normalCases":0','normalCases":85'),@('failureCases":0','failureCases":10'),
    @('rootReferences":0','rootReferences":129'),@('memberCount":0','memberCount":129'),@('eventCount":0','eventCount":33'),
    @('eventCount":0','eventCount":00'),@('PARTIAL','BLOCKED'),@('PARTIAL',"PART`0IAL"),@('042"','043"'),
    @('runtimeAuthorized":false','runtimeAuthorized":true'),@('UNPROVED','PROVED'),@('PENDING BROWSER','PASS'))) {
    $bad=$text.Replace($pair[0],$pair[1])
    if ($bad.Equals($text)) { throw 'Fixture mismatch' }
    $bytes=$utf.GetBytes($bad)
    Assert-Validation42 schema Invalid $bytes (New-Receipt42 $bytes)
}
foreach ($bad in @($text.Insert(1,'"version":41,'),$text.Insert(1,'"raw":"CANARY",'),$text.TrimEnd(),($text+"`n"),
    ($text+" "),($text+$text),('{"attempt":"'+$id+'","work":"PARTIAL"}'+"`n"))) {
    $bytes=$utf.GetBytes($bad)
    Assert-Validation42 schema Invalid $bytes (New-Receipt42 $bytes)
}
foreach ($i in 0..($body.Length-1)) {
    $copy=$body.Clone()
    $copy[$i]=$copy[$i] -bxor 128
    Assert-Validation42 schema Invalid $copy (New-Receipt42 $copy)
}
foreach ($i in 0..($wire.Length-1)) {
    $copy=$wire.Clone()
    $copy[$i]=$copy[$i] -bxor 1
    Assert-Validation42 receipt Invalid $body $copy
}
$changed=$utf.GetBytes($text.Replace('eventCount":0','eventCount":1'))
Assert-Validation42 binding Invalid $changed $wire
Assert-Validation42 binding Partial $changed (New-Receipt42 $changed)
Assert-Validation42 binding Invalid $body $wire PARTIAL OK 1
Assert-Validation42 binding Invalid $body $wire PARTIAL LEASE
Assert-Validation42 binding Invalid $body $wire BLOCKED
Assert-Validation42 binding Invalid $body $wire PARTIAL OK 2 100405958
foreach ($label in 'ok',"O`0K",'OTHER') {
    Assert-Validation42 binding Invalid $body (New-Receipt42 $body PARTIAL $label 2 BLOCKED) PARTIAL $label
}
Assert-Validation42 limits Invalid $body (New-Receipt42 $body PARTIAL OK 2 PARTIAL -1) PARTIAL OK 2 -1
foreach ($child in -1,2780165) { Assert-Validation42 limits Invalid $body $wire PARTIAL OK 2 100405957 $child }
foreach ($child in 0,65536,2780164) {
    $limit=109051904-5242880-4096-$child
    foreach ($delta in 0,1) {
        $raw=$limit+$delta
        $expected=if ($delta) { 'Invalid' } else { 'Partial' }
        Assert-Validation42 limits $expected $body (New-Receipt42 $body PARTIAL OK 2 PARTIAL $raw) PARTIAL OK 2 $raw $child
    }
}
foreach ($size in 0,1,439,262144,262145) { Assert-Validation42 limits Invalid ([byte[]]::new($size)) $wire }
foreach ($size in 0,1,4096,4097) { Assert-Validation42 limits Invalid $body ([byte[]]::new($size)) }
Assert-Validation42 limits Invalid $null $wire
Assert-Validation42 limits Invalid $body $null
[ordered]@{version=42;synthetic=$true;passed=($groups.Values|Measure-Object -Sum).Sum;groups=$groups;largestFixture=$largest.Length;runtimeAuthorized=$false} | ConvertTo-Json -Compress
