$ErrorActionPreference='Stop';Set-StrictMode -Version 2.0
$here=Split-Path -Parent $MyInvocation.MyCommand.Path
. (Join-Path $here 'Runtime104-v10.ps1')
$runner=Join-Path $here 'runner-0af24d4f-aa30-4657-bfc1-134a9784efbf'
. (Join-Path $here 'Deadline104-v11.ps1')
$source="using System.Web.Script.Serialization;`n"+[IO.File]::ReadAllText((Join-Path $runner 'Job.error5-diagnostic-v1.cs'))+"`n"+((Get-DeadlineSource104 $here) -replace '(?m)^using [A-Za-z0-9_.]+;','')
Add-Type -TypeDefinition $source -ReferencedAssemblies @('System.dll','System.Core.dll','System.Web.Extensions.dll')
. (Join-Path $here 'WriterBindings-v5.ps1')
$policy=New-Object 'Collections.Generic.Dictionary[string,long]'
foreach($pair in @(@('control-budget-v5\ownership.json',2048),@('control-budget-v5\request.json',2048),@('control-budget-v5\armed.json',2048),@('control-budget-v5\completed.json',2048),@('control-budget-v5\transient-write-slot',2048),@('host-budget-v5-listener.json',1024),@('host-budget-v5-closed.json',65536),@('checks.json',32768),@('stop.json',1024))){$policy.Add($pair[0],[long]$pair[1])}
$session=Join-Path $here 'browser104-v11-check4'
if(Test-Path $session){throw 'Test session consumed; do not repeat'}
$null=New-Item -ItemType Directory -Path $session
$callbacks=New-Object WorkDeskWriterCallbacksV5
$broker=[WorkDeskBrokerV5]::new($session,$policy,111616L,'stop.json',[string[]]@('checks.json','host-budget-v5-closed.json'),[WorkDeskRawV5]::Reader(),$callbacks.StopOwned())
$job=$null;$pipe=$null;$bridge=$null;$frames=@{offset=0};$token=$null;$environment=$null
$result=[ordered]@{outcome='BLOCKED';failure=$null;cleanup='NOT RUN';browserStarted=$false;pid15348Cause='UNRESOLVED';acceptance='PENDING BROWSER'}
try {
 $broker.RequireFullReservation()
 $broker.ReserveControls([string[]]@('control-budget-v5\ownership.json','control-budget-v5\request.json','control-budget-v5\armed.json','control-budget-v5\completed.json','control-budget-v5\transient-write-slot'))
 $control=Join-Path $session 'control-budget-v5';$null=New-Item -ItemType Directory -Path $control
 $marker='{"runId":"0af24d4f-aa30-4657-bfc1-134a9784efbf","purpose":"workdesk-m2-1b-browser-control"}'
 $utf8=New-Object Text.UTF8Encoding($false)
 $broker.WriteControl('control-budget-v5\ownership.json',$utf8.GetBytes($marker))
 foreach($name in @('request.json','armed.json','completed.json','transient-write-slot')){$broker.WriteControl(('control-budget-v5\'+$name),[byte[]]@())}
 $job=New-Object WorkDeskRepairJob;$callbacks.Attach($job)
 $pipe=New-ControlPipeV8 $broker
 $bridge=[WorkDeskDeadlineBridge]::new($control,'0af24d4f-aa30-4657-bfc1-134a9784efbf',$marker,[string[]]@('bridge-handshake','mv3-natural-begin','mv3-natural-wake','mv3-natural-kat'),$job,$broker.ControlWriter('control-budget-v5\'),[WorkDeskWriterCallbacksV5]::ResultWriter($broker));$bridge.Start()
 $random=New-Object byte[] 32;$rng=[Security.Cryptography.RandomNumberGenerator]::Create();try{$rng.GetBytes($random)}finally{$rng.Dispose()};$token=([BitConverter]::ToString($random)).Replace('-','').ToLowerInvariant();[Array]::Clear($random,0,32)
 $environment=[string[]]@('SystemRoot=C:\Windows','WINDIR=C:\Windows','PATH=C:\Windows\System32',('WORKDESK_CONTROL_TOKEN='+$token))
 $hostPid=$job.Start('C:\nvm4w\nodejs\node.exe',('"'+(Join-Path $here 'Host.browser104-v11.mjs')+'"'),$here,$environment)
 $clock=[Diagnostics.Stopwatch]::StartNew()
 while(-not (Test-Path (Join-Path $session 'host-budget-v5-listener.json'))) {
  if($clock.ElapsedMilliseconds -gt 10000 -or $job.RootExited($hostPid)){throw ('Selected host test readiness: '+(@($job.Output()|Where-Object Name -CEQ 'stderr-1')[0].Text.Substring(0,[Math]::Min(1500,@($job.Output()|Where-Object Name -CEQ 'stderr-1')[0].Text.Length))))}
  foreach($output in $job.Output()){if($output.Name -ceq 'stdout-0'){Receive-HostEvidenceV5 $broker $output.Text $frames}}
  Start-Sleep -Milliseconds 10
 }
 # The host's source-recorded stop directory is the future runtime directory;
 # this check ends it through its owned native Job Object instead.
 $clientPid=$job.Start('C:\nvm4w\nodejs\node.exe',('"'+(Join-Path $here 'Test-BrowserIdentity104-v11.mjs')+'"'),$here,[string[]]($environment+('WORKDESK_TEST_HOST=1')+('WORKDESK_TEST_CONTROL='+$control)))
 $clock.Restart()
 while($bridge.Completed -ne 4){
  if($clock.ElapsedMilliseconds -gt 15000){throw 'Host/client/native bridge test deadline'}
  if($bridge.Failure){throw 'Native bridge failed'}
  Start-Sleep -Milliseconds 20
 }
 $result.nativeCompletions=$bridge.Completed
 $bridge.VerifyIdle();$result.bridgeEvents=$bridge.Events
 $result.outcome='PASS'
}catch{$result.failure='No-browser composition check failed';$result.failureType=$_.Exception.GetType().FullName}
finally{
 $token=$null;$environment=$null
 if($pipe){try{$pipe.Dispose()}catch{$result.failure='Control pipe close failure';$result.outcome='BLOCKED'}}
 if($bridge){try{$bridge.StopWithin([Diagnostics.Stopwatch]::StartNew())}catch{$result.failure='Native bridge close failure';$result.outcome='BLOCKED'}}
 if($job){
  $result.identities=@($job.Members|Select-Object Pid,Creation)
  try{
   $job.Force();if(-not $job.AwaitEmpty(5000,'v11-test-close')){throw 'Not empty'};$job.VerifyCleanup();$job.Dispose()
   $result.pipes=@($job.Output()|Select-Object Name,Bytes,Eof,Closed,Completed,ReaderError);$result.cleanup='VERIFIED'
   $clientOutput=@($job.Output()|Where-Object Name -CEQ 'stdout-2')
   if($clientOutput.Count -and $clientOutput[0].Text){$result.controls=$clientOutput[0].Text|ConvertFrom-Json}
   $result.redactedDiagnostics=@($job.Output()|Where-Object {$_.Name -like 'stderr-*' -and $_.Text}|ForEach-Object {($_.Text -replace '[a-fA-F0-9]{64}','[REDACTED]').Substring(0,[Math]::Min(2048,$_.Text.Length))})
  }catch{$result.cleanup='FAILED';$result.outcome='BLOCKED'}
 }
 try{Write-WriterJsonV5 $broker 'checks.json' $result -Closure}finally{$broker.Dispose()}
}
[pscustomobject]@{outcome=$result.outcome;cleanup=$result.cleanup;failure=$result.failure}|ConvertTo-Json -Compress
if($result.outcome -cne 'PASS'){exit 1}
