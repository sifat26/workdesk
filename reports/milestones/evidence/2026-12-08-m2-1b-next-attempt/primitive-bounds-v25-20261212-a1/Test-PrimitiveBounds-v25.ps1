# Pure synthetic tests: imports ONLY sibling primitives; writes no files.
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version 2.0
. (Join-Path $PSScriptRoot 'PrimitiveBounds-v25.ps1')
$script:passed = 0; $script:failed = 0; $script:dispatch = 0
$script:checks = New-Object 'Collections.Generic.List[string]'
$encoder = New-Object Text.UTF8Encoding($false, $true)
function Check25([string]$Name, [scriptblock]$Body) {
    try { & $Body; $script:passed++; $script:checks.Add($Name) }
    catch { $script:failed++; Write-Output ('FAIL '+$Name+': '+$_.Exception.Message) }
}
function Equal25($Actual, $Expected) { if ($Actual -cne $Expected) { throw 'assertion' } }
function Reject25([scriptblock]$Body, [string]$Code) {
    $caught = $false
    try { $null = & $Body } catch {
        $caught = $true
        if ($_.Exception.Message -cne $Code) { throw ('wrong-rejection: '+$_.Exception.Message) }
    }
    if (-not $caught) { throw 'missing-rejection' }
}
$hostile = New-Object psobject
foreach ($name in @('Length','Count','Value','Item')) {
    Add-Member -InputObject $hostile -MemberType ScriptProperty -Name $name -Value { $script:dispatch++; throw 'getter-dispatch' } -Force
}
foreach ($name in @('ToString','GetType','GetEnumerator','Clone','Substring')) {
    Add-Member -InputObject $hostile -MemberType ScriptMethod -Name $name -Value { $script:dispatch++; throw 'method-dispatch' } -Force
}
$dictionary = @{synthetic='value'}
foreach ($name in @('Contains','GetEnumerator','ToString')) {
    Add-Member -InputObject $dictionary -MemberType ScriptMethod -Name $name -Value { $script:dispatch++; throw 'dictionary-dispatch' } -Force
}
$list = New-Object Collections.ArrayList
$null = $list.Add($hostile)
Add-Member -InputObject $list -MemberType ScriptMethod -Name GetEnumerator -Value { $script:dispatch++; throw 'list-dispatch' } -Force
$two = [string][char]0x00E9; $three = [string][char]0x20AC; $four = [char]::ConvertFromUtf32(0x1F600)
Check25 'ASCII empty exact one and maximum' {
    Equal25 (Get-BoundedString25 '' 1) ''
    Equal25 (Get-BoundedString25 'x' 1) 'x'
    Equal25 (Get-BoundedString25 ('x'*4096) 4096).Length 4096
}
Check25 'UTF8 boundary scalar widths including NUL and noncharacters' {
    foreach ($n in @(0,127,128,2047,2048,0xD7FF,0xE000,0xFFFF,0x10000,0x10FFFF)) {
        $s = [char]::ConvertFromUtf32($n); $cap = $encoder.GetByteCount($s)
        Equal25 (Get-BoundedString25 $s $cap) $s
        if ($cap -gt 1) { Reject25 { Get-BoundedString25 $s ($cap-1) } 'primitive-string-overflow' }
    }
}
Check25 'suffix fits cap one' { Equal25 (Get-BoundedString25 'abc' 1 $true) '~' }
Check25 'two three four byte prefixes remain whole' {
    Equal25 (Get-BoundedString25 ($two+'xx') 3 $true) ($two+'~')
    Equal25 (Get-BoundedString25 ($three+'xx') 4 $true) ($three+'~')
    Equal25 (Get-BoundedString25 ($four+'xx') 4 $true) '~'
    Equal25 (Get-BoundedString25 ($four+'xx') 5 $true) ($four+'~')
}
Check25 'independent scalar oracle for every mixed prefix and cap' {
    $scalars = @('a',$two,$three,$four,'z')
    for ($length = 0; $length -le 5; $length++) {
        $s = ''; for ($k = 0; $k -lt $length; $k++) { $s += $scalars[$k] }
        for ($cap = 1; $cap -le 14; $cap++) {
            $expected = $s
            if ($encoder.GetByteCount($s) -gt $cap) {
                $expected = ''
                for ($k = 0; $k -lt $length; $k++) {
                    if ($encoder.GetByteCount($expected+$scalars[$k]+'~') -gt $cap) { break }
                    $expected += $scalars[$k]
                }
                $expected += '~'
            }
            $actual = Get-BoundedString25 $s $cap $true
            Equal25 $actual $expected
            if ($encoder.GetByteCount($actual) -gt $cap) { throw 'cap-exceeded' }
            Equal25 ($encoder.GetString($encoder.GetBytes($actual))) $actual
        }
    }
}
Check25 '4096 unit multibyte scan stays finite' {
    $actual = Get-BoundedString25 ($three*4096) 4096 $true
    Equal25 ($encoder.GetByteCount($actual)) 4096
    Equal25 $actual (($three*1365)+'~')
    Equal25 (Get-BoundedString25 ($four*2048) 4096 $true) (($four*1023)+'~')
}
Check25 'malformed UTF16 even in discarded tail rejects' {
    foreach ($s in @([string][char]0xD800,[string][char]0xDC00,('abc'+[char]0xD800),([string][char]0xD800+'x'),([string][char]0xD800+[char]0xD800))) {
        Reject25 { Get-BoundedString25 $s 1 $true } 'primitive-invalid-utf16'
    }
}
Check25 '4097 and million unit input reject before scan or encoding' {
    Reject25 { Get-BoundedString25 ('x'*4097) 4096 $true } 'primitive-string-input-limit'
    Reject25 { Get-BoundedString25 ('x'*1048576) 4096 $true } 'primitive-string-input-limit'
    # Length gate wins over malformed first code unit.
    Reject25 { Get-BoundedString25 (([string][char]0xD800)+('x'*4096)) 4096 $true } 'primitive-string-input-limit'
}
Check25 'all invalid limit kinds reject before hostile input' {
    foreach ($limit in @($null,0,-1,4097,[long]4,[double]4,[decimal]4,[byte]4,'4',$true,[object[]]@(4),$hostile)) {
        Reject25 { Get-BoundedString25 $hostile $limit } 'primitive-limit'
        Reject25 { Assert-BoundedAllocation25 $hostile $limit } 'primitive-limit'
    }
}
Check25 'mode is exact bool before shape access' {
    foreach ($mode in @($null,0,1,'true',$hostile)) { Reject25 { Get-BoundedString25 $hostile 4 $mode } 'primitive-mode' }
}
Check25 'direct limit dependency rejects invalid maximum without coercion' {
    foreach ($max in @($null,0,-1,4097,'4',[long]4,$hostile)) { Reject25 { Assert-PrimitiveLimit25 $hostile $max } 'primitive-maximum' }
    Equal25 (Assert-PrimitiveLimit25 1 1) $null
}
Check25 'direct shape dependency accepts only literal kind values' {
    foreach ($kind in @($null,0,$hostile,'ARRAY','unknown')) { Reject25 { Assert-PrimitiveShape25 $hostile $kind } 'primitive-kind' }
}
Check25 'strings reject objects dictionaries lists and null without conversion' {
    foreach ($v in @($hostile,$dictionary,$list,$null,42,$false)) {
        Reject25 { Get-BoundedString25 $v } 'primitive-string-type'
        Reject25 { Assert-BoundedAllocation25 $v } 'primitive-string-type'
    }
}
Check25 'string Length and Substring ETS overrides never execute' {
    $s = Add-Member -InputObject ([string]::Concat('synthetic-','length25')) -MemberType ScriptProperty -Name Length -Value {$script:dispatch++;throw 'length'} -Force -PassThru
    Reject25 { Get-BoundedString25 $s } 'primitive-extended-member'
    $s = Add-Member -InputObject ([string]::Concat('synthetic-','substring25')) -MemberType ScriptMethod -Name Substring -Value {$script:dispatch++;throw 'substring'} -Force -PassThru
    Reject25 { Get-BoundedString25 $s 1 $true } 'primitive-extended-member'
}
Check25 'allocation assertion exact UTF8 cap and multibyte rejection' {
    Equal25 (Assert-BoundedAllocation25 $four 4) $true
    Reject25 { Assert-BoundedAllocation25 $four 3 } 'primitive-string-overflow'
    Reject25 { Assert-BoundedAllocation25 ('x'*129) 128 } 'primitive-string-input-limit'
    Reject25 { Assert-BoundedAllocation25 ('x'*1048576) 4096 } 'primitive-string-input-limit'
}
Check25 'allocation assertion rejects before downstream string scan' {
    & {
        function Get-BoundedString25 { $script:dispatch++; throw 'scan-dispatch' }
        Reject25 { Assert-BoundedAllocation25 ('x'*129) 128 } 'primitive-string-input-limit'
        Reject25 { Assert-BoundedAllocation25 $hostile 0 } 'primitive-limit'
    }
}
Check25 'array empty singleton and maximum preserve array identity and order' {
    $empty = Get-BoundedArray25 ([object[]]@()) 1
    Equal25 $empty.Length 0; Equal25 $empty.GetType() ([object[]])
    $one = Get-BoundedArray25 ([object[]]@(1)) 1
    Equal25 $one.Length 1; Equal25 $one[0] 1
    $original = [object[]]@(1,$true,$null,'public')
    $copy = Get-BoundedArray25 $original 4
    if ([object]::ReferenceEquals($original,$copy)) { throw 'same-array' }
    for ($k=0;$k -lt 4;$k++) { Equal25 $copy[$k] $original[$k] }
    $original[0]=2; Equal25 $copy[0] 1
    Equal25 (Get-BoundedArray25 ([object[]]@(1)*128)).Length 128
}
Check25 'array invalid limits precede shape and content' {
    foreach ($limit in @($null,0,-1,129,'1',[long]1,1.5,$true,$hostile)) {
        Reject25 { Get-BoundedArray25 $hostile $limit } 'primitive-limit'
    }
}
Check25 'array over length precedes hostile elements and validation' {
    Reject25 { Get-BoundedArray25 ([object[]]@($hostile)*129) } 'primitive-array-overflow'
    & {
        function Assert-BoundedAllocation25 { $script:dispatch++; throw 'element-validation' }
        Reject25 { Get-BoundedArray25 ([object[]]@('x')*129) } 'primitive-array-overflow'
    }
}
Check25 'no array binding conversion for enumerables or dictionaries' {
    foreach ($v in @($hostile,$dictionary,$list,$null,'text',42)) { Reject25 { Get-BoundedArray25 $v } 'primitive-array-type' }
}
Check25 'exact object SZ type excludes all typed and multidimensional arrays' {
    foreach ($v in @([string[]]@(),[string[]]@('text'),[uri[]]@(),[uri[]]@([uri]'https://example.invalid'),[int[]]@(1),[bool[]]@($true),[Array]::CreateInstance([object],2,2),[Array]::CreateInstance([object],[int[]]@(1),[int[]]@(1)))) {
        Reject25 { Get-BoundedArray25 $v } 'primitive-array-type'
    }
}
Check25 'array rejects nested and unsupported scalar element types' {
    foreach ($v in @($hostile,$dictionary,$list,[long]1,[double]1,[char]'a',[byte]1)) {
        $a=[object[]]::new(1);$a[0]=$v
        Reject25 { Get-BoundedArray25 $a } 'primitive-element-type'
    }
    $nested=[object[]]::new(1);$nested[0]=[object[]]@(1)
    Reject25 { Get-BoundedArray25 $nested } 'primitive-element-type'
}
Check25 'array strings have independent UTF16 and UTF8 cap' {
    Equal25 (Get-BoundedArray25 ([object[]]@(('x'*128))))[0].Length 128
    Equal25 (Get-BoundedArray25 ([object[]]@(($four*32))))[0] ($four*32)
    Reject25 { Get-BoundedArray25 ([object[]]@(('x'*129))) } 'primitive-string-input-limit'
    Reject25 { Get-BoundedArray25 ([object[]]@(($four*33))) } 'primitive-string-overflow'
    Reject25 { Get-BoundedArray25 ([object[]]@([string][char]0xDC00)) } 'primitive-invalid-utf16'
}
Check25 'array ETS GetType Length Clone overrides reject without dispatch' {
    foreach ($name in @('GetType','Clone')) {
        $a=[object[]]@(1)
        Add-Member -InputObject $a -MemberType ScriptMethod -Name $name -Value {$script:dispatch++;throw 'array-method'} -Force
        Reject25 { Get-BoundedArray25 $a } 'primitive-extended-member'
    }
    $a=[object[]]@(1)
    Add-Member -InputObject $a -MemberType ScriptProperty -Name Length -Value {$script:dispatch++;throw 'array-length'} -Force
    Reject25 { Get-BoundedArray25 $a } 'primitive-extended-member'
}
Check25 'no encoder constructor on primitive success or failure' {
    & {
        function New-Object { $script:dispatch++; throw 'constructor' }
        Equal25 (Get-BoundedString25 ($four+'xx') 5 $true) ($four+'~')
        Equal25 (Assert-BoundedAllocation25 'x' 1) $true
        Equal25 (Get-BoundedArray25 ([object[]]@(1,$null,'x'))).Length 3
        Reject25 { Get-BoundedString25 ('x'*4097) } 'primitive-string-input-limit'
    }
}
Check25 'zero hostile getter method enumerator coercion encoder dispatch' { Equal25 $script:dispatch 0 }
[ordered]@{version=25;passed=$script:passed;failed=$script:failed;hostileDispatch=$script:dispatch;checks=$script:checks.ToArray();fullSourceAttestation=$false;allDiagnosticSinksBounded=$false;runtimeAuthorized=$false;runnableCandidate=$false} | ConvertTo-Json -Depth 4 -Compress
if ($script:failed) { exit 1 }
