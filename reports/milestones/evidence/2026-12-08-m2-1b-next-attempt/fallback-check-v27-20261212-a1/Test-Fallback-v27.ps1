# Isolated fallback verification. Parse source as inert text and evaluate ONLY
# the exact primitive limit helper and fallback definitions, never a whole library.
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version 2.0
$root = Split-Path $PSScriptRoot -Parent
$sources = @(
    @('primitive-bounds-v25-20261212-a1/PrimitiveBounds-v25.ps1', 'Assert-PrimitiveLimit25', '0775202c5c90f172eb296851daf65d9ccf34bdbf9d1c0ff0091e07883764bc74'),
    @('finite-adapters-v26-20261212-a1/FiniteAdapters-v26.ps1', 'Get-BoundedFallback26', '17f70277b38357cd4c6aad85d5f7a29ae01fda88faf0c01783a5507abc5349d9')
)
$fallbackSource = $null
foreach ($source in $sources) {
    $path = Join-Path $root $source[0]
    if ((Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash -ine $source[2]) { throw 'source-pin' }
    $tokens = $null; $errors = $null
    $ast = [Management.Automation.Language.Parser]::ParseFile($path, [ref]$tokens, [ref]$errors)
    if ($errors.Count) { throw 'source-syntax' }
    $functions = @($ast.FindAll({ param($n) $n -is [Management.Automation.Language.FunctionDefinitionAst] }, $false) | Where-Object Name -CEQ $source[1])
    if ($functions.Count -ne 1) { throw 'source-function' }
    $definition = $functions[0].Extent.Text
    if ($source[1] -ceq 'Get-BoundedFallback26') { $fallbackSource = $definition }
    . ([scriptblock]::Create($definition))
}
if ($fallbackSource -match '(?i)substring' -or $fallbackSource.Contains('\"')) { throw 'impossible-substring-or-escaped-quote' }
$encoder = New-Object Text.UTF8Encoding($false, $true)
$script:dispatch = 0
$hostile = New-Object psobject
Add-Member -InputObject $hostile -MemberType ScriptMethod -Name ToString -Value { $script:dispatch++; throw 'hostile-conversion' } -Force
Add-Member -InputObject $hostile -MemberType ScriptProperty -Name Length -Value { $script:dispatch++; throw 'hostile-getter' } -Force
function RejectFallback27($Limit, $Expected) {
    $caught = $false
    try { $null = Get-BoundedFallback26 $Limit }
    catch { $caught = $true; if ($_.Exception.Message -cne $Expected) { throw ('wrong-error: ' + $_.Exception.Message) } }
    if (-not $caught) { throw 'missing-rejection' }
}
$accepted = 0; $reserveRejected = 0
# All finite permitted int caps: below 126 reject; at/above 126 return identical
# complete JSON with one LF. No truncation or post-encoding cap repair occurs.
for ($cap = 1; $cap -le 4096; $cap++) {
    if ($cap -lt 126) { RejectFallback27 $cap 'finite-fallback-reserve'; $reserveRejected++; continue }
    $bytes = Get-BoundedFallback26 $cap
    if ($bytes.GetType() -ne [byte[]] -or $bytes.Length -ne 126 -or $bytes.Length -gt $cap) { throw 'byte-cap' }
    $text = $encoder.GetString($bytes)
    if ($encoder.GetByteCount($text) -ne $bytes.Length -or $text.Length -ne 126) { throw 'byte-count' }
    if ($bytes[125] -ne 10 -or $text.Contains("`r") -or $text.Substring(0, 125).Contains("`n")) { throw 'lf-overhead' }
    foreach ($b in $bytes) { if ($b -gt 127) { throw 'non-ascii' } }
    $json = $text | ConvertFrom-Json
    $keys = @($json.psobject.Properties.Name)
    if ($keys.Count -ne 5 -or ($keys -join ',') -cne 'version,outcome,failure,acceptance,runtimeAuthorized') { throw 'schema' }
    if ($json.version -ne 26 -or $json.outcome -cne 'BLOCKED' -or $json.failure -cne 'serialization-failure' -or
        $json.acceptance -cne 'PENDING BROWSER' -or $json.runtimeAuthorized -isnot [bool] -or $json.runtimeAuthorized) { throw 'json-values' }
    if ($accepted -eq 0) { $canonical = $text }
    elseif ($text -cne $canonical) { throw 'cap-dependent-output' }
    $accepted++
}
# Instrument encoder dispatch only in the invalid-input scope. Limit validation
# must reject before allocating the encoding instance; no hostile conversion.
& {
    function New-Object { $script:dispatch++; throw 'encoder-before-limit' }
    foreach ($limit in @($null, 0, -1, 4097, [int]::MaxValue, [int]::MinValue, [long]126, [double]126, '126', $true, $hostile, [object[]]@(126))) {
        RejectFallback27 $limit 'primitive-limit'
    }
    for ($limit = 1; $limit -lt 126; $limit++) { RejectFallback27 $limit 'finite-fallback-reserve' }
}
$default = Get-BoundedFallback26
if ($encoder.GetString($default) -cne $canonical -or $script:dispatch -ne 0) { throw 'default-or-dispatch' }
[ordered]@{
    result = 'PASS'; acceptedCaps = $accepted; reserveRejectedCaps = $reserveRejected
    invalidLimitKinds = 12; fallbackBytesIncludingLF = 126; bodyBytes = 125; lfBytes = 1
    utf8ByteCount = 126; jsonParsed = $true; impossibleSubstringPresent = $false
    escapedQuotesPresent = $false; hostileDispatch = $script:dispatch
    extractedFunctions = @('Assert-PrimitiveLimit25', 'Get-BoundedFallback26')
    wholeLibraryEvaluated = $false; candidateEvaluated = $false
} | ConvertTo-Json -Depth 3 -Compress
