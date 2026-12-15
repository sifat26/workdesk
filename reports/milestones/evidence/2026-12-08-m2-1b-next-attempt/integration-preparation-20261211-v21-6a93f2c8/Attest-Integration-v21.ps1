# Pure static verifier. Loading this file defines functions only.
Set-StrictMode -Version 2.0
function Get-IntegrationHash21([byte[]]$Bytes) {
    $sha=[Security.Cryptography.SHA256]::Create()
    try { ([BitConverter]::ToString($sha.ComputeHash($Bytes))).Replace('-','').ToLowerInvariant() }
    finally { $sha.Dispose() }
}
function Assert-IntegrationPath21([string]$Root,[string]$Relative) {
    if([string]::IsNullOrEmpty($Relative) -or $Relative.Length -gt 300 -or
       $Relative -match '(^[\\/]|:|(^|[\\/])\.{1,2}([\\/]|$)|[\x00-\x1f])' -or
       $Relative -match '[ .]([\\/]|$)' -or $Relative.Contains('/')) { throw 'dependency-path' }
    $canonical=[IO.Path]::GetFullPath((Join-Path $Root $Relative))
    if(-not $canonical.StartsWith([IO.Path]::GetFullPath($Root).TrimEnd('\')+'\',[StringComparison]::OrdinalIgnoreCase)) { throw 'dependency-escape' }
    $canonical
}
function Assert-IntegrationAncestors21([string]$Path) {
    for($current=$Path; $current; $current=[IO.Path]::GetDirectoryName($current)) {
        if(([IO.File]::GetAttributes($current) -band [IO.FileAttributes]::ReparsePoint) -ne 0) { throw 'dependency-reparse' }
    }
}
function Read-IntegrationBytes21([string]$Path,$Leases) {
    Assert-IntegrationAncestors21 $Path
    $stream=[IO.File]::Open($Path,[IO.FileMode]::Open,[IO.FileAccess]::Read,[IO.FileShare]::Read)
    $Leases.Add($stream)
    if($stream.Length -gt 4194304) { throw 'dependency-size' }
    $bytes=New-Object byte[] ([int]$stream.Length)
    $position=0
    while($position -lt $bytes.Length) {
        $read=$stream.Read($bytes,$position,$bytes.Length-$position)
        if($read -le 0) { throw 'dependency-short-read' }; $position+=$read
    }
    Assert-IntegrationAncestors21 $Path
    return ,$bytes
}
function Assert-IntegrationManifest21 {
    param([byte[]]$ManifestBytes,[string]$ExpectedManifestSha256,$Roots,
          [scriptblock]$Reader,$Leases)
    if($ExpectedManifestSha256 -cnotmatch '^[a-f0-9]{64}$' -or
       (Get-IntegrationHash21 $ManifestBytes) -cne $ExpectedManifestSha256) { throw 'manifest-anchor' }
    if($ManifestBytes.Length -gt 524288) { throw 'manifest-size' }
    $utf8=New-Object Text.UTF8Encoding($false,$true)
    $m=$utf8.GetString($ManifestBytes)|ConvertFrom-Json
    if($m.version -ne 21 -or $m.runtimeAuthorized -ne $false -or $m.runnableCandidate -ne $false -or
       $m.cap -ne 109051904 -or $m.reserve -ne 5242880 -or $m.envelope -ne 2784260 -or
       $m.receipt -ne 4096 -or $m.resultLimit -ne 262144 -or
       @($m.nodes).Count -lt 1 -or @($m.nodes).Count -gt 1024) { throw 'manifest-policy' }
    $seen=New-Object 'Collections.Generic.HashSet[string]' ([StringComparer]::OrdinalIgnoreCase)
    $ids=New-Object 'Collections.Generic.HashSet[string]' ([StringComparer]::Ordinal)
    $captured=New-Object 'Collections.Generic.Dictionary[string,byte[]]' ([StringComparer]::Ordinal)
    foreach($n in $m.nodes) {
        if($n.id -cnotmatch '^[a-zA-Z0-9_.-]{1,120}$' -or -not $ids.Add($n.id) -or
           $n.root -cnotin @('evidence','retained','preparation') -or -not $Roots.Contains($n.root) -or
           $n.kind -cnotin @('tool','source','data','fixture','native','transform-input','conditional','generated') -or
           $n.bytes -lt 0 -or $n.bytes -gt 4194304 -or $n.sha256 -cnotmatch '^[a-f0-9]{64}$') { throw 'dependency-shape' }
        $full=Assert-IntegrationPath21 $Roots[$n.root] $n.path
        if(-not $seen.Add($full)) { throw 'dependency-alias' }
        $bytes=& $Reader $full $Leases
        if($bytes -isnot [byte[]] -or $bytes.Length -ne $n.bytes -or (Get-IntegrationHash21 $bytes) -cne $n.sha256) { throw 'dependency-bytes' }
        $captured.Add($n.id,$bytes)
    }
    $edgeSeen=New-Object 'Collections.Generic.HashSet[string]' ([StringComparer]::Ordinal)
    foreach($edge in $m.edges) {
        if(-not $ids.Contains($edge.from) -or -not $ids.Contains($edge.to) -or
           $edge.kind -cnotin @('evaluate','read','compile','import','transform','fallback','provenance','fixture') -or
           -not $edgeSeen.Add($edge.from+'|'+$edge.to+'|'+$edge.kind)) { throw 'dependency-edge' }
    }
    # Closure is against independently anchored generation recipe, not a guessed import scan.
    if(@($m.requiredIds).Count -ne $ids.Count) { throw 'dependency-closure' }
    foreach($id in $m.requiredIds) { if(-not $ids.Contains($id)) { throw 'dependency-missing' } }
    $reachable=New-Object 'Collections.Generic.HashSet[string]' ([StringComparer]::Ordinal)
    foreach($id in $m.entries) {if(-not $ids.Contains($id)) {throw 'dependency-entry'};$null=$reachable.Add($id)}
    do {
        $before=$reachable.Count
        foreach($edge in $m.edges) {if($reachable.Contains($edge.from)) {$null=$reachable.Add($edge.to)}}
    } while($before -ne $reachable.Count)
    if($reachable.Count -ne $ids.Count) { throw 'dependency-unreachable' }
    [pscustomobject]@{manifest=$m;bytes=$captured;allDeclaredBytesVerified=$true;runtimeAuthorized=$false}
}
function Assert-IntegrationGuard21([string]$Source) {
    $tokens=$null;$errors=$null
    $ast=[Management.Automation.Language.Parser]::ParseInput($Source,[ref]$tokens,[ref]$errors)
    if($errors.Count -or $ast.ParamBlock.Attributes.Count -or $ast.BeginBlock -or $ast.ProcessBlock -or
       $ast.DynamicParamBlock -or $ast.EndBlock.Statements.Count -lt 2 -or
       $ast.EndBlock.Statements[0].Extent.Text -cne "throw 'Integration pending: execution prohibited'") { throw 'candidate-guard' }
    foreach($p in $ast.ParamBlock.Parameters) {
        if($p.DefaultValue -and $p.DefaultValue -isnot [Management.Automation.Language.StringConstantExpressionAst]) { throw 'candidate-default' }
        foreach($a in $p.Attributes) {
            if($a -is [Management.Automation.Language.AttributeAst] -and $a.TypeName.FullName -cne 'ValidateSet') { throw 'candidate-attribute' }
        }
    }
    $ast
}
function Assert-IntegrationSize21([byte[]]$Bytes,[int]$Limit=262144) {
    if($Bytes.Length -gt $Limit) { throw 'serialized-byte-limit' }
}
