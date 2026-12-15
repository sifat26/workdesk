# Pure synthetic in-memory checks. Reads ONLY the sibling function library.
# Does not read historical sources, write receipts, or evaluate any candidate.
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version 2.0
. (Join-Path $PSScriptRoot 'AdapterPrealloc-v24.ps1')
$script:passed = 0; $script:failed = 0
$script:names = New-Object Collections.Generic.List[string]
$script:dispatch = 0
$utf8 = New-Object Text.UTF8Encoding($false, $true)
function Check24([string]$Name, [scriptblock]$Body) {
    try { & $Body; $script:passed++; $script:names.Add($Name) }
    catch { $script:failed++; Write-Output ('FAIL ' + $Name + ': ' + $_.Exception.Message) }
}
function Equal24($Actual, $Expected) {
    if ($Actual -cne $Expected) { throw ('assert expected=' + $Expected + ' actual=' + $Actual) }
}
function Reject24([scriptblock]$Body, [string]$Code) {
    $caught = $false
    try { $null = & $Body } catch {
        $caught = $true
        if ($_.Exception.Message -cne $Code) { throw ('wrong rejection: ' + $_.Exception.Message) }
    }
    if (-not $caught) { throw 'expected rejection' }
}
$hostile = New-Object psobject
Add-Member -InputObject $hostile -MemberType ScriptProperty -Name outcome -Value { $script:dispatch++; throw 'synthetic-getter' }
Add-Member -InputObject $hostile -MemberType ScriptMethod -Name ToString -Value { $script:dispatch++; throw 'synthetic-coercion' } -Force
Add-Member -InputObject $hostile -MemberType ScriptMethod -Name GetEnumerator -Value { $script:dispatch++; throw 'synthetic-enumeration' }
Add-Member -InputObject $hostile -MemberType ScriptMethod -Name GetType -Value { $script:dispatch++; throw 'synthetic-gettype' } -Force
Check24 'ASCII exact and empty' { Equal24 (Get-BoundedString24 'abc' 3) 'abc'; Equal24 (Get-BoundedString24 '' 1) '' }
$eacute = [string][char]0x00E9; $euro = [string][char]0x20AC; $emoji = [char]::ConvertFromUtf32(0x1F600)
Check24 'UTF8 widths exact 2 3 4' {
    Equal24 (Get-BoundedString24 $eacute 2) $eacute
    Equal24 (Get-BoundedString24 $euro 3) $euro
    Equal24 (Get-BoundedString24 $emoji 4) $emoji
}
Check24 'UTF8 overflow rejects before encoding' { Reject24 { Get-BoundedString24 $emoji 3 } 'adapter-string-overflow' }
Check24 'suffix included small cap' { Equal24 (Get-BoundedString24 'abc' 1 $true) '~' }
Check24 'UTF8 boundary suffix 2byte' { Equal24 (Get-BoundedString24 ($eacute + 'xx') 3 $true) ($eacute + '~') }
Check24 'UTF8 boundary suffix 3byte' { Equal24 (Get-BoundedString24 ($euro + 'xx') 4 $true) ($euro + '~') }
Check24 'surrogate pair never split' { Equal24 (Get-BoundedString24 ($emoji + 'xx') 4 $true) '~'; Equal24 (Get-BoundedString24 ($emoji + 'xx') 5 $true) ($emoji + '~') }
Check24 'invalid UTF16 including dropped tail' {
    Reject24 { Get-BoundedString24 ([string][char]0xD800) 1 $true } 'adapter-invalid-utf16'
    Reject24 { Get-BoundedString24 ('ab' + [char]0xDC00) 1 $true } 'adapter-invalid-utf16'
    Reject24 { Get-BoundedString24 ([string][char]0xD800 + 'x') 1 $true } 'adapter-invalid-utf16'
}
Check24 'all truncation byte caps' {
    $s = 'a' + $eacute + $euro + $emoji + 'end'
    for ($n = 1; $n -le 16; $n++) {
        $r = Get-BoundedString24 $s $n $true
        if ($utf8.GetByteCount($r) -gt $n) { throw 'byte-cap' }
        Equal24 ($utf8.GetString($utf8.GetBytes($r))) $r
    }
}
Check24 'string hard input bound' { Reject24 { Get-BoundedString24 ('x' * 4097) 4096 $true } 'adapter-string-input-limit' }
Check24 'allocation assertion strict byte bound' {
    Equal24 (Assert-BoundedAllocation24 $emoji 4) $true
    Reject24 { Assert-BoundedAllocation24 $emoji 3 } 'adapter-string-overflow'
}
Check24 'allocation rejects huge before encoding' { Reject24 { Assert-BoundedAllocation24 ('x' * 1048576) 4096 } 'adapter-string-input-limit' }
Check24 'all invalid string limits before hostile dispatch' {
    foreach ($limit in @($null,0,-1,4097,1.5,'4',[long]4,$hostile)) {
        Reject24 { Get-BoundedString24 $hostile $limit } 'adapter-limit'
        Reject24 { Assert-BoundedAllocation24 $hostile $limit } 'adapter-limit'
    }
}
Check24 'mode type rejected before value' { Reject24 { Get-BoundedString24 $hostile 4 $hostile } 'adapter-mode' }
Check24 'no hostile string coercion' { Reject24 { Get-BoundedString24 $hostile } 'adapter-string-type' }
Check24 'array untyped parameter rejects dictionary object and enumerable' {
    foreach ($v in @($hostile, @{outcome=$hostile}, (New-Object Collections.ArrayList), (1..4 | Get-Unique))) {
        # The last fixture is an ordinary CLR array and is tested separately.
        if ($v -isnot [object[]]) { Reject24 { Get-BoundedArray24 $v } 'adapter-array-type' }
    }
}
Check24 'array early size rejection before element inspection' { Reject24 { Get-BoundedArray24 ([object[]]@($hostile) * 129) } 'adapter-array-overflow' }
Check24 'array rejects nested and hostile elements without dispatch' {
    Reject24 { Get-BoundedArray24 ([object[]]@($hostile)) } 'adapter-element-type'
    Reject24 { Get-BoundedArray24 ([object[]]@(,([object[]]@(1)))) } 'adapter-element-type'
}
Check24 'array clone isolated after validation' {
    $a = [object[]]@(1,$true,$null,'public')
    $b = Get-BoundedArray24 $a 4; Equal24 $b.Length 4
    $a[0] = 2; Equal24 $b[0] 1
    $z = Get-BoundedArray24 ([object[]]@()) 1; Equal24 $z.Length 0
}
Check24 'array bounded strings and covariance' {
    Reject24 { Get-BoundedArray24 ([object[]]@(('x' * 129))) } 'adapter-string-input-limit'
    $b = Get-BoundedArray24 ([string[]]@('public')); Equal24 $b[0] 'public'
    Equal24 (Get-BoundedArray24 ([object[]]@(1) * 128)).Length 128
}
Check24 'invalid array limits' { foreach ($v in @(0,-1,129,'1',$hostile)) { Reject24 { Get-BoundedArray24 $hostile $v } 'adapter-limit' } }
Check24 'array ETS overrides never executed' {
    $a = [object[]]@(1)
    Add-Member -InputObject $a -MemberType ScriptMethod -Name Clone -Value { $script:dispatch++; throw 'synthetic-clone' } -Force
    Reject24 { Get-BoundedArray24 $a } 'adapter-extended-member'
    $b = [object[]]@($true,$false,0)
    Add-Member -InputObject $b -MemberType ScriptProperty -Name Length -Value { $script:dispatch++; throw 'synthetic-length' } -Force
    Reject24 { Convert-BoundedResult24 $b } 'adapter-extended-member'
}
Check24 'privacy positive labels only' {
    Equal24 (Get-RedactedDiagnostic24 'failure' 'primary-failure') 'primary-failure'
    Equal24 (Get-RedactedDiagnostic24 'cleanup' 'FAILED') 'FAILED'
    Reject24 { Get-RedactedDiagnostic24 'message' 'synthetic-secret' } 'adapter-label-key'
    Reject24 { Get-RedactedDiagnostic24 'failure' 'synthetic-secret' } 'adapter-label-value'
    Reject24 { Get-RedactedDiagnostic24 'Failure' 'none' } 'adapter-label-key'
}
Check24 'privacy limit before access and no coercion' {
    Reject24 { Get-RedactedDiagnostic24 $hostile $hostile 0 } 'adapter-limit'
    Reject24 { Get-RedactedDiagnostic24 'outcome' $hostile } 'adapter-string-type'
    Reject24 { Get-RedactedDiagnostic24 'failure' 'primary-failure' 1 } 'adapter-string-overflow'
}
Check24 'result narrow tuple types' {
    Reject24 { Convert-BoundedResult24 $hostile } 'adapter-array-type'
    Reject24 { Convert-BoundedResult24 @{failure=$hostile} } 'adapter-array-type'
    Reject24 { Convert-BoundedResult24 ([object[]]@($true)) } 'adapter-result-shape'
    Reject24 { Convert-BoundedResult24 ([object[]]@('true',$false,0)) } 'adapter-result-type'
    Reject24 { Convert-BoundedResult24 ([object[]]@($true,$hostile,0)) } 'adapter-result-type'
}
Check24 'result invalid limits and counts' {
    Reject24 { Convert-BoundedResult24 $hostile 0 } 'adapter-limit'
    Reject24 { Convert-BoundedResult24 ([object[]]@($true,$false,-1)) } 'adapter-secondary-limit'
    Reject24 { Convert-BoundedResult24 ([object[]]@($true,$false,17)) } 'adapter-secondary-limit'
    Reject24 { Convert-BoundedResult24 ([object[]]@($true,$false,2)) 1 } 'adapter-secondary-limit'
}
Check24 'primary retained through bounded secondary cleanup failures' {
    $r = [object[]]@($true,$true,0)
    for ($i = 0; $i -lt 100; $i++) { $r = Merge-BoundedFailure24 $r[0] $r[2] $r[1] }
    Equal24 $r[0] $true; Equal24 $r[1] $true; Equal24 $r[2] 16
    $p = Convert-BoundedResult24 $r; Equal24 $p[0] 'primary-failure'; Equal24 $p[1] 'FAILED'
}
Check24 'secondary cannot fabricate original primary' {
    $r = Merge-BoundedFailure24 $false 0 $true
    Equal24 $r[0] $false; Equal24 $r[2] 1
    Reject24 { Merge-BoundedFailure24 $hostile 0 $false } 'adapter-result-type'
}
Check24 'JSON reservation before hostile access' {
    Reject24 { Convert-BoundedJson24 $hostile 499 } 'adapter-json-reserve'
    Reject24 { Convert-BoundedJson24 $hostile 0 } 'adapter-limit'
}
Check24 'finite JSON maximum exhaustive states valid privacy safe' {
    $maximum = 0
    foreach ($primary in @($false,$true)) { foreach ($cleanup in @($false,$true)) {
        for ($n = 0; $n -le 16; $n++) {
            $b = Convert-BoundedJson24 ([object[]]@($primary,$cleanup,$n)) 500
            $maximum = [Math]::Max($maximum,$b.Length)
            $s = $utf8.GetString($b); $j = $s | ConvertFrom-Json
            Equal24 $j.runtimeAuthorized $false; Equal24 $j.outcome 'BLOCKED'
            Equal24 @($j.secondaryFailures).Count $n
            Equal24 $j.failure $(if ($primary) {'primary-failure'} else {'none'})
            Equal24 $b[$b.Length-1] 10
            if ($s.Contains('synthetic-secret')) { throw 'privacy-leak' }
        }
    } }
    Equal24 $maximum 482
}
Check24 'fallback exact valid JSON newline and byte reservation' {
    $b = Get-BoundedFallback24 126; Equal24 $b.Length 126; Equal24 $b[125] 10
    $j = $utf8.GetString($b) | ConvertFrom-Json
    Equal24 $j.failure 'serialization-failure'; Equal24 $j.runtimeAuthorized $false
    Reject24 { Get-BoundedFallback24 125 } 'adapter-fallback-reserve'
    Reject24 { Get-BoundedFallback24 -1 } 'adapter-limit'
}
Check24 'logical aggregate and cleanup allowance' {
    $e = Get-AdapterEnvelope24
    Equal24 ($e[6] + $e[7]) $e[8]
    if (482 + 126 -gt $e[5] -or $e[5] -gt $e[7]) { throw 'cleanup-reserve' }
    # Encoded data cap + a worst-case 8-byte reference clone, JSON and fallback.
    if (128 * 128 + 128 * 8 + 500 + 126 -gt $e[6]) { throw 'ordinary-reserve' }
}
Check24 'all hostile dispatch counters zero' { Equal24 $script:dispatch 0 }
[ordered]@{version=24;passed=$script:passed;failed=$script:failed;dispatchInvocations=$script:dispatch;checks=$script:names.ToArray();fullSourceAttestation=$false;allDiagnosticSinksBounded=$false;runtimeAuthorized=$false;runnableCandidate=$false} | ConvertTo-Json -Depth 4 -Compress
if ($script:failed) { exit 1 }
