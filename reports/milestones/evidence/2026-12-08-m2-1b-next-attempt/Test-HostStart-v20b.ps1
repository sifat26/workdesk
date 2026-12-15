# v20b: corrected reproduction of the host-start wait loop.
#
# CORRECTION: the first v20 attempt copied Host.browser104-v18.mjs into a temp
# directory. The wrapper resolves its sibling modules relative to its own file
# (Host.control-v9.mjs, ControlTransport-v9.mjs, ...), so that copy died with
# ENOENT and its "exit code 1" was a harness artifact, not candidate behaviour.
#
# Here the clones live BESIDE the real host so sibling imports resolve, while the
# session points at a throwaway temp directory that contains no stop file.
# No Chrome, no one-shot identity consumed.
param([int]$BudgetMs=15000)
$ErrorActionPreference='Stop';Set-StrictMode -Version 2.0
$scriptHome=Split-Path -Parent $MyInvocation.MyCommand.Path
$runner=Join-Path $scriptHome 'runner-0af24d4f-aa30-4657-bfc1-134a9784efbf'
$node='C:\nvm4w\nodejs\node.exe'
$root='C:\Users\sifat\AppData\Local\Temp\workdesk-m2-1b-browser-0af24d4f-aa30-4657-bfc1-134a9784efbf'
$probe=Join-Path $root 'probe'
$port=14795
$utf8=New-Object Text.UTF8Encoding($false)

$source=Get-Content (Join-Path $scriptHome 'browser104-v18-selection.json') -Raw|ConvertFrom-Json
$work=Join-Path $env:TEMP ('workdesk-m2-1b-v20b-'+[guid]::NewGuid().ToString('N').Substring(0,8))
$null=New-Item -ItemType Directory -Path $work
$session=Join-Path $work 'session'
$null=New-Item -ItemType Directory -Path $session

# Clones are siblings of the real host so relative imports resolve.
$tag=[guid]::NewGuid().ToString('N').Substring(0,6)
$cloneSelection=Join-Path $scriptHome ('browser104-v20b-selection-'+$tag+'.json')
$cloneHost=Join-Path $scriptHome ('Host.v20b-probe-'+$tag+'.mjs')
$clone=[ordered]@{runId=$source.runId;profile=$source.profile;session=$session;fixtures=$source.fixtures;sidecars=$source.sidecars}
[IO.File]::WriteAllText($cloneSelection,($clone|ConvertTo-Json -Depth 12 -Compress),$utf8)
$hostSrc=[IO.File]::ReadAllText((Join-Path $scriptHome 'Host.browser104-v18.mjs'))
$replacement='"'+($cloneSelection -replace '\\','\\\\')+'"'
[IO.File]::WriteAllText($cloneHost,$hostSrc.Replace("join(home,'browser104-v18-selection.json')",$replacement),$utf8)

$report=[ordered]@{
    mode='host-start-wait-loop-v20b';budgetMs=$BudgetMs;port=$port
    hostExitedBeforeFrame=$false;exitCode=$null;hostPid=$null
    listenerFrameSeen=$false;listenerAtMs=$null;stillAliveAfter=$null
    stderr=@();events=@();cleanup='NOT RUN'
}

if(@(Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue).Count){throw 'Port 14795 occupied before v20b'}
Add-Type -TypeDefinition ([IO.File]::ReadAllText((Join-Path $runner 'Job.error5-diagnostic-v1.cs'))) -ReferencedAssemblies @('System.dll','System.Core.dll')

$clock=[Diagnostics.Stopwatch]::StartNew()
$events=New-Object 'Collections.ArrayList'
function Ev([string]$n){ $null=$events.Add([ordered]@{event=$n;atMs=$script:clock.ElapsedMilliseconds}) }
$job=$null
try{
    $job=New-Object WorkDeskRepairJob
    $job.VerifyLimits();Ev 'job-created'
    $rng=[Security.Cryptography.RandomNumberGenerator]::Create();$buf=New-Object byte[] 32
    try{$rng.GetBytes($buf)}finally{$rng.Dispose()}
    $token=(-join ($buf|ForEach-Object {$_.ToString('x2')}));[Array]::Clear($buf,0,$buf.Length)
    $environment=[string[]]@('SystemRoot=C:\Windows','WINDIR=C:\Windows','PATH=C:\Windows\System32',('LOCALAPPDATA='+$root+'\config'),('APPDATA='+$root+'\config'),('USERPROFILE='+$source.profile),('TEMP='+$root+'\tmp'),('TMP='+$root+'\tmp'),'NO_COLOR=1',('WORKDESK_CONTROL_TOKEN='+$token))
    $hostPid=$job.Start($node,('"'+$cloneHost+'"'),$probe,$environment)
    $report.hostPid=$hostPid;Ev 'host-started'
    $stdout=''
    while($clock.ElapsedMilliseconds -lt $BudgetMs){
        foreach($o in $job.Output()){ if($o.Name -ceq 'stdout-0'){ $stdout=[string]$o.Text } }
        if(-not $report.listenerFrameSeen -and $stdout.Contains('host-budget-v5-listener.json')){
            $report.listenerFrameSeen=$true;$report.listenerAtMs=$clock.ElapsedMilliseconds;Ev 'listener-frame-on-stdout'
        }
        # This mirrors the candidate's own check: RootExited on the returned pid.
        if($job.RootExited([uint32]$hostPid)){
            Ev 'root-exited'
            if(-not $report.listenerFrameSeen){$report.hostExitedBeforeFrame=$true}
            try{$report.exitCode=[int]$job.ExitCode([uint32]$hostPid)}catch{$report.exitCode='unreadable'}
            break
        }
        Start-Sleep -Milliseconds 10
    }
    if(-not $report.hostExitedBeforeFrame){
        Ev 'still-alive-at-budget-end'
        $report.stillAliveAfter=$clock.ElapsedMilliseconds
    }
    foreach($o in $job.Output()){ if($o.Name -ceq 'stderr-1'){ $report.stderr+=@(($o.Text -replace [regex]::Escape($token),'<token>').Trim()) } }
    $report.stdoutBytes=$stdout.Length
    $report.sessionFiles=@(Get-ChildItem -LiteralPath $session -Force -ErrorAction SilentlyContinue|ForEach-Object{$_.Name})
} catch {
    $report.failureType=$_.Exception.GetType().FullName
    $report.failure=$_.Exception.Message
    Ev 'exception'
} finally {
    Ev 'cleanup-begin'
    if($job){
        try{ if(-not $job.AwaitEmpty(5000,'v20b-close')){$job.Force()}; if($job.AwaitEmpty(5000,'v20b-forced')){$job.VerifyCleanup()} }catch{$report.cleanupError=$_.Exception.GetType().Name}
        try{$report.pipes=@($job.Output()|ForEach-Object{[ordered]@{name=$_.Name;bytes=$_.Bytes;eof=$_.Eof;closed=$_.Closed}})}catch{}
        try{$job.Dispose()}catch{}
    }
    Start-Sleep -Milliseconds 300
    $report.listenersAfterCleanup=@(Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue).Count
    $report.cleanup=$(if($report.listenersAfterCleanup -eq 0){'VERIFIED'}else{'FAILED'})
    $report.events=$events
    [IO.File]::WriteAllText((Join-Path $scriptHome 'host-start-v20b.json'),($report|ConvertTo-Json -Depth 8),$utf8)
    Remove-Item -LiteralPath $work -Recurse -Force -ErrorAction SilentlyContinue
    Remove-Item -LiteralPath $cloneSelection -Force -ErrorAction SilentlyContinue
    Remove-Item -LiteralPath $cloneHost -Force -ErrorAction SilentlyContinue
}
$report|ConvertTo-Json -Depth 6 -Compress
