# Pure synthetic tests. Imports only the actual v26 library and unchanged v25
# primitives. No candidate, writer, native code, browser or filesystem writes.
$ErrorActionPreference='Stop'
Set-StrictMode -Version 2.0
. (Join-Path $PSScriptRoot 'FiniteAdapters-v26.ps1')
$script:passed=0;$script:failed=0;$script:dispatch=0
$script:names=New-Object 'Collections.Generic.List[string]'
$enc=New-Object Text.UTF8Encoding($false,$true)
function Check26([string]$Name,[scriptblock]$Body){
    try{& $Body;$script:passed++;$script:names.Add($Name)}
    catch{$script:failed++;Write-Output ('FAIL '+$Name+': '+$_.Exception.Message)}
}
function Eq26($Actual,$Expected){if($Actual -cne $Expected){throw 'assertion'}}
function Reject26([scriptblock]$Body,[string]$Code){
    $caught=$false
    try{$null=& $Body}catch{$caught=$true;if($_.Exception.Message -cne $Code){throw ('wrong-rejection: '+$_.Exception.Message)}}
    if(-not $caught){throw 'missing-rejection'}
}
function State26{return ,([object[]]@($false,0,0,$false,0,0,$false,$false,0,$false,0,0))}
$hostile=New-Object psobject
foreach($n in @('Length','Count','Value','Item','failure','normalCases')){Add-Member -InputObject $hostile -MemberType ScriptProperty -Name $n -Value {$script:dispatch++;throw 'getter'} -Force}
foreach($n in @('ToString','GetType','GetEnumerator','Clone','Substring')){Add-Member -InputObject $hostile -MemberType ScriptMethod -Name $n -Value {$script:dispatch++;throw 'method'} -Force}
$d=@{name='synthetic-secret';failure='synthetic-secret'}
foreach($n in @('Contains','GetEnumerator','ToString')){Add-Member -InputObject $d -MemberType ScriptMethod -Name $n -Value {$script:dispatch++;throw 'dictionary'} -Force}
$list=New-Object Collections.ArrayList;$null=$list.Add($hostile)
Add-Member -InputObject $list -MemberType ScriptMethod -Name GetEnumerator -Value {$script:dispatch++;throw 'iterator'} -Force

Check26 'all positive key and value labels are generated literals' {
    foreach($pair in @(@('outcome','BLOCKED'),@('failure','none'),@('failure','primary-failure'),@('failure','serialization-failure'),@('cleanup','NOT_RUN'),@('cleanup','VERIFIED'),@('cleanup','FAILED'),@('secondary','secondary-failure'))){Eq26 (Get-RedactedDiagnostic26 $pair[0] $pair[1]) $pair[1]}
}
Check26 'innocuous keys cannot carry arbitrary values or sensitive text' {
    foreach($value in @('synthetic-secret','path C:\synthetic','--synthetic=secret','message','primary-failure-extra',([string][char]0xD800))){Reject26 {Get-RedactedDiagnostic26 'failure' $value} 'finite-label-value'}
    foreach($key in @('name','message','path','argv','secret','Failure','outCOME')){Reject26 {Get-RedactedDiagnostic26 $key 'none'} 'finite-label-key'}
    Reject26 {Get-RedactedDiagnostic26 ('k'*17) 'none'} 'finite-label-length'
    Reject26 {Get-RedactedDiagnostic26 'failure' ('s'*33)} 'finite-label-length'
}
Check26 'diagnostic string limits reject without coercion or unsupported dispatch' {
    foreach($limit in @($null,0,-1,129,[long]4,'4',$hostile)){Reject26 {Get-RedactedDiagnostic26 $hostile $hostile $limit} 'primitive-limit'}
    Reject26 {Get-RedactedDiagnostic26 $hostile 'none'} 'primitive-string-type'
    Reject26 {Get-RedactedDiagnostic26 'failure' $hostile} 'primitive-string-type'
    Reject26 {Get-RedactedDiagnostic26 'failure' 'primary-failure' 1} 'primitive-string-overflow'
}
Check26 'state rejects bags getters enumerables and scalar inputs before projection' {
    foreach($v in @($hostile,$d,$list,$null,'synthetic-secret',42,$false)){
        Reject26 {Get-ValidatedState26 $v} 'primitive-array-type'
        Reject26 {Convert-BoundedJson26 $v} 'primitive-array-type'
    }
}
Check26 'state rejects wrong array shapes and typed rank or lower bound' {
    foreach($v in @([int[]]@(1),[string[]]@(),[Array]::CreateInstance([object],2,6),[Array]::CreateInstance([object],[int[]]@(12),[int[]]@(1)))){Reject26 {Get-ValidatedState26 $v} 'primitive-array-type'}
    foreach($v in @([object[]]@(),[object[]]@(1),([object[]]@($hostile)*13))){Reject26 {Get-ValidatedState26 $v} 'finite-state-shape'}
}
Check26 'every state position rejects unsupported types before conversion' {
    foreach($i in 0..11){foreach($bad in @($hostile,$d,$null,'synthetic-secret',[long]1,[double]1)){$r=State26;$r[$i]=$bad;Reject26 {Get-ValidatedState26 $r} 'finite-state-type'}}
    foreach($i in @(0,3,6,7,9)){$r=State26;$r[$i]=1;Reject26 {Get-ValidatedState26 $r} 'finite-state-type'}
    foreach($i in @(1,2,4,5,8,10,11)){$r=State26;$r[$i]=$true;Reject26 {Get-ValidatedState26 $r} 'finite-state-type'}
}
Check26 'every integer bound exact endpoints and overflow reject' {
    foreach($pair in @(@(1,2),@(2,16),@(4,84),@(5,9),@(8,128),@(10,128),@(11,32))){
        foreach($bad in @(-1,($pair[1]+1),[int]::MaxValue,[int]::MinValue)){$r=State26;$r[$pair[0]]=$bad;Reject26 {Get-ValidatedState26 $r} 'finite-state-range'}
        $r=State26;$r[$pair[0]]=$pair[1];Eq26 (Get-ValidatedState26 $r)[$pair[0]] $pair[1]
    }
    $r=State26;$r[3]=$true;Reject26 {Get-ValidatedState26 $r} 'finite-state-overflow'
}
Check26 'state validates all elements before bounded copy and never mutates input' {
    & {function Get-BoundedArray25 {$script:dispatch++;throw 'copy'}
        $r=State26;$r[11]=$hostile;Reject26 {Get-ValidatedState26 $r} 'finite-state-type'
        $r=State26;$r[11]=33;Reject26 {Get-ValidatedState26 $r} 'finite-state-range'
    }
    $r=State26;$copy=Get-ValidatedState26 $r
    if([object]::ReferenceEquals($r,$copy)){throw 'same-state'};$copy[0]=$true;Eq26 $r[0] $false
}
Check26 'array ETS metadata overrides reject without dispatch' {
    foreach($n in @('GetType','Clone')){$r=State26;Add-Member -InputObject $r -MemberType ScriptMethod -Name $n -Value {$script:dispatch++;throw 'array-method'} -Force;Reject26 {Get-ValidatedState26 $r} 'primitive-extended-member'}
    $r=State26;Add-Member -InputObject $r -MemberType ScriptProperty -Name Length -Value {$script:dispatch++;throw 'array-length'} -Force;Reject26 {Convert-BoundedJson26 $r} 'primitive-extended-member'
}
Check26 'projection retains all bounded failure count and evidence fields' {
    $r=[object[]]@($true,1,16,$true,84,9,$true,$true,128,$true,128,32)
    $p=Convert-BoundedResult26 $r
    Eq26 $p.Count 18;Eq26 $p.failure 'primary-failure';Eq26 $p.cleanup 'VERIFIED';Eq26 $p.secondaryCount 16;Eq26 $p.secondaryOverflow $true
    Eq26 $p.normalCases 84;Eq26 $p.failureCases 9;Eq26 $p.handlesClosed $true;Eq26 $p.browserStarted $true
    Eq26 $p.rootReferences 128;Eq26 $p.exclusiveProof $true;Eq26 $p.memberCount 128;Eq26 $p.eventCount 32
    Eq26 $p.secondaryFailures.Length 16;Eq26 $p.sourceCompleteness 'UNPROVED';Eq26 $p.runtimeAuthorized $false;Eq26 $p.outcome 'BLOCKED'
}
Check26 'primary bit counts evidence and cleanup survive 100 secondary merges' {
    foreach($primary in @($false,$true)){$original=[object[]]@($primary,1,0,$false,84,9,$true,$false,12,$true,128,32);$r=$original
        for($i=0;$i -lt 100;$i++){$r=Merge-BoundedFailure26 $r ($i -eq 0);Eq26 $r[0] $primary;Eq26 $r[1] 2;Eq26 $r[4] 84;Eq26 $r[10] 128;Eq26 $r[11] 32}
        Eq26 $r[2] 16;Eq26 $r[3] $true;Eq26 $original[2] 0;Eq26 $original[1] 1
    }
    foreach($bad in @($null,0,'true',$hostile)){Reject26 {Merge-BoundedFailure26 $hostile $bad} 'finite-cleanup-type'}
}
Check26 'overflow becomes explicit only on the seventeenth secondary failure' {
    $r=State26;for($i=0;$i -lt 16;$i++){$r=Merge-BoundedFailure26 $r};Eq26 $r[2] 16;Eq26 $r[3] $false
    $r=Merge-BoundedFailure26 $r;Eq26 $r[2] 16;Eq26 $r[3] $true
}
$script:jsonStates=0;$script:maxBytes=0
Check26 'finite state extrema parse as strict UTF8 JSON including exactly one LF' {
    foreach($primary in @($false,$true)){foreach($cleanup in 0..2){foreach($n in 0..16){foreach($high in @($false,$true)){
        $r=State26;$r[0]=$primary;$r[1]=$cleanup;$r[2]=$n
        if($high){$r[4]=84;$r[5]=9;$r[6]=$true;$r[7]=$true;$r[8]=128;$r[9]=$true;$r[10]=128;$r[11]=32;if($n -eq 16){$r[3]=$true}}
        $b=Convert-BoundedJson26 $r 1024;$text=$enc.GetString($b);$j=$text|ConvertFrom-Json
        Eq26 $b.GetType() ([byte[]]);if($b.Length -gt 1024){throw 'byte-bound'};Eq26 $b[$b.Length-1] 10
        if($text.Contains("`r") -or $text.Substring(0,$text.Length-1).Contains("`n")){throw 'newline'}
        foreach($byte in $b){if($byte -gt 127){throw 'not-ascii'}}
        Eq26 $j.version 26;Eq26 $j.failure $(if($primary){'primary-failure'}else{'none'})
        Eq26 $j.cleanup (@('NOT_RUN','VERIFIED','FAILED')[$cleanup]);Eq26 $j.secondaryCount $n;Eq26 @($j.secondaryFailures).Count $n
        Eq26 $j.secondaryOverflow $r[3];Eq26 $j.normalCases $r[4];Eq26 $j.failureCases $r[5]
        Eq26 $j.handlesClosed $r[6];Eq26 $j.browserStarted $r[7];Eq26 $j.rootReferences $r[8];Eq26 $j.exclusiveProof $r[9]
        Eq26 $j.memberCount $r[10];Eq26 $j.eventCount $r[11];Eq26 $j.sourceCompleteness 'UNPROVED'
        Eq26 $j.outcome 'BLOCKED';Eq26 $j.acceptance 'PENDING BROWSER';Eq26 $j.runtimeAuthorized $false
        foreach($label in $j.secondaryFailures){Eq26 $label 'secondary-failure'}
        $script:maxBytes=[Math]::Max($script:maxBytes,$b.Length);$script:jsonStates++
    }}}}
}
Check26 'independent generic serializer oracle and componentwise worst case' {
    # Independent test oracle only; never present in the adapter library.
    $expected=[ordered]@{version=26;outcome='BLOCKED';acceptance='PENDING BROWSER';runtimeAuthorized=$false
        failure='primary-failure';cleanup='VERIFIED';secondaryCount=16;secondaryOverflow=$false
        normalCases=84;failureCases=9;handlesClosed=$false;browserStarted=$false;rootReferences=128;exclusiveProof=$false
        memberCount=128;eventCount=32;sourceCompleteness='UNPROVED';secondaryFailures=@('secondary-failure')*16}
    $text=($expected|ConvertTo-Json -Depth 4 -Compress)+"`n"
    $r=[object[]]@($true,1,16,$false,84,9,$false,$false,128,$false,128,32)
    $b=Convert-BoundedJson26 $r 1024;Eq26 ($enc.GetString($b)) $text
    $script:maxBytes=[Math]::Max($script:maxBytes,$b.Length)
    Eq26 $b.Length 718
    if($enc.GetByteCount($text) -gt 1024){throw 'oracle-cap'}
}
Check26 'fixed fallback is valid exact JSON plus LF without substring repair' {
    $b=Get-BoundedFallback26 126;Eq26 $b.Length 126;Eq26 $b[125] 10
    Eq26 ($enc.GetString($b)) ('{"version":26,"outcome":"BLOCKED","failure":"serialization-failure","acceptance":"PENDING BROWSER","runtimeAuthorized":false}'+"`n")
    $j=$enc.GetString($b)|ConvertFrom-Json;Eq26 $j.failure 'serialization-failure';Eq26 $j.runtimeAuthorized $false
    Reject26 {Get-BoundedFallback26 125} 'finite-fallback-reserve'
}
Check26 'invalid JSON limits and values reject before projection or encoding' {
    & {function Convert-BoundedResult26 {$script:dispatch++;throw 'projection'}
        function New-Object {$script:dispatch++;throw 'encoder'}
        foreach($limit in @($null,0,-1,4097,[long]1024,'1024',$hostile)){Reject26 {Convert-BoundedJson26 $hostile $limit} 'primitive-limit'}
        Reject26 {Convert-BoundedJson26 $hostile 1023} 'finite-json-reserve'
        Reject26 {Get-BoundedFallback26 125} 'finite-fallback-reserve'
    }
    & {function New-Object {$script:dispatch++;throw 'encoder'}
        Reject26 {Convert-BoundedJson26 $hostile 1024} 'primitive-array-type'
        $r=State26;$r[2]=17;Reject26 {Convert-BoundedJson26 $r 1024} 'finite-state-range'
    }
}
Check26 'fallback limits reject before encoding and invalid state precedes emission bytes' {
    & {function New-Object {$script:dispatch++;throw 'encoder'}
        foreach($limit in @($null,0,-1,4097,[long]126,'126',$hostile)){Reject26 {Get-BoundedFallback26 $limit} 'primitive-limit'}
    }
    & {function Convert-BoundedJson26 {$script:dispatch++;throw 'json'}
        function Get-BoundedFallback26 {$script:dispatch++;throw 'fallback'}
        Reject26 {New-BoundedEmission26 $hostile ([object[]]@(0,0))} 'primitive-array-type'
    }
}
Check26 'invariant integer formatting does not invoke ETS ToString' {
    $n=Add-Member -InputObject ([int]42) -MemberType ScriptMethod -Name ToString -Value {$script:dispatch++;throw 'integer-format'} -Force -PassThru
    $r=State26;$r[4]=$n;$j=$enc.GetString((Convert-BoundedJson26 $r))|ConvertFrom-Json;Eq26 $j.normalCases 42
}
Check26 'ledger validation rejects hostile shapes types and out of range counts' {
    foreach($v in @($hostile,$d,$list,$null,[int[]]@(0,0))){Reject26 {Reserve-BoundedAdapter26 $v} 'primitive-array-type'}
    Reject26 {Reserve-BoundedAdapter26 ([object[]]@(0))} 'finite-ledger-shape'
    foreach($bad in @($hostile,$null,'0',[long]0)){
        Reject26 {Reserve-BoundedAdapter26 ([object[]]@($bad,0))} 'finite-ledger-type'
        Reject26 {Reserve-BoundedAdapter26 ([object[]]@(0,$bad))} 'finite-ledger-type'
    }
    foreach($v in @([object[]]@(-1,0),[object[]]@(0,-1),[object[]]@(65537,0),[object[]]@(0,16385),[object[]]@([int]::MaxValue,0))){Reject26 {Reserve-BoundedAdapter26 $v} 'finite-ledger-range'}
}
Check26 'aggregate and cleanup reservations exact boundaries cannot cross borrow' {
    $r=Reserve-BoundedAdapter26 ([object[]]@(64512,16258));Eq26 $r[0] 65536;Eq26 $r[1] 16384;Eq26 ($r[0]+$r[1]) 81920
    Reject26 {Reserve-BoundedAdapter26 ([object[]]@(64513,0))} 'finite-ordinary-reserve'
    Reject26 {Reserve-BoundedAdapter26 ([object[]]@(0,16259))} 'finite-cleanup-reserve'
    Reject26 {Reserve-BoundedAdapter26 ([object[]]@(65536,0))} 'finite-ordinary-reserve'
    Reject26 {Reserve-BoundedAdapter26 ([object[]]@(0,16384))} 'finite-cleanup-reserve'
}
Check26 'reservation rejection precedes state projection and both encoders' {
    & {function Get-ValidatedState26 {$script:dispatch++;throw 'state'}
        function Convert-BoundedJson26 {$script:dispatch++;throw 'json'}
        function Get-BoundedFallback26 {$script:dispatch++;throw 'fallback'}
        Reject26 {New-BoundedEmission26 $hostile ([object[]]@(64513,0))} 'finite-ordinary-reserve'
        Reject26 {New-BoundedEmission26 $hostile ([object[]]@(0,16259))} 'finite-cleanup-reserve'
    }
}
Check26 'combined emission retains primary and all evidence with fixed fallback' {
    $r=[object[]]@($true,2,16,$true,84,9,$false,$false,128,$false,128,32);$ledger=[object[]]@(0,0)
    $e=New-BoundedEmission26 $r $ledger
    Eq26 $e.Length 4;Eq26 $e[0].GetType() ([byte[]]);Eq26 $e[1].Length 126
    if($e[0].Length+$e[1].Length -gt 1150){throw 'combined-byte-cap'}
    for($i=0;$i -lt 12;$i++){Eq26 $e[2][$i] $r[$i]}
    Eq26 $e[3][0] 1024;Eq26 $e[3][1] 126;Eq26 $ledger[0] 0
    $r[0]=$false;Eq26 $e[2][0] $true
}
Check26 'carried value ledger bounds 64 retained emission pairs' {
    $ledger=[object[]]@(0,0);$total=0;$r=State26
    for($i=0;$i -lt 64;$i++){$e=New-BoundedEmission26 $r $ledger;$ledger=$e[3];$total+=$e[0].Length+$e[1].Length}
    Eq26 $ledger[0] 65536;Eq26 $ledger[1] 8064
    if($total -gt 73600 -or $total -gt $ledger[0]+$ledger[1]){throw 'aggregate-payload'}
    Reject26 {New-BoundedEmission26 $r $ledger} 'finite-ordinary-reserve'
}
Check26 'primitive truncation suffix and UTF8 work with fixed diagnostic labels' {
    Eq26 (Get-BoundedString25 (Get-RedactedDiagnostic26 'failure' 'primary-failure') 8 $true) 'primary~'
    $s=[char]::ConvertFromUtf32(0x10FFFF)
    Eq26 (Get-BoundedString25 ($s+'ab') 5 $true) ($s+'~')
    Reject26 {Get-RedactedDiagnostic26 'failure' $s} 'finite-label-value'
    Reject26 {Get-BoundedString25 ('ok'+[char]0xD800) 1 $true} 'primitive-invalid-utf16'
}
Check26 'no generic serializer used by actual valid emission' {
    & {function ConvertTo-Json {$script:dispatch++;throw 'generic-serialization'}
        $e=New-BoundedEmission26 (State26) ([object[]]@(0,0));Eq26 $e[1].Length 126
    }
}
Check26 'envelope publishes only logical payload claims and false authority' {
    $e=Get-AdapterEnvelope26;Eq26 $e.retainedEncodedMax 1150;Eq26 $e.totalPayloadLimit 81920
    Eq26 $e.actualClrHeap 'UNPROVED';Eq26 $e.integrated $false;Eq26 $e.fullSourceAttestation $false
    Eq26 $e.allDiagnosticSinksBounded $false;Eq26 $e.runtimeAuthorized $false;Eq26 $e.runnableCandidate $false
}
Check26 'zero hostile getter iterator coercion method serializer dispatch' {Eq26 $script:dispatch 0}
[ordered]@{version=26;passed=$script:passed;failed=$script:failed;hostileDispatch=$script:dispatch;jsonStates=$script:jsonStates;worstJsonIncludingLF=$script:maxBytes;jsonReservation=1024;fallbackIncludingLF=126;retainedEncodedMax=1150;checks=$script:names.ToArray();integrated=$false;fullSourceAttestation=$false;allDiagnosticSinksBounded=$false;runtimeAuthorized=$false;runnableCandidate=$false}|ConvertTo-Json -Depth 4 -Compress
if($script:failed){exit 1}
