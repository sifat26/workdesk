param([ValidateSet('Verify','Run')][string]$Mode='Verify',
      [string]$CommandId='browser104-v20-review')
$ErrorActionPreference='Stop';Set-StrictMode -Version 2.0
$brokerHome=Split-Path -Parent $MyInvocation.MyCommand.Path
$here=Join-Path $brokerHome 'runner-0af24d4f-aa30-4657-bfc1-134a9784efbf'
. (Join-Path $brokerHome 'Runtime104-v10.ps1')
. (Join-Path $brokerHome 'SupervisorCleanup.budget-v5.ps1')
$root='C:\Users\sifat\AppData\Local\Temp\workdesk-m2-1b-browser-0af24d4f-aa30-4657-bfc1-134a9784efbf'
$run='0af24d4f-aa30-4657-bfc1-134a9784efbf';$probe=Join-Path $root 'probe'
$selection=Get-Content (Join-Path $brokerHome 'browser104-v20-selection.json') -Raw|ConvertFrom-Json
$profile=$selection.profile;$session=$selection.session;$control=Join-Path $session 'control-budget-v5'
$node='C:\nvm4w\nodejs\node.exe';$nodeImage='C:\Users\sifat\AppData\Local\nvm\v24.16.0\node.exe'
$chrome='C:\Program Files\Google\Chrome\Application\chrome.exe'
$chromeHash='b0e30c8a3b531dee8f5688da8dac56c8d3beef311d45ad4f304830f47dfc6ce7'
$hostScript=Join-Path $brokerHome 'Host.browser104-v20.mjs';$port=14795
$leases=New-Object 'Collections.Generic.List[IDisposable]'
$job=$null;$bridge=$null;$operator=$null;$pipe=$null;$capturePipe=$null;$Broker=$null
$token=$null;$environment=$null;$hostFrames=@{offset=0};$bridgeRuns=@();$helperPid=0;$chromePid=0
$clock=[Diagnostics.Stopwatch]::StartNew();$utf8=New-Object Text.UTF8Encoding($false)
$result=[ordered]@{runId=$run;commandId=$CommandId;outcome='BLOCKED';failure=$null;failureClass=$null;unmatchedMembers=@();consoleImages=@();blockingStage=$null;stages=@();diagnostics=[ordered]@{};preflight=$null;secondaryFailures=@();cleanup='NO RUNTIME STARTED';handlesClosed=$false;browserStarted=$false;normalCases=0;failureCases=0;acceptance='PENDING BROWSER';pid15348Cause='UNRESOLVED';pipes=@();identities=@();bridges=@();ownedListeners=$null}
# --- v20 stage accounting ---------------------------------------------------
# Mark records the last reached checkpoint and its timestamp. It cannot change
# behaviour: a failure still throws through the existing handler unchanged.
$script:stageClock=[Diagnostics.Stopwatch]::StartNew()
$script:stageName='start';$script:stageAt=0
$script:stageTrace=New-Object 'Collections.ArrayList'
function Mark([string]$name){
    $script:stageName=$name;$script:stageAt=$script:stageClock.ElapsedMilliseconds
    $null=$script:stageTrace.Add([ordered]@{stage=$name;atMs=$script:stageAt})
}
function Hash([string]$path){(Get-FileHash -LiteralPath $path).Hash.ToLowerInvariant()}
function Save([string]$name,$value,[switch]$Closure){Write-WriterJsonV5 $Broker $name $value -Closure:$Closure}
function Require-Handshake {
 if(@($bridge.Events|Where-Object {$_.Name -ceq 'completion-before-deadline' -and $_.CaseId -ceq 'bridge-handshake'}).Count -eq 0){throw 'Real directory grant/native browser handshake required'}
}
function Start-Bridge([string]$variant) {
 if($bridge){
  $bridge.VerifyIdle();Require-Handshake
  $bridge.StopWithin([Diagnostics.Stopwatch]::StartNew())
  $script:bridgeRuns+=,[pscustomobject]@{name=$script:bridgeName;events=$bridge.Events;failure=$bridge.Failure}
 }
 foreach($name in @('request.json','armed.json','completed.json')){$Broker.WriteControl(('control-budget-v5\'+$name),[byte[]]@())}
 $script:bridge=[WorkDeskDeadlineBridge]::new($control,$run,$marker,[string[]](Cases),$job,$Broker.ControlWriter('control-budget-v5\'),[WorkDeskWriterCallbacksV5]::ResultWriter($Broker))
 $script:bridgeName=$variant
 if($variant -ceq 'site'){$bridge.PrearmReadiness('host-initial-ready')}
 elseif($variant -ceq 'normal'){$bridge.PrearmReadiness('mv3-initial-ready')}
 else{$bridge.PrearmFaultReadiness('mv3-initial-'+$variant)}
 $bridge.Start()
}
function Observe {
 foreach($output in $job.Output()){if($output.Name -ceq 'stdout-0'){Receive-HostEvidenceV5 $Broker $output.Text $hostFrames}}
 $null=$job.Observe($clock,1800000);Classify
 if($job.Members.Count -gt 128 -or $job.Events.Count -gt 2048){throw 'Native evidence bound'}
 if($bridge -and $bridge.Failure){throw 'Native bridge stopped the owned run'}
 if($operator -and $operator.Failure){throw 'Native operator stopped the owned run'}
 if($pipe -and $pipe.Failure){throw 'Native control pipe stopped'}
 if($capturePipe -and $capturePipe.Failure){throw 'Evidence capture pipe stopped'}
 if($clock.ElapsedMilliseconds -ge 1800000){throw 'Native session lifetime expired'}
}
try {
 Mark 'sources-attestation'
# Lease and attest the transitive selected sources before evaluating any adapter.
 $attestation=Get-Content (Join-Path $brokerHome 'browser104-v20-sources.json') -Raw|ConvertFrom-Json
 foreach($entry in $attestation.files){
  $path=Join-Path $brokerHome $entry.name
  if((Get-Item $path -Force).Attributes -band [IO.FileAttributes]::ReparsePoint){throw 'Source reparse'}
  $leases.Add([IO.File]::Open($path,[IO.FileMode]::Open,[IO.FileAccess]::Read,[IO.FileShare]::Read))
  if((Hash $path) -cne $entry.sha256){throw ('Candidate source changed: '+$entry.name)}
 }
 # Reuse finite cases and native member classification from the retained runner.
 Mark 'cases-boundary'
$legacy=[IO.File]::ReadAllText((Join-Path $brokerHome 'Classify.integrated-v20.ps1'))
 $a=$legacy.IndexOf('function Cases {');$b=$legacy.IndexOf('function Observe {',$a)
 if($a -lt 0 -or $b -le $a){throw 'Finite cases/classification boundary'}
 . ([scriptblock]::Create($legacy.Substring($a,$b-$a)))
 Mark 'node-identity'
if((Hash $node) -cne 'b3094d0b49f9ad602262a9921551737bb97637c05dd357a06ae98188d7290aa3'){throw 'Pinned Node changed'}
 Mark 'chrome-identity'
$leases.Add([IO.File]::Open($chrome,[IO.FileMode]::Open,[IO.FileAccess]::Read,[IO.FileShare]::Read))
 $signature=Get-AuthenticodeSignature $chrome;$item=Get-Item $chrome
 if((Hash $chrome) -cne $chromeHash -or $item.VersionInfo.FileVersion -cne '158.0.8127.108' -or $signature.Status -ne 'Valid' -or $signature.SignerCertificate.Subject -notlike 'CN=Google LLC,*'){throw 'Approved Chrome binary identity changed'}
 Mark 'static-preflight'
$static=& (Join-Path $brokerHome 'Preflight-Browser104-v11.ps1')
 Mark 'deadline-source'
. (Join-Path $brokerHome 'Deadline104-v11.ps1')
 Mark 'native-source-load'
$nativeSource=[IO.File]::ReadAllText((Join-Path $here 'Job.error5-diagnostic-v1.cs'))
 $deadlineSource=(Get-DeadlineSource104 $brokerHome) -replace '(?m)^using [A-Za-z0-9_.]+;',''
 $operatorSource=[IO.File]::ReadAllText((Join-Path $here 'Operator.cs')) -replace '(?m)^using [A-Za-z0-9_.]+;',''
 $socketSource=[IO.File]::ReadAllText((Join-Path $here 'SocketOwnership.cs')) -replace '(?m)^using [A-Za-z0-9_.]+;',''
 Mark 'native-compilation'
Add-Type -TypeDefinition ("using System.Web.Script.Serialization;using System.Windows.Forms;`n"+$nativeSource+"`n"+$deadlineSource+"`n"+$operatorSource+"`n"+$socketSource) -ReferencedAssemblies @('System.dll','System.Core.dll','System.Web.Extensions.dll','System.Windows.Forms.dll','System.Drawing.dll')
 Mark 'native-preflight'
$native=& (Join-Path $brokerHome 'Preflight-Browser104-v11.ps1') -Native
 $result.preflight=$native
 if($static.outcome -cne 'PASS' -or $native.outcome -cne 'PASS' -or -not $native.reuseEligible){throw 'Fresh root ownership preflight failed'}
 Mark 'port-free'
if(@([WorkDeskSocketOwnership]::ForPort($port)).Count){throw 'Narrow endpoint port 14795 is occupied; do not select a broader endpoint'}
 Mark 'one-shot-absent'
if(Test-Path $session){throw 'Candidate one-shot output directory exists; no retry'}
 Mark 'profile-absent'
if(Test-Path $profile){throw 'Candidate disposable subprofile exists; no retry'}
 Mark 'policy-envelope'
$policy=Get-IntegratedPolicyV5
 foreach($v in @('normal','no-rng','no-wasm')){foreach($ext in @('js','html')){$null=$policy.Remove(('controller-mv3-'+$v+'-budget-v5.'+$ext))}}
 if(($policy.Values|Measure-Object -Sum).Sum -ne 2784260){throw 'Remaining envelope mismatch'}
 Mark 'budget-funding'
if([WorkDeskRawV5]::Measure()+5242880+2784260 -gt 109051904){throw 'Candidate envelope, receipt and reserve are not funded'}
 Mark 'verify-branch'
if($Mode -ceq 'Verify'){
  $result.outcome='PASS';$result.acceptance='CANDIDATE READY FOR REVIEW; REAL IDENTITY/LOADING/LIFECYCLE PENDING BROWSER'
 } else {
  if($CommandId -cne 'm2-1b-browser104-v20-one-attempt'){throw 'Exact one-attempt command required'}
  Mark 'session-create'
$null=New-Item -ItemType Directory -Path $session
  $callbacks=New-Object WorkDeskWriterCallbacksV5
  $closure=[string[]]@('browser-budget-v5-verify.json','browser-budget-v5-result.json','host-budget-v5-stop','host-budget-v5-closed.json','ownership-closeout-v5.json','evidence-write-ledger-v5.json','browser-budget-v5-closeout-receipt.json','closeout-report-and-status-growth-v5')
  Mark 'broker-init'
$Broker=[WorkDeskBrokerV5]::new($session,$policy,2784260L,'emergency-stop-v5.json',$closure,[WorkDeskRawV5]::Reader(),$callbacks.StopOwned())
  $Broker.RequireFullReservation()
  $Broker.ReserveControls([string[]]@('control-budget-v5\ownership.json','control-budget-v5\request.json','control-budget-v5\armed.json','control-budget-v5\completed.json','control-budget-v5\transient-write-slot'))
  Mark 'control-marker'
$null=New-Item -ItemType Directory -Path $control
  $marker=([ordered]@{runId=$run;purpose='workdesk-m2-1b-browser-control';allocation=@{version=5;runId=$run;controlBytes=2048;transientBytes=2048;totalMaximum=3054596;funded=$true}}|ConvertTo-Json -Depth 4 -Compress)
  $Broker.WriteControl('control-budget-v5\ownership.json',$utf8.GetBytes($marker));$Broker.WriteControl('control-budget-v5\transient-write-slot',[byte[]]@())
  Mark 'profile-create'
$null=New-Item -ItemType Directory -Path $profile
  Mark 'job-limits'
$job=New-Object WorkDeskRepairJob;$callbacks.Attach($job);$job.VerifyLimits()
  Mark 'pipe-init'
$pipe=New-ControlPipeV8 $Broker;$capturePipe=New-CapturePipeV5 $Broker
  Mark 'bridge-site-arm'
Start-Bridge 'site'
  $random=New-Object byte[] 32;$rng=[Security.Cryptography.RandomNumberGenerator]::Create();try{$rng.GetBytes($random)}finally{$rng.Dispose()}
  $token=([BitConverter]::ToString($random)).Replace('-','').ToLowerInvariant();[Array]::Clear($random,0,$random.Length)
  $environment=[string[]]@('SystemRoot=C:\Windows','WINDIR=C:\Windows','PATH=C:\Windows\System32',('LOCALAPPDATA='+$root+'\config'),('APPDATA='+$root+'\config'),('USERPROFILE='+$profile),('TEMP='+$root+'\tmp'),('TMP='+$root+'\tmp'),'NO_COLOR=1')
  # Secret environment is supplied ONLY to the owned host, never to Chrome,
  # native command arguments, evidence, operator text, clipboard or URLs.
  Mark 'host-start'
$helperPid=$job.Start($node,('"'+$hostScript+'"'),$probe,[string[]]($environment+('WORKDESK_CONTROL_TOKEN='+$token)))
  $token=$null
  while(-not (Test-Path (Join-Path $session 'host-budget-v5-listener.json'))){Observe;if($job.RootExited($helperPid)){throw 'Selected host exited before readiness'};Start-Sleep -Milliseconds 10}
  Mark 'listener-frame-read'
  if($script:classifyUnmatched -and @($script:classifyUnmatched).Count){ $result.unmatchedMembers=@($script:classifyUnmatched) }
  if($script:consoleObservations -and @($script:consoleObservations).Count){ $result.consoleImages=@($script:consoleObservations) }
$listener=Get-Content (Join-Path $session 'host-budget-v5-listener.json') -Raw|ConvertFrom-Json
  Mark 'listener-identity'
if($listener.pid -ne $helperPid -or $listener.port -ne $port -or $listener.host -cne '127.0.0.1'){throw 'Listener identity mismatch'}
  Mark 'socket-ownership'
$listeners=@([WorkDeskSocketOwnership]::ForPort($port));if($listeners.Count -ne 1 -or $listeners[0].Pid -ne $helperPid){throw 'Native listener ownership failed'}
  Mark 'http-readiness'
$request=[Net.HttpWebRequest]::Create('http://127.0.0.1:14795/page.html');$request.Proxy=$null;$request.Method='HEAD';$request.Timeout=1000;$request.ReadWriteTimeout=1000;$request.KeepAlive=$false
  $response=$null
  $httpStatus=0;$httpMime=$false;$httpNosniff=$false;$httpCsp=$false;$transportFailure=$null;$httpElapsed=0
  $httpWatch=[Diagnostics.Stopwatch]::StartNew()
  try{
   $response=$request.GetResponse()
   $httpElapsed=$httpWatch.ElapsedMilliseconds
   $httpStatus=[int]$response.StatusCode
   $httpMime=($response.ContentType -ceq 'text/html; charset=utf-8')
   $httpNosniff=($response.Headers['X-Content-Type-Options'] -ceq 'nosniff')
   $httpCsp=(([string]$response.Headers['Content-Security-Policy']).Contains('connect-src http://127.0.0.1:14795/broker-control/ http://127.0.0.1:14795/broker-bootstrap/'))
  }catch{$transportFailure=$_.Exception.GetType().FullName;$httpElapsed=$httpWatch.ElapsedMilliseconds}
  finally{if($response){$response.Close()};$request.Abort()}
  $result.diagnostics['http']=[ordered]@{transportFailure=$transportFailure;elapsedMs=$httpElapsed;status=$httpStatus;mimeOk=[bool]$httpMime;nosniffOk=[bool]$httpNosniff;cspOk=[bool]$httpCsp;clientTimeoutMs=1000;serverRequestTimeoutMs=5000}
  if($transportFailure -or $httpStatus -ne 200 -or -not $httpMime -or -not $httpNosniff -or -not $httpCsp){throw 'Selected HTTP readiness contract failed'}
  Mark 'readiness-completion'
$Broker.WriteControl('control-budget-v5\completed.json',$utf8.GetBytes(([ordered]@{version=1;runId=$run;sequence=1;kind='readiness';caseId='host-initial-ready';status='pass'}|ConvertTo-Json -Compress)))
  while($bridge.Completed -ne 1){Observe;Start-Sleep -Milliseconds 5}
  Mark 'operator-start'
$operator=[WorkDeskBrowserOperator]::new($job);$operator.Start($profile,$control)
  $chromeArgs='--user-data-dir="'+$profile+'" --no-first-run --no-default-browser-check chrome://extensions/ http://127.0.0.1:'+$port+'/page.html'
  Mark 'chrome-start'
$chromePid=$job.Start($chrome,$chromeArgs,$probe,$environment);$result.browserStarted=$true
  Save 'browser-budget-v5-ready.json' @{runId=$run;profile=$profile;control=$control;page='http://127.0.0.1:14795/page.html';fixturePaths=@($selection.fixtures.PSObject.Properties|ForEach-Object {$_.Value.path});controller='chrome-extension://<actual-ID>/controller104-v11.html';acceptance='PENDING BROWSER'}
  Write-Host 'Owned candidate started. Use the disposable window and native operator. No capability appears in a URL.'
  while($true){
   Observe
   if($job.RootExited($helperPid) -or $job.RootExited($chromePid)){throw 'Owned root exited during browser stage'}
   $command=$operator.Next()
   if($command -ceq 'abort'){throw 'Operator aborted'}
   if($command -ceq 'finish'){$bridge.VerifyIdle();Require-Handshake;$result.outcome='PARTIAL';$result.acceptance='PENDING INDEPENDENT BROWSER EVIDENCE REVIEW';$operator.Status('Close the disposable Chrome window now. Owned cleanup follows.');break}
   if($command -in @('normal','no-rng','no-wasm')){Start-Bridge $command;$operator.Status('ARMED '+$command+': Load the selected extension, open controller104-v11.html, grant the control directory, consume Initial readiness within 10 seconds (fault scope 15 s). Then Handshake. Do not reload after capability handoff.')}
   Start-Sleep -Milliseconds 20
  }
 }
} catch {
 # Exception text can contain untrusted data. Save a fixed category only.
 $result.failure='Candidate prerequisite/runtime failure';$result.failureType=$_.Exception.GetType().FullName
 $result.blockingStage=$script:stageName
 $result.stages=@($script:stageTrace)
 $class=switch -Regex ($_.Exception.GetType().FullName){
  'TimeoutException'          {'timeout'}
  'UnauthorizedAccess'        {'access-denied'}
  'ComponentModel.Win32'      {'native-error'}
  'IO\.IOException'           {'io-refused'}
  'InvalidOperation'          {'invalid-state'}
  'Argument'                  {'argument'}
  'NullReference'             {'null-reference'}
  'RuntimeException'          {'script-runtime'}
  default                     {'other'}
 }
 $result.failureClass=$class
 if($_.Exception -is [ComponentModel.Win32Exception]){$result.diagnostics['nativeErrorCode']=$_.Exception.NativeErrorCode}
 if(-not $result.browserStarted){$result.failureStage='before Chrome or Verify gate'}else{$result.failureStage='browser stage'}
 Write-Host ('Candidate stopped: '+$result.failureType+' at stage '+$script:stageName+' class '+$class)
} finally {
 $token=$null;$environment=$null
 # Cleanup is in finally, including failures in evidence serialization or pipe
 # disposal. Each step is isolated so it cannot skip retained-job termination.
 foreach($resource in @($pipe,$capturePipe)){if($resource){try{$resource.Dispose()}catch{$result.secondaryFailures+=,'pipe-stop-failed'}}}
 if($job){
  try{if($Broker){$Broker.WriteClosure('host-budget-v5-stop',$utf8.GetBytes('stop'))}}catch{$result.secondaryFailures+=,'host-stop-record-failed'}
  try{
   # Force is always against this session's retained Job Object, never a PID.
   if($result.failure -or -not $job.AwaitEmpty(10000,'operator-disposable-close')){$job.Force()}
   $shutdown=Complete-WorkDeskSupervisor -EvidenceBroker $Broker -Job $job -Result $result -Bridge $bridge -Operator $operator -BridgeName 'current' -VerifyListeners {param($shared) if(@([WorkDeskSocketOwnership]::ForPort($port)|Where-Object Pid -EQ $helperPid).Count){throw 'Owned listener remains'};$result.ownedListeners=0}
   $result.bridges=@($bridgeRuns)+@($shutdown.bridges);$result.identities=@($job.Members|Select-Object Pid,Creation,Role)
  }catch{$result.cleanup='FAILED / RETAIN EXACT ROOT';$result.secondaryFailures+=,'supervisor-cleanup-failed'}
  finally{if(-not $job.Closed){try{$job.Force();if($job.AwaitEmpty(5000,'final-owned-cleanup')){$job.VerifyCleanup();$job.Dispose()}}catch{$result.secondaryFailures+=,'final-owned-cleanup-failed'}}}
  try{foreach($output in $job.Output()){if($output.Name -ceq 'stdout-0'){Receive-HostEvidenceV5 $Broker $output.Text $hostFrames}}}catch{$result.secondaryFailures+=,'host-final-frame-failed'}
 }
 if($Broker){
  try{Save 'browser-budget-v5-result.json' $result -Closure;Complete-WriterCloseoutV5 $Broker @{runId=$run;cleanup=$result.cleanup;handlesClosed=$result.handlesClosed;ownedListeners=$result.ownedListeners} @{entries=$Broker.EvidenceEntries()} @{cap=109051904;reserve=5242880;remainingEnvelope=2784260;rawBeforeReceipt=[WorkDeskRawV5]::Measure();receiptAllowance=4096;receiptIncludedOnce=$true;pid15348Cause='UNRESOLVED'}}
  finally{$Broker.Dispose()}
 }
 for($i=$leases.Count-1;$i -ge 0;$i--){$leases[$i].Dispose()}
}
[pscustomobject]@{outcome=$result.outcome;cleanup=$result.cleanup;acceptance=$result.acceptance;browserStarted=$result.browserStarted;preflight=$result.preflight;failure=$result.failure}
if($result.outcome -ceq 'BLOCKED'){exit 1}
