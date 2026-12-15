# Inspected isolated static/mocked harness. Only new receipt writes; no original/candidate evaluation.
param([string]$Repository=(Get-Location).Path)
$ErrorActionPreference='Stop';Set-StrictMode -Version 2
$home22=Join-Path (Split-Path $PSScriptRoot -Parent) 'integration-closure-20261211-v22-a1'
$tool=Join-Path $home22 'Attest-Closure-v22.ps1'
if((Get-FileHash -LiteralPath $tool -Algorithm SHA256).Hash.ToLowerInvariant() -cne 'bc5ea4dd25d0b2a60e911ec2bb1479b540e2800273e2d3bc09e9a180669e3c9d'){throw 'tool-pin22'}
$tokens=$null;$errors=$null;$ast=[Management.Automation.Language.Parser]::ParseFile($tool,[ref]$tokens,[ref]$errors)
if($errors.Count -or @($ast.EndBlock.Statements|Where-Object {$_ -isnot [Management.Automation.Language.FunctionDefinitionAst]}).Count){throw 'unsafe-tool22'}
. $tool
$roots=Get-Roots22 $Repository
$manifest=Read-Source22 'preparation|integration-v21-sources.json' $roots
if((Get-Hash22 $manifest) -cne 'aa3e86a5512930352b9cd637b49233924b7b2a77979caa470f6dcd7c1da3cfcb'){throw 'historical-pin22'}
$recipe=[IO.File]::ReadAllBytes((Join-Path $home22 'Recipe-v22.json'))
$recipePin='37cc5c4906e4b7f4f7e617d5a1cd932e52ce760141bf8ab27edee901c64a8496'
$evaluation=[IO.File]::ReadAllBytes((Join-Path $home22 'Evaluation-v22.json'))
$sourceSet=[IO.File]::ReadAllBytes((Join-Path $home22 'SourceSet-v22.txt'))
$cache=@{};foreach($s in (Convert-Text22 $recipe|ConvertFrom-Json).sources){$cache[$s.key]=Read-Source22 $s.key $roots}
$reader={param($key)if(-not $cache.ContainsKey($key)){throw 'unknown-source22'};,$cache[$key]}
$utf8=New-Object Text.UTF8Encoding($false,$true)
$rows=New-Object Collections.ArrayList
function Bytes22($Value){,$utf8.GetBytes(($Value|ConvertTo-Json -Depth 60 -Compress)+"`n")}
function Invoke22([byte[]]$Subject=$manifest,[byte[]]$Plan=$recipe,[byte[]]$Eval=$evaluation,[byte[]]$Set=$sourceSet,[switch]$Full) {
 Assert-Closure22 -ManifestBytes $Subject -ManifestSha256 (Get-Hash22 $Subject) -RecipeBytes $Plan -RecipeSha256 $recipePin -EvaluationBytes $Eval -SourceSetBytes $Set -ReadSource $reader -RequireFull:$Full
}
function Reject22([string]$Name,[string]$Code,[scriptblock]$Action) {
 $actual='accepted';try{$null=& $Action}catch{$actual=$_.Exception.Message}
 if($actual -cne $Code){throw ('regression22:'+ $Name + ':expected='+$Code+':actual='+$actual)}
 $null=$rows.Add([ordered]@{name=$Name;result='PASS';rejection=$actual})
}
$positive=Invoke22
if(-not $positive.independentSetVerified -or $positive.runtimeAuthorized -or $positive.runnableCandidate -or $positive.fullSourceAttestation -or $positive.allDiagnosticSinksBounded){throw 'positive22'}
$null=$rows.Add([ordered]@{name='exact-r3-static-set-and-recipe';result='PASS';rejection=$null;revisedManifestDigest=$false})
foreach($id in @('n2','n30','n51','n104','n105','n106')) {
 $subject=Convert-Text22 $manifest|ConvertFrom-Json
 $subject.nodes=@($subject.nodes|Where-Object {$_.id -cne $id})
 $subject.requiredIds=@($subject.requiredIds|Where-Object {$_ -cne $id})
 $subject.entries=@($subject.entries|Where-Object {$_ -cne $id})
 $subject.edges=@($subject.edges|Where-Object {$_.from -cne $id -and $_.to -cne $id})
 $subjectBytes=Bytes22 $subject
 Reject22 ('coordinated-omission-'+$id) 'dependency-set22' {Invoke22 $subjectBytes}
}
$subject=Convert-Text22 $manifest|ConvertFrom-Json;$subject.nodes+=($subject.nodes[0]|Select-Object *);$subject.nodes[-1].id='n114'
Reject22 'unexpected-dependency' 'dependency-set22' {Invoke22 (Bytes22 $subject)}
$subject=Convert-Text22 $manifest|ConvertFrom-Json;$subject.nodes[2].path='unexplained.pending.txt'
Reject22 'same-count-substitution' 'dependency-binding22' {Invoke22 (Bytes22 $subject)}
$subject=Convert-Text22 $manifest|ConvertFrom-Json;$subject.requiredIds=@($subject.requiredIds|Where-Object {$_ -cne 'n2'})
Reject22 'self-declared-required-only' 'execution-binding22' {Invoke22 (Bytes22 $subject)}
$subject=Convert-Text22 $manifest|ConvertFrom-Json;$subject.edges=@($subject.edges|Select-Object -Skip 1)
Reject22 'stale-bindings' 'execution-binding22' {Invoke22 (Bytes22 $subject)}
$subject=Convert-Text22 $manifest|ConvertFrom-Json;$subject.edges+=,[pscustomobject]@{from='n23';to='n51';kind='evaluate'}
Reject22 'new-executable-edge' 'execution-binding22' {Invoke22 (Bytes22 $subject)}
$subject=Convert-Text22 $manifest|ConvertFrom-Json;$subject.transforms[0].recipe='changed'
Reject22 'stale-transform-recipe' 'transform-binding22' {Invoke22 (Bytes22 $subject)}
$subject=Convert-Text22 $manifest|ConvertFrom-Json;$subject.transformationProof.transformations[0].sha256=('0'*64)
Reject22 'stale-generated-transform-binding' 'transform-binding22' {Invoke22 (Bytes22 $subject)}
$plan=Convert-Text22 $recipe|ConvertFrom-Json;$plan.sources[2].sha256=('0'*64)
Reject22 'stale-independent-recipe' 'recipe-pin22' {Invoke22 -Plan (Bytes22 $plan)}
$ev=Convert-Text22 $evaluation|ConvertFrom-Json;$ev.edges[7].to=@('unknown|dynamic')
Reject22 'unknown-dynamic-recipe-source' 'recipe-binding22' {Invoke22 -Eval (Bytes22 $ev)}
Reject22 'omitted-independent-source-set' 'recipe-binding22' {Invoke22 -Set ($utf8.GetBytes('preparation|Browser104-v21.pending.txt'))}
$candidateKey='preparation|Browser104-v21.pending.txt';$saved=$cache[$candidateKey]
try {
 $cache[$candidateKey]=$utf8.GetBytes((Convert-Text22 $saved)+"`n. (`$unknownDynamicSource)`n")
 Reject22 'new-source-evaluation-original-manifest' 'source-pin22' {Invoke22}
 $subject=Convert-Text22 $manifest|ConvertFrom-Json;$subject.nodes[23].sha256=Get-Hash22 $cache[$candidateKey];$subject.nodes[23].bytes=$cache[$candidateKey].Length
 Reject22 'new-source-evaluation-revised-node-and-digest' 'dependency-binding22' {Invoke22 (Bytes22 $subject)}
} finally {$cache[$candidateKey]=$saved}
$op1=Get-Operations22 "function F { Get-Content 'fixed' }";$op2=Get-Operations22 'function F { . ($unknown) }'
if($op1.sha256 -ceq $op2.sha256){throw 'operation-discovery22'}
$null=$rows.Add([ordered]@{name='ast-detects-new-dynamic-operation';result='PASS';rejection=$null;revisedManifestDigest=$false})
Reject22 'full-semantic-request' 'full-closure-rejected22' {Invoke22 -Full}
Reject22 'manifest-digest-mismatch' 'manifest-pin22' {Assert-Closure22 -ManifestBytes ([byte[]]@(255)) -ManifestSha256 ('0'*64) -RecipeBytes $recipe -RecipeSha256 $recipePin -EvaluationBytes $evaluation -SourceSetBytes $sourceSet -ReadSource $reader}
$decoderRejected=$false;try{$null=Convert-Text22 ([byte[]]@(255))}catch{$decoderRejected=$true}
if(-not $decoderRejected){throw 'strict-utf8-regression22'}
$null=$rows.Add([ordered]@{name='strict-utf8-decoder';result='PASS';rejection='invalid-UTF8'})
Reject22 'unexpected-utf8-bom' 'unexpected-bom22' {Convert-Text22 ([byte[]]@(239,187,191,123,125))}
$subject=Convert-Text22 $manifest|ConvertFrom-Json;$subject.runtimeAuthorized=$true
Reject22 'runtime-authorization-promotion' 'manifest-policy22' {Invoke22 (Bytes22 $subject)}
$subject=Convert-Text22 $manifest|ConvertFrom-Json;$subject.fullSourceAttestation=$true
Reject22 'semantic-attestation-promotion' 'manifest-policy22' {Invoke22 (Bytes22 $subject)}
$report=[ordered]@{version=22;passed=$rows.Count;failed=0;scope='new isolated static/mocked regressions only';historicalSuitesRerun=$false;runtimeAuthorized=$false;runnableCandidate=$false;fullSourceAttestation=$false;static=$positive;checks=@($rows.ToArray())}
$out=Join-Path $PSScriptRoot 'closure-fresh.json';$bytes=Bytes22 $report
$stream=[IO.File]::Open($out,[IO.FileMode]::CreateNew);try{$stream.Write($bytes,0,$bytes.Length)}finally{$stream.Dispose()}
[pscustomobject]@{passed=$rows.Count;failed=0;receiptBytes=$bytes.Length;runtimeAuthorized=$false;fullSourceAttestation=$false}
