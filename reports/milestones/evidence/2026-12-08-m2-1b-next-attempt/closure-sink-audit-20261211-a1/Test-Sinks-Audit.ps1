# Static inventory validation only; PS5.1. No candidate import/evaluation or native/JS execution.
$ErrorActionPreference='Stop';Set-StrictMode -Version 2.0
$dir=Join-Path (Split-Path $PSScriptRoot -Parent) 'integration-closure-20261211-v22-a1';$root=(Get-Location).Path;$utf8=New-Object Text.UTF8Encoding($false,$true)
$tool=Join-Path $dir 'Attest-Closure-v22.ps1'
if((Get-FileHash $tool).Hash.ToLowerInvariant() -cne 'bc5ea4dd25d0b2a60e911ec2bb1479b540e2800273e2d3bc09e9a180669e3c9d'){throw 'tool-pin'}
$tokens=$null;$errors=$null
$ast=[Management.Automation.Language.Parser]::ParseFile($tool,[ref]$tokens,[ref]$errors)
if($errors.Count -or @($ast.EndBlock.Statements|Where-Object {$_ -isnot [Management.Automation.Language.FunctionDefinitionAst]}).Count){throw 'function-only-tool'}
. $tool
$roots=Get-Roots22 $root
$recipePath=Join-Path $dir 'Recipe-v22.json'
if((Get-FileHash $recipePath).Hash.ToLowerInvariant() -cne '37cc5c4906e4b7f4f7e617d5a1cd932e52ce760141bf8ab27edee901c64a8496'){throw 'recipe-pin'}
$recipe=Convert-Text22 ([IO.File]::ReadAllBytes($recipePath))|ConvertFrom-Json
$inventoryBytes=[IO.File]::ReadAllBytes((Join-Path $dir 'Sinks-v22.json'))
$inventory=Convert-Text22 $inventoryBytes|ConvertFrom-Json
$checks=New-Object Collections.ArrayList
function Check([string]$Name,[bool]$Condition){if(-not $Condition){throw ('inventory-check:'+ $Name)};$null=$checks.Add([ordered]@{name=$Name;result='PASS'})}
$patterns=[ordered]@{
 serialize='(?i)ConvertTo-Json|JSON\.stringify|\.Serialize\(|UTF8|TextEncoder|ToBase64'
 write='(?i)Write-Host|Write-Output|Write-Error|console\.|stdout|stderr|\.Write\(|\.WriteClosure\(|\.WriteControl\(|\.Flush\(|response\.end|textContent|\.Status\(|resultWriter\('
 failure='(?i)throw\b|\bFailure\b|SecondaryErrors|SecondaryFailures|ReaderError|error\.ToString|failure\.ToString|primary\.ToString|GetType\(\)\.FullName'
 retain='(?i)Events\.Add|events\.Add|Members\.Add|requests\.push|publicIdentities|\.Output\(|EvidenceEntries|return\s+\[pscustomobject\]'
 dynamic='(?i)GetMethod\(|\.Invoke\(|scriptblock.*Create|Add-Type|\bimport\b|\beval\s*\(|WebAssembly|new\s+Function|\.PSObject\.Properties'
}
$census=New-Object Collections.ArrayList;$texts=@{}
foreach($source in $recipe.sources){
 $raw=Read-Source22 $source.key $roots
 if($raw.Length -ne $source.bytes -or (Get-Hash22 $raw) -cne $source.sha256){throw 'census-source-pin'}
 $text=Convert-Text22 $raw;$texts[$source.key]=$text;$groups=New-Object Collections.ArrayList
 foreach($pair in $patterns.GetEnumerator()){
  $matches=[regex]::Matches($text,$pair.Value)
  $positions=@($matches|ForEach-Object {$_.Index})
  if($positions.Count){$null=$groups.Add([ordered]@{kind=$pair.Key;offsets=$positions})}
 }
 $null=$census.Add([ordered]@{source=$source.key;sha256=$source.sha256;families=@($inventory.sinks|Where-Object {$_.source -ceq $source.key}|ForEach-Object {$_.id});sites=@($groups.ToArray());unexplainedPolicy='REJECT_FULL_SCOPE';absenceProven=$false})
}
Check '114-exact-source-census' ($census.Count -eq 114)
foreach($sink in $inventory.sinks){if(-not $texts.ContainsKey([string]$sink.source) -or -not $texts[$sink.source].Contains([string]$sink.needle)){throw ('source-anchor:'+ $sink.id)}}
Check 'all27-sink-family-source-anchors' ($inventory.sinks.Count -eq 27)
Check 'flags-stay-dormant-and-unproved' ($inventory.runtimeAuthorized -ceq $false -and $inventory.runnableCandidate -ceq $false -and $inventory.allDiagnosticSinksBounded -ceq $false)
Check 'unknown-paths-rejected' (@($census|Where-Object {$_.absenceProven -or $_.unexplainedPolicy -cne 'REJECT_FULL_SCOPE'}).Count -eq 0)
$member='{"pid":-2147483648,"parentPid":-2147483648,"flagCount":-2147483648,"assignedBeforeResume":false,"parentOwned":false,"nativeErrorCode":-2147483648,"signatureValid":false,"diagnosticCategory":"owned-member-observation"}'
Check 'projected-member-and-conservative-arithmetic' ($utf8.GetByteCount($member) -eq 217 -and 544L*320+8192 -eq 182272 -and 182272 -lt 262144)
$listener='{"evidenceVersion":5,"name":"host-budget-v5-listener.json","text":""}'
$closed='{"evidenceVersion":5,"name":"host-budget-v5-closed.json","text":""}'
Check 'host-nested-json-escape-arithmetic' ((6L*1024+$utf8.GetByteCount($listener)+1) -eq 6214 -and (6L*65536+$utf8.GetByteCount($closed)+1) -eq 393284 -and (6214L+393284) -eq 399498 -and 399498 -lt 524288)
$fallback='{"version":21,"outcome":"BLOCKED","failure":"serialization-failure","acceptance":"PENDING BROWSER","runtimeAuthorized":false}'+"`n"
Check 'fixed-fallback126' ($utf8.GetByteCount($fallback) -eq 126)
$policy=New-Object 'Collections.Generic.Dictionary[string,long]' ([StringComparer]::OrdinalIgnoreCase)
$policyText=$texts['evidence|full-output-envelope-v1.json']|ConvertFrom-Json
foreach($row in $policyText.proposedFiles){if($row.proposedRelativePath -in @('Job.budget-v1.cs','cap-policy-v1.json')){continue};$policy.Add($row.proposedRelativePath.Replace('-v1','-v5'),[long]$row.maximumBytes)}
Check 'base-policy2997252' (($policy.Values|Measure-Object -Sum).Sum -eq 2997252)
foreach($name in @('Browser.budget-v5.ps1','Write-BoundedEvidence-v5.ps1','Host.budget-v5.mjs','Deadline.budget-v5.cs','source-attestation-budget-v5.json','Test-EvidenceCaps-v5.ps1','caps-controls-v5.json','controller-ordinary-budget-v5.js')){if(-not $policy.Remove($name)){throw 'missing-policy-slot'}}
foreach($variant in @('normal','no-rng','no-wasm')){$policy['controller-mv3-'+$variant+'-budget-v5.js']=23552;$policy.Add(('controller-mv3-'+$variant+'-budget-v5.html'),1024)}
Check 'integrated-policy2857988' (($policy.Values|Measure-Object -Sum).Sum -eq 2857988)
foreach($variant in @('normal','no-rng','no-wasm')){foreach($ext in @('js','html')){if(-not $policy.Remove(('controller-mv3-'+$variant+'-budget-v5.'+$ext))){throw 'missing-candidate-sidecar'}}}
Check 'candidate-envelope2784260-including4096receipt' (($policy.Values|Measure-Object -Sum).Sum -eq 2784260 -and $policy['browser-budget-v5-closeout-receipt.json'] -eq 4096 -and $policy['emergency-stop-v5.json'] -eq 16384)
$report=[ordered]@{version=22;kind='STATIC_CENSUS_AND_INVENTORY_VALIDATION';inventorySha256=Get-Hash22 $inventoryBytes;recipeSha256='37cc5c4906e4b7f4f7e617d5a1cd932e52ce760141bf8ab27edee901c64a8496';passed=$checks.Count;failed=0;checks=@($checks.ToArray());policySlots=@($policy.GetEnumerator()|Sort-Object Key|ForEach-Object {[ordered]@{name=$_.Key;maximumBytes=$_.Value}});patterns=$patterns;census=@($census.ToArray());runtimeAuthorized=$false;runnableCandidate=$false;allDiagnosticSinksBounded=$false;fullSourceAttestation=$false;limitation='Regex source-offset census cannot prove semantic reachability or absence. Every unexplained site, dynamic dispatch, transitive producer and platform sink remains rejected.'}
$bytes=$utf8.GetBytes(($report|ConvertTo-Json -Depth 16 -Compress)+"`n")
if($bytes.Length -gt 131072){throw 'census-evidence-size'}
$f=[IO.File]::Open((Join-Path $PSScriptRoot 'sinks-fresh.json'),[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None)
try{$f.Write($bytes,0,$bytes.Length)}finally{$f.Dispose()}
[pscustomobject]@{passed=$checks.Count;failed=0;sources=$census.Count;families=$inventory.sinks.Count;evidenceBytes=$bytes.Length;allDiagnosticSinksBounded=$false}|ConvertTo-Json
