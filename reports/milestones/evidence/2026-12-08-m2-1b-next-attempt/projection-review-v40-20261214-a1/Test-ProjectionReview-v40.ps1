$ErrorActionPreference='Stop'
Set-StrictMode -Version 2.0
$base=Split-Path $PSScriptRoot
$prep=Join-Path $base 'integration-preparation-20261211-v21-6a93f2c8-r3'
$validator=Join-Path $base 'receipt-validator-v39-20261214-a1/ReceiptValidator-v39.cs'
$pins=[ordered]@{
    'Browser104-v21.pending.txt'='3B97FFE5CB8214EC9CD1A22EC0FEA49C5FC570FEB87504675289C84E05B4C3D2'
    'DiagnosticsProjection-v21.ps1'='82D6AD97E23B90BBDDCB7BF7F3101FCE922D3CC18EBE0D02E81105BD7D6887E0'
    'WriterBindings-v21.ps1'='0222E5D2DD489B5825E14665CA603872F938A347E854FFFABA644F41A865E9FD'
}
$tables=@()
foreach ($name in $pins.Keys) {
    $path=Join-Path $prep $name
    if ((Get-FileHash $path).Hash -ne $pins[$name]) { throw 'Source drift' }
    $errors=$null
    $tree=[Management.Automation.Language.Parser]::ParseFile($path,[ref]$null,[ref]$errors)
    if ($errors) { throw 'Syntax error' }
    $tables+= $tree.FindAll({param($node) $node -is [Management.Automation.Language.HashtableAst]},$true)
    if ($name.StartsWith('Diagnostics')) { $projection=$tree.Extent.Text }
}
function Get-Fields40([string]$prefix) {
    $matches40=@($tables | Where-Object { $_.Extent.Text.StartsWith($prefix,[StringComparison]::Ordinal) })
    if ($matches40.Count -ne 1) { throw "Ambiguous table $prefix" }
    foreach ($pair in $matches40[0].KeyValuePairs) { $pair.Item1.Value }
}
$initial=@(Get-Fields40 '@{runId=$run;commandId=')
$fixed=@(Get-Fields40 ([regex]::Match($projection,'@\{\s+version=21').Value))
$loop=[regex]::Match($projection,'foreach\(\$name in @\(([^)]+)\)\)')
$collections=$loop.Groups[1].Value.Replace("'",'').Split(',')
$legacy=@(Get-Fields40 '@{cap=109051904')
$fallback=[regex]::Match($projection,"GetBytes\('([^']+)'\+").Groups[1].Value
if ((Get-FileHash $validator).Hash -ne '38468A286CFA49B7F4249A36638A939C84559E3D3B056C0996F0C52DB6DB2623') { throw 'Validator drift' }
Add-Type -Path $validator
$id=[guid]'00000000-0000-4000-8000-000000000040'
$utf=[Text.UTF8Encoding]::new($false,$true)
$checks=0
foreach ($work in 'PARTIAL','BLOCKED') {
    $exitCode=if ($work.Equals('PARTIAL')) { 2 } else { 1 }
    $canonical=[ordered]@{attempt=$id.ToString();work=$work}
    $projected=[ordered]@{}
    foreach ($key in ($fixed+$collections)) { $projected[$key]=$null }
    $projected.version=21
    $projected.outcome='BLOCKED'
    $variant=[ordered]@{attempt=$id.ToString();work=$work;version=21}
    foreach ($kind in 'control','keysOnly','fallback','renamed','extra','legacyReceipt') {
        $json=switch ($kind) {
            keysOnly { $projected | ConvertTo-Json -Compress }
            fallback { $fallback }
            renamed { [ordered]@{attempt=$id.ToString();outcome=$work} | ConvertTo-Json -Compress }
            extra { $variant | ConvertTo-Json -Compress }
            default { $canonical | ConvertTo-Json -Compress }
        }
        $bytes=$utf.GetBytes($json+"`n")
        $stream=[IO.MemoryStream]::new($bytes)
        try { $digest=(Get-FileHash -InputStream $stream -Algorithm SHA256).Hash } finally { $stream.Dispose() }
        $funds=[ordered]@{cap=109051904;reserve=5242880;remainingEnvelope=2784260;rawBeforeReceipt=100378800;receiptAllowance=4096;receiptIncludedOnce=$true;pid15348Cause='UNRESOLVED'}
        $receipt=[ordered]@{version=36;attempt=$id.ToString();mode='RUN';work=$work;cleanup='OK';runnerExit=$exitCode;decision=$work;resultState='BOUND';resultName='browser-budget-v5-result.json';bytes=$bytes.Length;sha256=$digest}
        foreach ($key in $funds.Keys) { $receipt[$key]=$funds[$key] }
        $receipt['runtimeAuthorized']=$false
        $selected=if ($kind.Equals('legacyReceipt')) { $funds } else { $receipt }
        $wire=$utf.GetBytes(($selected | ConvertTo-Json -Compress)+"`n")
        $actual=[ReceiptValidatorV39]::Validate($wire,$bytes,$id,'RUN',$work,'OK',$exitCode,'BOUND',100378800,65536)
        $expected=if ($kind.Equals('control')) { $work } else { 'INVALID' }
        if (!$actual.ToString().ToUpperInvariant().Equals($expected)) { throw "Mismatch $kind" }
        $checks++
    }
}
if ($fixed.Count -ne 14 -or $collections.Count -ne 10 -or $legacy.Count -ne 7 -or !$fallback.StartsWith('{"version":21,')) { throw 'Schema drift' }
[ordered]@{version=40;initial=$initial;projection=($fixed+$collections);legacyReceipt=$legacy;missingReceipt=@($receipt.Keys | Where-Object {$_ -cnotin $legacy});syntheticCases=$checks;runtimeAuthorized=$false} | ConvertTo-Json -Compress
