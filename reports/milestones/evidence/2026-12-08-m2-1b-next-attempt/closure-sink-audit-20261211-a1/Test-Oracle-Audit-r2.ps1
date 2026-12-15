# PS5.1 static/source oracle and inert object mutations only. Never evaluate candidate/generated code.
$ErrorActionPreference='Stop'; Set-StrictMode -Version 2
$utf8=New-Object Text.UTF8Encoding($false,$true)
$parent=Split-Path $PSScriptRoot -Parent
$v22=Join-Path $parent 'integration-closure-20261211-v22-a1'
$tool=Join-Path $v22 'Attest-Closure-v22.ps1'
if((Get-FileHash -LiteralPath $tool).Hash.ToLowerInvariant() -cne 'bc5ea4dd25d0b2a60e911ec2bb1479b540e2800273e2d3bc09e9a180669e3c9d'){throw 'oracle-tool-pin'}
$tokens=$null;$errors=$null;$toolAst=[Management.Automation.Language.Parser]::ParseFile($tool,[ref]$tokens,[ref]$errors)
if($errors.Count -or @($toolAst.EndBlock.Statements|Where-Object {$_ -isnot [Management.Automation.Language.FunctionDefinitionAst]}).Count){throw 'oracle-function-only'}
. $tool
$roots=Get-Roots22 (Get-Location).Path
$recipeBytes=[IO.File]::ReadAllBytes((Join-Path $v22 'Recipe-v22.json'))
if((Get-Hash22 $recipeBytes) -cne '37cc5c4906e4b7f4f7e617d5a1cd932e52ce760141bf8ab27edee901c64a8496'){throw 'oracle-recipe-anchor'}
$recipe=Convert-Text22 $recipeBytes|ConvertFrom-Json
$evaluationBytes=[IO.File]::ReadAllBytes((Join-Path $v22 'Evaluation-v22.json'))
$evaluation=Convert-Text22 $evaluationBytes|ConvertFrom-Json
function Get-ArrayHashAudit($Items){Get-Hash22 ($utf8.GetBytes((ConvertTo-Json -InputObject @($Items) -Depth 60 -Compress)))}
$texts=@{}; $census=New-Object Collections.ArrayList; $totalOperations=0; $psSources=0
# Separate lexical inventory broadens the preceding regex to property writes, append, UI and transport sinks.
# Counts/offset hashes are deterministic witnesses only. Zero matches NEVER proves absence.
$patterns=[ordered]@{
 output='(?i)\b(?:Write(?:AllText|AllBytes|Byte|Line|Control|Closure|Head)?|Write-Output|Write-Error|Write-Host|textContent|innerHTML|console\.(?:log|warn|error)|stdout|stderr|response\.end|resultWriter|\.Status\s*\()'
 allocation='(?i)\b(?:Serialize|ConvertTo-Json|JSON\.stringify|GetBytes|TextEncoder|Clone|ToArray|Append|SecondaryErrors\.Add|Events\.Add|Members\.Add|Failure\s*\+?=|failure\s*\+?=)'
 dispatch='(?i)\b(?:Add-Type|GetMethod|DllImport|import|eval|WebAssembly|new\s+Worker|createObjectURL)|scriptblock\]::Create|\.Invoke\(|\.PSObject\.Properties'
}
foreach($s in $recipe.sources){
 [byte[]]$raw=Read-Source22 $s.key $roots
 if($raw.Length -ne $s.bytes -or (Get-Hash22 $raw) -cne $s.sha256){throw 'oracle-source-pin'}
 $text=Convert-Text22 $raw;$texts[$s.key]=$text;$groups=[ordered]@{}
 foreach($entry in $patterns.GetEnumerator()){
  $matches=[regex]::Matches($text,$entry.Value)
  $offsets=@($matches|ForEach-Object {$_.Index})
  $groups[$entry.Key]=[ordered]@{sites=$matches.Count;offsetsSha256=Get-ArrayHashAudit $offsets}
 }
 $ps=$null
 if($s.operationCount -ge 0){
  $tokens=$null;$errors=$null;$ast=[Management.Automation.Language.Parser]::ParseInput($text,[ref]$tokens,[ref]$errors)
  if($errors.Count){throw 'oracle-source-parse'}
  $ops=@($ast.FindAll({param($a) $a -is [Management.Automation.Language.CommandAst] -or $a -is [Management.Automation.Language.InvokeMemberExpressionAst]},$true))
  $members=@($ast.FindAll({param($a) $a -is [Management.Automation.Language.MemberExpressionAst] -and $a -isnot [Management.Automation.Language.InvokeMemberExpressionAst]},$true))
  $op=Get-Operations22 $text
  if($op.count -ne $s.operationCount -or $op.sha256 -cne $s.operationSha256){throw 'oracle-operation-pin'}
  $ps=[ordered]@{operations=$ops.Count;operationSha256=$op.sha256;propertyAccesses=$members.Count;semanticDispatchResolved=$false}
  $totalOperations+=$ops.Count;$psSources++
 }
 $null=$census.Add(@($census.Count,$s.sha256,$raw.Length,$groups.output.sites,$groups.allocation.sites,$groups.dispatch.sites,$ps,(Get-ArrayHashAudit @($groups.Values))))
}
function Expand-KeyAudit([string]$Key){
 if($Key.StartsWith('p:')){return 'preparation|'+$Key.Substring(2)}
 if($Key.StartsWith('e:')){return 'evidence|'+$Key.Substring(2)}
 if($Key.StartsWith('r:')){return 'retained|'+$Key.Substring(2)}
 throw 'oracle-key'
}
# Independently reviewed limited oracle: exact source expressions, not requiredIds or subject digest.
# Each row is source~type~literal anchor~semicolon-separated required targets.
# These 33 selected edges are NOT a complete execution/effect graph; all remaining semantics reject full scope.
$rows=@'
p:Browser104-v21.pending.txt~dot-source~. $attestorPath~p:Attest-Integration-v21.ps1
p:Browser104-v21.pending.txt~read~Assert-IntegrationManifest21~p:integration-v21-sources.json
p:Browser104-v21.pending.txt~dot-source~TransformClosure-v21.ps1~p:TransformClosure-v21.ps1
p:Browser104-v21.pending.txt~dot-source~DiagnosticsProjection-v21.ps1~p:DiagnosticsProjection-v21.ps1
p:Browser104-v21.pending.txt~dot-source~Runtime104-v21.ps1~p:Runtime104-v21.ps1
p:Browser104-v21.pending.txt~dot-source~SupervisorCleanup-v21.ps1~p:SupervisorCleanup-v21.ps1
p:Browser104-v21.pending.txt~dynamic-source~Classify.integrated-v21.pending.txt~p:Classify.integrated-v21.pending.txt
p:Browser104-v21.pending.txt~evaluate~. ([scriptblock]::Create($legacy))~p:Classify.integrated-v21.pending.txt
p:Browser104-v21.pending.txt~dot-source~Deadline104-v21.ps1~p:Deadline104-v21.ps1
p:Browser104-v21.pending.txt~compile~Add-Type -TypeDefinition~e:runner-0af24d4f-aa30-4657-bfc1-134a9784efbf\Job.error5-diagnostic-v1.cs;e:runner-0af24d4f-aa30-4657-bfc1-134a9784efbf\Operator.cs;e:runner-0af24d4f-aa30-4657-bfc1-134a9784efbf\SocketOwnership.cs;e:Deadline.integrated-v5.cs
p:Browser104-v21.pending.txt~evaluate~Preflight-Browser104-v21.ps1~p:Preflight-Browser104-v21.ps1
p:Runtime104-v21.ps1~dot-source~ControlRouting-v21.ps1~p:ControlRouting-v21.ps1
p:Runtime104-v21.ps1~compile~OutputBroker-integrated-v6.cs~e:OutputBroker-integrated-v6.cs;e:RawAccounting-v5.cs;e:NativeBindings-v5.cs;e:CapturePipe-v5.cs
p:ControlRouting-v21.ps1~dot-source~WriterRuntime-v21.ps1~p:WriterRuntime-v21.ps1
p:ControlRouting-v21.ps1~compile~CapturePipe-v5.cs~e:CapturePipe-v5.cs
p:ControlRouting-v21.ps1~dynamic-source~function Convert-ControllerV8~e:BrowserControl-v8.mjs;e:controller-ordinary-budget-v6.js
p:WriterRuntime-v21.ps1~dot-source~WriterBindings-v21.ps1~p:WriterBindings-v21.ps1
p:WriterRuntime-v21.ps1~fallback~controller-mv3-~e:controller-mv3-normal-budget-v6.js;e:controller-mv3-no-rng-budget-v6.js;e:controller-mv3-no-wasm-budget-v6.js;r:probe\extension-normal\mv3.html;r:probe\extension-no-rng\mv3.html;r:probe\extension-no-wasm\mv3.html
p:WriterRuntime-v21.ps1~read~writer-integrated-sources-v6.json~e:writer-integrated-sources-v6.json
p:WriterBindings-v21.ps1~fallback~OutputBroker-v5.cs~e:OutputBroker-v5.cs;e:RawAccounting-v5.cs
p:WriterBindings-v21.ps1~read~full-output-envelope-v1.json~e:full-output-envelope-v1.json
p:Deadline104-v21.ps1~dynamic-source~Deadline.integrated-v5.cs~e:Deadline.integrated-v5.cs
p:Preflight-Browser104-v21.ps1~evaluate~([scriptblock]::Create($source))~p:Verify-Workspace-v21.pending.txt;p:browser104-v21-selection.json
p:Verify-Workspace-v21.pending.txt~compile~Add-Type -Path~e:runner-0af24d4f-aa30-4657-bfc1-134a9784efbf\ReadOnlyProcess.cs;e:runner-0af24d4f-aa30-4657-bfc1-134a9784efbf\NoFollow.cs
p:Verify-Workspace-v21.pending.txt~read~WorkspaceManifest.json~e:runner-0af24d4f-aa30-4657-bfc1-134a9784efbf\WorkspaceManifest.json;r:ownership.json
p:Host.browser104-v21.mjs~dynamic-source~await import('data:text/javascript;base64,'~e:Host.control-v9.mjs;e:ControllerBootstrap104-v11.txt;p:browser104-v21-selection.json
e:Host.control-v9.mjs~import~ControlTransport-v9.mjs~e:ControlTransport-v9.mjs;r:probe\dist-host\shared\protocol.js
p:Host.browser104-v21.mjs~import~BrowserIdentity104-v11.mjs~e:BrowserIdentity104-v11.mjs
e:Host.control-v9.mjs~dynamic-source~controller-ordinary-budget-v6.js~e:controller-ordinary-budget-v6.js;e:BrowserControl-v8.mjs;e:ControllerBootstrap104-v11.txt
e:NativeBindings-v5.cs~reflection~GetMethod~e:OutputBroker-integrated-v6.cs;e:runner-0af24d4f-aa30-4657-bfc1-134a9784efbf\Job.error5-diagnostic-v1.cs
e:CapturePipe-v5.cs~reflection~GetMethod~e:OutputBroker-integrated-v6.cs
e:RawAccounting-v5.cs~mutable~Measure()~
e:runner-0af24d4f-aa30-4657-bfc1-134a9784efbf\Job.error5-diagnostic-v1.cs~platform~DllImport~
'@ -split '\r?\n'
$oracle=@($rows|ForEach-Object {
 $p=$_.Split('~');if($p.Count -ne 4){throw 'oracle-row'}
 $targets=@();if($p[3]){$targets=@($p[3].Split(';')|ForEach-Object {Expand-KeyAudit $_})}
 [pscustomobject]@{from=Expand-KeyAudit $p[0];type=$p[1];needle=$p[2];to=$targets}
})
foreach($edge in $oracle){if(-not $texts[$edge.from].Contains($edge.needle)){throw 'oracle-source-anchor'};foreach($target in $edge.to){if($target -cne 'preparation|integration-v21-sources.json' -and -not $texts.ContainsKey($target)){throw 'oracle-target-absent'}}}
function Assert-OracleAudit($Subject){
 $known=@('dot-source','read','evaluate','dynamic-source','compile','fallback','import','reflection','mutable','platform')
 foreach($edge in $Subject.edges){
  if($known -cnotcontains $edge.type){throw 'oracle-unknown-effect'}
  $expected=@($oracle|Where-Object {$_.from -ceq $edge.from -and $_.needle -ceq $edge.needle -and $_.type -ceq $edge.type})
  if($expected.Count -ne 1){throw 'oracle-unknown-edge'}
  if((Get-ArrayHashAudit @($expected[0].to)) -cne (Get-ArrayHashAudit @($edge.to))){throw 'oracle-target-mismatch'}
 }
 foreach($expected in $oracle){
  if(@($Subject.edges|Where-Object {$_.from -ceq $expected.from -and $_.needle -ceq $expected.needle -and $_.type -ceq $expected.type}).Count -ne 1){throw 'oracle-required-classification'}
 }
 if($Subject.edges.Count -ne $oracle.Count){throw 'oracle-edge-count'}
}
$checks=New-Object Collections.ArrayList
function PassAudit([string]$Name){$null=$checks.Add([ordered]@{name=$Name;result='PASS'})}
function RejectAudit([string]$Name,[string]$Expected,$Mutant){
 # Every mutation receives a deliberately revised digest; no original evaluation digest participates.
 $bytes=$utf8.GetBytes(($Mutant|ConvertTo-Json -Depth 30 -Compress));$digest=Get-Hash22 $bytes
 $actual='accepted';try{Assert-OracleAudit $Mutant}catch{$actual=$_.Exception.Message}
 if($actual -cne $Expected){throw ('oracle-regression:'+ $Name + ':'+$actual)}
 $null=$checks.Add([ordered]@{name=$Name;result='PASS';reason=$actual;revisedDigest=$digest;originalDigestUsed=$false})
}
Assert-OracleAudit $evaluation;PassAudit 'original33-source-linked-edges-all-ten-categories-accepted'
if($census.Count -ne 114 -or $psSources -ne 28 -or $totalOperations -ne 2172){throw 'oracle-census-count'}
PassAudit '114-exact-pins-28-PS-inventories-2172-operations'
foreach($kind in @('dot-source','read','evaluate','dynamic-source','compile','fallback','import','reflection','mutable','platform')){
 $m=Convert-Text22 $evaluationBytes|ConvertFrom-Json;$removed=$false
 $m.edges=@($m.edges|Where-Object {if(-not $removed -and $_.type -ceq $kind){$removed=$true;$false}else{$true}})
 RejectAudit ('missing-'+$kind+'-classification') 'oracle-required-classification' $m
}
foreach($target in @('preparation|Classify.integrated-v21.pending.txt','evidence|CapturePipe-v5.cs','evidence|OutputBroker-v5.cs','evidence|controller-mv3-no-wasm-budget-v6.js')){
 $m=Convert-Text22 $evaluationBytes|ConvertFrom-Json
 foreach($edge in $m.edges){$edge.to=@($edge.to|Where-Object {$_ -cne $target})}
 RejectAudit ('missing-transitive-target:'+ $target) 'oracle-target-mismatch' $m
}
$m=Convert-Text22 $evaluationBytes|ConvertFrom-Json;$m.edges+=,[pscustomobject]@{from='preparation|Browser104-v21.pending.txt';type='network';needle='new';to=@()}
RejectAudit 'unknown-effect-category' 'oracle-unknown-effect' $m
$m=Convert-Text22 $evaluationBytes|ConvertFrom-Json;$m.edges+=,[pscustomobject]@{from='preparation|Browser104-v21.pending.txt';type='evaluate';needle='unknown-source';to=@('unknown')}
RejectAudit 'unknown-edge-in-known-category' 'oracle-unknown-edge' $m
$m=Convert-Text22 $evaluationBytes|ConvertFrom-Json;$m.edges+=,$m.edges[0]
RejectAudit 'duplicate-known-edge' 'oracle-required-classification' $m
$m=Convert-Text22 $evaluationBytes|ConvertFrom-Json;$m.edges[0].type='read'
RejectAudit 'misclassified-known-edge' 'oracle-unknown-edge' $m
# Actual transitive transport sinks are present in sources but lack their own primary family rows.
$inventory=Get-Content -LiteralPath (Join-Path $v22 'Sinks-v22.json') -Raw -Encoding UTF8|ConvertFrom-Json
$transport='evidence|ControlTransport-v9.mjs';$browser='evidence|BrowserControl-v8.mjs'
if(-not $texts[$transport].Contains('socket.write(frame)') -or -not $texts[$transport].Contains('response.end()') -or -not $texts[$browser].Contains('throw new Error(reason)')){throw 'transport-sink-anchor'}
if(@($inventory.sinks|Where-Object {$_.source -ceq $transport -or $_.source -ceq $browser}).Count){throw 'unexpected-primary-family-coverage'}
PassAudit 'transitive-transport-and-browser-failure-sinks-explicitly-unresolved'
$report=[ordered]@{kind='INDEPENDENT_LIMITED_SOURCE_ORACLE_AND_DETERMINISTIC_CENSUS';date='2026-12-11';passed=$checks.Count;failed=0;checks=@($checks.ToArray());oracle=$oracle;censusColumns=@('recipeSourceIndex','sourceSha256','bytes','outputSites','allocationSites','dispatchSites','powerShell','groupOffsetHashesSha256');absenceProven=$false;semanticStatus='REJECT_UNPROVED';oracleAuthority='Manually reviewed source expressions and required identities; no subject digest/requiredIds authority. Selected33 edges only, not semantic closure.';patterns=$patterns;census=@($census.ToArray());additionalSinkRoutes=@([ordered]@{source=$transport;needles=@('socket.write(frame)','response.end()');verdict='CONTROL_EFFECT_SINKS_NOT_COMPLETE_DIAGNOSTIC_PROOF'},[ordered]@{source=$browser;needles=@('throw new Error(reason)');verdict='ARBITRARY_REASON_AND_BROWSER_EXCEPTION_EXPORT_UNRESOLVED'});fullSourceAttestation=$false;allDiagnosticSinksBounded=$false;runtimeAuthorized=$false;runnableCandidate=$false;limitation='Fingerprints and counts detect changes. Ambient dispatch, getters, generated JS/native/platform semantics, mutable reads, reachability and absence remain unproved even under fixed platform assumptions.'}
$bytes=$utf8.GetBytes(($report|ConvertTo-Json -Depth 20 -Compress)+"`n")
if($bytes.Length -gt 100000){throw 'oracle-evidence-budget'}
$f=[IO.File]::Open((Join-Path $PSScriptRoot 'oracle-fresh.json'),[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None)
try{$f.Write($bytes,0,$bytes.Length)}finally{$f.Dispose()}
[pscustomobject]@{passed=$checks.Count;failed=0;sourceCount=$census.Count;typedEdges=$oracle.Count;powerShellSources=$psSources;operations=$totalOperations;bytes=$bytes.Length;fullSourceAttestation=$false}|ConvertTo-Json
