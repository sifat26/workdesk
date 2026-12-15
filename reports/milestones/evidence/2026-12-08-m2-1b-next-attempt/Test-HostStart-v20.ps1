# v20: bounded, no-Chrome reproduction of the host-start wait loop.
# Runs the REAL WorkDeskRepairJob and the REAL Host.browser104-v18.mjs with the
# same minimal environment shape the candidate uses, then records:
#   - when the listener frame appears on stdout
#   - every RootExited transition with elapsed ms
#   - the owned root exit code, if it exits
# No Chrome, no port binding assertion beyond the host's own, no one-shot
# identity consumed: the session dir is a throwaway temp directory.
param([int]$BudgetMs=20000)
$ErrorActionPreference='Stop';Set-StrictMode -Version 2.0
$scriptHome=Split-Path -Parent $MyInvocation.MyCommand.Path
$runner=Join-Path $scriptHome 'runner-0af24d4f-aa30-4657-bfc1-134a9784efbf'
$node='C:\nvm4w\nodejs\node.exe'
$hostScript=Join-Path $scriptHome 'Host.browser104-v18.mjs'
$selection=Get-Content (Join-Path $scriptHome 'browser104-v18-selection.json') -Raw|ConvertFrom-Json
$root='C:\Users\sifat\AppData\Local\Temp\workdesk-m2-1b-browser-0af24d4f-aa30-4657-bfc1-134a9784efbf'
$probe=Join-Path $root 'probe'
$port=14795

$work=Join-Path $env:TEMP ('workdesk-m2-1b-v20-'+[guid]::NewGuid().ToString('N').Substring(0,8))
$null=New-Item -ItemType Directory -Path $work
$session=Join-Path $work 'session'
$null=New-Item -ItemType Directory -Path $session

# Clone the selection so the host reads the throwaway session (no stop file).
$clone=[ordered]@{runId=$selection.runId;profile=$selection.profile;session=$session;fixtures=$selection.fixtures;sidecars=$selection.sidecars}
$clonePath=Join-Path $work 'selection.json'
[IO.File]::WriteAllText($clonePath,($clone|ConvertTo-Json -Depth 12 -Compress),(New-Object Text.UTF8Encoding($false)))
$hostCopy=Join-Path $work 'host.mjs'
[IO.File]::WriteAllText($hostCopy,( [IO.File]::ReadAllText($hostScript) ).Replace("join(home,'browser104-v18-selection.json')",("'"+($clonePath -replace '\\','\\')+"'").Replace('\\\\','\\')),(New-Object Text.UTF8Encoding($false)))

$report=[ordered]@{
  mode='host-start-wait-loop-v20';budgetMs=$BudgetMs;port=$port
  listenerFrameSeen=$false;listenerAtMs=$null
  rootExitedBeforeFrame=$false;firstExitCheckMs=$null
  exitCode=$null;hostPid=$null
  events=@();cleanup='NOT RUN';sessionWritable=$true
}

if(@(Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue).Count){throw 'Port 14795 occupied before v20'}
Add-Type -TypeDefinition ([IO.File]::ReadAllText((Join-Path $runner 'Job.error5-diagnostic-v1.cs'))) -ReferencedAssemblies @('System.dll','System.Core.dll')

$clock=[Diagnostics.Stopwatch]::StartNew()
$job=$null
$events=New-Object 'Collections.ArrayList'
function Ev([string]$name){ $null=$events.Add([ordered]@{event=$name;atMs=$script:clock.ElapsedMilliseconds}) }

try{
  $job=New-Object WorkDeskRepairJob
  $job.VerifyLimits();Ev 'job-created'
  # Same minimal environment shape as the candidate.
  $rng=[Security.Cryptography.RandomNumberGenerator]::Create();$buf=New-Object byte[] 32
  try{$rng.GetBytes($buf)}finally{$rng.Dispose()}
  $token=(-join ($buf|ForEach-Object {$_.ToString('x2')}));[Array]::Clear($buf,0,$buf.Length)
  $environment=[string[]]@('SystemRoot=C:\Windows','WINDIR=C:\Windows','PATH=C:\Windows\System32',('LOCALAPPDATA='+$root+'\config'),('APPDATA='+$root+'\config'),('USERPROFILE='+$selection.profile),('TEMP='+$root+'\tmp'),('TMP='+$root+'\tmp'),'NO_COLOR=1',('WORKDESK_CONTROL_TOKEN='+$token))
  $hostPid=$job.Start($node,('"'+$hostCopy+'"'),$probe,$environment)
  $report.hostPid=$hostPid;Ev 'host-started'
  $stdout=''
  while($clock.ElapsedMilliseconds -lt $BudgetMs){
    foreach($o in $job.Output()){ if($o.Name -ceq 'stdout-0'){ $stdout=$o.Text } }
    if(-not $report.listenerFrameSeen -and $stdout.Contains('host-budget-v5-listener.json')){
      $report.listenerFrameSeen=$true;$report.listenerAtMs=$clock.ElapsedMilliseconds;Ev 'listener-frame-on-stdout'
    }
    if($null -eq $report.firstExitCheckMs){ Ev 'first-root-exited-check' ; $report.firstExitCheckMs=$clock.ElapsedMilliseconds }
    $exited=$job.RootExited([uint32]$hostPid)
    if($exited){
      if(-not $report.rootExitedBeforeFrame -and -not $report.listenerFrameSeen){$report.rootExitedBeforeFrame=$true}
      Ev 'root-exited'
      try{$report.exitCode=[int]$job.ExitCode([uint32]$hostPid)}catch{}
      break
    }
    if($report.listenerFrameSeen -and -not ($events | Where-Object { $_.event -ceq 'listener-still-alive-500ms' })){
      Start-Sleep -Milliseconds 500
      if(-not $job.RootExited([uint32]$hostPid)){ Ev 'listener-still-alive-500ms' }
      continue
    }
    Start-Sleep -Milliseconds 10
  }
  $null=$events.Add([ordered]@{event='final-stdout-bytes';atMs=$clock.ElapsedMilliseconds;bytes=$stdout.Length})
  $report.stdoutPrefixLength=$stdout.Length
} catch {
  $report.failureType=$_.Exception.GetType().FullName
  $report.failure=$_.Exception.Message
  Ev 'exception'
} finally {
  Ev 'cleanup-begin'
  if($job){
    try{ if(-not $job.AwaitEmpty(5000,'v20-close')){ $job.Force() }; if($job.AwaitEmpty(5000,'v20-forced')){ $job.VerifyCleanup() } }catch{ $report.cleanupError=$_.Exception.GetType().Name }
    try{ $report.pipes=@($job.Output()|ForEach-Object{[ordered]@{name=$_.Name;bytes=$_.Bytes;eof=$_.Eof;closed=$_.Closed}}); $job.Dispose() }catch{}
  }
  Start-Sleep -Milliseconds 300
  $report.listenersAfterCleanup=@(Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue).Count
  $report.cleanup=$(if($report.listenersAfterCleanup -eq 0){'VERIFIED'}else{'FAILED'})
  $report.events=$events
  [IO.File]::WriteAllText((Join-Path $scriptHome 'host-start-v20.json'),($report|ConvertTo-Json -Depth 8),(New-Object Text.UTF8Encoding($false)))
  Remove-Item -LiteralPath $work -Recurse -Force -ErrorAction SilentlyContinue
}
$report|ConvertTo-Json -Depth 6 -Compress
