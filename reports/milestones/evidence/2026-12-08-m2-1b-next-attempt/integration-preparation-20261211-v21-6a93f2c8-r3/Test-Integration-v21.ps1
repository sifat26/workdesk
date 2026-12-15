param([Parameter(Mandatory=$true)][string]$ExpectedManifestSha256,[Parameter(Mandatory=$true)][string]$ExpectedToolingSha256,
      [Parameter(Mandatory=$true)][string]$ResultName)
$ErrorActionPreference='Stop';Set-StrictMode -Version 2.0
$prep=$PSScriptRoot;$base=Split-Path $prep -Parent
$utf8=New-Object Text.UTF8Encoding($false,$true)
$results=New-Object Collections.ArrayList;$leases=New-Object 'Collections.Generic.List[IDisposable]'
$caseId='bootstrap';$code=1
function Check21([bool]$Value,[string]$Message='assertion'){if(-not $Value){throw $Message}}
function Pass21([string]$Name){$null=$results.Add(@{name=$Name;result='PASS'})}
function Block-Forbidden21 {throw 'forbidden-effect'}
# Tripwire mocks: no candidate/host/native compiler/listener/process callback is allowed.
function Add-Type {Block-Forbidden21};function Start-Process {Block-Forbidden21};function Invoke-WebRequest {Block-Forbidden21}
function Get-CimInstance {Block-Forbidden21};function Stop-Process {Block-Forbidden21};function node {Block-Forbidden21}
function Parse21([string]$Text){$t=$null;$e=$null;$a=[Management.Automation.Language.Parser]::ParseInput($Text,[ref]$t,[ref]$e);Check21 ($e.Count -eq 0) 'parse';$a}
function Function21($Ast,[string]$Name){$f=@($Ast.FindAll({param($x)$x -is [Management.Automation.Language.FunctionDefinitionAst] -and $x.Name -ceq $Name},$true));Check21 ($f.Count -eq 1) 'function-boundary';$f[0].Extent.Text}
function Json21($Value){return ,$utf8.GetBytes(($Value|ConvertTo-Json -Depth 24 -Compress))}
function Reject21([string]$Name,[scriptblock]$Action){$rejected=$false;try{& $Action}catch{$rejected=$true};Check21 $rejected ('rejection:'+ $Name);Pass21 $Name}
try {
    Check21 ($ResultName -cmatch '^validation-[a-z0-9-]+\.json$') 'result-name'
    Check21 (-not(Test-Path (Join-Path $prep $ResultName))) 'result-exists'
    Check21 ((Get-FileHash (Join-Path $prep 'integration-v21-tooling.json')).Hash.ToLowerInvariant() -ceq $ExpectedToolingSha256) 'tooling-anchor'
    $tools=Get-Content (Join-Path $prep 'integration-v21-tooling.json') -Raw -Encoding UTF8|ConvertFrom-Json
    foreach($n in $tools.files){Check21 ((Get-Item (Join-Path $prep $n.name)).Length -eq $n.bytes -and (Get-FileHash (Join-Path $prep $n.name)).Hash.ToLowerInvariant() -ceq $n.sha256) 'tooling-bytes'}
    . (Join-Path $prep 'Attest-Integration-v21.ps1')
    . (Join-Path $prep 'DiagnosticsProjection-v21.ps1')
    $roots=[ordered]@{evidence=$base;preparation=$prep;retained='C:\Users\sifat\AppData\Local\Temp\workdesk-m2-1b-browser-0af24d4f-aa30-4657-bfc1-134a9784efbf'}
    $manifestBytes=[IO.File]::ReadAllBytes((Join-Path $prep 'integration-v21-sources.json'))
    $verified=Assert-IntegrationManifest21 $manifestBytes $ExpectedManifestSha256 $roots ${function:Read-IntegrationBytes21} $leases
    $m=$verified.manifest;Pass21 'exact-source-bytes-and-declared-graph'
    . (Join-Path $prep 'TransformClosure-v21.ps1')
    Assert-TransformProof21 $m.transformationProof $base $prep
    Check21 ($m.transformationProof.transformations.Count -eq 11) 'transform-count'
    Pass21 'eleven-finite-transformations-recomputed'
    $changed=$m.transformationProof|ConvertTo-Json -Depth 12|ConvertFrom-Json
    $changed.transformations[0].sha256='0'*64
    Reject21 'changed-transformed-bytes' {Assert-TransformProof21 $changed $base $prep}
    $changed=$m.transformationProof|ConvertTo-Json -Depth 12|ConvertFrom-Json
    $changed.transformations=@($changed.transformations|Select-Object -Skip 1)
    Reject21 'omitted-transformation' {Assert-TransformProof21 $changed $base $prep}
    $changed=$m.transformationProof|ConvertTo-Json -Depth 12|ConvertFrom-Json
    $changed.transformations[0].inputs=@('wrong-binding')
    Reject21 'changed-transform-binding' {Assert-TransformProof21 $changed $base $prep}
    # Exercise the exact bootstrap hash/length conditions on an in-memory tooling row.
    $tool=$tools.files[0];$originalTool=[IO.File]::ReadAllBytes((Join-Path $prep $tool.name))
    $changedTool=[byte[]]$originalTool.Clone();$changedTool[0]=$changedTool[0] -bxor 1
    Reject21 'tooling-byte-tamper-model' {if($changedTool.Length -ne $tool.bytes -or (Get-IntegrationHash21 $changedTool) -cne $tool.sha256){throw 'tooling-bytes'}}
    foreach($n in $m.nodes){if($n.path.EndsWith('.ps1') -or ($n.root -ceq 'preparation' -and $n.path.EndsWith('.pending.txt'))){$null=Parse21 ($utf8.GetString($verified.bytes[$n.id]))}}
    Pass21 'all-selected-powershell-parse'
    $browser=[IO.File]::ReadAllText((Join-Path $prep 'Browser104-v21.pending.txt'))
    $ast=Assert-IntegrationGuard21 $browser
    Check21 ($browser.IndexOf('$verified=Assert-IntegrationManifest21') -lt $browser.IndexOf(". (Join-Path `$brokerHome 'Runtime104-v21.ps1')")) 'attestation-order'
    Check21 ($browser -notmatch 'browser104-v20-selection|Preflight-Browser104-v11|Runtime104-v10|Classify.v2.pending|m2-1b-browser104-v20-one-attempt') 'stale-candidate-binding'
    $selection=Get-Content (Join-Path $prep 'browser104-v21-selection.json') -Raw -Encoding UTF8|ConvertFrom-Json
    Check21 (-not $selection.runtimeAuthorized -and -not $selection.runnableCandidate -and $null -eq $selection.profile -and $null -eq $selection.session) 'runtime-selection'
    $pre=[IO.File]::ReadAllText((Join-Path $prep 'Preflight-Browser104-v21.ps1'))
    Check21 ($pre -notmatch 'browser104-v11-selection|browser104-v20-selection|Verify-Workspace.candidate-v3') 'preflight-binding'
    Check21 ([regex]::Matches($pre,'browser104-v21-selection.json').Count -eq 2) 'preflight-selection-count'
    $hostText=[IO.File]::ReadAllText((Join-Path $prep 'Host.browser104-v21.mjs'))
    Check21 ($hostText.StartsWith("throw new Error('Integration pending: execution prohibited');") -and $hostText.Contains('browser104-v21-selection.json') -and -not $hostText.Contains('browser104-v20-selection.json')) 'host-binding'
    Check21 ($hostText.Contains("source=source.replaceAll('dirname(fileURLToPath(import.meta.url))',JSON.stringify(home));") -and $hostText.Contains('rejected-method')) 'host-inner-root-and-method-binding'
    Check21 ($pre.Contains('Convert-IntegrationResult21 @{preflight=$raw}') -and -not $pre.Contains('browser104-v11-native-preflight')) 'preflight-boundary-projection'
    Pass21 'guard-order-selection-and-bindings'
    Reject21 'guard-changed' { $null=Assert-IntegrationGuard21 ($browser.Replace("throw 'Integration pending: execution prohibited'","Write-Output 'changed'")) }
    Reject21 'parameter-default-effect' {$null=Assert-IntegrationGuard21 ($browser.Replace("[string]`$ExpectedAttestorSha256=''","[string]`$ExpectedAttestorSha256=(Start-Process test)"))}
    Reject21 'manifest-mutation' {$bad=New-Object byte[] ($manifestBytes.Length+1);[Array]::Copy($manifestBytes,$bad,$manifestBytes.Length);$null=Assert-IntegrationManifest21 $bad $ExpectedManifestSha256 $roots ${function:Read-IntegrationBytes21} $leases}
    $memory=@{};foreach($n in $m.nodes){$full=Assert-IntegrationPath21 $roots[$n.root] $n.path;$memory[$full]=$verified.bytes[$n.id]}
    $reader={param($path,$unused) if(-not $memory.ContainsKey($path)){throw 'missing-dependency'};return ,([byte[]]$memory[$path])}
    function RejectManifest21([string]$Name,[scriptblock]$Mutation){$copy=$utf8.GetString($manifestBytes)|ConvertFrom-Json;& $Mutation $copy;$bytes=Json21 $copy;Reject21 $Name {$null=Assert-IntegrationManifest21 $bytes (Get-IntegrationHash21 $bytes) $roots $reader $leases}}
    RejectManifest21 'wrong-length' {param($x)$x.nodes[0].bytes++}
    RejectManifest21 'wrong-hash' {param($x)$x.nodes[0].sha256=('0'*64)}
    RejectManifest21 'missing-node' {param($x)$x.nodes=@($x.nodes|Select-Object -Skip 1)}
    RejectManifest21 'unexpected-node' {param($x)$n=$x.nodes[0]|ConvertTo-Json|ConvertFrom-Json;$n.id='unexpected';$n.path='unexpected.txt';$x.nodes+=,$n}
    RejectManifest21 'duplicate-path' {param($x)$x.nodes[1].root=$x.nodes[0].root;$x.nodes[1].path=$x.nodes[0].path}
    RejectManifest21 'case-alias' {param($x)$x.nodes[1].root=$x.nodes[0].root;$x.nodes[1].path=$x.nodes[0].path.ToUpperInvariant()}
    RejectManifest21 'traversal' {param($x)$x.nodes[0].path='..\escape.ps1'}
    RejectManifest21 'rooted-escape' {param($x)$x.nodes[0].path='C:\escape.ps1'}
    RejectManifest21 'ads' {param($x)$x.nodes[0].path='source.ps1:hidden'}
    RejectManifest21 'unexpected-edge' {param($x)$x.edges+=,@{from='missing';to=$x.nodes[0].id;kind='evaluate'}}
    RejectManifest21 'changed-budget' {param($x)$x.envelope++}
    RejectManifest21 'runtime-authorization' {param($x)$x.runtimeAuthorized=$true}
    $key=Assert-IntegrationPath21 $roots[$m.nodes[0].root] $m.nodes[0].path;$saved=$memory[$key]
    $memory[$key]=[byte[]]@(1,2,3);Reject21 'tampered-source-before-effects' {$null=Assert-IntegrationManifest21 $manifestBytes $ExpectedManifestSha256 $roots $reader $leases};$memory[$key]=$saved
    $memory.Remove($key);Reject21 'missing-source-before-effects' {$null=Assert-IntegrationManifest21 $manifestBytes $ExpectedManifestSha256 $roots $reader $leases};$memory[$key]=$saved
    # Reparse rejection model only: do not create filesystem links.
    Reject21 'ancestor-reparse-model' {$attributes=@([IO.FileAttributes]::Directory,[IO.FileAttributes]::ReparsePoint,[IO.FileAttributes]::Normal);foreach($a in $attributes){if($a -band [IO.FileAttributes]::ReparsePoint){throw 'dependency-reparse'}}}
    # Independently compare security-sensitive functions to original AST bytes.
    $classAst=Parse21 ([IO.File]::ReadAllText((Join-Path $prep 'Classify.integrated-v21.pending.txt')))
    $oldClass=Parse21 ([IO.File]::ReadAllText((Join-Path $base 'diagnostics-proposal-20261210-r2-4b7e29c0/Classify.v2.pending.txt')))
    foreach($name in @('Classify','Cases')){Check21 ((Function21 $classAst $name).Replace("`r`n","`n") -ceq (Function21 $oldClass $name).Replace("`r`n","`n")) 'classification-gate-preservation'}
    $cleanupAst=Parse21 ([IO.File]::ReadAllText((Join-Path $prep 'SupervisorCleanup-v21.ps1')))
    $oldCleanup=Parse21 ([IO.File]::ReadAllText((Join-Path $base 'SupervisorCleanup.budget-v5.ps1')))
    Check21 ((Function21 $cleanupAst 'Complete-WorkDeskSupervisor').Replace("`r`n","`n") -ceq (Function21 $oldCleanup 'Complete-WorkDeskSupervisor').Replace("`r`n","`n")) 'cleanup-sequence-preservation'
    Pass21 'ownership-parent-signature-acceptance-cleanup-gates-preserved'
    # Load only reviewed functions; never load either whole classifier/browser.
    . ([scriptblock]::Create((Function21 $classAst 'Classify')))
    . ([scriptblock]::Create((Function21 $ast 'Copy-ClassificationDiagnostics')))
    . ([scriptblock]::Create((Function21 $cleanupAst 'Add-WorkDeskCleanupFailure')))
    function Hash($path){'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'}
    function Get-AuthenticodeSignature {param($LiteralPath)[pscustomobject]@{Status=$script:signatureStatus;SignerCertificate=[pscustomobject]@{Subject=$script:signer}}}
    function Member21($id,$image,$parent,$created,[bool]$assigned=$true,$role='unclassified'){
      [pscustomobject]@{Pid=$id;Image=$image;ParentPid=$parent;Creation=[uint64]$created;AssignedBeforeResume=$assigned;Role=$role;Arguments=@('--CANARY_TOKEN_1=CANARY_SECRET_1','--CANARY_NAME_2=CANARY_VALUE_3','CANARY_POSITIONAL_4');CommandLine='CANARY_COMMAND_5'}
    }
    $node='C:\synthetic\node-link.exe';$nodeImage='C:\synthetic\node.exe';$hostScript='C:\synthetic\host.mjs';$helperPid=10;$chromePid=30;$chrome='C:\synthetic\chrome.exe';$chromeHash=Hash $chrome;$profile='C:\synthetic\profile';$port=14795
    $script:stageName='synthetic';$script:stageTrace=@();$script:signatureStatus='Valid';$script:signer='CN=Microsoft Windows,O=Synthetic'
    $tries=@($ast.FindAll({param($x)$x -is [Management.Automation.Language.TryStatementAst] -and @($x.CatchClauses|Where-Object {$_.Extent.Text.Contains('Candidate prerequisite/runtime failure')}).Count -eq 1},$true));Check21 ($tries.Count -eq 1) 'primary-handler'
    $ct=@($tries[0].CatchClauses|Where-Object {$_.Extent.Text.Contains('Candidate prerequisite/runtime failure')})[0].Body.Extent.Text
    $handler=[scriptblock]::Create($ct.Substring(1,$ct.Length-2))
    function Exercise21($Name,$Members,$Role,$ErrorText='',$Unmatched=0,$Console=0){
      $script:classifyUnmatched=New-Object Collections.ArrayList;$script:consoleObservations=New-Object Collections.ArrayList
      $script:result=[ordered]@{unmatchedMembers=@();consoleImages=@();secondaryFailures=@();failure=$null;browserStarted=$false;diagnostics=@{}}
      $script:job=[pscustomobject]@{Members=@($Members)};$caught=$null
      try{Classify}catch{$caught=$_;. $handler;Check21 ([object]::ReferenceEquals($primaryError,$caught)) 'primary-error-identity';Check21 ($caught.Exception.Message -ceq $ErrorText) 'primary-error-message'}
      Check21 (($null -ne $caught) -eq ($ErrorText -cne '')) 'error-expected'
      Check21 ($job.Members[-1].Role -ceq $Role) 'member-role'
      Copy-ClassificationDiagnostics
      Check21 ($result.unmatchedMembers.Count -eq $Unmatched -and $result.consoleImages.Count -eq $Console) 'collection-count'
      $bytes=Convert-IntegrationJsonBytes21 $result;Check21 ($utf8.GetString($bytes) -notmatch 'CANARY_|CommandLine|Arguments|flagArguments') 'privacy'
      Pass21 $Name
    }
    $p=Member21 10 $nodeImage 0 1 $true 'known';$h=Member21 10 $nodeImage 0 1;$h.Arguments=@($node,$hostScript)
    Exercise21 'clean-helper' @($h) 'declared-loopback-static-helper'
    $co={Member21 20 'C:\Windows\System32\conhost.exe' 10 2 $false};$cr='natively-identified-owned-console';$err='Unidentified native console ownership/signer'
    Exercise21 'signed-console-earlier-parent-unassigned' @($p,(& $co)) $cr '' 0 1
    $script:signatureStatus='NotSigned';Exercise21 'invalid-signature-status' @($p,(& $co)) 'unclassified' $err 0 1
    $script:signatureStatus='Valid';$script:signer='CN=Other';Exercise21 'bad-signer' @($p,(& $co)) 'unclassified' $err 0 1
    $script:signer='CN=Microsoft Windows,O=Synthetic';Exercise21 'missing-console-parent' @((& $co)) 'unclassified' $err 0 1
    Exercise21 'ambiguous-console-parent' @($p,$p,(& $co)) 'unclassified' $err 0 1
    $later=Member21 10 $nodeImage 0 3 $true 'known';Exercise21 'newer-console-parent' @($later,(& $co)) 'unclassified' $err 0 1
    $ur='unrecognised-owned-member'
    Exercise21 'unknown-owned-privacy' @($p,(Member21 21 'C:\synthetic\probe.exe' 10 2)) $ur '' 1 0
    Check21 ($result.unmatchedMembers[0].flagCount -eq 2) 'flag-count'
    Exercise21 'unknown-missing-parent' @((Member21 21 'C:\synthetic\probe.exe' 10 2)) 'unclassified' 'Unowned native member shape' 1 0
    Exercise21 'unknown-ambiguous-parent' @($p,$p,(Member21 21 'C:\synthetic\probe.exe' 10 2)) 'unclassified' 'Unowned native member shape' 1 0
    Exercise21 'unknown-newer-parent' @($later,(Member21 21 'C:\synthetic\probe.exe' 10 2)) 'unclassified' 'Unowned native member shape' 1 0
    Exercise21 'early-classification-throw' @($p,(Member21 22 'C:\synthetic\probe.exe' 10 2 $false)) 'unclassified' 'Unowned native member shape' 1 0
    $many=@($p)+@(for($i=100;$i -lt 240;$i++){Member21 $i 'C:\synthetic\probe.exe' 10 2});Exercise21 'bounded-unmatched' $many $ur '' 128 0
    $many=@($p)+@(for($i=300;$i -lt 440;$i++){Member21 $i 'C:\Windows\System32\conhost.exe' 10 2 $false});Exercise21 'bounded-console' $many $cr '' 0 128
    $script:classifyUnmatched=$null;$script:job=[pscustomobject]@{Members=@((Member21 10 $nodeImage 0 1))};$caught=$null
    try{Classify}catch{$caught=$_;. $handler;Check21 ([object]::ReferenceEquals($primaryError,$caught)) 'copy-error-primary'}
    Check21 ($null -ne $caught -and $result.secondaryFailures -contains 'classification-diagnostic-copy-failed') 'copy-failure';Pass21 'copy-failure-preserves-primary'
    $badHelper=Member21 10 $nodeImage 0 1;$badHelper.Arguments=@('CANARY');Exercise21 'helper-argument-rejection' @($badHelper) 'unclassified' 'HTTP root native argument mismatch'
    $ch=Member21 30 $chrome 0 2 $false;Exercise21 'chrome-unassigned-root' @($ch) 'unclassified' 'Chrome root assignment/argument mismatch'
    $desc=Member21 31 $chrome 99 2;Exercise21 'chrome-parent-rejection' @($desc) 'unclassified' 'Unidentified native Chrome descendant'
    # Stress every retained schema member with adversarial Unicode, escaping and excessive counts.
    $canary=('CANARY_SECRET'+[char]0+[char]0x2028+[char]0xd83d+[char]0xde00+'"\')*2048
    $maxRecord=[ordered]@{pid=-2147483648L;parentPid=-2147483648L;flagCount=-2147483648L;nativeErrorCode=-2147483648L;assignedBeforeResume=$false;parentOwned=$false;signatureValid=$false;image=$canary;CommandLine=$canary;Arguments=@($canary);failure=$canary}
    $max=[ordered]@{outcome='BLOCKED';failure=$canary;failureClass=$canary;cleanup='FAILED / RETAIN EXACT ROOT';normalCases=-2147483648L;failureCases=-2147483648L;secondaryFailures=@(1..100|ForEach-Object {$canary});preflight=@{outcome='BLOCKED';failure=$canary;referenceIdentities=@(1..160|ForEach-Object {$maxRecord});rootReferences=-2147483648L}}
    foreach($name in @('unmatchedMembers','consoleImages','pipes','identities','bridges','nativeFailures','members','events','stages','diagnostics')){$max[$name]=@(1..160|ForEach-Object {$maxRecord})}
    $worst=Convert-IntegrationJsonBytes21 $max;$serialized=$utf8.GetString($worst)
    Check21 ($serialized -notmatch 'CANARY|CommandLine|Arguments|"image"\s*:|Exception|flagArguments' -and $worst.Length -lt 262144) 'worst-case-privacy'
    # All free strings are rejected; only finite ASCII enums remain. Four integers at most 11 bytes,
    # three booleans at most 5 bytes, fixed keys/category => member <= 320 bytes. 544 members maximum.
    $memberBytes=(Json21 (Convert-DiagnosticMember21 $maxRecord)).Length;Check21 ($memberBytes -le 320) 'member-bound'
    $analyticCeiling=544*320+8192;Check21 ($worst.Length -le $analyticCeiling -and $analyticCeiling -le 262144) 'analytic-full-result-bound'
    foreach($length in @(262143,262144)){Assert-IntegrationSize21 (New-Object byte[] $length)}
    Reject21 'byte-boundary-plus-one' {Assert-IntegrationSize21 (New-Object byte[] 262145)}
    $fallback=Get-IntegrationFallbackBytes21;Check21 ($fallback.Length -lt 4096 -and $utf8.GetString($fallback).Contains('serialization-failure')) 'fallback-bound'
    # Construct the exact maximum: all four member integers and all three root/preflight
    # integers are eleven ASCII bytes, false is longer than true, every enum takes its
    # longest permitted value, failure strings are present, every array is saturated.
    # Adversarial text is discarded before encoding, so no retained field can require
    # non-ASCII or additional JSON escaping. The exact schema keys are included here.
    $exact=Convert-IntegrationResult21 $max
    $exactBytes=$utf8.GetBytes(($exact|ConvertTo-Json -Depth 24 -Compress)+"`n")
    Check21 ($exactBytes.Length -eq $worst.Length -and $exactBytes[-1] -eq 10 -and @($exactBytes|Where-Object {$_ -gt 127}).Count -eq 0) 'exact-schema-maximum'
    $waFresh=Parse21 ([IO.File]::ReadAllText((Join-Path $prep 'WriterBindings-v21.ps1')))
    $writerText=Function21 $waFresh 'Write-WriterJsonV5'
    # Only relax the native broker parameter type for the isolated test; function body is exact.
    Check21 ([regex]::Matches($writerText,'\[WorkDeskBrokerV5\]').Count -eq 1) 'writer-type-boundary'
    . ([scriptblock]::Create($writerText.Replace('[WorkDeskBrokerV5]','[object]')))
    function Write-WriterEvidenceV5 {param($Broker,$Name,[byte[]]$Bytes,[switch]$Closure)$script:writtenBytes=$Bytes}
    $mockBroker=[pscustomobject]@{stops=0}
    $mockBroker|Add-Member ScriptMethod Stop {param($reason)$this.stops++;throw 'CANARY_STOP_ERROR'}
    Write-WriterJsonV5 $mockBroker 'browser-budget-v5-result.json' $max
    Check21 ([Convert]::ToBase64String($script:writtenBytes) -ceq [Convert]::ToBase64String($exactBytes)) 'writer-exact-normal-maximum'
    $savedConverter=${function:Convert-IntegrationJsonBytes21};$primaryBefore=$primaryError
    try {
      function Convert-IntegrationJsonBytes21 {param($Value)throw 'CANARY_SERIALIZATION_ERROR'}
      Write-WriterJsonV5 $mockBroker 'browser-budget-v5-result.json' $max
      Check21 ($mockBroker.stops -eq 1 -and [Convert]::ToBase64String($script:writtenBytes) -ceq [Convert]::ToBase64String($fallback) -and [object]::ReferenceEquals($primaryBefore,$primaryError)) 'writer-failure-fallback-primary'
    } finally {Set-Item Function:Convert-IntegrationJsonBytes21 $savedConverter}
    Pass21 'actual-writer-serialization-stop-failure-and-exact-maximum'
    $result.failure='primary-failure';$before=$result.failure;Add-WorkDeskCleanupFailure $result $canary (New-Object Exception($canary));Check21 ($result.failure -ceq $before -and $result.outcome -ceq 'BLOCKED') 'cleanup-primary'
    Pass21 'whole-result-utf8-escaping-failure-and-limit-boundaries'
    $script:WriterHome=$base
    $wa=Parse21 ([IO.File]::ReadAllText((Join-Path $base 'WriterBindings-v5.ps1')));. ([scriptblock]::Create((Function21 $wa 'Get-WriterPolicyV5')))
    $wr=Parse21 ([IO.File]::ReadAllText((Join-Path $base 'WriterRuntime-v6.ps1')));. ([scriptblock]::Create((Function21 $wr 'Get-IntegratedPolicyV5')))
    $policy=Get-IntegratedPolicyV5
    foreach($variant in @('normal','no-rng','no-wasm')){foreach($ext in @('js','html')){$null=$policy.Remove(('controller-mv3-'+$variant+'-budget-v5.'+$ext))}}
    Check21 (($policy.Values|Measure-Object -Sum).Sum -eq 2784260 -and $policy['browser-budget-v5-result.json'] -eq 262144 -and $policy['browser-budget-v5-closeout-receipt.json'] -eq 4096) 'inherited-envelope'
    Pass21 'all-slots-and-receipt-within-inherited-envelope'
    $report=[ordered]@{outcome='PASS';checks=@($results.ToArray());passed=$results.Count;nodes=$m.nodes.Count;edges=$m.edges.Count;stressSerializedBytes=$worst.Length;exactSchemaMaximumBytes=$exactBytes.Length;memberBytes=$memberBytes;analyticCeilingBytes=$analyticCeiling;resultLimit=262144;envelope=2784260;receipt=4096;runtimeAuthorized=$false;runnableCandidate=$false;fullSourceAttestation=$false;nativeBrowser='NOT RUN';reparseTest='model only';dynamicTransforms='11 finite transformations recomputed; semantic closure audit PENDING';productTests='NOT RUN';lint='NOT RUN';typecheck='NOT RUN';productBuild='NOT RUN'};$code=0
} catch {
    $report=[ordered]@{outcome='FAIL';checks=@($results.ToArray());passed=$results.Count;caseId=$caseId;failureType=$_.Exception.GetType().FullName;failureCategory='suite-failure';failureLine=$_.InvocationInfo.ScriptLineNumber;runtimeAuthorized=$false}
    Write-Output $_.ScriptStackTrace
} finally {for($i=$leases.Count-1;$i -ge 0;$i--){$leases[$i].Dispose()}}
$f=[IO.File]::Open((Join-Path $prep $ResultName),[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None)
try{$v=$utf8.GetBytes(($report|ConvertTo-Json -Depth 8));$f.Write($v,0,$v.Length)}finally{$f.Dispose()}
$report|ConvertTo-Json -Depth 8
if($code -ne 0){throw 'Integrated static/synthetic suite failed; retained result records the failure'}
