# Static/rejection and isolated synthetic checks only. Never evaluates a candidate.
$ErrorActionPreference='Stop';Set-StrictMode -Version 2.0
$b=Split-Path $PSScriptRoot -Parent
$enc=New-Object Text.UTF8Encoding($false,$true)
$authorityPin='c3f71a3bed6872da9a5674a7ebcfcf7bfe12f85b4839ab44c1dd587ff42812e1'
$bootstrap=@{
    'Attest-Finite-v28.ps1'='246fd6df4bd3aa6e6d5e318d28ad544c898f3b0886da89cbec3760e05bb24bef'
    'Generate-Finite-v28.ps1'='67a3ffed36e2267cc891c64b9a846efa6f0ae9a03a5e0c6413acdf41d8a588ff'
}
# Bootstrap definitions are inspected and pinned independently of the subject.
foreach($name in $bootstrap.Keys) {
    $p=Join-Path $PSScriptRoot $name
    if((Get-FileHash -LiteralPath $p).Hash.ToLowerInvariant() -cne $bootstrap[$name]){throw 'bootstrap-pin28'}
    . $p
}
$authority=[IO.File]::ReadAllText((Join-Path $PSScriptRoot 'Authority-v28.json'))
$slice=[IO.File]::ReadAllText((Join-Path $PSScriptRoot 'FiniteSlice-v28.ps1'))
# Bind the complete relevant finite graph BEFORE any finite definition evaluation.
$bound=Assert-FiniteGraph28 $slice $authority $authorityPin
$a=$authority|ConvertFrom-Json
$script:checks28=New-Object 'Collections.Generic.List[string]'
function Eq28($Actual,$Expected){if($Actual -cne $Expected){throw 'assertion28'}}
function Reject28([scriptblock]$Body,[string]$Code){$caught=$false;try{$null=& $Body}catch{$caught=$true;if($_.Exception.Message -cne $Code){throw ('wrong-rejection28 '+$_.Exception.Message)}};if(-not $caught){throw 'missing-rejection28'}}
function Check28([string]$Name,[scriptblock]$Body){& $Body;$script:checks28.Add($Name)}
Check28 'exact source-to-function regeneration and source map' {
    $d=Get-FiniteDerivative28 $b;Eq28 $d.text $slice
    $map=Get-Content (Join-Path $PSScriptRoot 'SourceMap-v28.json') -Raw -Encoding UTF8|ConvertFrom-Json
    Eq28 $map.sha256 $d.sha256;Eq28 $map.functions.Count 14
    for($i=0;$i -lt 14;$i++){
        $row=$map.functions[$i];$expected=$d.functions[$i]
        Eq28 $row.name $expected.name;Eq28 $row.source $expected.source
        Eq28 $row.start $expected.start;Eq28 $row.end $expected.end;Eq28 $row.sha256 $expected.sha256
    }
    Eq28 $bound.commands 26;Eq28 $bound.members 14
}
Check28 'all standalone and embedded rows reconcile deterministically' {
    $old=Get-Content (Join-Path $b 'obligations-adapters-v23-0ac7b3c9/Obligations-v23.json') -Raw -Encoding UTF8|ConvertFrom-Json
    $t=$null;$e=$null;$ast=[Management.Automation.Language.Parser]::ParseFile((Join-Path $b 'obligations-adapters-v23-0ac7b3c9/AdapterPrealloc-v23.ps1'),[ref]$t,[ref]$e)
    Eq28 $e.Count 0
    $assign=@($ast.EndBlock.Statements|Where-Object {$_ -is [Management.Automation.Language.AssignmentStatementAst] -and $_.Left.Extent.Text -ceq '$script:Obligations'})
    Eq28 $assign.Count 1;$embedded=$assign[0].Right.Expression.Value|ConvertFrom-Json
    $mapping=@(1,1,2,3,4,5,6,7,8,8,8,9,10,11,12)
    for($i=0;$i -lt 15;$i++){
        Eq28 $a.obligations[$i].id ('ob-{0:d2}' -f ($i+1))
        Eq28 $a.obligations[$i].historicalRowSha256 (Get-Sha28 ($old[$i]|ConvertTo-Json -Compress))
        Eq28 $a.obligations[$i].status 'REJECT_UNPROVED'
        Eq28 $a.embeddedRows[$i].row ($i+1);Eq28 $a.embeddedRows[$i].id ('ob-{0:d2}' -f $mapping[$i])
        Eq28 $a.embeddedRows[$i].sha256 (Get-Sha28 ($embedded[$i]|ConvertTo-Json -Compress))
    }
    Eq28 ($a.standaloneOnlyIds -join '|') 'ob-13|ob-14|ob-15'
}
Check28 'all recorded source pins and anchor occurrence sets verify' {
    $roots=@{evidence=$b;preparation=(Join-Path $b 'integration-preparation-20261211-v21-6a93f2c8-r3')}
    $script:anchors28=0
    foreach($s in @($a.obligations|ForEach-Object {$_.sources})+@($a.transformSource)) {
        $p=$s.key.Split('|');if($p.Length -ne 2 -or -not $roots.ContainsKey($p[0]) -or $p[1] -match '(^[\\/]|:|(^|[\\/])\.\.([\\/]|$))'){throw 'test-path28'}
        $file=Join-Path $roots[$p[0]] $p[1];Eq28 (Get-Item $file).Length $s.bytes
        Eq28 (Get-FileHash $file).Hash.ToLowerInvariant() $s.sha256
        $text=$enc.GetString([IO.File]::ReadAllBytes($file))
        foreach($anchor in $s.anchors){$hits=@();$start=0;while(($pos=$text.IndexOf($anchor.text,$start,[StringComparison]::Ordinal)) -ge 0){$hits+=,$pos;$start=$pos+$anchor.text.Length};Eq28 ($hits -join ',') ($anchor.offsets -join ',');Eq28 (Get-Sha28 $anchor.text) $anchor.sha256;$script:anchors28++}
    }
}
Check28 'exact generated control source without native evaluation' {
    $original=$enc.GetString([IO.File]::ReadAllBytes((Join-Path $b 'CapturePipe-v5.cs')))
    $expected=$original.Replace('WorkDeskCapturePipeV5','WorkDeskControlPipeV8').Replace('262144','2048').Replace('GetMethod("Write").Invoke(broker,new object[]{name,bytes})','GetMethod("WriteControl").Invoke(broker,new object[]{"control-budget-v5\\"+name,bytes})')
    $actual=$enc.GetString([IO.File]::ReadAllBytes((Join-Path $PSScriptRoot 'ControlPipe-v28.pending.cs')))
    Eq28 $actual $expected;Eq28 (Get-Sha28 $actual) $a.controlGeneratedSha256
    if($actual.Contains('262144') -or $actual.Contains('GetMethod("Write")')){throw 'control-transform28'}
    if(-not $actual.Contains('GetMethod("WriteControl")') -or -not $actual.Contains('2048')){throw 'control-target28'}
}
Check28 'candidate guard precedes every body effect and full gate precedes slice import' {
    $path=Join-Path $PSScriptRoot 'Browser104-v28.pending.txt';$t=$null;$e=$null
    $text=[IO.File]::ReadAllText($path)
    $ast=[Management.Automation.Language.Parser]::ParseInput($text,[ref]$t,[ref]$e)
    Eq28 $e.Count 0;Eq28 $ast.EndBlock.Statements[0].Extent.Text "throw 'Integration pending: execution prohibited'"
    if($ast.ParamBlock.Extent.Text -cne 'param($State,$Ledger)'){throw 'candidate-binding28'}
    foreach($name in @('runtimeAuthorized','runnableCandidate','fullSourceAttestation','allDiagnosticSinksBounded')){if(-not $text.Contains(('$'+$name+'=$false'))){throw 'candidate-flags28'}}
    if(-not $text.Contains($authorityPin) -or -not $text.Contains($bootstrap['Attest-Finite-v28.ps1'])){throw 'candidate-pins28'}
    $gate=$text.IndexOf('-RequireFull');$load=$text.IndexOf(". (Join-Path `$PSScriptRoot 'FiniteSlice-v28.ps1')")
    if($gate -lt 0 -or $load -le $gate){throw 'candidate-order28'}
    if($text -match 'Add-Type|Start-Process|Runspace|Invoke-Expression|WriteAll|Listen'){throw 'candidate-unexpected-route28'}
}
Check28 'valid graph cannot authorize full runtime' {Reject28 {Assert-FiniteGraph28 $slice $authority $authorityPin -RequireFull} 'full-closure-rejected28'}
Check28 'changed slice and changed authority reject independently' {
    Reject28 {Assert-FiniteGraph28 ($slice+"`n# changed") $authority $authorityPin} 'slice-pin28'
    Reject28 {Assert-FiniteGraph28 $slice ($authority+' ') $authorityPin} 'authority-pin28'
}
Check28 'coordinated source and manifest digests cannot reseal caller authority' {
    $changed=$slice.Replace("'BLOCKED'","'PASS'")
    $m=$authority|ConvertFrom-Json;$m.sliceSha256=Get-Sha28 $changed
    $revisedGraph=Get-Graph28 $changed;$m.names=$revisedGraph.names;$m.commands=$revisedGraph.commands;$m.members=$revisedGraph.members
    Reject28 {Assert-FiniteGraph28 $changed ($m|ConvertTo-Json -Depth 20 -Compress) $authorityPin} 'authority-pin28'
}
Check28 'unknown dynamic and external graph edges reject without evaluation' {
    foreach($fragment in @('Invoke-Expression bad;','& $unknown;','. external.ps1;')){
        $bad=$slice.Replace('function Assert-PrimitiveLimit25($Value, $Maximum) {',('function Assert-PrimitiveLimit25($Value, $Maximum) {'+$fragment))
        Reject28 {Get-Graph28 $bad} 'slice-unknown-edge28'
    }
    $bad=$slice.Replace('$Value.GetType()','$Value.$unknown()');Reject28 {Get-Graph28 $bad} 'slice-dynamic-member28'
    $bad=$slice.Replace('$Value.GetType()','$Value.Invoke()');Reject28 {Get-Graph28 $bad} 'slice-unknown-member28'
}
Check28 'malformed graph and policy cannot be admitted by compatible pin alone' {
    Reject28 {Get-Graph28 ($slice+"`n. external.ps1")} 'slice-definitions28'
    $bad=$slice.Replace('function Assert-PrimitiveLimit25($Value, $Maximum) {','function Assert-PrimitiveLimit25($Value, $Maximum) { [')
    Reject28 {Get-Graph28 $bad} 'slice-parse28'
    $m=$authority|ConvertFrom-Json;$m.runtimeAuthorized=$true;$s=$m|ConvertTo-Json -Depth 20 -Compress
    Reject28 {Assert-FiniteGraph28 $slice $s (Get-Sha28 $s)} 'authority-policy28'
    $m=$authority|ConvertFrom-Json;$m.reserve=1;$s=$m|ConvertTo-Json -Depth 20 -Compress
    Reject28 {Assert-FiniteGraph28 $slice $s (Get-Sha28 $s)} 'authority-budget28'
    $m=$authority|ConvertFrom-Json;$m.obligations[14].status='PASS';$s=$m|ConvertTo-Json -Depth 20 -Compress
    Reject28 {Assert-FiniteGraph28 $slice $s (Get-Sha28 $s)} 'authority-rejection28'
}
# Full finite graph has already been pinned, parsed and bound above. Only these
# exact function definitions are evaluated. No source top-level code is imported.
foreach($definition in $bound.definitions){. ([scriptblock]::Create($definition))}
# Reuse every original finite-suite assertion unchanged. Replace exactly its
# library import with the already-bound definitions; preserve its terminal check.
$testPath=Join-Path $b 'finite-adapters-v26-20261212-a1/Test-FiniteAdapters-v26.ps1'
if((Get-FileHash $testPath).Hash.ToLowerInvariant() -cne 'ce7d89321068ccbda88d5e0ef5a437589843cff95bc478eeff036078fff82359'){throw 'finite-test-pin28'}
$test=[IO.File]::ReadAllText($testPath)
$import=". (Join-Path `$PSScriptRoot 'FiniteAdapters-v26.ps1')"
if(($test.Split(@($import),[StringSplitOptions]::None)).Length -ne 2){throw 'finite-test-import28'}
$test=$test.Replace($import,'# Definitions supplied by pinned v28 graph.')
$finiteText=& ([scriptblock]::Create($test))
$finite=$finiteText|ConvertFrom-Json
Eq28 $finite.failed 0;Eq28 $finite.hostileDispatch 0;Eq28 $finite.worstJsonIncludingLF 718
# Exhaustive fixed fallback cap check in this graph, including one trailing LF.
$fallbackCaps=0
for($cap=126;$cap -le 4096;$cap++){
    $bytes=Get-BoundedFallback26 $cap;Eq28 $bytes.Length 126;Eq28 $bytes[125] 10
    $j=$enc.GetString($bytes)|ConvertFrom-Json;Eq28 $j.runtimeAuthorized $false;Eq28 $j.failure 'serialization-failure';$fallbackCaps++
}
for($cap=1;$cap -lt 126;$cap++){Reject28 {Get-BoundedFallback26 $cap} 'finite-fallback-reserve'}
[ordered]@{version=28;result='PASS';staticGroups=$script:checks28.Count;checks=$script:checks28.ToArray();sourceAnchors=$script:anchors28;finiteGroups=$finite.passed;finiteFailed=$finite.failed;hostileDispatch=$finite.hostileDispatch;jsonStates=$finite.jsonStates;worstJsonIncludingLF=$finite.worstJsonIncludingLF;fallbackAcceptedCaps=$fallbackCaps;fallbackInsufficientCaps=125;graphDefinitions=$bound.definitions.Count;graphCommands=$bound.commands;graphMembers=$bound.members;historicalIds=15;historicalStatus='REJECT_UNPROVED';candidateEvaluated=$false;nativeEvaluated=$false;fullSourceAttestation=$false;allDiagnosticSinksBounded=$false;runtimeAuthorized=$false;runnableCandidate=$false}|ConvertTo-Json -Depth 5 -Compress
