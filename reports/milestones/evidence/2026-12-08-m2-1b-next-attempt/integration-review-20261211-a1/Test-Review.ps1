param([Parameter(Mandatory=$true)][string]$ResultName)
$ErrorActionPreference='Stop';Set-StrictMode -Version 2.0
$utf8=New-Object Text.UTF8Encoding($false,$true)
$prep=Join-Path (Split-Path $PSScriptRoot -Parent) 'integration-preparation-20261211-v21-6a93f2c8-r3'
$base=Split-Path $prep -Parent
if($ResultName -cnotmatch '^review-[a-z0-9-]+\.json$' -or (Test-Path (Join-Path $PSScriptRoot $ResultName))){throw 'result-path'}
function CheckReview([bool]$Condition,[string]$Name){if(-not $Condition){throw $Name};$null=$checks.Add($Name)}
function ParseReview([string]$Text){$t=$null;$e=$null;$a=[Management.Automation.Language.Parser]::ParseInput($Text,[ref]$t,[ref]$e);if($e.Count){throw 'parser'};$a}
function FunctionReview($Ast,[string]$Name){$f=@($Ast.FindAll({param($x)$x -is [Management.Automation.Language.FunctionDefinitionAst] -and $x.Name -ceq $Name},$true));if($f.Count -ne 1){throw 'function-boundary'};$f[0].Extent.Text}
function Add-Type {throw 'forbidden-native'}
function Start-Process {throw 'forbidden-process'}
function Stop-Process {throw 'forbidden-signal'}
function Get-CimInstance {throw 'forbidden-native'}
function Invoke-WebRequest {throw 'forbidden-network'}
function node {throw 'forbidden-node'}
$checks=New-Object Collections.ArrayList
$leases=New-Object 'Collections.Generic.List[IDisposable]'
try {
 CheckReview ((Get-FileHash (Join-Path $prep 'Attest-Integration-v21.ps1')).Hash.ToLowerInvariant() -ceq '986c9a3160252b86c5837ea37dacd883507b41ba46733ec962fd0d1100ca35f3') 'attestor-pin'
 $null=ParseReview ([IO.File]::ReadAllText((Join-Path $prep 'Attest-Integration-v21.ps1')))
 . (Join-Path $prep 'Attest-Integration-v21.ps1')
 $roots=[ordered]@{evidence=$base;preparation=$prep;retained='C:\Users\sifat\AppData\Local\Temp\workdesk-m2-1b-browser-0af24d4f-aa30-4657-bfc1-134a9784efbf'}
 $manifestBytes=[IO.File]::ReadAllBytes((Join-Path $prep 'integration-v21-sources.json'))
 $verified=Assert-IntegrationManifest21 $manifestBytes 'aa3e86a5512930352b9cd637b49233924b7b2a77979caa470f6dcd7c1da3cfcb' $roots ${function:Read-IntegrationBytes21} $leases
 $m=$verified.manifest
 # Resolve by exact path rather than depending on an assumed node number.
 function PinnedReview([string]$Name){$n=@($m.nodes|Where-Object {$_.root -ceq 'preparation' -and $_.path -ceq $Name});if($n.Count -ne 1){throw 'pinned-node'};$utf8.GetString($verified.bytes[$n[0].id])}
 $candidate=PinnedReview 'Browser104-v21.pending.txt';$preflight=PinnedReview 'Preflight-Browser104-v21.ps1';$hostText=PinnedReview 'Host.browser104-v21.mjs'
 $bindingAst=ParseReview ([IO.File]::ReadAllText((Join-Path $prep 'Test-BindingRejections-v21.ps1')))
 # Evaluate the pure text predicate only, never the binding script's fixed output writer.
 . ([scriptblock]::Create((FunctionReview $bindingAst 'Assert-BindingSet21')))
 Assert-BindingSet21 $candidate $preflight $hostText
 CheckReview $true 'current-binding-predicate'
 function RejectReview([string]$Name,[string]$C,[string]$P,[string]$H){$rejected=$false;try{Assert-BindingSet21 $C $P $H}catch{$rejected=$true};CheckReview $rejected $Name}
 RejectReview 'candidate-selection-mutant' ($candidate.Replace('browser104-v21-selection.json','browser104-v20-selection.json')) $preflight $hostText
 RejectReview 'candidate-adapter-mutant' ($candidate.Replace('Runtime104-v21.ps1','Runtime104-v10.ps1')) $preflight $hostText
 RejectReview 'preflight-selection-mutant' $candidate ($preflight.Replace('browser104-v21-selection.json','browser104-v11-selection.json')) $hostText
 RejectReview 'preflight-verifier-mutant' $candidate ($preflight.Replace('Verify-Workspace-v21.pending.txt','Verify-Workspace.candidate-v3.ps1')) $hostText
 RejectReview 'host-selection-mutant' $candidate $preflight ($hostText.Replace('browser104-v21-selection.json','browser104-v20-selection.json'))
 RejectReview 'host-root-mutant' $candidate $preflight ($hostText.Replace("source=source.replaceAll('dirname(fileURLToPath(import.meta.url))',JSON.stringify(home));",''))
 $ast=Assert-IntegrationGuard21 $candidate
 $starts=@($ast.FindAll({param($x)$x -is [Management.Automation.Language.InvokeMemberExpressionAst] -and $x.Member.Value -ceq 'Start' -and $x.Expression.Extent.Text -ceq '$job'},$true))
 $tokenRefs=@($starts[0].Arguments[3].FindAll({param($x)$x -is [Management.Automation.Language.VariableExpressionAst] -and $x.VariablePath.UserPath -ceq 'token'},$true))
 CheckReview ($starts.Count -eq 2 -and $starts[0].Arguments.Count -eq 4 -and $starts[1].Arguments.Count -eq 4 -and $tokenRefs.Count -eq 1 -and -not $starts[0].Extent.Text.Contains('[redacted]')) 'job-start-ast-and-runtime-token-variable'
 CheckReview ($m.fullSourceAttestation -eq $false -and $m.runtimeAuthorized -eq $false -and $m.runnableCandidate -eq $false) 'pending-flags-retained'
 # Counterexample with a deliberately NEW caller anchor: coordinated omission is accepted.
 # This does not bypass the immutable original digest; it tests the semantic closure claim.
 $copy=$utf8.GetString($manifestBytes)|ConvertFrom-Json
 $omitted=@($copy.nodes|Where-Object {$_.root -ceq 'preparation' -and $_.path -ceq 'Classify.integrated-v21.pending.txt'})
 if($omitted.Count -ne 1){throw 'omission-boundary'};$omittedId=$omitted[0].id
 $copy.nodes=@($copy.nodes|Where-Object {$_.id -cne $omittedId})
 $copy.requiredIds=@($copy.requiredIds|Where-Object {$_ -cne $omittedId})
 $copy.entries=@($copy.entries|Where-Object {$_ -cne $omittedId})
 $copy.edges=@($copy.edges|Where-Object {$_.from -cne $omittedId -and $_.to -cne $omittedId})
 $changed=$utf8.GetBytes(($copy|ConvertTo-Json -Depth 24 -Compress))
 $accepted=Assert-IntegrationManifest21 $changed (Get-IntegrationHash21 $changed) $roots ${function:Read-IntegrationBytes21} $leases
 CheckReview ($accepted.allDeclaredBytesVerified -and $accepted.manifest.nodes.Count -eq 113 -and $candidate.Contains('Classify.integrated-v21.pending.txt')) 'coordinated-omission-limitation-reproduced'
 $result=[ordered]@{outcome='PASS';passed=$checks.Count;checks=@($checks.ToArray());bindingChecks=7;closureCounterexample=[ordered]@{result='ACCEPTED under deliberately revised caller manifest anchor';omitted='Classify.integrated-v21.pending.txt';remainingNodes=113;originalAnchorBypassed=$false;conclusion='Declared byte integrity does not establish independently anchored semantic closure'};jobStartAst=[ordered]@{count=$starts.Count;arguments=@($starts|ForEach-Object {$_.Arguments.Count});tokenVariableReferences=$tokenRefs.Count;literalRedactionPresent=$false};runtimeAuthorized=$false;candidateEvaluated=$false;nativeCompiled=$false}
} finally {foreach($lease in $leases){$lease.Dispose()}}
$bytes=$utf8.GetBytes(($result|ConvertTo-Json -Depth 8)+"`n")
$f=[IO.File]::Open((Join-Path $PSScriptRoot $ResultName),[IO.FileMode]::CreateNew);try{$f.Write($bytes,0,$bytes.Length)}finally{$f.Dispose()}
$result|ConvertTo-Json -Depth 8
