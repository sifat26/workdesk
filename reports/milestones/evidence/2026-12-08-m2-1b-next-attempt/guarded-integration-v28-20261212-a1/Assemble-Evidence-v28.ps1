# Source generation and inert manifest construction only; inspected before invocation.
$ErrorActionPreference='Stop';Set-StrictMode -Version 2.0
$b=Split-Path $PSScriptRoot -Parent
$enc=New-Object Text.UTF8Encoding($false,$true)
function Save28([string]$Name,[string]$Text) {
    $p=Join-Path $PSScriptRoot $Name
    $bytes=$enc.GetBytes($Text)
    $f=[IO.File]::Open($p,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None)
    try {$f.Write($bytes,0,$bytes.Length)} finally {$f.Dispose()}
}
# Only these inspected definitions are loaded. Neither source library is imported.
. (Join-Path $PSScriptRoot 'Generate-Finite-v28.ps1')
. (Join-Path $PSScriptRoot 'Attest-Finite-v28.ps1')
$d=Get-FiniteDerivative28 $b
$g=Get-Graph28 $d.text
$recipePath=Join-Path $b 'integration-closure-20261211-v22-a1/Recipe-v22.json'
if((Get-FileHash $recipePath).Hash.ToLowerInvariant() -cne '37cc5c4906e4b7f4f7e617d5a1cd932e52ce760141bf8ab27edee901c64a8496'){throw 'recipe-anchor28'}
$r=Get-Content $recipePath -Raw -Encoding UTF8|ConvertFrom-Json
$roots=@{evidence=$b;preparation=(Join-Path $b 'integration-preparation-20261211-v21-6a93f2c8-r3');retained='C:\Users\sifat\AppData\Local\Temp\workdesk-m2-1b-browser-0af24d4f-aa30-4657-bfc1-134a9784efbf'}
# Read only exact recipe paths; reject reparse points in every ancestor.
foreach($s in $r.sources) {
    $p=$s.key.Split('|');if($p.Length -ne 2 -or -not $roots.ContainsKey($p[0]) -or $p[1] -match '(^[\\/]|:|(^|[\\/])\.\.([\\/]|$))'){throw 'recipe-path28'}
    $file=Join-Path $roots[$p[0]] $p[1];$walk=Get-Item -LiteralPath $file -Force
    if($walk.Length -ne $s.bytes -or (Get-FileHash -LiteralPath $file).Hash.ToLowerInvariant() -cne $s.sha256){throw 'recipe-source28'}
    while($null -ne $walk){if($walk.Attributes -band [IO.FileAttributes]::ReparsePoint){throw 'recipe-reparse28'};$walk=if($walk -is [IO.FileInfo]){$walk.Directory}else{$walk.Parent}}
}
$old=Get-Content (Join-Path $b 'obligations-adapters-v23-0ac7b3c9/Obligations-v23.json') -Raw -Encoding UTF8|ConvertFrom-Json
$oldAdapter=Get-Content (Join-Path $b 'obligations-adapters-v23-0ac7b3c9/AdapterPrealloc-v23.ps1') -Raw -Encoding UTF8
$tokens=$null;$errors=$null;$ast=[Management.Automation.Language.Parser]::ParseInput($oldAdapter,[ref]$tokens,[ref]$errors)
if($errors.Count){throw 'embedded-parse28'}
$assignment=@($ast.EndBlock.Statements|Where-Object {$_ -is [Management.Automation.Language.AssignmentStatementAst] -and $_.Left.Extent.Text -ceq '$script:Obligations'})
if($assignment.Count -ne 1){throw 'embedded-assignment28'}
# Constant here-string value read from AST; no evaluation of the old adapter.
$literal=$assignment[0].Right.Expression
$embedded=$literal.Value|ConvertFrom-Json
if($old.Count -ne 15 -or $embedded.Count -ne 15){throw 'historical-count28'}
$embeddedIds=@(1,1,2,3,4,5,6,7,8,8,8,9,10,11,12)
$embeddedMap=@(for($i=0;$i -lt 15;$i++){[ordered]@{row=$i+1;id=('ob-{0:d2}' -f $embeddedIds[$i]);sha256=(Get-Sha28 ($embedded[$i]|ConvertTo-Json -Compress));expr=$embedded[$i].expr;status='REJECT_UNPROVED'}})
$spec=@(
    @('preparation|DiagnosticsProjection-v21.ps1',@('$Value.PSObject.Properties[$Name]','$p.Value','$Value.Contains($Name)','foreach($item in $Value)')),
    @('evidence|NativeBindings-v5.cs',@('GetMethod','Invoke')),
    @('evidence|CapturePipe-v5.cs',@('262144','GetMethod("Write")','GetMethod("Stop")')),
    @('preparation|Preflight-Browser104-v21.ps1',@('Get-Item','EnumerateFileSystemEntries','[scriptblock]::Create($source)')),
    @('evidence|RawAccounting-v5.cs',@('File.GetAttributes','Directory.EnumerateFileSystemEntries')),
    @('preparation|Host.browser104-v21.mjs',@("from 'node:fs'","from 'node:url'","from 'node:path'")),
    @('preparation|Host.browser104-v21.mjs',@("await import('data:text/javascript;base64,'")),
    @('evidence|Host.control-v9.mjs',@('process.env','JSON.stringify(value)','import','console.error')),
    @('evidence|ControlTransport-v9.mjs',@('socket.write','response.end')),
    @('evidence|BrowserControl-v8.mjs',@('new Error(reason)')),
    @('evidence|OutputBroker-integrated-v6.cs',@('input.Clone()','void Stop','WriteControl')),
    @('preparation|WriterBindings-v21.ps1',@('Convert-IntegrationJsonBytes21','ConvertTo-Json','Get-IntegrationFallbackBytes21',"Stop('serialization')")),
    @('preparation|Browser104-v21.pending.txt',@('$job.Observe(', '$job.Members.Count', '$job.Events.Count')),
    @('evidence|runner-0af24d4f-aa30-4657-bfc1-134a9784efbf\Job.error5-diagnostic-v1.cs',@('Events.Add','Members.Add','SecondaryErrors.Add','1048576')),
    @('evidence|runner-0af24d4f-aa30-4657-bfc1-134a9784efbf\Operator.cs',@('2048','error.ToString()','failure +='))
)
$reasons=@(
    'Fixed names do not constrain dictionary dispatch, property getters or enumeration effects. Primitive state is a separate contract; no inherited receiver conversion is justified.',
    'Fixed reflection names are verified syntactically; runtime receiver type, invoked method and Stop/Force effects remain unproved.',
    'Source capture payload cap is 262144, not 1048576. ControlRouting transforms it to 2048 and Write to WriteControl; reflection receiver, reservation and Stop remain unproved.',
    'Mutable filesystem snapshots and generated verifier evaluation require additional source/receiver/platform proof; not evaluated.',
    'Read-only sequential measurement is not atomic reservation and cannot establish filesystem or future concurrent-state semantics.',
    'node:fs, node:url and node:path are built-in platform modules, not node_modules file edges. Their platform effects and inherited bundles remain unresolved.',
    'A transformed data-URL module and generated controller text require exact transitive receiver semantics; original hash binding is insufficient.',
    'Correct root is evidence, not preparation. Built-in imports/env/error callbacks remain unresolved; JSON.stringify(value) precedes post-serialization frame bounds.',
    'Socket writes and HTTP completion remain effect sinks; ordinary diagnostic family membership does not cover them.',
    'Browser arbitrary-reason exception export remains unproved; finite labels are not a replacement for the browser receiver.',
    'Clone precedes slot validation. WriteControl, Commit, Stop and cleanup reservation/primary-error behavior are not established by downstream limits.',
    'Inherited property-bag projection and generic serialization occur before broker bounds. Fallback marker does not retain/rethrow ErrorRecord or survive Stop/cleanup failure by itself.',
    'Member/event limits are checked after Observe; summaries do not bound producer accumulation or historical churn.',
    'Exact runner path replaces abbreviation. 1048576 is a per-retained-pipe bound; a 32-active-process limit does not bound history, events, members or exception strings.',
    'Operator status has a 2048 UTF16 limit at Publish, while failure accumulation uses error.ToString. Deadline bounds do not establish exception/history aggregates.'
)
function SourceAnchors28([string]$Key,$Needles) {
    $s=@($r.sources|Where-Object {$_.key -ceq $Key});if($s.Count -ne 1){throw ('obligation-source28 '+$Key)}
    $parts=$Key.Split('|');$text=$enc.GetString([IO.File]::ReadAllBytes((Join-Path $roots[$parts[0]] $parts[1])))
    $anchors=@(foreach($needle in $Needles){$hits=@();$start=0;while(($pos=$text.IndexOf($needle,$start,[StringComparison]::Ordinal)) -ge 0){$hits+=,$pos;$start=$pos+$needle.Length};if(-not $hits.Count){throw ('missing-anchor28 '+$Key+' '+$needle)};[ordered]@{text=$needle;offsets=$hits;sha256=(Get-Sha28 $needle)}})
    [ordered]@{key=$Key;bytes=$s[0].bytes;sha256=$s[0].sha256;anchors=$anchors}
}
$obs=@(for($i=0;$i -lt 15;$i++){
    if($old[$i].id -cne ('ob-{0:d2}' -f ($i+1))){throw 'historical-order28'}
    $sources=@((SourceAnchors28 $spec[$i][0] $spec[$i][1]))
    if($i -eq 14){$sources+=,(SourceAnchors28 'evidence|Deadline.integrated-v5.cs' @('events.Count >= 2048','events.Add','evidenceBuffer.Length','primary.ToString()'))}
    [ordered]@{id=$old[$i].id;historicalRowSha256=(Get-Sha28 ($old[$i]|ConvertTo-Json -Compress));historicalClaim=$old[$i].property;embeddedRows=@($embeddedMap|Where-Object {$_.id -ceq $old[$i].id}|ForEach-Object {$_.row});sources=$sources;status='REJECT_UNPROVED';finding=$reasons[$i];coverage='Exact source anchors and correction only; complete inherited route NOT PROVED'}
})
# Exact observed ControlRouting transformation; never compile/evaluate its output.
$controlOriginal=$enc.GetString([IO.File]::ReadAllBytes((Join-Path $b 'CapturePipe-v5.cs')))
$control=$controlOriginal.Replace('WorkDeskCapturePipeV5','WorkDeskControlPipeV8').Replace('262144','2048')
$control=$control.Replace('GetMethod("Write").Invoke(broker,new object[]{name,bytes})','GetMethod("WriteControl").Invoke(broker,new object[]{"control-budget-v5\\"+name,bytes})')
$transformSource=SourceAnchors28 'preparation|ControlRouting-v21.ps1' @('$source=$source.Replace','GetMethod("WriteControl")')
$a=[ordered]@{version=28;status='PARTIAL';fullSourceAttestation=$false;allDiagnosticSinksBounded=$false;runtimeAuthorized=$false;runnableCandidate=$false;inheritedIntegration=$false;cap=109051904;reserve=5242880;envelope=2784260;candidateReceipt=4096;emergencySlot=16384;sliceSha256=$d.sha256;names=$g.names;commands=$g.commands;members=$g.members;obligations=$obs;embeddedRows=$embeddedMap;standaloneOnlyIds=@('ob-13','ob-14','ob-15');recipeSha256='37cc5c4906e4b7f4f7e617d5a1cd932e52ce760141bf8ab27edee901c64a8496';retainedGraphSources=114;retainedGraph='Lengths and hashes verified; no semantic acceptance';transformSource=$transformSource;controlGeneratedSha256=(Get-Sha28 $control);controlGeneratedStatus='TEXT_ONLY_REJECT_UNPROVED';assumptions=@('Trusted Windows PowerShell 5.1 built-in commands/type data','No concurrent primitive-input mutation','Caller-owned input allocations excluded');unknown=@('Actual CLR heap','Primary ErrorRecord retention/rethrow through serialization/Stop/cleanup','Global repeated-call and event/member/history aggregates','All inherited dynamic/external/platform edges')}
$authority=($a|ConvertTo-Json -Depth 20 -Compress)+"`n"
$attestorPin=(Get-FileHash (Join-Path $PSScriptRoot 'Attest-Finite-v28.ps1')).Hash.ToLowerInvariant()
$authorityPin=Get-Sha28 $authority
# Dormant finite integration only. Full admission always rejects before importing
# the generated slice. It is not a rewrite of any inherited runtime receiver.
$candidate=@'
param($State,$Ledger)
throw 'Integration pending: execution prohibited'
$ErrorActionPreference='Stop'
$runtimeAuthorized=$false;$runnableCandidate=$false;$fullSourceAttestation=$false;$allDiagnosticSinksBounded=$false
$attestor=Join-Path $PSScriptRoot 'Attest-Finite-v28.ps1'
if((Get-FileHash -LiteralPath $attestor).Hash.ToLowerInvariant() -cne '__ATTESTOR__'){throw 'attestor-pin28'}
. $attestor
$authority=[IO.File]::ReadAllText((Join-Path $PSScriptRoot 'Authority-v28.json'))
$slice=[IO.File]::ReadAllText((Join-Path $PSScriptRoot 'FiniteSlice-v28.ps1'))
$bound=Assert-FiniteGraph28 -SliceText $slice -AuthorityText $authority -AuthorityPin '__AUTHORITY__' -RequireFull
# Unreachable while inherited obligations remain rejected. The candidate itself
# is never evaluated, including as a guard test.
. (Join-Path $PSScriptRoot 'FiniteSlice-v28.ps1')
New-BoundedEmission26 $State $Ledger
'@
$candidate=$candidate.Replace('__ATTESTOR__',$attestorPin).Replace('__AUTHORITY__',$authorityPin)+"`n"
Save28 'FiniteSlice-v28.ps1' $d.text
Save28 'SourceMap-v28.json' (($d|Select-Object sha256,sources,functions,transform|ConvertTo-Json -Depth 10 -Compress)+"`n")
Save28 'Authority-v28.json' $authority
Save28 'ControlPipe-v28.pending.cs' $control
Save28 'Browser104-v28.pending.txt' $candidate
[pscustomobject]@{generation='PASS';authoritySha256=$authorityPin;sliceSha256=$d.sha256;functions=$g.names.Count;commands=$g.commands.Count;members=$g.members.Count;canonicalIds=$obs.Count;embeddedRows=$embeddedMap.Count;recipeSources=114;controlSha256=(Get-Sha28 $control);runtimeAuthorized=$false}|ConvertTo-Json
