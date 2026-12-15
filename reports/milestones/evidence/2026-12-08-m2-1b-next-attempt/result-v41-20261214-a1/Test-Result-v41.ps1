$ErrorActionPreference='Stop'
Set-StrictMode -Version 2.0
if ('ResultV41' -as [type]) { throw 'Fresh process required' }
Add-Type -Path (Join-Path $PSScriptRoot 'Result-v41.cs')
$id=[guid]'abcdef00-0000-4000-8000-000000000041'
$utf=[Text.UTF8Encoding]::new($false,$true)
$counts=[ordered]@{canonical=0;invalid=0;mutation=0;binding=0;limits=0}
function Assert-Result41($group,[bool]$ok) {
    if (!$ok) { throw "Failed $group case $($counts[$group]+1)" }
    $counts[$group]++
}
$max=0
foreach ($work in 'BLOCKED','PARTIAL') {
    foreach ($cleanup in 'NOT_RUN','FAILED','VERIFIED') {
        foreach ($mask in 0..31) {
            $s=[ResultV41]::new()
            $s.Attempt=$id
            $s.Work=$work
            $s.Cleanup=$cleanup
            $s.PrimaryFailure=[bool]($mask -band 1)
            $s.BrowserStarted=[bool]($mask -band 2)
            $s.HandlesClosed=[bool]($mask -band 4)
            $s.ExclusiveProof=[bool]($mask -band 8)
            $s.SecondaryOverflow=[bool]($mask -band 16)
            if ($work.Equals('PARTIAL') -and ($s.PrimaryFailure -or !$s.BrowserStarted)) { continue }
            $s.SecondaryCount=16
            $s.NormalCases=84
            $s.FailureCases=9
            $s.RootReferences=128
            $s.MemberCount=128
            $s.EventCount=32
            $failure=if ($s.PrimaryFailure) { 'primary-failure' } else { 'none' }
            $expected=[ordered]@{version=41;attempt=$id.ToString();work=$work;acceptance='PENDING BROWSER';runtimeAuthorized=$false
                diagnostics=[ordered]@{failure=$failure;cleanup=$cleanup;secondaryCount=16;secondaryOverflow=$s.SecondaryOverflow
                    normalCases=84;failureCases=9;handlesClosed=$s.HandlesClosed;browserStarted=$s.BrowserStarted
                    rootReferences=128;exclusiveProof=$s.ExclusiveProof;memberCount=128;eventCount=32;sourceCompleteness='UNPROVED'}}
            $wire=$s.Encode()
            $max=[Math]::Max($max,$wire.Length)
            Assert-Result41 canonical ($s.Matches($wire) -and $utf.GetString($wire).Equals(($expected|ConvertTo-Json -Compress)+"`n"))
        }
    }
}
$s=[ResultV41]::new()
$s.Attempt=$id
$s.Work='PARTIAL'
$s.BrowserStarted=$true
$s.Cleanup='FAILED'
$wire=$s.Encode()
Assert-Result41 canonical ($s.Matches($wire) -and ($utf.GetString($wire)|ConvertFrom-Json).work.Equals('PARTIAL'))
foreach ($i in 0..($wire.Length-1)) {
    $bad=$wire.Clone()
    $bad[$i]=$bad[$i] -bxor 1
    Assert-Result41 mutation (!$s.Matches($bad))
}
$ranges=@{SecondaryCount=16;NormalCases=84;FailureCases=9;RootReferences=128;MemberCount=128;EventCount=32}
foreach ($key in $ranges.Keys) {
    foreach ($value in -1,($ranges[$key]+1)) {
        $s.$key=$value
        Assert-Result41 invalid (!$s.Matches($wire))
        try { $null=$s.Encode(); throw 'Out of range' } catch [ArgumentException] {}
    }
    $s.$key=0
}
foreach ($pair in @(@('Attempt',[guid]::Empty),@('Work','PASS'),@('Work','partial'),@('Work',"PART`0IAL"),
    @('Work','CANARY'),@('Cleanup','CANARY'),@('Cleanup','verified'),@('PrimaryFailure',$true),
    @('BrowserStarted',$false),@('SecondaryOverflow',$true))) {
    $key=$pair[0]
    $old=$s.$key
    $s.$key=$pair[1]
    try { $null=$s.Encode(); throw 'Invalid observation' } catch [ArgumentException] {}
    Assert-Result41 invalid (!$s.Matches($wire))
    $s.$key=$old
}
$s.Attempt=[guid]'abcdef00-0000-4000-8000-000000000042'
Assert-Result41 binding (!$s.Matches($wire) -and $s.Matches($s.Encode()))
$s.Attempt=$id
$s.Work='BLOCKED'
Assert-Result41 binding (!$s.Matches($wire))
$s.Work='PARTIAL'
$text=$utf.GetString($wire)
foreach ($bad in @($text.TrimEnd(),$text.Insert(1,'"version":41,'),$text.Insert(1,'"raw":"CANARY",'),
    $text.Replace('41,','40,'),$text.Replace('false','true'),($text+$text))) {
    Assert-Result41 binding (!$s.Matches($utf.GetBytes($bad)))
}
foreach ($size in 0,1,262143,262144,262145) { Assert-Result41 limits (!$s.Matches([byte[]]::new($size))) }
Assert-Result41 limits (!$s.Matches($null))
[ordered]@{version=41;synthetic=$true;passed=($counts.Values|Measure-Object -Sum).Sum;groups=$counts;maxBytes=$max;limit=262144;runtimeAuthorized=$false} | ConvertTo-Json -Compress
