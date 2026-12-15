param([Parameter(Mandatory=$true)][string]$ExpectedToolingSha256)
$ErrorActionPreference='Stop';Set-StrictMode -Version 2.0
$prep=$PSScriptRoot;$base=Split-Path $prep -Parent;$workspace='G:\WorkDesk_Project'
$utf8=New-Object Text.UTF8Encoding($false,$true)
$baselinePath=Join-Path $base 'integration-preparation-20261211-v21-6a93f2c8\preservation-baseline.json'
if((Get-FileHash -LiteralPath $baselinePath).Hash.ToLowerInvariant() -cne '3a9e4b6fd1ec67af21fe177b5e5ec97f2077c62799b44db2051235381062890e'){throw 'baseline-anchor'}
$baseline=Get-Content -LiteralPath $baselinePath -Raw -Encoding UTF8|ConvertFrom-Json
# Tooling is independently pinned by the caller, never authenticated by the generated manifest.
$toolingPath=Join-Path $prep 'integration-v21-tooling.json'
if((Get-FileHash -LiteralPath $toolingPath).Hash.ToLowerInvariant() -cne $ExpectedToolingSha256){throw 'tooling-anchor'}
$tooling=Get-Content -LiteralPath $toolingPath -Raw -Encoding UTF8|ConvertFrom-Json
foreach($row in $tooling.files){$path=Join-Path $prep $row.name;if((Get-Item -LiteralPath $path).Length -ne $row.bytes -or (Get-FileHash -LiteralPath $path).Hash.ToLowerInvariant() -cne $row.sha256){throw 'tooling-bytes'}}
. (Join-Path $prep 'Attest-Integration-v21.ps1')
$nodes=New-Object Collections.ArrayList;$edges=New-Object Collections.ArrayList;$generated=New-Object Collections.ArrayList;$transforms=New-Object Collections.ArrayList
$used=@{};$leases=New-Object 'Collections.Generic.List[IDisposable]'
$roots=[ordered]@{evidence=$base;preparation=$prep;retained='C:\Users\sifat\AppData\Local\Temp\workdesk-m2-1b-browser-0af24d4f-aa30-4657-bfc1-134a9784efbf'}
function Put21([string]$Name,[string]$Text) {
    $path=Join-Path $prep $Name
    $f=[IO.File]::Open($path,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None)
    try{$bytes=$utf8.GetBytes($Text);$f.Write($bytes,0,$bytes.Length)}finally{$f.Dispose()}
    $null=$generated.Add($Name)
}
function Node21([string]$Root,[string]$Path,[string]$Kind) {
    $Path=$Path.Replace('/','\');$key=$Root+'|'+$Path
    if($used.ContainsKey($key)){return $used[$key]}
    $full=Assert-IntegrationPath21 $roots[$Root] $Path
    $bytes=Read-IntegrationBytes21 $full $leases;$hash=Get-IntegrationHash21 $bytes
    if($Root -ceq 'evidence' -and $Path -cne 'integration-preparation-20261211-v21-6a93f2c8\preservation-baseline.json') {
        $relative=$full.Substring($workspace.Length+1)
        $pin=@($baseline.originals|Where-Object path -CEQ $relative)
        if($pin.Count -ne 1 -or $pin[0].bytes -ne $bytes.Length -or $pin[0].sha256 -cne $hash){throw 'historical-input-changed'}
    }
    $id='n'+$nodes.Count;$used[$key]=$id
    $null=$nodes.Add([ordered]@{id=$id;root=$Root;path=$Path;kind=$Kind;bytes=$bytes.Length;sha256=$hash})
    return $id
}
function Edge21([string]$From,[string]$To,[string]$Kind) {
    if(-not @($edges|Where-Object {$_.from -ceq $From -and $_.to -ceq $To -and $_.kind -ceq $Kind}).Count){$null=$edges.Add(@{from=$From;to=$To;kind=$Kind})}
}
function Input21([string]$Name) { $null=Node21 'evidence' $Name 'transform-input';[IO.File]::ReadAllText((Join-Path $base $Name)).TrimStart([char]0xfeff).Replace("`r`n","`n") }
function One21([ref]$Text,[string]$Before,[string]$After) {
    if([regex]::Matches($Text.Value,[regex]::Escape($Before)).Count -ne 1){throw ('transform-anchor: '+$Before.Substring(0,[Math]::Min(70,$Before.Length)))}
    $Text.Value=$Text.Value.Replace($Before,$After)
}
function Parse21([string]$Text) {$t=$null;$e=$null;$a=[Management.Automation.Language.Parser]::ParseInput($Text,[ref]$t,[ref]$e);if($e.Count){throw 'generated-parse'};$a}
function Function21($Ast,[string]$Name) {$f=@($Ast.FindAll({param($x)$x -is [Management.Automation.Language.FunctionDefinitionAst] -and $x.Name -ceq $Name},$true));if($f.Count -ne 1){throw 'function-boundary'};$f[0].Extent.Text}
function Derive21([string]$Name,[string]$Text,[string[]]$Inputs,[string]$Recipe) {
    Put21 $Name $Text;$id=Node21 'preparation' $Name 'generated'
    foreach($input in $Inputs){Edge21 $id (Node21 'evidence' $input 'transform-input') 'transform'}
    $null=$transforms.Add(@{output=$Name;sha256=Get-IntegrationHash21 $utf8.GetBytes($Text);inputs=$Inputs;recipe=$Recipe})
    return $id
}
try {
    if(Test-Path (Join-Path $prep 'integration-v21-sources.json')){throw 'outputs-exist'}
    $browserInput='diagnostics-proposal-20261210-r2-4b7e29c0\Browser.v2.pending.txt'
    $classInput='diagnostics-proposal-20261210-r2-4b7e29c0\Classify.v2.pending.txt'
    $b=Input21 $browserInput;$c=Input21 $classInput;$ast=Parse21 $c
    # Extract only finite cases and classifier. Historical executable prefix/tail are never imported.
    $classText="$"+'script:classifyUnmatched=New-Object Collections.ArrayList'+"`n"+'$script:consoleObservations=New-Object Collections.ArrayList'+"`n"+(Function21 $ast 'Cases')+"`n"+(Function21 $ast 'Classify')+"`n"
    $classId=Derive21 'Classify.integrated-v21.pending.txt' $classText @($classInput) 'AST Cases/Classify only; gates byte-identical'
    $selection=Input21 'browser104-v20-selection.json'|ConvertFrom-Json
    $selection.profile=$null;$selection.session=$null
    $selection|Add-Member runtimeAuthorized $false;$selection|Add-Member runnableCandidate $false
    $selection|Add-Member bindingVersion 21
    $selectionId=Derive21 'browser104-v21-selection.json' ($selection|ConvertTo-Json -Depth 20 -Compress) @('browser104-v20-selection.json') 'Retain immutable fixtures; clear consumed runtime leaves; no new run identity'
    $r=Input21 'Runtime104-v10.ps1'
    One21 ([ref]$r) '$script:Runtime104Home=Split-Path -Parent $MyInvocation.MyCommand.Path' ('$script:Runtime104Home='''+$base+'''')
    One21 ([ref]$r) ". (Join-Path `$script:Runtime104Home 'ControlRouting-v8.ps1')" ". (Join-Path `$PSScriptRoot 'ControlRouting-v21.ps1')"
    $null=Derive21 'Runtime104-v21.ps1' $r @('Runtime104-v10.ps1') 'Fresh control binding; inherited native gates unchanged'
    foreach($pair in @(@('ControlRouting-v8.ps1','ControlRouting-v21.ps1','ControlHome','WriterRuntime-v6.ps1','WriterRuntime-v21.ps1'),@('WriterRuntime-v6.ps1','WriterRuntime-v21.ps1','RuntimeHome','WriterBindings-v5.ps1','WriterBindings-v21.ps1'))) {
        $s=Input21 $pair[0]
        One21 ([ref]$s) ('$script:'+$pair[2]+'=Split-Path -Parent $MyInvocation.MyCommand.Path') ('$script:'+$pair[2]+'='''+$base+'''')
        One21 ([ref]$s) ('. (Join-Path $script:'+$pair[2]+" '"+$pair[3]+"')") ('. (Join-Path $PSScriptRoot '+"'"+$pair[4]+"')")
        $null=Derive21 $pair[1] $s @($pair[0]) 'Explicit inherited data root and fresh adapter evaluation binding'
    }
    $s=Input21 'WriterBindings-v5.ps1'
    One21 ([ref]$s) '$script:WriterHome=Split-Path -Parent $MyInvocation.MyCommand.Path' ('$script:WriterHome='''+$base+'''')
    # Only the candidate result/verification slots receive this projection. Other bounded protocol slots keep their schemas.
    One21 ([ref]$s) "try {`$bytes=(New-Object Text.UTF8Encoding(`$false,`$true)).GetBytes((`$Value|ConvertTo-Json -Depth 24 -Compress)+`"``n`")}" @'
try {
        if($Name -cin @('browser-budget-v5-result.json','browser-budget-v5-verify.json')) {
            try {$bytes=Convert-IntegrationJsonBytes21 $Value}
            catch {$serializationError=$_;$bytes=Get-IntegrationFallbackBytes21;try{$Broker.Stop('serialization')}catch{} }
        } else {$bytes=(New-Object Text.UTF8Encoding($false,$true)).GetBytes(($Value|ConvertTo-Json -Depth 24 -Compress)+"`n")}
    }
'@
    $null=Derive21 'WriterBindings-v21.ps1' $s @('WriterBindings-v5.ps1') 'Strict UTF8 bounded result boundary and fixed failure fallback'
    $cleanup=Input21 'SupervisorCleanup.budget-v5.ps1';$a=Parse21 $cleanup
    One21 ([ref]$cleanup) (Function21 $a 'Add-WorkDeskCleanupFailure') @'
function Add-WorkDeskCleanupFailure {
 param([Collections.IDictionary]$Result,[string]$Stage,[Exception]$Exception)
 # Retain the primary error internally; diagnostic failures cannot replace it.
 if(@($Result.secondaryFailures).Count -lt 16){$Result.secondaryFailures+=,'cleanup-failure'}
 if(-not $Result.failure){$Result.failure='cleanup-failure'}
 $Result.outcome='BLOCKED'
}
'@
    One21 ([ref]$cleanup) (Function21 $a 'Get-WorkDeskNativeFailure') @'
function Get-WorkDeskNativeFailure {
 param([Parameter(Mandatory=$true)][Exception]$Exception)
 $current=$Exception
 for($depth=0;$current -and $depth -lt 8;$depth++){
  if($current -is [ComponentModel.Win32Exception]){[pscustomobject]@{nativeErrorCode=$current.NativeErrorCode;category='native-failure'}}
  $current=$current.InnerException
 }
}
'@
    $null=Derive21 'SupervisorCleanup-v21.ps1' $cleanup @('SupervisorCleanup.budget-v5.ps1') 'Diagnostic helpers only; Complete-WorkDeskSupervisor byte-identical'
    $null=Derive21 'Deadline104-v21.ps1' (Input21 'Deadline104-v11.ps1') @('Deadline104-v11.ps1') 'No deadline or handshake change'
    $verifyName='runner-0af24d4f-aa30-4657-bfc1-134a9784efbf\Verify-Workspace.candidate-v3.ps1'
    $v=Input21 $verifyName
    One21 ([ref]$v) 'commandLine=$_.CommandLine;' ''
    One21 ([ref]$v) '$r.failure=$_.Exception.ToString()' "`$r.failure='preflight-failure'"
    $null=Derive21 'Verify-Workspace-v21.pending.txt' $v @($verifyName) 'Remove diagnostic commandLine and exception text only; eligibility unchanged'
    $pre=Input21 'Preflight-Browser104-v11.ps1'
    One21 ([ref]$pre) '$runner=Join-Path $here ''runner-0af24d4f-aa30-4657-bfc1-134a9784efbf''' ('$runner=Join-Path '''+$base+''' ''runner-0af24d4f-aa30-4657-bfc1-134a9784efbf''')
    $pre=$pre.Replace('browser104-v11-selection.json','browser104-v21-selection.json')
    One21 ([ref]$pre) "(Join-Path `$runner 'Verify-Workspace.candidate-v3.ps1')" "(Join-Path `$here 'Verify-Workspace-v21.pending.txt')"
    One21 ([ref]$pre) "(Join-Path (Split-Path -Parent `$here) 'browser104-v21-selection.json')" "'$(Join-Path $prep 'browser104-v21-selection.json')'"
    One21 ([ref]$pre) "& ([scriptblock]::Create(`$source)) -CommandId 'browser104-v11-native-preflight'" @'
. (Join-Path $here 'DiagnosticsProjection-v21.ps1')
$raw=& ([scriptblock]::Create($source)) -CommandId 'preparation-native-preflight'
$projected=Convert-IntegrationResult21 @{preflight=$raw}
[pscustomobject]$projected.preflight
'@
    $null=Derive21 'Preflight-Browser104-v21.ps1' $pre @('Preflight-Browser104-v11.ps1',$verifyName) 'Both selection reads agree; preserve native verifier transformation and gates'
    # Wrapper remains text-only and guarded. All old siblings resolve to the attested evidence root.
    $hostText=Input21 'Host.browser104-v20.mjs'
    One21 ([ref]$hostText) 'const home = dirname(fileURLToPath(import.meta.url));' ('const home = '+($base|ConvertTo-Json -Compress)+';')
    One21 ([ref]$hostText) "join(home,'browser104-v20-selection.json')" ('join('+($prep|ConvertTo-Json -Compress)+",'browser104-v21-selection.json')")
    One21 ([ref]$hostText) "source=source.replaceAll('import.meta.url',JSON.stringify(import.meta.url));" @'
// Preserve every inner inherited filesystem source root explicitly.
source=source.replaceAll('dirname(fileURLToPath(import.meta.url))',JSON.stringify(home));
source=source.replace('requests.push({ method, path:', "requests.push({ method: ['GET','HEAD'].includes(method) ? method : 'rejected-method', path:");
source=source.replaceAll('import.meta.url',JSON.stringify(import.meta.url));
'@
    $null=Derive21 'Host.browser104-v21.mjs' ("throw new Error('Integration pending: execution prohibited');`n"+$hostText) @('Host.browser104-v20.mjs') 'Explicit source root, preparation selection, unconditional runtime refusal'
    # Move attestation ahead of any inherited adapter evaluation in the dormant design.
    $start=$b.IndexOf("`$brokerHome=Split-Path");$end=$b.IndexOf("`$root='",$start)
    if($start -lt 0 -or $end -le $start){throw 'candidate-bootstrap-boundary'}
    $bootstrap=@'
$brokerHome=$PSScriptRoot
$inheritedHome=Split-Path $brokerHome -Parent
$here=Join-Path $inheritedHome 'runner-0af24d4f-aa30-4657-bfc1-134a9784efbf'
$leases=New-Object 'Collections.Generic.List[IDisposable]'
# The attestor is an independently caller-pinned bootstrap, not self-authenticated.
$attestorPath=Join-Path $brokerHome 'Attest-Integration-v21.ps1'
if((Get-FileHash -LiteralPath $attestorPath).Hash.ToLowerInvariant() -cne $ExpectedAttestorSha256){throw 'attestor-anchor'}
. $attestorPath
$roots=[ordered]@{evidence=$inheritedHome;preparation=$brokerHome;retained='C:\Users\sifat\AppData\Local\Temp\workdesk-m2-1b-browser-0af24d4f-aa30-4657-bfc1-134a9784efbf'}
$verified=Assert-IntegrationManifest21 ([IO.File]::ReadAllBytes((Join-Path $brokerHome 'integration-v21-sources.json'))) $ExpectedManifestSha256 $roots ${function:Read-IntegrationBytes21} $leases
. (Join-Path $brokerHome 'TransformClosure-v21.ps1')
Assert-TransformProof21 $verified.manifest.transformationProof $inheritedHome $brokerHome
# Preparation selection expressly denies runtime; a separately reviewed fresh attempt is required.
$selection=Get-Content (Join-Path $brokerHome 'browser104-v21-selection.json') -Raw -Encoding UTF8|ConvertFrom-Json
if(-not $selection.runtimeAuthorized){throw 'Runtime authorization absent'}
. (Join-Path $brokerHome 'DiagnosticsProjection-v21.ps1')
. (Join-Path $brokerHome 'Runtime104-v21.ps1')
. (Join-Path $brokerHome 'SupervisorCleanup-v21.ps1')
'@
    $b=$b.Substring(0,$start)+$bootstrap+"`n"+$b.Substring($end)
    One21 ([ref]$b) "[string]`$CommandId='browser104-v20-review')" "[string]`$CommandId='preparation-only',[string]`$ExpectedManifestSha256='',[string]`$ExpectedAttestorSha256='')"
    $b=$b.Replace('browser104-v20-selection.json','browser104-v21-selection.json').Replace('Classify.v2.pending.txt','Classify.integrated-v21.pending.txt').Replace('Preflight-Browser104-v11.ps1','Preflight-Browser104-v21.ps1').Replace('Deadline104-v11.ps1','Deadline104-v21.ps1').Replace('Host.browser104-v20.mjs','Host.browser104-v21.mjs')
    $oldStart=$b.IndexOf(' $attestation=Get-Content');$oldEnd=$b.IndexOf(' # Reuse finite cases',$oldStart)
    if($oldStart -lt 0 -or $oldEnd -le $oldStart){throw 'old-attestation-boundary'}
    $b=$b.Substring(0,$oldStart)+" # Complete graph was checked before adapters.`n"+$b.Substring($oldEnd)
    One21 ([ref]$b) ". ([scriptblock]::Create(`$legacy.Substring(`$a,`$b-`$a)))" ". ([scriptblock]::Create(`$legacy))"
    $b=$b.Replace("`$b=`$legacy.IndexOf('function Observe {',`$a)","`$b=`$legacy.Length")
    One21 ([ref]$b) '(Get-DeadlineSource104 $brokerHome)' '(Get-DeadlineSource104 $inheritedHome)'
    # Keep the initial attestation leases alive until final cleanup.
    $leaseDeclaration='$leases=New-Object ''Collections.Generic.List[IDisposable]'''
    $leaseAt=$b.LastIndexOf($leaseDeclaration)
    if($leaseAt -le $b.IndexOf($leaseDeclaration)){throw 'lease-boundary'}
    $b=$b.Remove($leaseAt,$leaseDeclaration.Length)
    One21 ([ref]$b) "if(`$CommandId -cne 'm2-1b-browser104-v20-one-attempt')" "if(`$CommandId -cne 'UNAUTHORIZED-PREPARATION-ONLY')"
    One21 ([ref]$b) '$null=$script:stageTrace.Add([ordered]@{stage=$name;atMs=$script:stageAt})' 'if($script:stageTrace.Count -lt 32){$null=$script:stageTrace.Add([ordered]@{stage=$name;atMs=$script:stageAt})}'
    $null=Assert-IntegrationGuard21 $b
    $candidateId=Derive21 'Browser104-v21.pending.txt' $b @($browserInput) 'Unconditional guard; caller-anchored attestation before adapters; runtime refusal; fresh bindings'
    # Historical v20 manifest plus omitted build/data/fallback dependencies are provenance inputs.
    $legacyManifest=Input21 'browser104-v20-sources.json'|ConvertFrom-Json
    foreach($row in $legacyManifest.files){$null=Node21 'evidence' $row.name 'source'}
    foreach($name in @('browser104-v20-sources.json','Build-Browser104-v19.ps1','Build-Browser104-v20.ps1','browser104-v11-selection.json','writer-integrated-sources-v6.json','OutputBroker-v5.cs')){$null=Node21 'evidence' $name 'conditional'}
    $wm=Input21 'runner-0af24d4f-aa30-4657-bfc1-134a9784efbf\WorkspaceManifest.json'|ConvertFrom-Json
    foreach($row in $wm.entries){
        if($row.kind -cne 'file' -or $row.path.Replace('/','\').StartsWith('probe\control\')){continue}
        $id=Node21 'retained' $row.path 'fixture';$n=$nodes|Where-Object id -CEQ $id
        if($n.bytes -ne $row.bytes -or $n.sha256 -cne $row.sha256){throw 'retained-pin'}
    }
    foreach($variant in @('normal','no-rng','no-wasm')){foreach($row in $selection.fixtures.$variant.files){
        $relative='probe\extension-broker104-'+$variant+'\'+$row.name
        $id=Node21 'retained' $relative 'fixture';$n=$nodes|Where-Object id -CEQ $id
        if($n.bytes -ne $row.bytes -or $n.sha256 -cne $row.sha256){throw 'fixture-pin'}
    }}
    $writer=Input21 'writer-integrated-sources-v6.json'|ConvertFrom-Json
    foreach($row in $writer.sources){$null=Node21 'evidence' $row.name 'conditional'}
    foreach($tool in $tooling.files){$null=Node21 'preparation' $tool.name 'tool'}
    $null=Node21 'evidence' 'integration-preparation-20261211-v21-6a93f2c8\preservation-baseline.json' 'data'
    # Conservative closure: all reviewed retained immutable leaves and historical sources are
    # required provenance of the candidate; evaluation edges are separately enumerated.
    foreach($n in @($nodes.ToArray())){if($n.id -cne $candidateId){Edge21 $candidateId $n.id 'provenance'}}
    foreach($name in @('Classify.integrated-v21.pending.txt','Runtime104-v21.ps1','SupervisorCleanup-v21.ps1','DiagnosticsProjection-v21.ps1')){Edge21 $candidateId (Node21 'preparation' $name 'source') 'evaluate'}
    Edge21 (Node21 'preparation' 'Runtime104-v21.ps1' 'source') (Node21 'preparation' 'ControlRouting-v21.ps1' 'source') 'evaluate'
    Edge21 (Node21 'preparation' 'ControlRouting-v21.ps1' 'source') (Node21 'preparation' 'WriterRuntime-v21.ps1' 'source') 'evaluate'
    Edge21 (Node21 'preparation' 'WriterRuntime-v21.ps1' 'source') (Node21 'preparation' 'WriterBindings-v21.ps1' 'source') 'evaluate'
    foreach($n in $nodes){if($n.root -ceq 'preparation' -and $n.path.EndsWith('.ps1')){$null=Parse21 ([IO.File]::ReadAllText((Join-Path $prep $n.path)))}}
    # Reviewed pure transformer is independently tooling-pinned. It never evaluates generated code.
    . (Join-Path $prep 'TransformClosure-v21.ps1')
    $closure=Get-TransformClosure21 $base $prep
    $manifest=[ordered]@{transformationProof=$closure;version=21;runtimeAuthorized=$false;runnableCandidate=$false;fullSourceAttestation=$false;allDeclaredBytesAttested=$true;closureStatus='CONSERVATIVE_REVIEW_SET_TRANSFORMS_RECORDED_SEMANTIC_AUDIT_PENDING';cap=109051904;reserve=5242880;envelope=2784260;receipt=4096;resultLimit=262144;entries=@($candidateId);requiredIds=@($nodes.id);nodes=@($nodes.ToArray());edges=@($edges.ToArray());transforms=@($transforms.ToArray())}
    Put21 'integration-v21-sources.json' ($manifest|ConvertTo-Json -Depth 12 -Compress)
    $manifestHash=(Get-FileHash (Join-Path $prep 'integration-v21-sources.json')).Hash.ToLowerInvariant()
    Put21 'integration-v21-provenance.json' (@{state='INTEGRATION_PENDING';runtimeAuthorized=$false;runnableCandidate=$false;fullSourceAttestation=$false;manifestSha256=$manifestHash;toolingSha256=$ExpectedToolingSha256;baselineSha256='3a9e4b6fd1ec67af21fe177b5e5ec97f2077c62799b44db2051235381062890e';generated=@($generated.ToArray());remainingGap='Eleven finite transformations recorded and recomputed; complete typed semantic dependency audit remains pending.'}|ConvertTo-Json -Depth 6)
    Write-Output ('Build source-only PASS; manifest '+$manifestHash+'; runtime denied; full closure PENDING')
} finally {for($i=$leases.Count-1;$i -ge 0;$i--){$leases[$i].Dispose()}}
