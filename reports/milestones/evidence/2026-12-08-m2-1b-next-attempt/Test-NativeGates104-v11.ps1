$ErrorActionPreference='Stop';Set-StrictMode -Version 2.0
$here=Split-Path -Parent $MyInvocation.MyCommand.Path
. (Join-Path $here 'Runtime104-v10.ps1')
. (Join-Path $here 'Deadline104-v11.ps1')
$native=[IO.File]::ReadAllText((Join-Path $here 'runner-0af24d4f-aa30-4657-bfc1-134a9784efbf\Job.error5-diagnostic-v1.cs'))
$source="using System.Web.Script.Serialization;`n"+$native+"`n"+((Get-DeadlineSource104 $here) -replace '(?m)^using [A-Za-z0-9_.]+;','')
Add-Type -TypeDefinition $source -ReferencedAssemblies @('System.dll','System.Core.dll','System.Web.Extensions.dll')
$checks=@()
foreach($mode in @('before-handshake','deadline')) {
 $session=Join-Path $here ('native104-v11-'+$mode)
 if(Test-Path $session){throw 'Native gate control consumed'}
 $null=New-Item -ItemType Directory -Path $session
 $policy=New-Object 'Collections.Generic.Dictionary[string,long]'
 foreach($n in @('ownership.json','request.json','armed.json','completed.json','transient-write-slot')){$policy.Add(('control\'+$n),2048)}
 $policy.Add('stop.json',1024);$policy.Add('result.json',16384)
 $callbacks=New-Object WorkDeskWriterCallbacksV5
 $broker=[WorkDeskBrokerV5]::new($session,$policy,27648L,'stop.json',[string[]]@('result.json'),[WorkDeskRawV5]::Reader(),$callbacks.StopOwned())
 $job=$null;$bridge=$null;$result=[ordered]@{mode=$mode;outcome='BLOCKED';cleanup='NOT RUN';browserStarted=$false}
 try{
  $broker.RequireFullReservation();$names=[string[]]@('control\ownership.json','control\request.json','control\armed.json','control\completed.json','control\transient-write-slot');$broker.ReserveControls($names)
  $control=Join-Path $session 'control';$null=New-Item -ItemType Directory -Path $control
  $marker='{"runId":"0af24d4f-aa30-4657-bfc1-134a9784efbf"}';$utf8=New-Object Text.UTF8Encoding($false)
  foreach($name in $names){$broker.WriteControl($name,[byte[]]@())};$broker.WriteControl('control\ownership.json',$utf8.GetBytes($marker))
  $job=New-Object WorkDeskRepairJob;$callbacks.Attach($job)
  $bridge=[WorkDeskDeadlineBridge]::new($control,'0af24d4f-aa30-4657-bfc1-134a9784efbf',$marker,[string[]]@('bridge-handshake','mv3-natural-begin'),$job,$broker.ControlWriter('control\'),[WorkDeskWriterCallbacksV5]::ResultWriter($broker));$bridge.Start()
  $case=if($mode -ceq 'deadline'){'bridge-handshake'}else{'mv3-natural-begin'}
  $record=@{version=1;runId='0af24d4f-aa30-4657-bfc1-134a9784efbf';sequence=1;kind='operation';caseId=$case;status='request'}
  $broker.WriteControl('control\request.json',$utf8.GetBytes(($record|ConvertTo-Json -Compress)))
  $clock=[Diagnostics.Stopwatch]::StartNew()
  while(-not $bridge.Settled){if($clock.ElapsedMilliseconds -gt 6500){throw 'Gate check exceeded unchanged native deadline'};Start-Sleep -Milliseconds 10}
  if($mode -ceq 'deadline') {if($bridge.Failure -notlike '*deadline expired*'){throw 'Expected native deadline failure'}}
  elseif($bridge.Failure -notlike '*handshake required before dispatch*'){throw 'Expected handshake refusal'}
  if(@($bridge.Events|Where-Object Name -CEQ 'owned-job-force').Count -ne 1){throw 'Watchdog did not force retained job'}
  $result.events=$bridge.Events;$result.outcome='PASS';$result.expectedFailure=$bridge.Failure
 }finally{
  if($bridge){$bridge.StopWithin([Diagnostics.Stopwatch]::StartNew())}
  if($job){$job.Force();if(-not $job.AwaitEmpty(5000,'gate-test-close')){throw 'Job not empty'};$job.VerifyCleanup();$job.Dispose();$result.cleanup='VERIFIED'}
  try{Write-WriterJsonV5 $broker 'result.json' $result -Closure}finally{$broker.Dispose()}
 }
 $checks+=,[pscustomobject]@{mode=$mode;outcome=$result.outcome;cleanup=$result.cleanup}
}
$checks|ConvertTo-Json -Compress
