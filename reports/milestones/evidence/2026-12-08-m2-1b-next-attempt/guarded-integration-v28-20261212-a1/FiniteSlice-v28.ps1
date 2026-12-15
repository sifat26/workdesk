# Generated finite slice only; original function versions retained. No runtime entry.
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

function Get-RedactedDiagnostic26($Key, $Value, $MaxBytes = 128) {
    Assert-PrimitiveLimit25 $MaxBytes 128
    Assert-PrimitiveShape25 $Key 'string'
    Assert-PrimitiveShape25 $Value 'string'
    if ($Key.Length -gt 16 -or $Value.Length -gt 32) { throw 'finite-label-length' }
    # Return generated constants, never user text, even for an innocuous key.
    $label = switch -CaseSensitive ($Key) {
        'outcome' { if ($Value -ceq 'BLOCKED') { 'BLOCKED' } else { throw 'finite-label-value' }; break }
        'failure' { switch -CaseSensitive ($Value) {
            'none' { 'none'; break }
            'primary-failure' { 'primary-failure'; break }
            'serialization-failure' { 'serialization-failure'; break }
            default { throw 'finite-label-value' }
        }; break }
        'cleanup' { switch -CaseSensitive ($Value) {
            'NOT_RUN' { 'NOT_RUN'; break }
            'VERIFIED' { 'VERIFIED'; break }
            'FAILED' { 'FAILED'; break }
            default { throw 'finite-label-value' }
        }; break }
        'secondary' { if ($Value -ceq 'secondary-failure') { 'secondary-failure' } else { throw 'finite-label-value' }; break }
        default { throw 'finite-label-key' }
    }
    return Get-BoundedString25 $label $MaxBytes $false
}

function Get-ValidatedState26($Value) {
    # Positional, exact object[] contract; no bags/getters/enumeration/coercion.
    # [primary:bool, cleanup:int(0=NOT_RUN,1=VERIFIED,2=FAILED), secondary:int,
    # overflow:bool, normalCases:int, failureCases:int, handlesClosed:bool,
    # browserStarted:bool, rootReferences:int, exclusiveProof:bool,
    # memberCount:int, eventCount:int]. Counts are evidence summaries only.
    Assert-PrimitiveShape25 $Value 'array'
    if ($Value.Length -ne 12) { throw 'finite-state-shape' }
    foreach ($i in @(0,3,6,7,9)) {
        if ($Value[$i] -isnot [bool]) { throw 'finite-state-type' }
    }
    foreach ($i in @(1,2,4,5,8,10,11)) {
        if ($Value[$i] -isnot [int]) { throw 'finite-state-type' }
    }
    if ($Value[1] -lt 0 -or $Value[1] -gt 2 -or
        $Value[2] -lt 0 -or $Value[2] -gt 16 -or
        $Value[4] -lt 0 -or $Value[4] -gt 84 -or
        $Value[5] -lt 0 -or $Value[5] -gt 9 -or
        $Value[8] -lt 0 -or $Value[8] -gt 128 -or
        $Value[10] -lt 0 -or $Value[10] -gt 128 -or
        $Value[11] -lt 0 -or $Value[11] -gt 32) { throw 'finite-state-range' }
    if ($Value[3] -and $Value[2] -ne 16) { throw 'finite-state-overflow' }
    # Copy only after semantic validation; retain counts, flags and primary bit.
    return ,(Get-BoundedArray25 $Value 12)
}

function Convert-BoundedResult26($Value) {
    $r = Get-ValidatedState26 $Value
    $failure = if ($r[0]) { 'primary-failure' } else { 'none' }
    $cleanup = switch ($r[1]) { 0 { 'NOT_RUN' }; 1 { 'VERIFIED' }; 2 { 'FAILED' } }
    $labels = [object[]]::new($r[2])
    for ($i = 0; $i -lt $r[2]; $i++) { $labels[$i] = 'secondary-failure' }
    # This map is constructed here; arbitrary maps are never accepted as input.
    return [ordered]@{
        version=26; outcome='BLOCKED'; acceptance='PENDING BROWSER'; runtimeAuthorized=$false
        failure=$failure; cleanup=$cleanup; secondaryCount=$r[2]; secondaryOverflow=$r[3]
        normalCases=$r[4]; failureCases=$r[5]; handlesClosed=$r[6]; browserStarted=$r[7]
        rootReferences=$r[8]; exclusiveProof=$r[9]; memberCount=$r[10]; eventCount=$r[11]
        sourceCompleteness='UNPROVED'; secondaryFailures=$labels
    }
}

function Merge-BoundedFailure26($Value, $CleanupFailed = $false) {
    if ($CleanupFailed -isnot [bool]) { throw 'finite-cleanup-type' }
    $r = Get-ValidatedState26 $Value
    # Immutable primary-presence bit. Does not accept/inspect/rethrow ErrorRecord.
    if ($CleanupFailed) { $r[1] = 2 }
    if ($r[2] -eq 16) { $r[3] = $true } else { $r[2]++ }
    return ,$r
}

function Convert-BoundedJson26($Value, $MaxBytes = 1024) {
    Assert-PrimitiveLimit25 $MaxBytes 4096
    # Universal finite-schema upper bound including LF: reserve before projection,
    # concatenation or encoding. Numeric fragments are invariant exact ints.
    if ($MaxBytes -lt 1024) { throw 'finite-json-reserve' }
    $r = Convert-BoundedResult26 $Value
    $secondary = ''
    for ($i = 0; $i -lt $r.secondaryCount; $i++) {
        if ($i -ne 0) { $secondary += ',' }
        $secondary += '"secondary-failure"'
    }
    $overflow = if ($r.secondaryOverflow) { 'true' } else { 'false' }
    $closed = if ($r.handlesClosed) { 'true' } else { 'false' }
    $started = if ($r.browserStarted) { 'true' } else { 'false' }
    $exclusive = if ($r.exclusiveProof) { 'true' } else { 'false' }
    $culture = [Globalization.CultureInfo]::InvariantCulture
    $text = '{"version":26,"outcome":"BLOCKED","acceptance":"PENDING BROWSER","runtimeAuthorized":false,"failure":"' + $r.failure +
        '","cleanup":"' + $r.cleanup + '","secondaryCount":' + [Convert]::ToString([int]$r.secondaryCount,$culture) +
        ',"secondaryOverflow":' + $overflow + ',"normalCases":' + [Convert]::ToString([int]$r.normalCases,$culture) +
        ',"failureCases":' + [Convert]::ToString([int]$r.failureCases,$culture) + ',"handlesClosed":' + $closed +
        ',"browserStarted":' + $started + ',"rootReferences":' + [Convert]::ToString([int]$r.rootReferences,$culture) +
        ',"exclusiveProof":' + $exclusive + ',"memberCount":' + [Convert]::ToString([int]$r.memberCount,$culture) +
        ',"eventCount":' + [Convert]::ToString([int]$r.eventCount,$culture) +
        ',"sourceCompleteness":"UNPROVED","secondaryFailures":[' + $secondary + ']}' + "`n"
    # Generated ASCII only; no escaping or arbitrary-value serializer is needed.
    return ,(New-Object Text.UTF8Encoding($false,$true)).GetBytes($text)
}

function Get-BoundedFallback26($MaxBytes = 126) {
    Assert-PrimitiveLimit25 $MaxBytes 4096
    if ($MaxBytes -lt 126) { throw 'finite-fallback-reserve' }
    # v24's corrected fixed JSON, version updated; exactly 126 bytes WITH LF.
    # It is a serialization-failure marker, not a substitute for retained state.
    $text = '{"version":26,"outcome":"BLOCKED","failure":"serialization-failure","acceptance":"PENDING BROWSER","runtimeAuthorized":false}' + "`n"
    return ,(New-Object Text.UTF8Encoding($false,$true)).GetBytes($text)
}

function Reserve-BoundedAdapter26($Ledger) {
    # Explicit value ledger, not a global/atomic broker. Caller must carry the
    # returned ledger forward and retain it alongside emission/state.
    Assert-PrimitiveShape25 $Ledger 'array'
    if ($Ledger.Length -ne 2) { throw 'finite-ledger-shape' }
    if ($Ledger[0] -isnot [int] -or $Ledger[1] -isnot [int]) { throw 'finite-ledger-type' }
    if ($Ledger[0] -lt 0 -or $Ledger[0] -gt 65536 -or
        $Ledger[1] -lt 0 -or $Ledger[1] -gt 16384) { throw 'finite-ledger-range' }
    # Ordinary budget cannot borrow protected cleanup capacity. Reserve maximum
    # payloads before constructing either byte array; no refunds based on length.
    if ($Ledger[0] -gt 65536 - 1024) { throw 'finite-ordinary-reserve' }
    if ($Ledger[1] -gt 16384 - 126) { throw 'finite-cleanup-reserve' }
    return ,([object[]]@(($Ledger[0]+1024),($Ledger[1]+126)))
}

function New-BoundedEmission26($Value, $Ledger) {
    $next = Reserve-BoundedAdapter26 $Ledger
    $state = Get-ValidatedState26 $Value
    $bytes = Convert-BoundedJson26 $state 1024
    $fallback = Get-BoundedFallback26 126
    # Retain primary-presence/count evidence even alongside minimal fallback.
    # No writer, error handler, cleanup callback, Stop, file or network operation.
    return ,([object[]]@($bytes,$fallback,$state,$next))
}

function Get-AdapterEnvelope26 {
    return [ordered]@{jsonReservation=1024;fallbackIncludingLF=126;retainedEncodedMax=1150
        ordinaryPayloadLimit=65536;cleanupPayloadReserve=16384;totalPayloadLimit=81920
        stateSlots=12;secondaryLabels=16;actualClrHeap='UNPROVED';integrated=$false
        fullSourceAttestation=$false;allDiagnosticSinksBounded=$false;runtimeAuthorized=$false;runnableCandidate=$false}
}
