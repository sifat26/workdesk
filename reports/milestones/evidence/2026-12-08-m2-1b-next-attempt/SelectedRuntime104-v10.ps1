param([ValidateSet('Check')][string]$Mode='Check')
$ErrorActionPreference='Stop';Set-StrictMode -Version 2.0
$here=Split-Path -Parent $MyInvocation.MyCommand.Path
. (Join-Path $here 'Runtime104-v10.ps1')
$root='C:\Users\sifat\AppData\Local\Temp\workdesk-m2-1b-browser-0af24d4f-aa30-4657-bfc1-134a9784efbf'
$runner=Join-Path $here 'runner-0af24d4f-aa30-4657-bfc1-134a9784efbf'
$hostSource=Join-Path $here 'Host.control-v9.mjs'
$fixtureRecord=Get-Content (Join-Path $root 'evidence\fixtures104-v10.json') -Raw|ConvertFrom-Json
foreach($file in $fixtureRecord.files) {
    $original=Join-Path $root ('probe\extension-'+$file.variant+'\'+$file.name)
    $selected=Join-Path $root ('probe\extension-broker104-'+$file.variant+'\'+$file.name)
    if((Get-FileHash $original).Hash.ToLowerInvariant() -cne $file.originalSha256 -or (Get-FileHash $selected).Hash.ToLowerInvariant() -cne $file.newSha256){throw 'Fixture selection/hash changed'}
}
$native=Join-Path $runner 'Job.error5-diagnostic-v1.cs'
$node='C:\nvm4w\nodejs\node.exe'
if((Get-FileHash $native).Hash.ToLowerInvariant() -cne 'dbedb160f90df9044734c7d4ac6e1ae4cca3b9602a21b69c45f6a2e930f5c559' -or (Get-FileHash $node).Hash.ToLowerInvariant() -cne 'b3094d0b49f9ad602262a9921551737bb97637c05dd357a06ae98188d7290aa3'){throw 'Native or Node identity changed'}
Add-Type -Path $native
$policy=New-Object 'Collections.Generic.Dictionary[string,long]'
foreach($x in @(@('control-budget-v5\request.json',2048),@('control-budget-v5\completed.json',2048),@('host-budget-v5-listener.json',1024),@('host-budget-v5-closed.json',65536),@('selected-checks-v10.json',16384),@('selected-emergency-v10.json',1024))){$policy.Add($x[0],[long]$x[1])}
$callbacks=New-Object WorkDeskWriterCallbacksV5
$broker=[WorkDeskBrokerV5]::new($here,$policy,88064L,'selected-emergency-v10.json',[string[]]@('selected-checks-v10.json','host-budget-v5-closed.json'),[WorkDeskRawV5]::Reader(),$callbacks.StopOwned(),'composition104-v10-')
$job=$null;$pipe=$null;$result=[ordered]@{runId=$fixtureRecord.runId;outcome='BLOCKED';failure=$null;cleanup='NOT RUN';browserStarted=$false;pid15348Cause='UNRESOLVED'}
try {
    $broker.RequireFullReservation()
    $broker.ReserveControls([string[]]@('control-budget-v5\request.json','control-budget-v5\completed.json'))
    $pipe=New-ControlPipeV8 $broker
    $random=New-Object byte[] 32;$rng=[Security.Cryptography.RandomNumberGenerator]::Create();try{$rng.GetBytes($random)}finally{$rng.Dispose()}
    $token=([BitConverter]::ToString($random)).Replace('-','').ToLowerInvariant();[Array]::Clear($random,0,$random.Length)
    $environment=[string[]]@('SystemRoot=C:\Windows','WINDIR=C:\Windows','PATH=C:\Windows\System32','NO_COLOR=1',('WORKDESK_CONTROL_TOKEN='+$token),'WORKDESK_CONTROL_ORIGINS=["chrome-extension://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"]')
    $job=New-Object WorkDeskRepairJob;$callbacks.Attach($job)
    $hostPid=$job.Start($node,('"'+$hostSource+'"'),$here,$environment)
    $clock=[Diagnostics.Stopwatch]::StartNew();$frames=@{offset=0};$listener=$null
    while(-not $listener) {
        if($clock.ElapsedMilliseconds -gt 10000 -or $job.RootExited($hostPid)){throw 'Selected host readiness failed'}
        foreach($output in $job.Output()) {
            if($output.Name -ceq 'stdout-0') {
                Receive-HostEvidenceV5 $broker $output.Text $frames
                if($output.Text.Contains("`n")){$frame=($output.Text.Split("`n")[0]|ConvertFrom-Json);$listener=$frame.text|ConvertFrom-Json}
            }
        }
        Start-Sleep -Milliseconds 10
    }
    if($listener.pid -ne $hostPid -or $listener.host -cne '127.0.0.1'){throw 'Selected listener ownership mismatch'}
    $endpoint='http://127.0.0.1:'+$listener.port+'/'
    $clientPid=$job.Start($node,('"'+(Join-Path $here 'Check-SelectedControllers104-v10.mjs')+'"'),$here,[string[]]($environment+('WORKDESK_TEST_ENDPOINT='+$endpoint)))
    $wait=[Diagnostics.Stopwatch]::StartNew()
    while(-not $job.RootExited($clientPid)){if($wait.ElapsedMilliseconds -gt 15000){throw 'Selected composition deadline'};Start-Sleep -Milliseconds 20}
    $clientOutput=@($job.Output()|Where-Object Name -ceq 'stdout-2')[0].Text
    if(-not $clientOutput){throw ('Selected controller test failed: '+(@($job.Output()|Where-Object Name -ceq 'stderr-3')[0].Text))}
    $result.controllers=$clientOutput|ConvertFrom-Json
    if($result.controllers.outcome -cne 'PASS'){throw 'Controller composition failed'}
    $result.selectedHost='Host.control-v9.mjs';$result.fixtureVariants=@('extension-broker104-normal','extension-broker104-no-rng','extension-broker104-no-wasm')
    $result.controlRecord=Get-Content (Join-Path $here 'composition104-v10-control-budget-v5--completed.json') -Raw|ConvertFrom-Json
    if($result.controlRecord.status -cne 'pass'){throw 'Completion not saved by shared broker'}
    $result.outcome='PASS'
} catch {$result.failure=$_.Exception.ToString()}
finally {
    $token=$null;$environment=$null
    if($pipe){$pipe.Dispose();if($pipe.Failure){$result.outcome='BLOCKED';$result.failure=$pipe.Failure}}
    if($job) {
        $result.identities=@($job.Members|Select-Object Pid,Creation)
        $job.Force();if(-not $job.AwaitEmpty(5000,'selected-composition-close')){throw 'Owned composition did not close'};$job.VerifyCleanup();$job.Dispose()
        $result.pipes=@($job.Output()|Select-Object Name,Bytes,Eof,Closed,Completed,ReaderError)
        if(@($result.pipes|Where-Object {-not $_.Closed -or -not $_.Completed -or -not $_.Eof -or $_.ReaderError}).Count){throw 'Selected pipe closure failed'}
        $result.cleanup='VERIFIED'
    }
    Write-WriterJsonV5 $broker 'selected-checks-v10.json' $result -Closure
    $broker.Dispose()
}
[pscustomobject]@{outcome=$result.outcome;cleanup=$result.cleanup;failure=$result.failure}|ConvertTo-Json -Compress
if($result.outcome -cne 'PASS'){exit 1}
