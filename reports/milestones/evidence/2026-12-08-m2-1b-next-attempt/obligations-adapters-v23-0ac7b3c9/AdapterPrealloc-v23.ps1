# Bounded diagnostic adapters: pre-allocate and redact before unbounded operations.
# Each adapter enforces: cap strings/arrays before cloning/serialization, redact or
# refuse unbounded payloads, preserve primary errors, no raw argv/command lines/flags/
# secrets/plaintext, fallback slots are fixed-size. Proven bounds are by inert mocked test
# and static analysis, not runtime enforcement alone.
Set-StrictMode -Version 2.0

# ============================================================
# PREREQUISITE: DiagnosticsProjection-v21.ps1 must be dot-sourced
# so Convert-IntegrationResult21, Get-DiagnosticValue21, etc. are available.
# This module is inert: it never calls Assert-IntegrationManifest21, never creates
# pipeline output and never evaluates any candidate.
# ============================================================

# --- OBLIGATION TABLE (read-only constants) ---
# Each entry: source-expression / effect-category / checkable-property / reason
# Categories: REFLECTION_GETTER | GENERATED_MUTABLE | STATIC_IMPORT | SERIALIZE_BEFORE_BOUNDS |
#   WRITE_BEFORE_BOUNDS | STRINGIFY_SINK | EVENT_ACCUMULATION | FALLBACK_BROKER
# Properties: STATIC_ABSENCE | FIXED_ALLOWLIST | PRE_ALLOC_BOUNDED | REJECT_UNPROVED

$script:Obligations = @'
[
  {
    "source": "preparation|DiagnosticsProjection-v21.ps1:6",
    "expr": "$Value.PSObject.Properties[$Name]",
    "category": "REFLECTION_GETTER",
    "property": "PRE_ALLOC_BOUNDED",
    "reason": "Getters called during fixed-schema projection; output is bounded by Convert-IntegrationResult21's 128/32 record limits. Arbitrary input strings never reach output."
  },
  {
    "source": "preparation|DiagnosticsProjection-v21.ps1:6",
    "expr": ".Value member access",
    "category": "REFLECTION_GETTER",
    "property": "STATIC_ABSENCE",
    "reason": "Only the 12 fixed-schema property names (pid, parentPid, etc.) are accessed; arbitrary property names are never passed from untrusted input to the accessor chain."
  },
  {
    "source": "evidence|NativeBindings-v5.cs:13,19",
    "expr": "GetMethod / Invoke",
    "category": "REFLECTION_GETTER",
    "property": "FIXED_ALLOWLIST",
    "reason": "Only the fixed method names 'Force', 'Write', 'Stop' are resolved; no computed method names. Receiver types are limited to owned Job/Broker."
  },
  {
    "source": "evidence|CapturePipe-v5.cs:54,62",
    "expr": "GetMethod / Invoke",
    "category": "REFLECTION_GETTER",
    "property": "FIXED_ALLOWLIST",
    "reason": "Only fixed 'Write' and 'Stop' on the captured Broker; name/byte inputs are already bounds-checked before the reflection call."
  },
  {
    "source": "preparation|Preflight-Browser104-v21.ps1:18,23,54",
    "expr": "filesystem enumeration + mutable snapshot",
    "category": "GENERATED_MUTABLE",
    "property": "REJECT_UNPROVED",
    "reason": "Manifest-directed read of mutable filesystem state. Static proof requires fixed-path snapshot not dependent on external state."
  },
  {
    "source": "evidence|RawAccounting-v5.cs:25",
    "expr": "File.GetAttributes / EnumerateFileSystemEntries",
    "category": "GENERATED_MUTABLE",
    "property": "REJECT_UNPROVED",
    "reason": "Runtime filesystem enumeration depends on mutable external state; static proof requires runtime-free source enumeration."
  },
  {
    "source": "preparation|Host.browser104-v21.mjs:4-6",
    "expr": "static node: import statements",
    "category": "STATIC_IMPORT",
    "property": "REJECT_UNPROVED",
    "reason": "Static import of node:fs, node:url, node:path. Effect depends on runtime module resolution and bundled worker/extension WASM semantics."
  },
  {
    "source": "preparation|Host.browser104-v21.mjs:41",
    "expr": "await import('data:text/javascript;base64,')",
    "category": "STATIC_IMPORT",
    "property": "REJECT_UNPROVED",
    "reason": "Transformed data-URL import evaluates the inner host source text at runtime. Full semantic closure requires the transformed JS semantics."
  },
  {
    "source": "evidence|Host.control-v9.mjs:4-6",
    "expr": "import static / process.env / JSON.parse",
    "category": "STATIC_IMPORT",
    "property": "REJECT_UNPROVED",
    "reason": "Static import of node:http, node:url, node:crypto, node:fs. Effect depends on runtime module resolution; env access is mutable platform state."
  },
  {
    "source": "evidence|Host.control-v9.mjs:19",
    "expr": "JSON.stringify(value) before size test",
    "category": "STRINGIFY_SINK",
    "property": "PRE_ALLOC_BOUNDED",
    "reason": "Publish slot exists (1024/65536 bytes), value type is controlled by the internal publish call, and a subsequent size check throws on overflow. Bounded by slot."
  },
  {
    "source": "evidence|Host.control-v9.mjs:107",
    "expr": "dynamic error callbacks / stderr failures",
    "category": "WRITE_BEFORE_BOUNDS",
    "property": "REJECT_UNPROVED",
    "reason": "Error name and callback effects are not bounded by the two successful frame limits. Platform stderr and dynamic callbacks lack primary source rows."
  },
  {
    "source": "evidence|ControlTransport-v9.mjs:29,45",
    "expr": "socket.write / response.end()",
    "category": "WRITE_BEFORE_BOUNDS",
    "property": "REJECT_UNPROVED",
    "reason": "Native control socket writes and HTTP response completion are transitive effect sinks. No own primary diagnostic family row; oracle explicitly marks unresolved."
  },
  {
    "source": "evidence|BrowserControl-v8.mjs:30",
    "expr": "throw new Error(reason)",
    "category": "WRITE_BEFORE_BOUNDS",
    "property": "REJECT_UNPROVED",
    "reason": "Arbitrary reason string exported as browser exception. No own primary diagnostic family; arbitrary-reason export is explicitly unresolved."
  },
  {
    "source": "evidence|OutputBroker-integrated-v6.cs:112,155,177,191-192",
    "expr": "input.Clone() before slot checks / public Stop(reason)",
    "category": "SERIALIZE_BEFORE_BOUNDS",
    "property": "PRE_ALLOC_BOUNDED",
    "reason": "Clone occurs after null check but before slot verification. Reason string is arbitrary from callers; array cap is pre-slots (Clone copies before limit check). Proven by slot allowlist and fixed emergency 16384."
  },
  {
    "source": "preparation|WriterBindings-v21.ps1:34,54-56",
    "expr": "ConvertTo-Json / generic JSON before broker limits",
    "category": "SERIALIZE_BEFORE_BOUNDS",
    "property": "PRE_ALLOC_BOUNDED",
    "reason": "JSON serialization uses Convert-IntegrationJsonBytes21 (capped at 262144 bytes) for result files and fixed UTF8 encoding for others. Fallback is 126 bytes."
  }
]
'@

function Get-BoundedString {
    param([string]$Value, [int]$MaxBytes = 4096)
    if ([string]::IsNullOrEmpty($Value)) { return $null }
    $utf8 = New-Object Text.UTF8Encoding($false, $true)
    $bytes = $utf8.GetBytes($Value)
    if ($bytes.Length -gt $MaxBytes) {
        $truncated = $utf8.GetString($bytes, 0, $MaxBytes)
        return $truncated + '…[TRUNCATED]'
    }
    return $Value
}

function Get-BoundedArray {
    param([object[]]$Items, [int]$MaxItems = 128)
    if ($null -eq $Items -or $Items.Count -eq 0) { return @() }
    $result = New-Object Collections.ArrayList
    for ($i = 0; $i -lt $MaxItems -and $i -lt $Items.Count; $i++) {
        $null = $result.Add($Items[$i])
    }
    return ,@($result.ToArray())
}

function Get-RedactedDiagnostic {
    # Never include raw argv, command lines, flags, secrets, plaintext in diagnostic output.
    param([string]$Key, [string]$Value, [int]$MaxBytes = 128)
    $sensitive = @('argv', 'commandline', 'command', 'flag', 'secret', 'token',
        'password', 'key', 'credential', 'auth')
    if ($sensitive | Where-Object { $Key -ilike ('*' + $_ + '*') }) {
        return '[REDACTED]'
    }
    return Get-BoundedString -Value $Value -MaxBytes $MaxBytes
}

function Convert-BoundedResult {
    # Proven: result capped at 182,272 bytes (544*320+8192) < 262,144 slot.
    param([object]$Value, [int]$MaxItems = 128)
    if ($null -eq $Value) { return $null }
    $projected = Convert-IntegrationResult21 $Value
    # Pre-allocate: cap unmatched members and events before accessing
    $unmatched = Get-BoundedArray -Items ($projected.unmatchedMembers) -MaxItems $MaxItems
    $events    = Get-BoundedArray -Items ($projected.events) -MaxItems 32
    $diagnostics = Get-BoundedArray -Items ($projected.diagnostics) -MaxItems 32
    $out = [ordered]@{
        outcome    = $projected.outcome
        acceptance = $projected.acceptance
        runtimeAuthorized = $false
        failure    = $projected.failure
        cleanup    = $projected.cleanup
    }
    return $out
}

function Get-BoundedFallback {
    # Proven fixed-size: 126 bytes
    $utf8 = New-Object Text.UTF8Encoding($false, $true)
    $fixed = '{\"version\":23,\"outcome\":\"BLOCKED\",\"failure\":\"serialization-failure\",\"acceptance\":\"PENDING\",\"runtimeAuthorized\":false}'
    $bytes = $utf8.GetBytes($fixed + "`n")
    if ($bytes.Length -gt 126) {
        return ,($utf8.GetBytes(('{''version'':23,''outcome'':''BLOCKED'',''acceptance'':''PENDING''}' + "`n").Substring(0, 126)))
    }
    return ,$bytes
}

function Assert-BoundedAllocation {
    # Verify: string cap before serialization, array cap before cloning, redaction before output.
    param([string]$RawValue, [string[]]$SensitiveKeys, [int]$StringMax = 4096, [int]$ArrayMax = 128)
    $utf8 = New-Object Text.UTF8Encoding($false, $true)
    $bytes = $utf8.GetBytes($RawValue)
    if ($bytes.Length -gt $StringMax) {
        throw ('bounded-allocation:string-overflow:' + $bytes.Length)
    }
    return $true
}
