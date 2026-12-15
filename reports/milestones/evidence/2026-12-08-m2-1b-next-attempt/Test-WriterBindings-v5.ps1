$ErrorActionPreference='Stop'
Set-StrictMode -Version 2.0
$here=Split-Path -Parent $MyInvocation.MyCommand.Path
. (Join-Path $here 'WriterBindings-v5.ps1')
$result=[ordered]@{runId='0af24d4f-aa30-4657-bfc1-134a9784efbf';outcome='BLOCKED';controls=@();browserStarted=$false;pid15348Cause='UNRESOLVED'}
function Assert([bool]$Value,[string]$Name){if(-not $Value){throw $Name};$result.controls+=,[pscustomobject]@{name=$Name;outcome='PASS'}}
function Reject([scriptblock]$Action){$ok=$false;try{&$Action}catch{$ok=$true};return $ok}
$store=$null;$aggregate=$null
try {
    $old=& (Join-Path $here 'Measure-Budget96-v3.ps1') -ReserveBytes (5242880+29582+29325+262144)
    Assert ([WorkDeskRawV5]::Measure() -eq ([long]$old.currentBytes+29582+29325)) 'native-live-accounting-matches-retained-v3-scope-and-extra-charges'
    $policy=Get-WriterPolicyV5
    $closure=[string[]]@('host-budget-v5-stop','host-budget-v5-closed.json','ownership-closeout-v5.json','evidence-write-ledger-v5.json','browser-budget-v5-closeout-receipt.json')
    $prefix='bindings-test-v5-'
    $store=[WorkDeskBrokerV5]::new($here,$policy,204800L,'emergency-stop-v5.json',$closure,[WorkDeskRawV5]::Reader(),[Func[string]]{return 'NO RUNTIME STARTED'},$prefix)
    $store.RequireFullReservation()
    foreach($name in @('browser-budget-v5-verify.json','browser-budget-v5-ready.json','browser-budget-v5-result.json')) {
        Write-WriterJsonV5 $store $name @{writer='runner';name=$name}
        Assert ((Get-Item (Join-Path $here ($prefix+$name))).Length -gt 0) ('runner-persisted-'+$name)
    }
    $controls=[string[]]@('control-budget-v5\ownership.json','control-budget-v5\request.json','control-budget-v5\armed.json','control-budget-v5\completed.json','control-budget-v5\transient-write-slot')
    $store.ReserveControls($controls)
    $callback=$store.ControlWriter('control-budget-v5\')
    foreach($name in @('ownership.json','request.json','armed.json','completed.json')){
        $callback.Invoke($name,[Text.Encoding]::UTF8.GetBytes('{"sequence":1}'))
        $path=Join-Path $here ($prefix+'control-budget-v5--'+$name)
        Assert ([IO.File]::ReadAllText($path) -ceq '{"sequence":1}') ('control-callback-'+$name)
    }
    $callback.Invoke('request.json',[Text.Encoding]::UTF8.GetBytes('{"sequence":2}'))
    Assert ([IO.File]::ReadAllText((Join-Path $here ($prefix+'control-budget-v5--request.json'))) -ceq '{"sequence":2}') 'only-new-session-control-state-can-be-replaced'
    foreach($name in @('public-ordinary-budget-v5.json','public-mv3-normal-budget-v5.json','public-mv3-no-rng-budget-v5.json','public-mv3-no-wasm-budget-v5.json',
        'observer-browser-extensions-v5.json','observer-lifecycle-v5.json','observer-network-csp-v5.json','observer-ui-captures-v5.bundle','tool-capture-budget-v5.txt','closeout-report-and-status-growth-v5','caps-controls-v5.json')) {
        Import-WriterCaptureV5 $store $name ([Text.Encoding]::UTF8.GetBytes('{"synthetic":true}'))
        Assert ((Get-Item (Join-Path $here ($prefix+$name))).Length -eq 18) ('capture-through-broker-'+$name)
    }
    $state=@{offset=0}
    $frame=(@{evidenceVersion=5;name='host-budget-v5-listener.json';text='{"port":12345}'}|ConvertTo-Json -Compress)+"`n"
    Receive-HostEvidenceV5 $store $frame.Substring(0,$frame.Length-1) $state
    Assert (-not (Test-Path (Join-Path $here ($prefix+'host-budget-v5-listener.json')))) 'partial-host-frame-does-not-write'
    Receive-HostEvidenceV5 $store $frame $state
    Assert ([IO.File]::ReadAllText((Join-Path $here ($prefix+'host-budget-v5-listener.json'))) -ceq '{"port":12345}') 'complete-host-frame-is-committed-through-broker'
    Assert (Reject {$store.Write('public-ordinary-budget-v5.json',(New-Object byte[] 262145))}) 'oversized-write-refused'
    Assert ($store.Stopped -and $store.EmergencySaved) 'overflow-latches-and-retains-emergency-record'
    Assert (Reject {$callback.Invoke('armed.json',[byte[]](1))}) 'native-control-writes-refused-after-latch'
    Assert (Reject {$store.Write('browser-budget-v5-ready.json',[byte[]](1))}) 'normal-writes-refused-after-latch'
    Write-WriterEvidenceV5 $store 'host-budget-v5-stop' ([Text.Encoding]::UTF8.GetBytes('stop')) -Closure
    $close=(@{evidenceVersion=5;name='host-budget-v5-closed.json';text='{"closed":true}'}|ConvertTo-Json -Compress)+"`n"
    Receive-HostEvidenceV5 $store ($frame+$close) $state
    Complete-WriterCloseoutV5 $store @{closed=$true} @{synthetic=$true} @{synthetic=$true}
    foreach($name in $closure) {Assert ((Get-Item (Join-Path $here ($prefix+$name))).Length -gt 0) ('reserved-closeout-retained-after-latch-'+$name)}
    $small=New-Object 'Collections.Generic.Dictionary[string,long]'
    $small.Add('a',1024);$small.Add('b',1024);$small.Add('stop',1024)
    $aggregate=[WorkDeskBrokerV5]::new($here,$small,2048L,'stop',[string[]]@(),[WorkDeskRawV5]::Reader(),[Func[string]]{return 'NO RUNTIME STARTED'},'bindings-total-v5-')
    $aggregate.Write('a',(New-Object byte[] 1024))
    Assert (Reject {$aggregate.Write('b',[byte[]](1))}) 'aggregate-one-byte-excess-refused'
    Assert ($aggregate.EmergencySaved -and $aggregate.Used -le 2048) 'aggregate-reserves-cleanup-capacity'
    $result.outcome='PASS'
} catch {$result.failure=$_.Exception.ToString()}
finally {if($store){$store.Dispose()};if($aggregate){$aggregate.Dispose()}}
$result|ConvertTo-Json -Depth 8 -Compress
if($result.outcome -cne 'PASS'){exit 1}
