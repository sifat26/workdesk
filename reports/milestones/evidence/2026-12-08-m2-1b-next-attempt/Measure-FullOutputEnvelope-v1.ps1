$ErrorActionPreference='Stop'
Set-StrictMode -Version 2.0
$here=Split-Path -Parent $MyInvocation.MyCommand.Path
$runner=Join-Path $here 'runner-0af24d4f-aa30-4657-bfc1-134a9784efbf'
$output=Join-Path $here 'full-output-envelope-v1.json'
$budget=Join-Path $here 'Measure-Budget96-v3.ps1'
if(Test-Path $output){throw 'One-shot audit output exists'}
if((Get-FileHash $budget).Hash.ToLowerInvariant() -cne '87159abc5f73e3f034dca5ef4f192559d8d166249d14f583e6476e2337388f37'){throw 'Budget source changed'}
$measurement=& $budget -ReserveBytes (5242880+29582+65536)
$rows=New-Object 'Collections.Generic.List[object]'
function Add([string]$Name,[long]$Bytes,[string]$Category,[string]$Basis){
    $rows.Add([pscustomobject]@{proposedRelativePath=$Name;maximumBytes=$Bytes;category=$Category;basis=$Basis;enforcedInCurrentRunner=$false})
}
foreach($name in @('verify','ready','result')){Add ('browser-budget-v1-'+$name+'.json') 262144 'runner' 'Existing Save byte ceiling; proposed new one-shot name, cumulative guard still needed'}
foreach($name in @('ordinary','mv3-normal','mv3-no-rng','mv3-no-wasm')){Add ('public-'+$name+'-budget-v1.json') 262144 'controller' 'Four actual controller instances; existing compact export ceiling; propose exact UTF-8 bytes saved with no pretty expansion'}
foreach($name in @('ownership','request','armed','completed')){Add ('control-budget-v1\'+$name+'.json') 2048 'control' 'Existing bridge 2 KiB record limit; proposed producer enforcement and transient-file accounting'}
Add 'control-budget-v1\transient-write-slot' 2048 'control' 'One serial File System Access temporary replacement in addition to retained control files; proposed hard shared write reservation'
Add 'host-budget-v1-listener.json' 1024 'host' 'Proposed explicit encoded size limit; current listener fields are finite PID/IPv4/port'
Add 'host-budget-v1-stop' 4 'host' 'Actual literal stop is four UTF-8 bytes'
Add 'host-budget-v1-closed.json' 65536 'host' 'Proposed prewrite cap; current request list <=512, but rejected method strings lack explicit producer length bound'
Add 'observer-browser-extensions-v1.json' 65536 'observer' 'Proposed aggregate record: owned version/profile, manual grant, handshake, three loaded IDs/paths/manifests/permissions and registration/error corroboration'
Add 'observer-lifecycle-v1.json' 65536 'observer' 'Proposed aggregate: dedicated reset and three MV3 modes, timestamps, inactive/stopped/inspector state, generation/locked/canary/ports'
Add 'observer-network-csp-v1.json' 65536 'observer' 'Proposed complete sanitized Network/CSP/executable provenance observations for page/dedicated/instrumented MV3 and genuine failures'
Add 'observer-ui-captures-v1.bundle' 262144 'observer' 'Proposed aggregate exact-byte ceiling for required visual corroboration if used; no silent omission, resizing or truncation; overflow blocks acceptance'
Add 'ownership-closeout-v1.json' 32768 'closeout' 'Proposed independent exact PID/creation, root/listener/handle/pipe closure receipt; runtime cleanup itself also remains in runner result'
Add 'evidence-write-ledger-v1.json' 32768 'ledger' 'Proposed finite allowlist of paths, maxima, exact sizes, hashes, charges, and per-write reservations'
Add 'emergency-stop-v1.json' 16384 'failure' 'Proposed pre-reserved failure reason and failed-write identity/size; not a substitute for missing required evidence'
Add 'tool-capture-budget-v1.txt' 262144 'tool' 'Proposed total public saved tool/audit transcript ceiling; compact status output only; no second full runner object print'
Add 'closeout-report-and-status-growth-v1' 65536 'closeout' 'Proposed combined dated report and whole-file accounting deltas in CURRENT_STATUS, latest-session and M2 plan; not an extra snapshot copy'
Add 'browser-budget-v1-closeout-receipt.json' 4096 'receipt' 'Same explicit maximum receipt allowance as prior closeout; accounted once'
foreach($pair in @(
    @('Browser.budget-v1.ps1',32768),
    @('Write-BoundedEvidence-v1.ps1',16384),
    @('Host.budget-v1.mjs',8192),
    @('Deadline.budget-v1.cs',16384),
    @('Job.budget-v1.cs',49152),
    @('cap-policy-v1.json',8192),
    @('source-attestation-budget-v1.json',8192),
    @('Test-EvidenceCaps-v1.ps1',16384),
    @('caps-controls-v1.json',16384)
)){Add ([string]$pair[0]) ([long]$pair[1]) 'future-integration' 'Proposed exact-byte allowance, not a measured implementation or executed repair; originals would stay unchanged'}
foreach($name in @('ordinary','mv3-normal','mv3-no-rng','mv3-no-wasm')){Add ('controller-'+$name+'-budget-v1.js') 24576 'future-integration' 'Current controller is 19363 bytes; proposed bounded serial export variant allowance, outside existing fixture; no copy created by audit'}
$total=[long](($rows|Measure-Object maximumBytes -Sum).Sum)
$tests=New-Object 'Collections.Generic.List[object]'
foreach($group in ($rows|Group-Object maximumBytes)){
    $limit=[int]$group.Name
    $sample=New-Object byte[] $limit
    if($sample.Length -ne $limit){throw 'Boundary sample length mismatch'}
    $accept=$sample.Length -le $limit
    $reject=($limit+1) -gt $limit
    if(-not $accept -or -not $reject){throw 'Byte-cap arithmetic failed'}
    $tests.Add([pscustomobject]@{test='exact-byte-boundary-and-one-byte-over';limit=$limit;atLimitAccepted=$accept;oneByteOverRejected=$reject;scope='dry-run model, not production guard'})
}
# Exercise the real serializer shape using the saved runtime record, with a large synthetic failure string.
$sampleRecord=Get-Content (Join-Path $runner 'browser-candidate-v3-result.json') -Raw|ConvertFrom-Json
$sampleRecord.failure=''
$utf8=New-Object Text.UTF8Encoding($false)
$baseSize=$utf8.GetByteCount(($sampleRecord|ConvertTo-Json -Depth 18 -Compress)+"`n")
if($baseSize -ge 262144){throw 'Saved schema already exceeds sample limit'}
$sampleRecord.failure='x'*(262144-$baseSize)
$exact=$utf8.GetByteCount(($sampleRecord|ConvertTo-Json -Depth 18 -Compress)+"`n")
$sampleRecord.failure+='x'
$over=$utf8.GetByteCount(($sampleRecord|ConvertTo-Json -Depth 18 -Compress)+"`n")
if($exact -ne 262144 -or $over -ne 262145){throw 'Actual result serializer boundary failed'}
$tests.Add([pscustomobject]@{test='actual-runner-json-shape-with-synthetic-failure';exactBytes=$exact;overBytes=$over;outcome='PASS';browserObservation=$false})
$fourExports=4L*262144;$threeNative=3L*262144
$inputAvailableAfterReceipt=1828436L
$raw=$measurement.currentBytes+29582
$available=100663296L-$raw-5242880L
$result=[ordered]@{
    runId='0af24d4f-aa30-4657-bfc1-134a9784efbf';kind='NO-BROWSER DRY-RUN PROPOSAL ONLY';browserStarted=$false
    historicalPid15348Cause='UNRESOLVED';currentRunnerFiniteCompleteMaximum='NOT PROVEN'
    baselineRawBeforeThisAudit=93587884L;baselineUsableIncludingReceipt=1832532L;inputAvailableAfterReceipt=$inputAvailableAfterReceipt
    currentRawBeforeAuditResult=$raw;currentUsableIncludingReceipt=$available
    nativeThreeFileCeilings=$threeNative;controllerFourCompactFileCeilings=$fourExports
    sevenFileSubtotal=($threeNative+$fourExports);sevenFileShortfallAgainstInputAfterReceipt=($threeNative+$fourExports-$inputAvailableAfterReceipt)
    proposedFiles=$rows.ToArray();proposedEnvelopeIncludingReceipt=$total
    proposedEnvelopeExcludingReceipt=($total-4096)
    baselineAdditionalBytesForProposedEnvelope=($total-4096-$inputAvailableAfterReceipt)
    currentAdditionalBytesBeforeAuditResultForProposedEnvelope=($total-$available)
    tests=$tests.ToArray();testsMeaning='In-memory allocation/UTF-8 serialization and arithmetic only; caps not implemented, full acceptance not proven'
    preservedSourcesSha256=@{browser=(Get-FileHash (Join-Path $runner 'Browser.candidate-v3.ps1')).Hash.ToLowerInvariant();server=(Get-FileHash (Join-Path $runner 'server.fixed-v1.mjs')).Hash.ToLowerInvariant()}
    unresolved=@(
        'Current controller export only checks compact JSON before displaying pretty JSON; actual saved representation is not guarded',
        'Current native/bridge/operator lists, exception text, variant-switch count and external captures lack a unified producer byte limit',
        'Current host/control/manual writes do not reserve against aggregate budget; File System Access may use a transient copy',
        'Current Save omits separately charged 29582 bytes and reserves one file rather than remaining output set',
        'Per-file failure after serialization does not guarantee a persistable full cleanup record',
        'Proposed finite manifest must be implemented and regression tested before any launch; oversized required evidence means BLOCKED, never truncation or credited success'
    )
}
if(@($rows|Group-Object proposedRelativePath|Where-Object Count -ne 1).Count){throw 'Duplicate proposed path'}
if(($total-4096-$inputAvailableAfterReceipt) -le 0){throw 'Expected conservative envelope shortfall changed'}
$null=& $budget -ReserveBytes (5242880+29582+65536)
$bytes=$utf8.GetBytes(($result|ConvertTo-Json -Depth 8))
if($bytes.Length -gt 32768){throw 'Audit result exceeds reserved size'}
$stream=[IO.File]::Open($output,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None)
try{$stream.Write($bytes,0,$bytes.Length)}finally{$stream.Dispose()}
[pscustomobject]@{files=$rows.Count;proposedMaximum=$total;baselineShortfall=$result.baselineAdditionalBytesForProposedEnvelope;tests=$tests.Count;currentRunnerFits='NOT PROVEN';proposalFits=$false}|ConvertTo-Json -Compress
