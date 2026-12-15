# Standalone primitives only; no projection, serializer, fallback, writer or candidate.
# Reuses v24 finite UTF-16 scan/UTF-8 width calculation. Trusted PowerShell 5.1,
# standard built-in type data/commands, no concurrent input mutation required.
# Untyped binding is intentional: never coerce an input/limit or enumerate it.
Set-StrictMode -Version 2.0

function Assert-PrimitiveLimit25($Value, $Maximum) {
    # This direct dependency also rejects unsupported maximums before comparison.
    if ($Maximum -isnot [int] -or $Maximum -lt 1 -or $Maximum -gt 4096) { throw 'primitive-maximum' }
    if ($Value -isnot [int] -or $Value -lt 1 -or $Value -gt $Maximum) { throw 'primitive-limit' }
}

function Assert-PrimitiveShape25($Value, $Kind) {
    if ($Kind -isnot [string]) { throw 'primitive-kind' }
    if ($Kind -ceq 'string') {
        # System.String is sealed. Inspect fixed descriptors, never their Value.
        if ($Value -isnot [string]) { throw 'primitive-string-type' }
        if ($Value.psobject.Members['Length'].MemberType -ne [Management.Automation.PSMemberTypes]::Property -or
            $Value.psobject.Members['Substring'].MemberType -ne [Management.Automation.PSMemberTypes]::Method) { throw 'primitive-extended-member' }
    } elseif ($Kind -ceq 'array') {
        if ($Value -isnot [object[]]) { throw 'primitive-array-type' }
        # Guard GetType before calling it, then require the exact reference SZ
        # object array type. No covariance, value arrays, nonzero bounds or ranks.
        if ($Value.psobject.Members['GetType'].MemberType -ne [Management.Automation.PSMemberTypes]::Method -or
            $Value.psobject.Members['Length'].MemberType -ne [Management.Automation.PSMemberTypes]::Property -or
            $Value.psobject.Members['Clone'].MemberType -ne [Management.Automation.PSMemberTypes]::Method) { throw 'primitive-extended-member' }
        if (-not [object]::ReferenceEquals($Value.GetType(), [object[]])) { throw 'primitive-array-type' }
    } else { throw 'primitive-kind' }
}

function Get-BoundedString25($Value, $MaxBytes = 4096, $Truncate = $false) {
    Assert-PrimitiveLimit25 $MaxBytes 4096
    if ($Truncate -isnot [bool]) { throw 'primitive-mode' }
    Assert-PrimitiveShape25 $Value 'string'
    if ($Value.Length -gt 4096) { throw 'primitive-string-input-limit' }
    $count = 0; $keep = 0; $prefixBytes = 0
    # Scan <=4096 UTF-16 units, including discarded tail; no encoder allocation.
    # Fixed ASCII '~' suffix is included in MaxBytes and cannot split a scalar.
    for ($i = 0; $i -lt $Value.Length; $i++) {
        $c = [int][char]$Value[$i]; $units = 1
        if ($c -ge 0xD800 -and $c -le 0xDBFF) {
            if ($i + 1 -ge $Value.Length) { throw 'primitive-invalid-utf16' }
            $d = [int][char]$Value[$i + 1]
            if ($d -lt 0xDC00 -or $d -gt 0xDFFF) { throw 'primitive-invalid-utf16' }
            $width = 4; $units = 2
        } elseif ($c -ge 0xDC00 -and $c -le 0xDFFF) { throw 'primitive-invalid-utf16' }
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
    if (-not $Truncate) { throw 'primitive-string-overflow' }
    return $Value.Substring(0, $keep) + '~'
}

function Assert-BoundedAllocation25($RawValue, $StringMax = 4096) {
    Assert-PrimitiveLimit25 $StringMax 4096
    Assert-PrimitiveShape25 $RawValue 'string'
    if ($RawValue.Length -gt $StringMax) { throw 'primitive-string-input-limit' }
    $null = Get-BoundedString25 $RawValue $StringMax $false
    return $true
}

function Get-BoundedArray25($Items, $MaxItems = 128) {
    Assert-PrimitiveLimit25 $MaxItems 128
    Assert-PrimitiveShape25 $Items 'array'
    if ($Items.Length -gt $MaxItems) { throw 'primitive-array-overflow' }
    for ($i = 0; $i -lt $Items.Length; $i++) {
        $v = $Items[$i]
        if ($v -is [string]) { $null = Assert-BoundedAllocation25 $v 128 }
        elseif ($v -isnot [int] -and $v -isnot [bool] -and $null -ne $v) { throw 'primitive-element-type' }
    }
    # Allocate only AFTER every bounded element validates. Static Array.Copy
    # avoids receiver Clone dispatch. Caller input creation is outside the bound.
    $copy = [object[]]::new($Items.Length)
    [Array]::Copy($Items, $copy, $Items.Length)
    return ,$copy
}
# Logical per call: string scan <=4096 units; array <=128 element inspections,
# each string <=128 UTF-16 units AND <=128 UTF-8 bytes; <=128 copied references.
# Output is generic content, NOT redacted diagnostics. No heap/aggregate proof.
# Unsupported producer/receiver/integration routes remain REJECT_UNPROVED.
