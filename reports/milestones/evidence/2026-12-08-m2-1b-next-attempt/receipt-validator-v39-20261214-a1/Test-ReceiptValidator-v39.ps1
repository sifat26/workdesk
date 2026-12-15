$ErrorActionPreference='Stop'
$parent=Split-Path $PSScriptRoot
$model=Join-Path $parent 'terminal-protocol-v36-20261213-a1/Test-Terminal-v36.ps1'
$reader=Join-Path $parent 'ack-reader-v38-20261214-a1/AckReader-v38.cs'
if ((Get-FileHash $model).Hash -ne '1FB9B017A4456B92EECD92CADBCFEF0515C081E6353C004460D677B634B74183' -or
    (Get-FileHash $reader).Hash -ne 'DCB770B237793984CF99111205B6DFC99B9E369BFA9D8F23056F39D3415A1F26') { throw 'Fixture dependency changed' }
if (('AckReaderV38' -as [type]) -or ('ReceiptValidatorV39' -as [type])) { throw 'Use a fresh process' }
$prior = . $model
if (($prior | ConvertFrom-Json).passed -ne 51) { throw 'v36 regression' }
Set-StrictMode -Version 2.0
Add-Type -Path $reader,(Join-Path $PSScriptRoot 'ReceiptValidator-v39.cs')
$groups=[ordered]@{decisions=0;acknowledgedChanges=0;result=0;context=0;funding=0;limits=0}
function Assert-Receipt39($group,[byte[]]$record,[byte[]]$body,$observed,$expected,[long]$raw=100317927,[long]$child=65536) {
    if ($null -ne $record -and $record.Length -ge 1 -and $record.Length -le 4096) {
        $ackBytes=$utf.GetBytes("$attempt $(Digest36 $record)`n")
        $stream=[AckReaderV38]::new([guid]$attempt,100)
        if (!$stream.Feed($ackBytes,0,37,1) -or !$stream.SupervisorExit(0,2) -or
            !$stream.Feed($ackBytes,37,65,3) -or !$stream.EndOfStream(4) -or !$stream.Finish($record,5)) { throw 'Frame mismatch' }
    }
    $actual=[ReceiptValidatorV39]::Validate($record,$body,[guid]$attempt,$observed.mode,$observed.work,
        $observed.cleanup,$observed.code,$observed.state,$raw,$child)
    if (!$actual.ToString().Equals($expected)) { throw "Failed $group case $($groups[$group]+1) with $actual" }
    $groups[$group]++
}
foreach ($row in 'VERIFY PASS NONE','VERIFY BLOCKED NONE','RUN PARTIAL BOUND','RUN BLOCKED BOUND',
    'RUN PARTIAL ABSENT','RUN BLOCKED ABSENT','RUN PARTIAL UNTRUSTED','RUN BLOCKED UNTRUSTED') {
    $mode,$work,$state=$row.Split(' ')
    $body=$null
    if ($state.Equals('BOUND')) { $body=$utf.GetBytes((Encode36 ([ordered]@{attempt=$attempt;work=$work}))) }
    if ($state.Equals('UNTRUSTED')) { $body=[byte[]]@(255,0) }
    foreach ($cleanup in 'OK','DISPOSE','LEASE','FAILED','UNKNOWN') {
        foreach ($code in -1,0,1,2) {
            $facts=@{mode=$mode;work=$work;cleanup=$cleanup;code=$code;state=$state}
            $record=Expected36 $facts $body
            $decision=(ConvertFrom-Json $record).decision
            Assert-Receipt39 decisions ($utf.GetBytes($record)) $body $facts ($decision.Substring(0,1)+$decision.Substring(1).ToLowerInvariant())
        }
    }
}
$facts=@{mode='RUN';work='PARTIAL';cleanup='OK';code=2;state='BOUND'}
$body=$utf.GetBytes((Encode36 ([ordered]@{attempt=$attempt;work='PARTIAL'})))
$text=Expected36 $facts $body
$record=$utf.GetBytes($text)
foreach ($i in 0..($record.Length-1)) {
    $copy=$record.Clone()
    $copy[$i]=$copy[$i] -bxor 1
    Assert-Receipt39 acknowledgedChanges $copy $body $facts Invalid
}
foreach ($bad in @($text.Insert(1,'"version":36,'),$text.Insert(1,'"raw":"CANARY",'),($text+$text),
    $text.Replace('"decision":"PARTIAL"','"decision":"BLOCKED"'),$text.Replace('"runnerExit":2','"runnerExit":2.0'),
    $text.Replace('PARTIAL','P\u0041RTIAL'),$text.Replace('false','true'),$text.Replace('OK',"O`0K"),$text.TrimEnd())) {
    Assert-Receipt39 acknowledgedChanges ($utf.GetBytes($bad)) $body $facts Invalid
}
foreach ($i in 0..($body.Length-1)) {
    $copy=$body.Clone()
    $copy[$i]=$copy[$i] -bxor 1
    # Recompute both digests so a malformed result can only fail on its contents.
    $changed=$text.Replace((Digest36 $body),(Digest36 $copy))
    Assert-Receipt39 result ($utf.GetBytes($changed)) $copy $facts Invalid
}
foreach ($size in 262143,262144,262145) {
    $copy=$utf.GetBytes($utf.GetString($body).PadRight($size))
    if ($size -le 262144) {
        Assert-Receipt39 result ($utf.GetBytes((Expected36 $facts $copy))) $copy $facts Partial
    } else { Assert-Receipt39 result $record $copy $facts Invalid }
}
Assert-Receipt39 result $record $null $facts Invalid
Assert-Receipt39 result $record ([byte[]]::new(0)) $facts Invalid
foreach ($key in $facts.Keys) {
    $changed=$facts.Clone()
    $changed[$key]=if ($key.Equals('code')) { 1 } else { $facts[$key]+"`0" }
    Assert-Receipt39 context $record $body $changed Invalid
}
foreach ($row in 'VERIFY PASS NONE','RUN PARTIAL ABSENT') {
    $mode,$work,$state=$row.Split(' ')
    $changed=@{mode=$mode;work=$work;cleanup='OK';code=0;state=$state}
    Assert-Receipt39 context ($utf.GetBytes((Expected36 $changed $null))) $body $changed Invalid
}
foreach ($child in 0,65536,2780164) {
    $limit=109051904-5242880-4096-$child
    foreach ($delta in -1,0,1) {
        $raw=$limit+$delta
        $expected=if ($delta -le 0) { 'Partial' } else { 'Invalid' }
        Assert-Receipt39 funding ($utf.GetBytes($text.Replace('100317927',[string]$raw))) $body $facts $expected $raw $child
    }
}
foreach ($child in -1,2780165,[long]::MaxValue) { Assert-Receipt39 funding $record $body $facts Invalid 100317927 $child }
foreach ($raw in -1,100317928,[long]::MaxValue) { Assert-Receipt39 funding $record $body $facts Invalid $raw }
foreach ($size in 0,1,4095,4096,4097) { Assert-Receipt39 limits ([byte[]]::new($size)) $body $facts Invalid }
Assert-Receipt39 limits $null $body $facts Invalid
[ordered]@{version=39;synthetic=$true;passed=($groups.Values | Measure-Object -Sum).Sum;groups=$groups;runtimeAuthorized=$false} | ConvertTo-Json -Compress
