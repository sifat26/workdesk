# Standalone pure adapters; NOT wired into any candidate, writer or native receiver.
# Trusted PowerShell 5.1/.NET interpreter and unmodified built-in type data assumed.
# No arbitrary getters, dictionaries, enumerables, reflection, serialization or callbacks.
# Limits are untyped at binding; reject before coercion/dispatch. Caller-owned input
# allocation and ambient interpreter/OS allocation are outside the logical bounds.
Set-StrictMode -Version 2.0

function Assert-AdapterShape24($Value, $Kind) {
    # Inspect fixed-name ETS descriptors without reading their Value. Reject
    # instance ScriptProperty/ScriptMethod/CodeProperty/AliasProperty overrides.
    # No enumeration of the object's properties or arbitrary receiver dispatch.
    if ($Kind -ceq 'string') {
        if ($Value -isnot [string]) { throw 'adapter-string-type' }
        if ($Value.psobject.Members['Length'].MemberType -ne [Management.Automation.PSMemberTypes]::Property -or
            $Value.psobject.Members['Substring'].MemberType -ne [Management.Automation.PSMemberTypes]::Method) { throw 'adapter-extended-member' }
    } else {
        if ($Value -isnot [object[]]) { throw 'adapter-array-type' }
        if ($Value.psobject.Members['Length'].MemberType -ne [Management.Automation.PSMemberTypes]::Property -or
            $Value.psobject.Members['Clone'].MemberType -ne [Management.Automation.PSMemberTypes]::Method) { throw 'adapter-extended-member' }
    }
}

function Assert-AdapterLimit24($Value, $Maximum) {
    if ($Value -isnot [int] -or $Value -lt 1 -or $Value -gt $Maximum) { throw 'adapter-limit' }
}

function Get-BoundedString24($Value, $MaxBytes = 4096, $Truncate = $false) {
    Assert-AdapterLimit24 $MaxBytes 4096
    if ($Truncate -isnot [bool]) { throw 'adapter-mode' }
    Assert-AdapterShape24 $Value 'string'
    # String is sealed. Reject before encoding, copying, or scanning oversized input.
    if ($Value.Length -gt 4096) { throw 'adapter-string-input-limit' }
    $count = 0; $keep = 0; $prefixBytes = 0
    # Suffix is fixed ASCII '~', INCLUDED in MaxBytes. Validate all bounded input
    # including any removed tail; never split a surrogate pair or a UTF-8 scalar.
    for ($i = 0; $i -lt $Value.Length; $i++) {
        $c = [int][char]$Value[$i]; $units = 1
        if ($c -ge 0xD800 -and $c -le 0xDBFF) {
            if ($i + 1 -ge $Value.Length) { throw 'adapter-invalid-utf16' }
            $d = [int][char]$Value[$i + 1]
            if ($d -lt 0xDC00 -or $d -gt 0xDFFF) { throw 'adapter-invalid-utf16' }
            $width = 4; $units = 2
        } elseif ($c -ge 0xDC00 -and $c -le 0xDFFF) { throw 'adapter-invalid-utf16' }
        elseif ($c -le 0x7F) { $width = 1 }
        elseif ($c -le 0x7FF) { $width = 2 }
        else { $width = 3 }
        $count += $width
        if ($prefixBytes + $width -le $MaxBytes - 1 -and $keep -eq $i) {
            $prefixBytes += $width; $keep = $i + $units
        }
        $i += $units - 1
    }
    if ($count -le $MaxBytes) { return $Value }
    if (-not $Truncate) { throw 'adapter-string-overflow' }
    return $Value.Substring(0, $keep) + '~'
}

function Assert-BoundedAllocation24($RawValue, $StringMax = 4096) {
    Assert-AdapterLimit24 $StringMax 4096
    Assert-AdapterShape24 $RawValue 'string'
    # At least one UTF-8 byte per UTF-16 unit for well-formed text. No GetBytes.
    if ($RawValue.Length -gt $StringMax) { throw 'adapter-string-input-limit' }
    $null = Get-BoundedString24 $RawValue $StringMax $false
    return $true
}

function Get-BoundedArray24($Items, $MaxItems = 128) {
    Assert-AdapterLimit24 $MaxItems 128
    # Only CLR reference SZ arrays; no parameter object[] conversion or foreach
    # over untrusted input. Reject all values except exact primitive element kinds.
    Assert-AdapterShape24 $Items 'array'
    if ($Items.Length -gt $MaxItems) { throw 'adapter-array-overflow' }
    for ($i = 0; $i -lt $Items.Length; $i++) {
        $v = $Items[$i]
        if ($v -is [string]) { $null = Assert-BoundedAllocation24 $v 128 }
        elseif ($v -isnot [int] -and $v -isnot [bool] -and $null -ne $v) { throw 'adapter-element-type' }
    }
    # Clone only AFTER full type/length/content validation. At most 128 references.
    return ,$Items.Clone()
}

function Get-RedactedDiagnostic24($Key, $Value, $MaxBytes = 128) {
    Assert-AdapterLimit24 $MaxBytes 128
    Assert-AdapterShape24 $Key 'string'
    Assert-AdapterShape24 $Value 'string'
    if ($Key.Length -gt 16 -or $Value.Length -gt 32) { throw 'adapter-label-type' }
    # Positive, case-sensitive schema: even innocently named fields cannot carry
    # arbitrary strings. No raw exception/name/message/path/argv is retained.
    $label = switch -CaseSensitive ($Key) {
        'outcome' { if ($Value -ceq 'BLOCKED') { 'BLOCKED' } else { throw 'adapter-label-value' }; break }
        'failure' { switch -CaseSensitive ($Value) {
            'none' { 'none'; break }
            'primary-failure' { 'primary-failure'; break }
            'serialization-failure' { 'serialization-failure'; break }
            default { throw 'adapter-label-value' }
        }; break }
        'cleanup' { switch -CaseSensitive ($Value) {
            'NOT_RUN' { 'NOT_RUN'; break }
            'VERIFIED' { 'VERIFIED'; break }
            'FAILED' { 'FAILED'; break }
            default { throw 'adapter-label-value' }
        }; break }
        'secondary' { if ($Value -ceq 'secondary-failure') { 'secondary-failure' } else { throw 'adapter-label-value' }; break }
        default { throw 'adapter-label-key' }
    }
    return Get-BoundedString24 $label $MaxBytes $false
}

function Convert-BoundedResult24($Value, $MaxItems = 16) {
    Assert-AdapterLimit24 $MaxItems 16
    # Record: [primary:bool, cleanupFailed:bool, secondaryCount:int]. No object
    # projection, implicit truthiness, enumeration, or dictionary/property access.
    Assert-AdapterShape24 $Value 'array'
    if ($Value.Length -ne 3) { throw 'adapter-result-shape' }
    if ($Value[0] -isnot [bool] -or $Value[1] -isnot [bool] -or $Value[2] -isnot [int]) { throw 'adapter-result-type' }
    if ($Value[2] -lt 0 -or $Value[2] -gt $MaxItems) { throw 'adapter-secondary-limit' }
    $primary = if ($Value[0]) { 'primary-failure' } else { 'none' }
    $cleanup = if ($Value[1]) { 'FAILED' } else { 'NOT_RUN' }
    # Labels are generated literals. Output remains blocked even with no errors.
    return ,([object[]]@($primary, $cleanup, $Value[2]))
}

function Merge-BoundedFailure24($Primary, $SecondaryCount, $CleanupFailed) {
    # Validate all incoming inert state before creating a new record. Primary
    # presence is immutable; a secondary/cleanup failure cannot replace it.
    $state = Convert-BoundedResult24 ([object[]]@($Primary, $CleanupFailed, $SecondaryCount))
    $next = [Math]::Min(16, $state[2] + 1)
    return ,([object[]]@($Primary, $CleanupFailed, [int]$next))
}

function Convert-BoundedJson24($Value, $MaxBytes = 4096) {
    Assert-AdapterLimit24 $MaxBytes 4096
    # Universal schema maximum (16 secondary labels, longest primary/cleanup),
    # including LF, is 482 ASCII bytes; reserve a conservative 500 bytes. Reserve BEFORE building strings/encoding.
    if ($MaxBytes -lt 500) { throw 'adapter-json-reserve' }
    $r = Convert-BoundedResult24 $Value
    $secondary = ''
    for ($i = 0; $i -lt $r[2]; $i++) {
        if ($i -ne 0) { $secondary += ',' }
        $secondary += '"secondary-failure"'
    }
    $text = '{"version":24,"outcome":"BLOCKED","acceptance":"PENDING BROWSER","runtimeAuthorized":false,"failure":"' + $r[0] + '","cleanup":"' + $r[1] + '","secondaryFailures":[' + $secondary + ']}' + "`n"
    # ASCII only from finite literals, bool-derived labels and bounded loop count.
    $utf8 = New-Object Text.UTF8Encoding($false, $true)
    return ,$utf8.GetBytes($text)
}

function Get-BoundedFallback24($MaxBytes = 4096) {
    Assert-AdapterLimit24 $MaxBytes 4096
    # Fixed valid ASCII JSON + LF: 126 bytes. Check reservation before encoding.
    if ($MaxBytes -lt 126) { throw 'adapter-fallback-reserve' }
    $text = '{"version":24,"outcome":"BLOCKED","failure":"serialization-failure","acceptance":"PENDING BROWSER","runtimeAuthorized":false}' + "`n"
    return ,(New-Object Text.UTF8Encoding($false, $true)).GetBytes($text)
}

function Get-AdapterEnvelope24 {
    # Finite logical data bound for ONE invocation, not CLR heap or event history.
    # String input <=4096 UTF-16 units; resulting string <=4096 UTF-8 bytes.
    # Primitive array <=128 * 128 UTF-8 string bytes, reference clone <=128 slots.
    # JSON maximum <=500, fallback=126; retain primary+fallback <=626 bytes.
    # 16 cleanup labels need <=321 serialized bytes, included in JSON maximum.
    # Independent logical workspace allowance: 65536 ordinary + 16384 cleanup
    # = 81920. No writer/broker/native aggregate or repeated-call budget claimed.
    return ,([int[]]@(4096, 128, 16384, 500, 126, 626, 65536, 16384, 81920))
}
