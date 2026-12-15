# Review only. All observations and byte buffers are synthetic.
$ErrorActionPreference = 'Stop'
$utf = [Text.UTF8Encoding]::new($false,$true)
$attempt = '00000000-0000-4000-8000-000000000036'
$counts = [ordered]@{valid=0; rejected=0; publication=0; boundaries=0}
function Digest36([byte[]]$data) {
    $sha = [Security.Cryptography.SHA256]::Create()
    try { [BitConverter]::ToString($sha.ComputeHash($data)).Replace('-','') } finally { $sha.Dispose() }
}
function Check36($group,$condition) {
    if (!$condition) { throw "Failed $group case $($counts[$group]+1)" }
    $counts[$group]++
}
function Encode36($value) { ($value | ConvertTo-Json -Compress) + "`n" }
function Expected36($facts,[byte[]]$result) {
    if ($facts.cleanup -cnotmatch '\A(OK|DISPOSE|LEASE|UNKNOWN|FAILED)\z' -or $facts.code -isnot [int]) { return }
    $name = $hash = $null
    $length = 0
    $decision = 'BLOCKED'
    if ($facts.mode.Equals('VERIFY')) {
        if ($facts.work -cnotmatch '\A(PASS|BLOCKED)\z') { return }
        if (!$facts.state.Equals('NONE') -or $null -ne $result) { return }
        if ($facts.work.Equals('PASS') -and $facts.cleanup.Equals('OK') -and $facts.code -eq 0) { $decision='PASS' }
    } elseif ($facts.mode.Equals('RUN')) {
        if ($facts.work -cnotmatch '\A(PARTIAL|BLOCKED)\z') { return }
        $name = 'browser-budget-v5-result.json'
        if ($facts.state.Equals('BOUND')) {
            if (!$result.Length -or $result.Length -gt 262144) { return }
            $body = Encode36 ([ordered]@{attempt=$attempt;work=$facts.work})
            if ($result.Length -lt $body.Length -or !$utf.GetString($result).Equals($body.PadRight($result.Length))) { return }
            $length = $result.Length
            $hash = Digest36 $result
            if ($facts.work.Equals('PARTIAL') -and $facts.cleanup.Equals('OK') -and $facts.code -eq 2) { $decision='PARTIAL' }
        } elseif ($facts.state.Equals('ABSENT')) {
            if ($null -ne $result) { return }
        } elseif (!$facts.state.Equals('UNTRUSTED')) { return }
    } else { return }
    Encode36 ([ordered]@{version=36;attempt=$attempt;mode=$facts.mode;work=$facts.work;cleanup=$facts.cleanup
        runnerExit=$facts.code;decision=$decision;resultState=$facts.state;resultName=$name;bytes=$length;sha256=$hash
        cap=109051904;reserve=5242880;remainingEnvelope=2784260;rawBeforeReceipt=100317927
        receiptAllowance=4096;receiptIncludedOnce=$true;pid15348Cause='UNRESOLVED';runtimeAuthorized=$false})
}
function Accept36($facts,$result,[byte[]]$wire,$ack) {
    if (!$wire.Length -or $wire.Length -gt 4096 -or !$ack -or !$ack.Equals((Digest36 $wire))) { return $false }
    try {
        $expected = Expected36 $facts $result
        return ($null -ne $expected -and $utf.GetString($wire).Equals($expected))
    }
    catch [Text.DecoderFallbackException] { return $false }
}
function Publish36($slot,$wire,$failure) {
    if ($slot.charged) { return }
    $slot.charged=4096
    if (!$wire.Length -or $wire.Length -gt 4096 -or $failure.Equals('create')) { return }
    if ($failure.Equals('zero')) { $slot.data=[byte[]]::new(0); return }
    if ($failure.Equals('short')) { $slot.data=[byte[]]$wire[0..30]; return }
    $slot.data=$wire
    if ($failure.Equals('none')) { $slot.ack=Digest36 $wire }
}
$max=0
foreach ($row in 'VERIFY PASS OK 0 NONE PASS','VERIFY BLOCKED OK 1 NONE BLOCKED',
    'RUN BLOCKED OK 1 BOUND BLOCKED','RUN PARTIAL DISPOSE 1 BOUND BLOCKED','RUN PARTIAL LEASE 1 BOUND BLOCKED',
    'RUN PARTIAL UNKNOWN 2 BOUND BLOCKED','RUN PARTIAL OK 0 BOUND BLOCKED','RUN PARTIAL OK 2 ABSENT BLOCKED',
    'RUN PARTIAL OK 2 UNTRUSTED BLOCKED','RUN PARTIAL OK 2 BOUND PARTIAL') {
    $mode,$work,$cleanup,$code,$state,$decision=$row.Split(' ')
    $facts=@{mode=$mode;work=$work;cleanup=$cleanup;code=[int]$code;state=$state}
    $result=$null
    if ($state.Equals('BOUND')) { $result=$utf.GetBytes((Encode36 ([ordered]@{attempt=$attempt;work=$work}))) }
    $text=Expected36 $facts $result
    $wire=$utf.GetBytes($text)
    $max=[Math]::Max($max,$wire.Length)
    Check36 valid ((ConvertFrom-Json $text).decision.Equals($decision) -and (Accept36 $facts $result $wire (Digest36 $wire)))
}
foreach ($bad in @($text.Replace('PARTIAL','partial'),$text.Replace('PARTIAL',"PART`0IAL"),$text.Replace('PARTIAL','PASS'),
    $text.Replace($attempt,'other'),$text.Replace('"OK"','"LEASE"'),$text.Replace('Exit":2','Exit":1'),
    $text.Replace('result.json','other.json'),$text.Replace((Digest36 $result),('0'*64)),
    $text.Replace('"bytes":','"bytes":1'),$text.Replace('4096','4095'),$text.Replace('false','true'),
    $text.Insert(1,'"version":36,'),$text.Insert(1,'"raw":"CANARY",'),'{',$text.Substring(0,31),($text+$text),
    $text.PadRight(4096),$text.PadRight(4097))) {
    $bytes=$utf.GetBytes($bad)
    Check36 rejected (!(Accept36 $facts $result $bytes (Digest36 $bytes)))
}
$ack=Digest36 $wire
Check36 rejected (!(Accept36 $facts $null $wire $ack))
Check36 rejected (!(Accept36 $facts ($utf.GetBytes('CANARY')) $wire $ack))
Check36 rejected (!(Accept36 $facts $result $wire ('0'*64)))
$invalid=[byte[]]@(255)
Check36 rejected (!(Accept36 $facts $result $invalid (Digest36 $invalid)))
Check36 rejected (!(Accept36 $facts ([byte[]](@(255)*100)) $wire $ack))
foreach ($key in 'code','cleanup','work') {
    $badFacts=$facts.Clone()
    $badFacts[$key]='CANARY'
    Check36 rejected ($null -eq (Expected36 $badFacts $result))
}
foreach ($failure in 'create','zero','short','flush','close','crash','lostAck','none') {
    $slot=@{}
    Publish36 $slot $wire $failure
    Publish36 $slot $wire 'none'
    Check36 publication ($slot.charged -eq 4096 -and (Accept36 $facts $result $slot.data $slot.ack) -eq $failure.Equals('none'))
    if ($failure.Equals('flush')) { Check36 publication ((Digest36 $slot.data).Equals($ack)) }
}
foreach ($size in 4095,4096,4097) {
    $slot=@{}
    Publish36 $slot ([byte[]]::new($size)) 'none'
    Check36 boundaries (([bool]$slot.ack) -eq ($size -le 4096))
}
foreach ($size in 262143,262144,262145) {
    $data=$utf.GetBytes($utf.GetString($result).PadRight($size))
    $record=Expected36 $facts $data
    if ($size -gt 262144) { Check36 boundaries ($null -eq $record); continue }
    $bytes=$utf.GetBytes($record)
    $max=[Math]::Max($max,$bytes.Length)
    Check36 boundaries (Accept36 $facts $data $bytes (Digest36 $bytes))
}
[ordered]@{version=36;synthetic=$true;passed=($counts.Values | Measure-Object -Sum).Sum;groups=$counts;maxObservedReceipt=$max;runtimeAuthorized=$false} | ConvertTo-Json -Compress
