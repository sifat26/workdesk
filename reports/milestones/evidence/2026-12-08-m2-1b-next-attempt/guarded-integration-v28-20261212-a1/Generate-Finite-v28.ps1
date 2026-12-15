# Definitions only. Fixed source-to-source extraction; never imports source files.
function Get-TextHash28([string]$Text) {
    $h=[Security.Cryptography.SHA256]::Create()
    try { ([BitConverter]::ToString($h.ComputeHash((New-Object Text.UTF8Encoding($false,$true)).GetBytes($Text)))).Replace('-','').ToLowerInvariant() }
    finally { $h.Dispose() }
}
function Get-FiniteDerivative28([string]$EvidenceRoot) {
    $spec=@(
        @('primitive-bounds-v25-20261212-a1/PrimitiveBounds-v25.ps1','0775202c5c90f172eb296851daf65d9ccf34bdbf9d1c0ff0091e07883764bc74'),
        @('finite-adapters-v26-20261212-a1/FiniteAdapters-v26.ps1','17f70277b38357cd4c6aad85d5f7a29ae01fda88faf0c01783a5507abc5349d9')
    )
    $definitions=New-Object Collections.ArrayList
    $sources=New-Object Collections.ArrayList
    $mapping=New-Object Collections.ArrayList
    foreach($row in $spec) {
        $path=Join-Path $EvidenceRoot $row[0]
        $item=Get-Item -LiteralPath $path -Force
        if($item.Length -gt 16384 -or $item.Attributes -band [IO.FileAttributes]::ReparsePoint){throw 'generation-source28'}
        if((Get-FileHash -LiteralPath $path).Hash.ToLowerInvariant() -cne $row[1]){throw 'generation-pin28'}
        $text=(New-Object Text.UTF8Encoding($false,$true)).GetString([IO.File]::ReadAllBytes($path))
        $tokens=$null;$errors=$null
        $ast=[Management.Automation.Language.Parser]::ParseInput($text,[ref]$tokens,[ref]$errors)
        if($errors.Count){throw 'generation-parse28'}
        $null=$sources.Add([ordered]@{path=$row[0];bytes=$item.Length;sha256=$row[1]})
        foreach($f in $ast.EndBlock.Statements) {
            if($f -is [Management.Automation.Language.FunctionDefinitionAst]) {
                $null=$definitions.Add($f.Extent.Text)
                $null=$mapping.Add([ordered]@{name=$f.Name;source=$row[0];start=$f.Extent.StartOffset;end=$f.Extent.EndOffset;sha256=(Get-TextHash28 $f.Extent.Text)})
            }
        }
    }
    if($definitions.Count -ne 14){throw 'generation-count28'}
    # Deliberately exclude source-level dot-sourcing and top-level instructions.
    # Every function body and name is retained byte-for-byte as decoded UTF-8 text.
    $text="# Generated finite slice only; original function versions retained. No runtime entry.`n"+($definitions -join "`n`n")+"`n"
    [pscustomobject]@{text=$text;sha256=(Get-TextHash28 $text);sources=@($sources.ToArray());functions=@($mapping.ToArray());transform='Extract 14 top-level function extents in source order; join LF LF; fixed header and final LF; no rewrites'}
}
