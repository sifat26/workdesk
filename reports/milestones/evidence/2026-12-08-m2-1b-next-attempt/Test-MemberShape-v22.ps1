# v22: name WHY Classify rejects the owned member, without throwing and without
# a browser attempt. No one-shot identity is consumed (throwaway temp session).
#
# Method:
#   1. start the real owned host through the real WorkDeskRepairJob
#   2. drive Observe() repeatedly so the job populates Members (Track adds there)
#   3. for every member, evaluate each Classify predicate in isolation and report
#      which branch it lands in, plus the exact failing sub-condition for the
#      console branch
#
# Privacy: no command line text, no argv text, no capability is written. Only
# lengths, hashes, leaf names and booleans.
param([int]$BudgetMs=12000,[int]$ObserveRounds=6)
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

$source=Get-Content (Join-Path $scriptHome 'browser104-v19-selection.json') -Raw|ConvertFrom-Json
$work=Join-Path $env:TEMP ('workdesk-m2-1b-v22-'+[guid]::NewGuid().ToString('N').Substring(0,8))
$null=New-Item -ItemType Directory -Path $work
$session=Join-Path $work 'session'
$null=New-Item -ItemType Directory -Path $session

$tag=[guid]::NewGuid().ToString('N').Substring(0,6)
$cloneSelection=Join-Path $scriptHome ('browser104-v22-selection-'+$tag+'.json')
$cloneHost=Join-Path $scriptHome ('Host.v22-probe-'+$tag+'.mjs')
$clone=[ordered]@{runId=$source.runId;profile=$source.profile;session=$session;fixtures=$source.fixtures;sidecars=$source.sidecars}
[IO.File]::WriteAllText($cloneSelection,($clone|ConvertTo-Json -Depth 12 -Compress),$utf8)
$hostSrc=[IO.File]::ReadAllText((Join-Path $scriptHome 'Host.browser104-v19.mjs'))
$replacement='"'+($cloneSelection -replace '\\','\\\\')+'"'
[IO.File]::WriteAllText($cloneHost,$hostSrc.Replace("join(home,'browser104-v19-selection.json')",$replacement),$utf8)

$report=[ordered]@{
    mode='member-shape-v22';port=$port
    listenerFrameSeen=$false;listenerAtMs=$null;hostPid=$null
    observeRounds=0;memberCount=0;members=@()
    originalConsolePattern=([IO.File]::ReadAllLines((Join-Path $scriptHome 'Browser.integrated-v6.ps1')) | Where-Object { $_ -match "conhost\.exe" -and $_ -match "0x4" } | Select-Object -First 1) -replace '\s+',' '
    cleanup='NOT RUN'
}
if(@(Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue).Count){throw 'Port 14795 occupied before v22'}
Add-Type -TypeDefinition ([IO.File]::ReadAllText((Join-Path $runner 'Job.error5-diagnostic-v1.cs'))) -ReferencedAssemblies @('System.dll','System.Core.dll')

$job=$null;$clock=[Diagnostics.Stopwatch]::StartNew()
try{
    $job=New-Object WorkDeskRepairJob
    $job.VerifyLimits()
    $rng=[Security.Cryptography.RandomNumberGenerator]::Create();$buf=New-Object byte[] 32
    try{$rng.GetBytes($buf)}finally{$rng.Dispose()}
    $token=(-join ($buf|ForEach-Object {$_.ToString('x2')}));[Array]::Clear($buf,0,$buf.Length)
    $environment=[string[]]@('SystemRoot=C:\Windows','WINDIR=C:\Windows','PATH=C:\Windows\System32',('LOCALAPPDATA='+$root+'\config'),('APPDATA='+$root+'\config'),('USERPROFILE='+$source.profile),('TEMP='+$root+'\tmp'),('TMP='+$root+'\tmp'),'NO_COLOR=1',('WORKDESK_CONTROL_TOKEN='+$token))
    $hostPid=$job.Start($node,('"'+$cloneHost+'"'),$probe,$environment)
    $report.hostPid=$hostPid

    # Wait for the listener frame (proves the host is up), then keep observing so
    # Track() populates Members.
    $stdout=''
    while($clock.ElapsedMilliseconds -lt $BudgetMs){
        foreach($o in $job.Output()){ if($o.Name -ceq 'stdout-0'){ $stdout=[string]$o.Text } }
        if($stdout.Contains('host-budget-v5-listener.json')){ $report.listenerFrameSeen=$true; break }
        if($job.RootExited([uint32]$hostPid)){ break }
        Start-Sleep -Milliseconds 10
    }
    $report.listenerAtMs=$clock.ElapsedMilliseconds

    for($r=0;$r -lt $ObserveRounds;$r++){
        $null=$job.Observe($clock,1800000)
        $report.observeRounds=$r+1
        if($job.Members.Count -gt 0){ Start-Sleep -Milliseconds 250 }
    }
    # One last observe so the newest members are tracked.
    $null=$job.Observe($clock,1800000)
    $report.memberCount=$job.Members.Count

    foreach($m in $job.Members){
        $args_=@($m.Arguments)
        $isHelper = ($m.Pid -eq $hostPid) -and $m.AssignedBeforeResume -and ($m.Image -ieq $nodeImage)
        $isChrome = ($m.Image -ieq $chrome)
        $isConhostImage = ($m.Image -ieq 'C:\Windows\System32\conhost.exe')

        $entry=[ordered]@{
            pid=$m.Pid
            parentPid=$m.ParentPid
            imageLeaf=(Split-Path -Leaf ([string]$m.Image))
            argumentCount=$args_.Count
            assignedBeforeResume=[bool]$m.AssignedBeforeResume
            isHelperShape=$isHelper
            isChromeShape=$isChrome
            isConhostImage=$isConhostImage
        }

        # Ground-truth console assertions, evaluated individually.
        if($isConhostImage){
            $h=$null
            try{ $h=(Get-FileHash -LiteralPath $m.Image -Algorithm SHA256).Hash.ToLowerInvariant() }catch{ $h='unreadable' }
            $entry.imageHashMatchesExpected = ($h -ceq $expectedConhostHash)
            $entry.imageHashActual = $h
            try{
                $sig=Get-AuthenticodeSignature -LiteralPath $m.Image
                $entry.signatureStatus=[string]$sig.Status
                $entry.signatureSubject=[string]$sig.SignerCertificate.Subject
            }catch{
                $entry.signatureStatus='unreadable'
            }
            # Does the argv look like a conhost child at all?
            $entry.argvHasConsoleFlag=[bool](@($args_ | Where-Object { $_ -match '^(0x4|0xffffffff|0xffffffff -ForceV1)$' }).Count)
            $entry.argvFlagCount=@($args_ | Where-Object { $_ -match '^-' }).Count
            $entry.arg0Leaf=$(if($args_.Count){ Split-Path -Leaf ([string]$args_[0]) }else{''})
        }

        # Which branch would Classify take? (mirrors the v19 logic, non-throwing)
        $parents=@($job.Members | Where-Object { $_.Pid -eq $m.ParentPid -and [uint64]$_.Creation -le [uint64]$m.Creation })
        $entry.parentCount=$parents.Count
        $entry.branch=$(if($isHelper){'helper'}elseif($isChrome){'chrome'}elseif($isConhostImage){'console'}else{'unmatched'})
        $entry.wouldBeClassifiedInV19 = ($isHelper -or $isChrome -or $isConhostImage -or ($m.AssignedBeforeResume -and $parents.Count -eq 1))

        $report.members+=,$entry
    }
} catch {
    $report.failureType=$_.Exception.GetType().FullName
    $report.failure=$_.Exception.Message.Substring(0,[Math]::Min(200,$_.Exception.Message.Length))
} finally {
    if($job){
        try{ if(-not $job.AwaitEmpty(5000,'v22-close')){$job.Force()}; if($job.AwaitEmpty(5000,'v22-forced')){$job.VerifyCleanup()} }catch{}
        try{$job.Dispose()}catch{}
    }
    Start-Sleep -Milliseconds 300
    $report.listenersAfterCleanup=@(Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue).Count
    $report.cleanup=$(if($report.listenersAfterCleanup -eq 0){'VERIFIED'}else{'FAILED'})
    [IO.File]::WriteAllText((Join-Path $scriptHome 'member-shape-v22.json'),($report|ConvertTo-Json -Depth 8),$utf8)
    Remove-Item -LiteralPath $work -Recurse -Force -ErrorAction SilentlyContinue
    Remove-Item -LiteralPath $cloneSelection -Force -ErrorAction SilentlyContinue
    Remove-Item -LiteralPath $cloneHost -Force -ErrorAction SilentlyContinue
}
$report|ConvertTo-Json -Depth 6 -Compress
