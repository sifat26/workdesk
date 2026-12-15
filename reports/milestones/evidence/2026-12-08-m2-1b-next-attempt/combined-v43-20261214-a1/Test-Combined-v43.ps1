$ErrorActionPreference='Stop'
Set-StrictMode -Version 2.0
$base43=Split-Path $PSScriptRoot
$reader43=Join-Path $base43 'ack-reader-v38-20261214-a1/AckReader-v38.cs'
$suite43=Join-Path $base43 'validation-v42-20261214-a1/Test-Validation-v42.ps1'
$validator43=Join-Path $base43 'validation-v42-20261214-a1/Validation-v42.cs'
if ((Get-FileHash $reader43).Hash -ne 'DCB770B237793984CF99111205B6DFC99B9E369BFA9D8F23056F39D3415A1F26' -or
    (Get-FileHash $suite43).Hash -ne '0720F418CC486AF2FC010757EEC1F3903BD7265437AB2E77EBFD80D952A38ABD' -or
    (Get-FileHash $validator43).Hash -ne 'AA0B02BAAD3429ED33884AA63D16A9E20FF02696BDD3B2B884054E294F461A63') { throw 'Source drift' }
Add-Type -Path $reader43
# Reuse the pinned synthetic body, receipt and receipt builder in a fresh process.
$prior43=. $suite43
if (!$prior43.Equals([IO.File]::ReadAllText((Join-Path (Split-Path $suite43) 'tests-v42.json')).TrimEnd())) { throw 'Regression' }
$counts43=[ordered]@{protocol=0;attempt=0;staleReceipt=0;reboundReceipt=0;result=0;decision=0}
function New-Frame43([byte[]]$receipt,[guid]$attempt=$id) {
    $stream=[IO.MemoryStream]::new($receipt)
    try { $hex=(Get-FileHash -InputStream $stream -Algorithm SHA256).Hash } finally { $stream.Dispose() }
    return ,$utf.GetBytes("$attempt $hex`n")
}
$frame43=New-Frame43 $wire
function Assert-Combined43($group,$expected,$result=$body,$receipt=$wire,$frame=$frame43,$mode='normal',$split=102,$exitCode=2,$final='OK') {
    $reader=[AckReaderV38]::new($id,100)
    if ($mode -ne 'missing') {
        $null=$reader.Feed($frame,0,$split,1)
        if ($split -lt 102) { $null=$reader.Feed($frame,$split,102-$split,2) }
        if ($mode -eq 'duplicate') { $null=$reader.Feed($frame,0,102,3) }
    }
    if ($mode -eq 'exitFirst') { $null=$reader.SupervisorExit(0,4) }
    if ($mode -ne 'noEof') { $null=$reader.EndOfStream(5) }
    if ($mode -eq 'failedExit') { $null=$reader.SupervisorExit(1,6) }
    elseif ($mode -notin 'exitFirst','noExit') { $null=$reader.SupervisorExit(0,6) }
    $time=if ($mode -eq 'late') { 100 } else { 99 }
    $actual='Unconfirmed'
    if ($reader.Finish($receipt,$time)) {
        $actual=[ValidationV42]::Validate($result,$receipt,$id,'PARTIAL',$final,$exitCode,100405957,65536).ToString()
    }
    if (!$actual.Equals($expected) -or $reader.Finish($receipt,$time)) { throw "Failed $group case $($counts43[$group]+1), got $actual" }
    $counts43[$group]++
}
foreach ($mode43 in 'normal','exitFirst') {
    foreach ($n in 1..102) { Assert-Combined43 protocol Partial -mode $mode43 -split $n }
}
foreach ($mode43 in 'missing','duplicate','noEof','noExit','failedExit','late') { Assert-Combined43 protocol Unconfirmed -mode $mode43 }
$other43=[guid]'abcdef00-0000-4000-8000-000000000043'
Assert-Combined43 attempt Unconfirmed -frame (New-Frame43 $wire $other43)
$foreign43=$utf.GetBytes($utf.GetString($wire).Replace($id.ToString(),$other43.ToString()))
Assert-Combined43 attempt Invalid $body $foreign43 (New-Frame43 $foreign43)
$foreignBody43=$utf.GetBytes($utf.GetString($body).Replace($id.ToString(),$other43.ToString()))
$bound43=New-Receipt42 $foreignBody43
Assert-Combined43 attempt Invalid $foreignBody43 $bound43 (New-Frame43 $bound43)
foreach ($n in 0..($wire.Length-1)) {
    $altered43=$wire.Clone()
    $altered43[$n]=$altered43[$n] -bxor 1
    Assert-Combined43 staleReceipt Unconfirmed $body $altered43
    Assert-Combined43 reboundReceipt Invalid $body $altered43 (New-Frame43 $altered43)
}
foreach ($n in 0..($body.Length-1)) {
    $altered43=$body.Clone()
    $altered43[$n]=$altered43[$n] -bxor 1
    Assert-Combined43 result Invalid $altered43
}
$blocked43=New-Receipt42 $body PARTIAL LEASE 1 BLOCKED
Assert-Combined43 decision Blocked $body $blocked43 (New-Frame43 $blocked43) -exitCode 1 -final LEASE
Assert-Combined43 decision Invalid $body $blocked43 (New-Frame43 $blocked43)
$wrong43=New-Receipt42 $body PARTIAL LEASE 1 PARTIAL
Assert-Combined43 decision Invalid $body $wrong43 (New-Frame43 $wrong43) -exitCode 1 -final LEASE
$secondary43=$utf.GetBytes($utf.GetString($body).Replace('secondaryCount":0','secondaryCount":1'))
foreach ($decision43 in 'PARTIAL','BLOCKED') {
    $bound43=New-Receipt42 $secondary43 PARTIAL OK 2 $decision43
    $expected43=if ($decision43 -eq 'BLOCKED') { 'Blocked' } else { 'Invalid' }
    Assert-Combined43 decision $expected43 $secondary43 $bound43 (New-Frame43 $bound43)
}
[ordered]@{version=43;synthetic=$true;passed=($counts43.Values|Measure-Object -Sum).Sum;groups=$counts43;runtimeAuthorized=$false} | ConvertTo-Json -Compress
