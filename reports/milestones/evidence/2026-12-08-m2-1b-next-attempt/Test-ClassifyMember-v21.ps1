# v21: name the member that Classify rejects, WITHOUT throwing.
#
# Classify (Browser.integrated-v6.ps1) ends with:
#   } else { throw ('Unidentified owned native member: ' + ($member | ConvertTo-Json -Compress)) }
# That is a bare string throw -> System.Management.Automation.RuntimeException,
# which is exactly the failureClass observed in v18 (script-runtime), and it is
# reached from Observe() inside the host-start window.
#
# This harness starts the REAL owned host (clones beside it so sibling imports
# resolve), waits for the listener frame, then evaluates each Classify predicate
# per member and reports which branch each member lands in. It never throws on an
# unmatched member: it records it.
#
# No Chrome, no one-shot identity, throwaway temp session.
param([int]$BudgetMs=15000)
$ErrorActionPreference='Stop';Set-StrictMode -Version 2.0
$scriptHome=Split-Path -Parent $MyInvocation.MyCommand.Path
$runner=Join-Path $scriptHome 'runner-0af24d4f-aa30-4657-bfc1-134a9784efbf'
$node='C:\nvm4w\nodejs\node.exe'
$root='C:\Users\sifat\AppData\Local\Temp\workdesk-m2-1b-browser-0af24d4f-aa30-4657-bfc1-134a9784efbf'
$probe=Join-Path $root 'probe'
$port=14795
$utf8=New-Object Text.UTF8Encoding($false)
$nodeImage='C:\Users\sifat\AppData\Local\nvm\v24.16.0\node.exe'
$chrome='C:\Program Files\Google\Chrome\Application\chrome.exe'
$expectedConhostHash='0afce92d925a7ef2ae27c088e9416c52c762979c9ceb8dfca46371afa8c6bd83'

$source=Get-Content (Join-Path $scriptHome 'browser104-v18-selection.json') -Raw|ConvertFrom-Json
$work=Join-Path $env:TEMP ('workdesk-m2-1b-v21-'+[guid]::NewGuid().ToString('N').Substring(0,8))
$null=New-Item -ItemType Directory -Path $work
$session=Join-Path $work 'session'
$null=New-Item -ItemType Directory -Path $session

$tag=[guid]::NewGuid().ToString('N').Substring(0,6)
$cloneSelection=Join-Path $scriptHome ('browser104-v21-selection-'+$tag+'.json')
$cloneHost=Join-Path $scriptHome ('Host.v21-probe-'+$tag+'.mjs')
$clone=[ordered]@{runId=$source.runId;profile=$source.profile;session=$session;fixtures=$source.fixtures;sidecars=$source.sidecars}
[IO.File]::WriteAllText($cloneSelection,($clone|ConvertTo-Json -Depth 12 -Compress),$utf8)
$hostSrc=[IO.File]::ReadAllText((Join-Path $scriptHome 'Host.browser104-v18.mjs'))
$replacement='"'+($cloneSelection -replace '\\','\\\\')+'"'
[IO.File]::WriteAllText($cloneHost,$hostSrc.Replace("join(home,'browser104-v18-selection.json')",$replacement),$utf8)

$report=[ordered]@{
    mode='classify-member-v21';port=$port;members=@();listenerFrameSeen=$false
    unmatched=@();cleanup='NOT RUN'
}
if(@(Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue).Count){throw 'Port 14795 occupied before v21'}
Add-Type -TypeDefinition ([IO.File]::ReadAllText((Join-Path $runner 'Job.error5-diagnostic-v1.cs'))) -ReferencedAssemblies @('System.dll','System.Core.dll')

$job=$null;$clock=[Diagnostics.Stopwatch]::StartNew()
try{
    $job=New-Object WorkDeskRepairJob
    $job.VerifyLimits()
    $rng=[Security.Cryptography.RandomNumberGenerator]::Create();$buf=New-Object byte[] 32
    try{$rng.GetBytes($buf)}finally{$rng.Dispose()}
    $token=(-join ($buf|ForEach-Object {$_.ToString('x2')}));[Array]::Clear($buf,0,$buf.Length)
    $environment=[string[]]@('SystemRoot=C:\Windows','WINDIR=C:\Windows','PATH=C:\Windows\System32',('LOCALAPPDATA='+$root+'\config'),('APPDATA='+$root+'\config'),('USERPROFILE='+$source.profile),('TEMP='+$root+'\tmp'),('TMP='+$root+'\tmp'),'NO_COLOR=1',('WORKDESK_CONTROL_TOKEN='+$token))
    $helperPid=$job.Start($node,('"'+$cloneHost+'"'),$probe,$environment)
    $report.hostPid=$helperPid

    $stdout=''
    while($clock.ElapsedMilliseconds -lt $BudgetMs){
        foreach($o in $job.Output()){ if($o.Name -ceq 'stdout-0'){ $stdout=[string]$o.Text } }
        if($stdout.Contains('host-budget-v5-listener.json')){ $report.listenerFrameSeen=$true; break }
        if($job.RootExited([uint32]$helperPid)){ break }
        Start-Sleep -Milliseconds 10
    }
    $report.listenerAtMs=$clock.ElapsedMilliseconds

    # Let the conhost helper attach, as it does in a real run.
    $null=$job.Observe($clock,1800000)
    Start-Sleep -Milliseconds 400
    $null=$job.Observe($clock,1800000)

    foreach($m in $job.Members){
        $isHelper = ($m.Pid -eq $helperPid) -and $m.AssignedBeforeResume -and ($m.Image -ieq $nodeImage)
        $isChrome = ($m.Image -ieq $chrome)
        $conhostRegex = '(?i)^\\\?\\\C:\Windows\system32\conhost\.exe (0x4|0xffffffff -ForceV1)$'
        $isConhostShape = ($m.Image -ieq 'C:\Windows\System32\conhost.exe')
        $conhostMatch = [bool]($m.CommandLine -match $conhostRegex)
        $branch = if($isHelper){'helper'} elseif($isChrome){'chrome'} elseif($isConhostShape -and $conhostMatch){'conhost'} else {'UNMATCHED'}

        $entry=[ordered]@{
            pid=$m.Pid
            image=$m.Image
            argumentCount=@($m.Arguments).Count
            branch=$branch
            assignedBeforeResume=$m.AssignedBeforeResume
            conhostShape=$isConhostShape
            conhostCommandLineMatchesPattern=$conhostMatch
        }
        if($branch -eq 'UNMATCHED'){
            # Why it failed, without echoing the command line itself.
            $entry['commandLineLength']=[string]$m.CommandLine | ForEach-Object { $_.Length }
            $entry['imageBaseName']=Split-Path -Leaf ([string]$m.Image) -ErrorAction SilentlyContinue
            $report.unmatched+=,[ordered]@{pid=$m.Pid;image=$m.Image}
        }
        if($isConhostShape){
            try{ $entry['conhostHashMatchesExpected']=((Get-FileHash -LiteralPath $m.Image -Algorithm SHA256).Hash.ToLowerInvariant() -ceq $expectedConhostHash) }catch{ $entry['conhostHashMatchesExpected']='hash-unreadable' }
        }
        $report.members+=,$entry
    }
    $report.observedMembers=$job.Members.Count
} catch {
    $report.failureType=$_.Exception.GetType().FullName
    $report.failure=$_.Exception.Message.Substring(0,[Math]::Min(200,$_.Exception.Message.Length))
} finally {
    if($job){
        try{ if(-not $job.AwaitEmpty(5000,'v21-close')){$job.Force()}; if($job.AwaitEmpty(5000,'v21-forced')){$job.VerifyCleanup()} }catch{}
        try{$job.Dispose()}catch{}
    }
    Start-Sleep -Milliseconds 300
    $report.listenersAfterCleanup=@(Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue).Count
    $report.cleanup=$(if($report.listenersAfterCleanup -eq 0){'VERIFIED'}else{'FAILED'})
    $report.unmatchedCount=@($report.unmatched).Count
    [IO.File]::WriteAllText((Join-Path $scriptHome 'classify-member-v21.json'),($report|ConvertTo-Json -Depth 8),$utf8)
    Remove-Item -LiteralPath $work -Recurse -Force -ErrorAction SilentlyContinue
    Remove-Item -LiteralPath $cloneSelection -Force -ErrorAction SilentlyContinue
    Remove-Item -LiteralPath $cloneHost -Force -ErrorAction SilentlyContinue
}
$report|ConvertTo-Json -Depth 6 -Compress
