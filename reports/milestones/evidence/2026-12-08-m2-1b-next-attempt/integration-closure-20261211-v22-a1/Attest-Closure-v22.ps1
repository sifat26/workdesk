# PowerShell 5.1. Function definitions only. No candidate evaluation, native compile, JS, network, or writes.
function Get-Hash22([byte[]]$Bytes) {
 $sha=[Security.Cryptography.SHA256]::Create()
 try {([BitConverter]::ToString($sha.ComputeHash($Bytes))).Replace('-','').ToLowerInvariant()} finally {$sha.Dispose()}
}
function Convert-Text22([byte[]]$Bytes) {
 if($Bytes.Length -gt 4194304){throw 'source-size22'}
 if($Bytes.Length -ge 3 -and $Bytes[0] -eq 239 -and $Bytes[1] -eq 187 -and $Bytes[2] -eq 191){throw 'unexpected-bom22'}
 (New-Object Text.UTF8Encoding($false,$true)).GetString($Bytes)
}
function Get-JsonHash22($Value) {
 Get-Hash22 ((New-Object Text.UTF8Encoding($false,$true)).GetBytes(($Value|ConvertTo-Json -Depth 60 -Compress)))
}
function Get-Operations22([string]$Text) {
 $tokens=$null;$errors=$null
 $ast=[Management.Automation.Language.Parser]::ParseInput($Text,[ref]$tokens,[ref]$errors)
 if($errors.Count){throw 'source-parse22'}
 $rows=@($ast.FindAll({param($a) $a -is [Management.Automation.Language.CommandAst] -or $a -is [Management.Automation.Language.InvokeMemberExpressionAst]},$true) | ForEach-Object {
  [ordered]@{kind=$_.GetType().Name;start=$_.Extent.StartOffset;end=$_.Extent.EndOffset;line=$_.Extent.StartLineNumber;sha256=Get-Hash22 ((New-Object Text.UTF8Encoding($false,$true)).GetBytes($_.Extent.Text))}
 })
 [pscustomobject]@{count=$rows.Count;sha256=Get-JsonHash22 @($rows)}
}
function Get-Roots22([string]$Repository) {
 $base=Join-Path $Repository 'reports\milestones\evidence\2026-12-08-m2-1b-next-attempt'
 @{evidence=$base;preparation=(Join-Path $base 'integration-preparation-20261211-v21-6a93f2c8-r3');retained='C:\Users\sifat\AppData\Local\Temp\workdesk-m2-1b-browser-0af24d4f-aa30-4657-bfc1-134a9784efbf'}
}
function Read-Source22([string]$Key,[hashtable]$Roots) {
 $parts=$Key.Split('|')
 if($parts.Length -ne 2 -or -not $Roots.ContainsKey($parts[0]) -or $parts[1] -match '(^[\\/]|:|(^|[\\/])\.\.([\\/]|$))'){throw 'source-path22'}
 $base=[IO.Path]::GetFullPath($Roots[$parts[0]]).TrimEnd('\')
 $full=[IO.Path]::GetFullPath((Join-Path $base $parts[1]))
 if(-not $full.StartsWith($base+'\',[StringComparison]::OrdinalIgnoreCase)){throw 'source-root22'}
 $walk=Get-Item -LiteralPath $full -Force
 if($walk.PSIsContainer -or $walk.Length -gt 4194304){throw 'source-file22'}
 while($null -ne $walk){if($walk.Attributes -band [IO.FileAttributes]::ReparsePoint){throw 'source-reparse22'};$walk=if($walk -is [IO.FileInfo]){$walk.Directory}else{$walk.Parent}}
 ,([IO.File]::ReadAllBytes($full))
}
function Assert-Closure22 {
 param([byte[]]$ManifestBytes,[string]$ManifestSha256,[byte[]]$RecipeBytes,[string]$RecipeSha256,[byte[]]$EvaluationBytes,[byte[]]$SourceSetBytes,[scriptblock]$ReadSource,[switch]$RequireFull)
 # The recipe pin is held outside the subject, in the inspected caller. It is never read from the manifest.
 if((Get-Hash22 $RecipeBytes) -cne $RecipeSha256){throw 'recipe-pin22'}
 $r=Convert-Text22 $RecipeBytes|ConvertFrom-Json
 if($r.version -ne 22 -or $r.runtimeAuthorized -cne $false -or $r.runnableCandidate -cne $false -or $r.fullSourceAttestation -cne $false){throw 'recipe-policy22'}
 if((Get-Hash22 $EvaluationBytes) -cne $r.evaluationSha256 -or (Get-Hash22 $SourceSetBytes) -cne $r.sourceSetSha256){throw 'recipe-binding22'}
 $evaluation=Convert-Text22 $EvaluationBytes|ConvertFrom-Json
 $set=@((Convert-Text22 $SourceSetBytes) -split '\r?\n' | Where-Object {$_ -and -not $_.StartsWith('#')})
 if($set.Count -ne 114 -or $r.sources.Count -ne 114 -or @($set|Select-Object -Unique).Count -ne 114){throw 'independent-set22'}
 if($ManifestBytes.Length -gt 524288 -or (Get-Hash22 $ManifestBytes) -cne $ManifestSha256){throw 'manifest-pin22'}
 $m=Convert-Text22 $ManifestBytes|ConvertFrom-Json
 if($m.runtimeAuthorized -cne $false -or $m.runnableCandidate -cne $false -or $m.fullSourceAttestation -cne $false -or $m.cap -ne 109051904 -or $m.reserve -ne 5242880 -or $m.envelope -ne 2784260 -or $m.receipt -ne 4096){throw 'manifest-policy22'}
 if($m.nodes.Count -ne 114){throw 'dependency-set22'}
 $texts=@{};$operationCount=0
 for($i=0;$i -lt 114;$i++) {
  $s=$r.sources[$i];$n=$m.nodes[$i]
  if($s.key -cne $set[$i] -or ($n.root+'|'+$n.path) -cne $set[$i] -or $n.id -cne ('n'+$i) -or $n.bytes -ne $s.bytes -or $n.sha256 -cne $s.sha256){throw 'dependency-binding22'}
  [byte[]]$bytes=& $ReadSource $s.key
  if($bytes.Length -ne $s.bytes -or (Get-Hash22 $bytes) -cne $s.sha256){throw 'source-pin22'}
  # Exact text fingerprint covers every byte, including operations missed by syntactic extraction.
  # Syntactic coverage is corroboration, never a semantic completeness claim.
  if($s.operationCount -ge 0) {
   $text=Convert-Text22 $bytes;$op=Get-Operations22 $text
   if($op.count -ne $s.operationCount -or $op.sha256 -cne $s.operationSha256){throw 'operation-coverage22'}
   $operationCount+=$op.count
  }
  if(@($evaluation.edges.from) -ccontains $s.key){$texts[$s.key]=Convert-Text22 $bytes}
 }
 if((Get-JsonHash22 @($m.requiredIds)) -cne $r.requiredIdsSha256 -or (Get-JsonHash22 @($m.entries)) -cne $r.entriesSha256 -or (Get-JsonHash22 @($m.edges)) -cne $r.bindingsSha256){throw 'execution-binding22'}
 if((Get-JsonHash22 $m.transforms) -cne $r.transformsSha256 -or (Get-JsonHash22 $m.transformationProof) -cne $r.transformationProofSha256){throw 'transform-binding22'}
 $allowed=@('dot-source','read','evaluate','dynamic-source','compile','fallback','import','reflection','mutable','platform')
 foreach($edge in $evaluation.edges) {
  if($allowed -cnotcontains $edge.type -or -not $texts.ContainsKey($edge.from) -or -not $edge.needle -or -not $texts[$edge.from].Contains([string]$edge.needle)){throw 'typed-recipe22'}
  foreach($target in $edge.to){if($target -cne 'preparation|integration-v21-sources.json' -and $set -cnotcontains $target){throw 'typed-target22'}}
 }
 if($evaluation.rejectFullScope.Count -lt 5 -or $evaluation.fullSourceAttestation -cne $false){throw 'coverage-rejections22'}
 $candidate=$texts['preparation|Browser104-v21.pending.txt'];$tokens=$null;$errors=$null
 $ast=[Management.Automation.Language.Parser]::ParseInput($candidate,[ref]$tokens,[ref]$errors)
 if($errors.Count -or $ast.EndBlock.Statements[0].Extent.Text -cne "throw 'Integration pending: execution prohibited'"){throw 'dormant-guard22'}
 if($RequireFull){throw 'full-closure-rejected22'}
 [pscustomobject]@{version=22;independentSetVerified=$true;sourceCount=114;typedEdges=$evaluation.edges.Count;powerShellOperations=$operationCount;fullSourceAttestation=$false;allDiagnosticSinksBounded=$false;runtimeAuthorized=$false;runnableCandidate=$false;semanticStatus='REJECTED_UNPROVEN_CATEGORIES';rejections=@($evaluation.rejectFullScope)}
}
