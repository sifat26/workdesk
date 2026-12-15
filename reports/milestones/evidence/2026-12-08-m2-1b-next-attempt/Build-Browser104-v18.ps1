# Builds the v18 candidate from the v11 candidate by surgical replacement.
# Every substitution asserts an exact occurrence count of 1, so any drift in the
# v11 source aborts the build instead of silently producing a different candidate.
# Nothing is executed here: this only writes candidate 18 and its attestation.
$ErrorActionPreference='Stop';Set-StrictMode -Version 2.0
$scriptHome=Split-Path -Parent $MyInvocation.MyCommand.Path
$utf8=New-Object Text.UTF8Encoding($false)

function Replace-Once {
  param([string]$Text,[string]$Before,[string]$After,[string]$Label)
  $count=([regex]::Matches($Text,[regex]::Escape($Before))).Count
  if($count -ne 1){throw ('Substitution boundary changed: '+$Label+' (count='+$count+')')}
  return $Text.Replace($Before,$After)
}

# ---------- 1. selection: same root/runId, NEW one-shot leaves ---------------
$v11=Get-Content (Join-Path $scriptHome 'browser104-v11-selection.json') -Raw|ConvertFrom-Json
$selection=[ordered]@{
    runId   = $v11.runId
    profile = ($v11.profile -replace 'browser104-v11$','browser104-v18')
    session = ($v11.session -replace 'browser104-v11$','browser104-v18')
    fixtures= $v11.fixtures
    sidecars= $v11.sidecars
}
$selectionPath=Join-Path $scriptHome 'browser104-v18-selection.json'
[IO.File]::WriteAllText($selectionPath,($selection|ConvertTo-Json -Depth 12 -Compress),$utf8)
if($selection.profile -ceq $v11.profile -or $selection.session -ceq $v11.session){throw 'One-shot leaves were not versioned'}
if(Test-Path $selection.profile){throw 'v18 profile already exists; a retry is not allowed'}
if(Test-Path $selection.session){throw 'v18 session already exists; a retry is not allowed'}

# ---------- 2. host wrapper: only the selection filename differs ------------
$hostSrc=[IO.File]::ReadAllText((Join-Path $scriptHome 'Host.browser104-v11.mjs'))
$host18=Replace-Once $hostSrc "join(home,'browser104-v11-selection.json')" "join(home,'browser104-v18-selection.json')" 'host-selection'
$host18Path=Join-Path $scriptHome 'Host.browser104-v18.mjs'
[IO.File]::WriteAllText($host18Path,$host18,$utf8)

# ---------- 3. candidate: instrumentation only ------------------------------
$text=[IO.File]::ReadAllText((Join-Path $scriptHome 'Browser104-v11.ps1'))

$text=Replace-Once $text "[string]`$CommandId='browser104-v11-review'" "[string]`$CommandId='browser104-v18-review'" 'command-default'
$text=Replace-Once $text "(Join-Path `$brokerHome 'browser104-v11-selection.json')" "(Join-Path `$brokerHome 'browser104-v18-selection.json')" 'selection-read'
$text=Replace-Once $text "(Join-Path `$brokerHome 'browser104-v11-sources.json')" "(Join-Path `$brokerHome 'browser104-v18-sources.json')" 'sources-read'
$text=Replace-Once $text "`$hostScript=Join-Path `$brokerHome 'Host.browser104-v11.mjs'" "`$hostScript=Join-Path `$brokerHome 'Host.browser104-v18.mjs'" 'host-script'
$text=Replace-Once $text "if(`$CommandId -cne 'm2-1b-browser104-v11-one-attempt')" "if(`$CommandId -cne 'm2-1b-browser104-v18-one-attempt')" 'command-gate'

# Result schema: add the categorised fields without reordering existing keys.
$text=Replace-Once $text "outcome='BLOCKED';failure=`$null;preflight=`$null;" "outcome='BLOCKED';failure=`$null;failureClass=`$null;blockingStage=`$null;stages=@();diagnostics=[ordered]@{};preflight=`$null;" 'result-schema'

# Stage marking. Mark records the last successfully reached checkpoint only;
# it never alters control flow, so behaviour is identical to v11.
$stages=@'
# --- v18 stage accounting ---------------------------------------------------
# Mark records the last reached checkpoint and its timestamp. It cannot change
# behaviour: a failure still throws through the existing handler unchanged.
$script:stageClock=[Diagnostics.Stopwatch]::StartNew()
$script:stageName='start';$script:stageAt=0
$script:stageTrace=New-Object 'Collections.ArrayList'
function Mark([string]$name){
    $script:stageName=$name;$script:stageAt=$script:stageClock.ElapsedMilliseconds
    $null=$script:stageTrace.Add([ordered]@{stage=$name;atMs=$script:stageAt})
}
'@
$text=Replace-Once $text "function Hash([string]`$path){(Get-FileHash -LiteralPath `$path).Hash.ToLowerInvariant()}" ($stages+"`nfunction Hash([string]`$path){(Get-FileHash -LiteralPath `$path).Hash.ToLowerInvariant()}") 'stage-machinery'

$marks=[ordered]@{
  "# Lease and attest the transitive selected sources"                             = 'sources-attestation'
  "`$legacy=[IO.File]::ReadAllText((Join-Path `$brokerHome 'Browser.integrated-v6.ps1'))" = 'cases-boundary'
  "if((Hash `$node) -cne 'b3094d0b49f9ad602262a9921551737bb97637c05dd357a06ae98188d7290aa3')" = 'node-identity'
  "`$leases.Add([IO.File]::Open(`$chrome,"                                      = 'chrome-identity'
  "`$static=& (Join-Path `$brokerHome 'Preflight-Browser104-v11.ps1')"               = 'static-preflight'
  ". (Join-Path `$brokerHome 'Deadline104-v11.ps1')"                                = 'deadline-source'
  "`$nativeSource=[IO.File]::ReadAllText((Join-Path `$here 'Job.error5-diagnostic-v1.cs'))" = 'native-source-load'
  "Add-Type -TypeDefinition (`"using System.Web.Script.Serialization;"              = 'native-compilation'
  "`$native=& (Join-Path `$brokerHome 'Preflight-Browser104-v11.ps1') -Native"       = 'native-preflight'
  "if(@([WorkDeskSocketOwnership]::ForPort(`$port)).Count){throw 'Narrow endpoint"  = 'port-free'
  "if(Test-Path `$session){throw 'Candidate one-shot output directory exists"       = 'one-shot-absent'
  "if(Test-Path `$profile){throw 'Candidate disposable subprofile exists"          = 'profile-absent'
  "`$policy=Get-IntegratedPolicyV5"                                                = 'policy-envelope'
  "if([WorkDeskRawV5]::Measure()+5242880+2784260 -gt 109051904)"                   = 'budget-funding'
  "if(`$Mode -ceq 'Verify'){"                                                      = 'verify-branch'
  "`$null=New-Item -ItemType Directory -Path `$session"                            = 'session-create'
  "`$Broker=[WorkDeskBrokerV5]::new("                                              = 'broker-init'
  "`$null=New-Item -ItemType Directory -Path `$control"                            = 'control-marker'
  "`$null=New-Item -ItemType Directory -Path `$profile"                            = 'profile-create'
  "`$job=New-Object WorkDeskRepairJob;"                                            = 'job-limits'
  "`$pipe=New-ControlPipeV8 `$Broker"                                              = 'pipe-init'
  "Start-Bridge 'site'"                                                            = 'bridge-site-arm'
  "`$helperPid=`$job.Start(`$node,"                                                = 'host-start'
  "`$listener=Get-Content (Join-Path `$session 'host-budget-v5-listener.json')"     = 'listener-frame-read'
  "if(`$listener.pid -ne `$helperPid"                                              = 'listener-identity'
  "`$listeners=@([WorkDeskSocketOwnership]::ForPort(`$port))"                      = 'socket-ownership'
  "`$request=[Net.HttpWebRequest]::Create("                                        = 'http-readiness'
  "`$Broker.WriteControl('control-budget-v5\completed.json'"                       = 'readiness-completion'
  "`$operator=[WorkDeskBrowserOperator]::new(`$job)"                               = 'operator-start'
  "`$chromePid=`$job.Start(`$chrome,"                                              = 'chrome-start'
}
foreach($anchor in $marks.Keys){$text=Replace-Once $text $anchor ("Mark '"+$marks[$anchor]+"'`n"+$anchor) ('mark:'+$marks[$anchor])}

# HTTP diagnostics: capture transport vs header breakdown as booleans/integers
# only. No header text, path or exception message is persisted.
$httpBefore=@'
try{$response=$request.GetResponse();if([int]$response.StatusCode -ne 200 -or $response.ContentType -cne 'text/html; charset=utf-8' -or $response.Headers['X-Content-Type-Options'] -cne 'nosniff' -or -not $response.Headers['Content-Security-Policy'].Contains('connect-src http://127.0.0.1:14795/broker-control/ http://127.0.0.1:14795/broker-bootstrap/')){throw 'Selected HTTP readiness contract failed'}}finally{if($response){$response.Close()};$request.Abort()}
'@
$httpAfter=@'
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
'@
$text=Replace-Once $text $httpBefore $httpAfter 'http-diagnostics'

# Failure classification: closed-set category derived from stage + type + code.
$oldCatch=@'
 $result.failure='Candidate prerequisite/runtime failure';$result.failureType=$_.Exception.GetType().FullName
 if(-not $result.browserStarted){$result.failureStage='before Chrome or Verify gate'}
 Write-Host ('Candidate stopped: '+$result.failureType)
'@
$newCatch=@'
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
'@
$text=Replace-Once $text $oldCatch $newCatch 'failure-classification'

$candidatePath=Join-Path $scriptHome 'Browser104-v18.ps1'
[IO.File]::WriteAllText($candidatePath,$text,$utf8)

# ---------- 4. attestation: v11 inventory minus superseded entries ----------
$old=Get-Content (Join-Path $scriptHome 'browser104-v11-sources.json') -Raw|ConvertFrom-Json
$superseded=@('Browser104-v11.ps1','Host.browser104-v11.mjs','browser104-v11-selection.json')
$files=@($old.files|Where-Object {$superseded -notcontains $_.name})
foreach($name in @('Browser104-v18.ps1','Host.browser104-v18.mjs','browser104-v18-selection.json')){
    $p=Join-Path $scriptHome $name
    $files+=,[pscustomobject]@{name=$name;bytes=(Get-Item $p).Length;sha256=(Get-FileHash $p -Algorithm SHA256).Hash.ToLowerInvariant()}
}
$attestation=[ordered]@{runId=$old.runId;files=$files}
$attestationPath=Join-Path $scriptHome 'browser104-v18-sources.json'
[IO.File]::WriteAllText($attestationPath,($attestation|ConvertTo-Json -Depth 6 -Compress),$utf8)

[pscustomobject]@{
    candidate='Browser104-v18.ps1'
    candidateBytes=(Get-Item $candidatePath).Length
    candidateSha256=(Get-FileHash $candidatePath -Algorithm SHA256).Hash.ToLowerInvariant()
    attestedFiles=@($files).Count
    marks=@($marks.Count+2).Count
    profile=$selection.profile
    session=$selection.session
}|ConvertTo-Json -Compress
