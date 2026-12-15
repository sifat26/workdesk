$ErrorActionPreference = 'Stop'
Set-StrictMode -Version 2.0
if ('AckReaderV38' -as [type]) { throw 'Use a fresh PowerShell process' }
Add-Type -Path (Join-Path $PSScriptRoot 'AckReader-v38.cs')
$id = [guid]'abcdef00-0000-4000-8000-000000000038'
$ascii = [Text.Encoding]::ASCII
$receipt = $ascii.GetBytes('abc')
# Published SHA-256 test vector, independent of the reader's encoder.
$hex = 'BA7816BF8F01CFEA414140DE5DAE2223B00361A396177A9CB410FF61F20015AD'
$wire = $ascii.GetBytes("$id $hex`n")
$counts = [ordered]@{splits=0;truncation=0;mutation=0;protocol=0;limits=0;receipt=0}
function Assert-Reader38($group,$reader,$data,$expected) {
    $actual = $reader.Finish($data,99)
    if ($actual -ne $expected -or $reader.Finish($receipt,99) -or $reader.Feed($wire,0,102,99)) {
        throw "Failed $group case $($counts[$group]+1)"
    }
    $counts[$group]++
}
function New-Reader38 { [AckReaderV38]::new($id,100) }
function Send-Frame38($reader,$bytes) {
    $null = $reader.Feed($bytes,0,$bytes.Length,1)
    $null = $reader.EndOfStream(2)
    $null = $reader.SupervisorExit(0,3)
}
foreach ($split in 1..101) {
    $r = New-Reader38
    $null = $r.Feed($wire,0,$split,0)
    $null = $r.SupervisorExit(0,1)
    $null = $r.Feed($wire,$split,102-$split,2)
    $null = $r.EndOfStream(3)
    Assert-Reader38 splits $r $receipt $true
}
$r = New-Reader38
$scratch = [byte[]]::new(1)
foreach ($b in $wire) { $scratch[0]=$b; $null=$r.Feed($scratch,0,1,1) }
$null=$r.EndOfStream(2)
$null=$r.SupervisorExit(0,3)
Assert-Reader38 splits $r $receipt $true
foreach ($i in 0..101) {
    $r = New-Reader38
    if ($i) { $null=$r.Feed($wire,0,$i,1) }
    $null=$r.EndOfStream(2)
    $null=$r.SupervisorExit(0,3)
    Assert-Reader38 truncation $r $receipt $false
    $r = New-Reader38
    $bad = $wire.Clone()
    $bad[$i] = $bad[$i] -bxor 128
    Send-Frame38 $r $bad
    Assert-Reader38 mutation $r $receipt $false
}
foreach ($text in @("$id $($hex.ToLowerInvariant())`n","$($id.ToString().ToUpperInvariant()) $hex`n",
    "$id`0$hex`n","$id $hex`r`n","$id $hex`n$id $hex`n",("$id $hex`n".Replace('038 ','039 ')))) {
    $r = New-Reader38
    Send-Frame38 $r ($ascii.GetBytes($text))
    Assert-Reader38 mutation $r $receipt $false
}
foreach ($events in 'FX','FE','FEEX','FEXX','FFEX','FEXF','FTEX','FBEX','FLEX','RFEX','FDEX',
    'FEXD','FEXR','FEX','XFE','FXE') {
    $r = New-Reader38
    foreach ($event in $events.ToCharArray()) {
        $null = switch ([string]$event) {
            F { $r.Feed($wire,0,102,5) }
            X { $r.SupervisorExit(0,5) }
            E { $r.EndOfStream(5) }
            T { $r.Feed($wire,0,1,5) }
            B { $r.SupervisorExit(1,5) }
            L { $r.EndOfStream(4) }
            R { $r.Finish($receipt,5) }
            D { $r.EndOfStream(100) }
        }
    }
    Assert-Reader38 protocol $r $receipt ($events -in 'FEX','XFE','FXE')
}
foreach ($args38 in @(@($null,0,1,0),@($wire,-1,1,0),@($wire,0,0,0),@($wire,0,-1,0),
    @($wire,1,102,0),@($wire,[int]::MaxValue,1,0),@($wire,0,[int]::MaxValue,0),@($wire,0,1,-1),@($wire,0,1,100))) {
    $r = New-Reader38
    if ($r.Feed($args38[0],$args38[1],$args38[2],$args38[3])) { throw 'Invalid input accepted' }
    Send-Frame38 $r $wire
    Assert-Reader38 limits $r $receipt $false
}
foreach ($size in 0,1,4095,4096,4097) {
    $data = [byte[]]::new($size)
    $stream = [IO.MemoryStream]::new($data)
    try { $hash = (Get-FileHash -InputStream $stream -Algorithm SHA256).Hash } finally { $stream.Dispose() }
    $r = New-Reader38
    Send-Frame38 $r ($ascii.GetBytes("$id $hash`n"))
    Assert-Reader38 limits $r $data ($size -ge 1 -and $size -le 4096)
}
foreach ($data in @($null,($ascii.GetBytes('abd')),($ascii.GetBytes("abc`n")))) {
    $r = New-Reader38
    Send-Frame38 $r $wire
    Assert-Reader38 limits $r $data $false
}
foreach ($context in @(@([guid]::Empty,100),@($id,0),@($id,-1))) {
    try { $null=[AckReaderV38]::new($context[0],$context[1]); throw 'Invalid context accepted' }
    catch [ArgumentException] { $counts.limits++ }
}
$r = New-Reader38
Send-Frame38 $r $wire
if ($r.Finish($receipt,100) -or $r.Finish($receipt,99)) { throw 'Deadline failure' }
$counts.limits++
$json = ([ordered]@{attempt=$id.ToString();decision='BLOCKED';runtimeAuthorized=$false} | ConvertTo-Json -Compress) + "`n"
$fixture = $ascii.GetBytes($json)
$stream = [IO.MemoryStream]::new($fixture)
try { $digest = (Get-FileHash -InputStream $stream -Algorithm SHA256).Hash } finally { $stream.Dispose() }
$ack = $ascii.GetBytes("$id $digest`n")
foreach ($i in -1..($fixture.Length-1)) {
    $copy = $fixture.Clone()
    if ($i -ge 0) { $copy[$i] = $copy[$i] -bxor 1 }
    $r = New-Reader38
    $null = $r.Feed($ack,0,37,1)
    $null = $r.Feed($ack,37,64,2)
    $null = $r.Feed($ack,101,1,3)
    $null = $r.EndOfStream(4)
    $null = $r.SupervisorExit(0,5)
    Assert-Reader38 receipt $r $copy ($i -eq -1)
}
[ordered]@{version=38;synthetic=$true;passed=($counts.Values | Measure-Object -Sum).Sum;groups=$counts
    frameBytes=102;receiptLimit=4096;runtimeAuthorized=$false} | ConvertTo-Json -Compress
