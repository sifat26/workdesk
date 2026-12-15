param([Parameter(Mandatory=$true)][string]$CommandId,[ValidateSet('Verify')][string]$Mode='Verify')


$ErrorActionPreference='Stop'; Set-StrictMode -Version 2.0
# Chrome remains unavailable through this no-browser entry point.
$brokerHome=Split-Path -Parent $MyInvocation.MyCommand.Path
$here=Join-Path $brokerHome 'runner-0af24d4f-aa30-4657-bfc1-134a9784efbf'
$session=$brokerHome
. (Join-Path $brokerHome 'WriterRuntime-v6.ps1')
$callbacks=New-Object WorkDeskWriterCallbacksV5
$Broker=New-IntegratedSessionV5 $callbacks.StopOwned()
trap {if($Broker){$Broker.Stop('runner-failure');$Broker.Dispose()};throw}
$Broker.RequireFullReservation()
$hostFrames=@{offset=0}
$run='0af24d4f-aa30-4657-bfc1-134a9784efbf'; $root='C:\Users\sifat\AppData\Local\Temp\workdesk-m2-1b-browser-0af24d4f-aa30-4657-bfc1-134a9784efbf'
$probe=Join-Path $root 'probe'; $control=Join-Path $brokerHome 'control-budget-v5'; $profile=Join-Path $root 'profile'; $runtimeEvidence=Join-Path $root 'evidence'



$utf8=New-Object Text.UTF8Encoding($false); $clock=[Diagnostics.Stopwatch]::StartNew()
$result=[ordered]@{version=1;runId=$run;commandId=$CommandId;sourceSha256=(Get-FileHash -LiteralPath $MyInvocation.MyCommand.Path).Hash.ToLowerInvariant();mode=$Mode;outcome='BLOCKED';acceptance='NOT RUN';failure=$null;secondaryFailures=@();browserStarted=$false;cryptoCasesCredited=0;normalCases=0;failureCases=0;cleanup='NOT RUN';handlesClosed=$false;ownedListeners=$null;browser=$null;port=$null;members=@();events=@();bridges=@();pipes=@();peakJobPrivateCommitBytes=0;preflight=$null;reuse=$null}
$job=$null;$bridge=$null;$operator=$null;$helperPid=0;$chromePid=0;$port=0;$graceful=$false;$bridgeRuns=@();$resources=New-Object 'Collections.Generic.List[IDisposable]'
function Hash([string]$path) {(Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash.ToLowerInvariant()}
function Save([string]$name,$value) {
    Write-WriterJsonV5 -Broker $Broker -Name $name -Value $value -Closure:($name -cin @('browser-budget-v5-result.json','browser-budget-v5-verify.json'))
}
function Cases {
    $normal=@('context','ready-constants','secure-rng-clear','aead-aad','aead-no-aad','argon-tv0','argon-tv20','argon-tv21','alter-key','alter-aad','alter-nonce','alter-ciphertext','alter-tag','truncate-0','truncate-15','truncate-129','key-31','key-33','nonce-23','nonce-25','salt-15','salt-17','ops-0','mem-0','alg-99','output-1','wrong-password-salt','empty-binary')
    $values=@('host-initial-ready','bridge-handshake','mv3-initial-ready','mv3-initial-no-rng','mv3-initial-no-wasm','mv3-lock')
    foreach($context in @('page','dedicated','mv3')){
        $values+=@(($context+'-ready'),($context+'-fault-ready'),($context+'-group'),($context+'-missing-rng'),($context+'-wasm-csp'),($context+'-provider-failure'))
        foreach($case in $normal){$values+=,($context+'-'+$case)}
    }
    foreach($mode in @('debugger','explicit','natural')){foreach($phase in @('begin','wake','kat')){$values+=,('mv3-'+$mode+'-'+$phase)}}
    $values+=@('dedicated-reset-begin','dedicated-reset-wake')
    if($values.Count -ne 119 -or @($values | Sort-Object -Unique).Count -ne $values.Count){throw 'Finite case allowlist changed'}
    [string[]]$values
}
function Classify {
    foreach($member in $job.Members){
        if($member.Role -cne 'unclassified'){continue}
        if($member.Pid -eq $helperPid -and $member.AssignedBeforeResume -and $member.Image -ieq $nodeImage){
            if(($member.Arguments -join '|') -cne ($node+'|'+$hostScript)){throw 'HTTP root native argument mismatch'}
            $member.Role='declared-loopback-static-helper'
        } elseif($member.Image -ieq $chrome){
            if((Hash $member.Image) -cne $chromeHash){throw 'Owned Chrome image changed'}
            if($member.Pid -eq $chromePid){
                if(-not $member.AssignedBeforeResume -or ($member.Arguments -join '|') -cne ($chrome+'|--user-data-dir='+$profile+'|--no-first-run|--no-default-browser-check|chrome://extensions/|http://127.0.0.1:'+$port+'/page.html')){throw 'Chrome root assignment/argument mismatch'}
                $member.Role='declared-disposable-chrome-root'
            } else {
                $parents=@($job.Members | Where-Object {$_.Pid -eq $member.ParentPid -and [uint64]$_.Creation -le [uint64]$member.Creation -and $_.Image -ieq $chrome})
                if($parents.Count -ne 1 -or @($member.Arguments | Where-Object {$_ -match '^--type=(renderer|gpu-process|utility|crashpad-handler|watcher)$'}).Count -ne 1){throw 'Unidentified native Chrome descendant'}
                $member.Role='creation-and-parent-verified-same-chrome-image-descendant'
            }
        } elseif($member.Image -ieq 'C:\Windows\System32\conhost.exe'){
            # v20 (approved option 2): the exact image hash is a RECORDED
            # OBSERVATION, not a gate. A Windows servicing update rewrites
            # conhost.exe, so byte-equality on an OS binary re-breaks every run
            # without adding assurance the signature check below does not give.
            # Identity remains enforced by: signature == Valid with signer
            # CN=Microsoft Windows, and exactly one creation-ordered owned parent.
            $consoleHash = 'hash-unreadable'
            try { if($member.Image){ $consoleHash = (Hash $member.Image) } } catch { }
            $consoleVersion = ''
            try { if($member.Image){ $consoleVersion = [string]([IO.FileVersionInfo]::GetVersionInfo([string]$member.Image)).FileVersion } } catch { }
            $consoleRecord = [ordered]@{
                pid            = $member.Pid
                imageName      = (Split-Path -Leaf ([string]$member.Image))
                imageHash      = $consoleHash
                imageVersion   = $consoleVersion
                expectedHash   = '0afce92d925a7ef2ae27c088e9416c52c762979c9ceb8dfca46371afa8c6bd83'
                hashMatchesPin = ($consoleHash -ceq '0afce92d925a7ef2ae27c088e9416c52c762979c9ceb8dfca46371afa8c6bd83')
                gate           = 'signature-and-single-parent'
            }
            if(-not $script:consoleObservations){ $script:consoleObservations = New-Object 'Collections.ArrayList' }
            $null = $script:consoleObservations.Add($consoleRecord)
            $signature=Get-AuthenticodeSignature -LiteralPath $member.Image
            if($signature.Status -ne 'Valid' -or $signature.SignerCertificate.Subject -notlike 'CN=Microsoft Windows,*' -or @($job.Members | Where-Object {$_.Pid -eq $member.ParentPid -and [uint64]$_.Creation -le [uint64]$member.Creation}).Count -ne 1){throw 'Unidentified native console ownership/signer'}
            $member.Role='natively-identified-owned-console'
        } else {
            # v19 fix: no bare-string throw and no member dump (a command line can
            # carry operator data). Record bounded structure, then decide by
            # ownership: an owned, creation-verified member is classified and
            # retained for review; only an unowned shape aborts the run.
            $imageHash = 'hash-unreadable'
            try { if($member.Image){ $imageHash = (Hash $member.Image) } } catch { }
            $flagArguments = @($member.Arguments | Where-Object { $_ -match '^--' } | Select-Object -First 4)
            $record = [ordered]@{
                pid                  = $member.Pid
                parentPid            = $member.ParentPid
                imageName            = (Split-Path -Leaf ([string]$member.Image))
                imageHash            = $imageHash
                argumentCount        = @($member.Arguments).Count
                flagArguments        = @($flagArguments)
                commandLineChars     = ([string]$member.CommandLine).Length
                assignedBeforeResume = [bool]$member.AssignedBeforeResume
            }
            if(-not $script:classifyUnmatched){ $script:classifyUnmatched = New-Object 'Collections.ArrayList' }
            $null = $script:classifyUnmatched.Add($record)
            $parents = @($job.Members | Where-Object { $_.Pid -eq $member.ParentPid -and [uint64]$_.Creation -le [uint64]$member.Creation })
            if(-not $member.AssignedBeforeResume -or $parents.Count -ne 1){ throw 'Unowned native member shape' }
            $member.Role = 'unrecognised-owned-member'
        }
    }
}
function Observe {
    foreach($pipe in $job.Output()) {if($pipe.Name -ceq 'stdout-0'){Receive-HostEvidenceV5 $Broker $pipe.Text $hostFrames}}
    $current=$job.Observe($clock,1800000); Classify
    if($job.Members.Count -gt 128 -or $job.Events.Count -gt 2048){throw 'Retained process/event evidence bound exceeded'}
    if($operator -and $operator.Failure){throw $operator.Failure}
    if($bridge -and $bridge.Failure){throw $bridge.Failure}
    if($clock.ElapsedMilliseconds -ge 1800000){throw '30-minute owned runtime expired'}
    $current
}
function BridgeSnapshot([string]$name) {
    [pscustomobject]@{name=$name;failure=$bridge.Failure;acknowledged=$bridge.Acknowledged;completed=$bridge.Completed;events=$bridge.Events;elapsedMilliseconds=$bridge.ElapsedMilliseconds}
}
function Set-Variant([string]$variant) {
    $bridge.VerifyIdle()
    if(@($bridge.Events | Where-Object {$_.Name -ceq 'completion-before-deadline' -and $_.CaseId -ceq 'bridge-handshake'}).Count -lt 1 -and $script:bridgeRuns.Count -eq 0){throw 'Real browser grant/handshake prerequisite has not passed'}
    $settle=[Diagnostics.Stopwatch]::StartNew();$bridge.StopWithin($settle)
    $script:bridgeRuns+=,(BridgeSnapshot $script:bridgeName)
    foreach($name in @('request.json','armed.json','completed.json')){$Broker.WriteControl(('control-budget-v5\'+$name),[byte[]]@())}
    $script:bridge=[WorkDeskDeadlineBridge]::new($control,$run,$marker,[string[]](Cases),$job,$Broker.ControlWriter('control-budget-v5\'),[WorkDeskWriterCallbacksV5]::ResultWriter($Broker))
    $script:bridgeName=$variant
    if($variant -ceq 'normal'){$bridge.PrearmReadiness('mv3-initial-ready')}else{$bridge.PrearmFaultReadiness('mv3-initial-'+$variant)}
    $bridge.Start()
    $operator.Status('ARMED '+$variant+'. Ten seconds includes manual Load unpacked, opening mv3-budget-v5.html, granting the control directory and Initial MV3 readiness. Fault scope is fifteen seconds. Timeout stops the owned run.')
}
$candidateLeases=New-Object 'Collections.Generic.List[IDisposable]'
Open-IntegratedSourcesV5 $candidateLeases
try {
    $guardPath=Join-Path $here 'CandidateGuard-v3.ps1'
    if((Get-Item $guardPath -Force).Attributes -band [IO.FileAttributes]::ReparsePoint){throw 'Guard reparse point'}
    $candidateLeases.Add([IO.File]::Open($guardPath,[IO.FileMode]::Open,[IO.FileAccess]::Read,[IO.FileShare]::Read))
    if((Hash $guardPath) -cne '1d81e5e8467f6661164c7583051b8523ce0c5c64d4887ef37998b31a782180ba'){throw 'Guard identity changed'}
    . $guardPath
    if($here -cne 'G:\WorkDesk_Project\reports\milestones\evidence\2026-12-08-m2-1b-next-attempt\runner-0af24d4f-aa30-4657-bfc1-134a9784efbf' -or $run -cne '0af24d4f-aa30-4657-bfc1-134a9784efbf' -or $root -cne 'C:\Users\sifat\AppData\Local\Temp\workdesk-m2-1b-browser-0af24d4f-aa30-4657-bfc1-134a9784efbf'){throw 'Candidate run/path mismatch'}
    Open-CandidateSource (Join-Path $here 'server.fixed-v1.mjs') 'G:\WorkDesk_Project\reports\milestones\evidence\2026-12-08-m2-1b-next-attempt\runner-0af24d4f-aa30-4657-bfc1-134a9784efbf\server.fixed-v1.mjs' 'eaa3081cc350a0cf7a7a248b1562106f9f5c2e497f2382a3892adacd41d0a6b0' $candidateLeases
    Open-CandidateSource (Join-Path $here 'asset-manifest.fixed-v1.json') 'G:\WorkDesk_Project\reports\milestones\evidence\2026-12-08-m2-1b-next-attempt\runner-0af24d4f-aa30-4657-bfc1-134a9784efbf\asset-manifest.fixed-v1.json' '498a5a5d22318101158118c7e421506fc024a7c86881b271970b0493fa5126eb' $candidateLeases
    Open-CandidateSource (Join-Path $here 'Assert-HostReady-v1.ps1') 'G:\WorkDesk_Project\reports\milestones\evidence\2026-12-08-m2-1b-next-attempt\runner-0af24d4f-aa30-4657-bfc1-134a9784efbf\Assert-HostReady-v1.ps1' '2d4800740af91e34eb5a48c7a92a239153720c558315a2c1991103fcaa848752' $candidateLeases
    Open-CandidateSource (Join-Path $here 'SupervisorCleanup.repair-v1.ps1') 'G:\WorkDesk_Project\reports\milestones\evidence\2026-12-08-m2-1b-next-attempt\runner-0af24d4f-aa30-4657-bfc1-134a9784efbf\SupervisorCleanup.repair-v1.ps1' 'edf1504dfa4d93a820a94924ab118f38bd4be8eef3ac6f8479dac8b98855e7f4' $candidateLeases
    Open-CandidateSource (Join-Path $here 'Job.repaired.cs') 'G:\WorkDesk_Project\reports\milestones\evidence\2026-12-08-m2-1b-next-attempt\runner-0af24d4f-aa30-4657-bfc1-134a9784efbf\Job.repaired.cs' 'ca73f02b033066b05b4eeceded3d6acb51df84227a1b52e7281c310fd5dd8a04' $candidateLeases
    Open-CandidateSource (Join-Path $here 'Deadline.cs') 'G:\WorkDesk_Project\reports\milestones\evidence\2026-12-08-m2-1b-next-attempt\runner-0af24d4f-aa30-4657-bfc1-134a9784efbf\Deadline.cs' '5dc50ab9499949202b2ce735bf99672abddec10efea609f727ff4507f4dfdbdf' $candidateLeases
    Open-CandidateSource (Join-Path $here 'Operator.cs') 'G:\WorkDesk_Project\reports\milestones\evidence\2026-12-08-m2-1b-next-attempt\runner-0af24d4f-aa30-4657-bfc1-134a9784efbf\Operator.cs' '47d1a0ba30f719e85718cd2130bb10c15f04faa0df88393685d9690dc38d7573' $candidateLeases
    Open-CandidateSource (Join-Path $here 'SocketOwnership.cs') 'G:\WorkDesk_Project\reports\milestones\evidence\2026-12-08-m2-1b-next-attempt\runner-0af24d4f-aa30-4657-bfc1-134a9784efbf\SocketOwnership.cs' '4c42223953728f2a56a3db372d91a819e4abd84d4e43b769c6ef63a8fbc2c875' $candidateLeases
    Open-CandidateSource (Join-Path $here 'Verify-Workspace.candidate-v3.ps1') 'G:\WorkDesk_Project\reports\milestones\evidence\2026-12-08-m2-1b-next-attempt\runner-0af24d4f-aa30-4657-bfc1-134a9784efbf\Verify-Workspace.candidate-v3.ps1' 'd99ff5fa08503183fa64e21c22542e862500c31e0fbf2552e0cfb82ef6e3fa2d' $candidateLeases
    Open-CandidateSource (Join-Path $here 'WorkspaceManifest.json') 'G:\WorkDesk_Project\reports\milestones\evidence\2026-12-08-m2-1b-next-attempt\runner-0af24d4f-aa30-4657-bfc1-134a9784efbf\WorkspaceManifest.json' '5c63b249fe244fb2d49e777fc44de44e6aa78eaa4ea961e9871830a6b29a02cc' $candidateLeases
    Open-CandidateSource (Join-Path $here 'ReadOnlyProcess.cs') 'G:\WorkDesk_Project\reports\milestones\evidence\2026-12-08-m2-1b-next-attempt\runner-0af24d4f-aa30-4657-bfc1-134a9784efbf\ReadOnlyProcess.cs' '69bd2fd74f7fe011c247411aae775dfbecde4cf0c2dce5522c0909eb9e26d013' $candidateLeases
    Open-CandidateSource (Join-Path $here 'NoFollow.cs') 'G:\WorkDesk_Project\reports\milestones\evidence\2026-12-08-m2-1b-next-attempt\runner-0af24d4f-aa30-4657-bfc1-134a9784efbf\NoFollow.cs' '41b92f9b44001d82ff8c26ec0024aa288fea4694803d5ace23dd392a7f0cc441' $candidateLeases
    if((Hash (Join-Path $root 'ownership.json')) -cne 'dcf12d0761db75d18f687e261510a10e5454e3c6732e6c2de7bf38d39fbf880e'){throw 'Candidate owner changed'}
    . (Join-Path $brokerHome 'SupervisorCleanup.budget-v5.ps1')
    . (Join-Path $here 'Assert-HostReady-v1.ps1')
    if(Test-Path $control){throw 'Versioned control already exists; no overwrite or replay'}
    foreach($name in @('browser-budget-v5-result.json','browser-budget-v5-ready.json','host-budget-v5-listener.json','host-budget-v5-stop','host-budget-v5-closed.json')){if(Test-Path (Join-Path $here $name)){throw ('Candidate output exists: '+$name)}}
}catch{foreach($lease in $candidateLeases){$lease.Dispose()};throw}

try {
    if(($Mode -ceq 'Verify' -and $CommandId -cne 'canonical-browser-budget-v5') -or ($Mode -ceq 'Run' -and $CommandId -cne 'm2-1b-browser-budget-v5')){throw 'Invalid browser command identity'}
    $chrome='C:\Program Files\Google\Chrome\Application\chrome.exe';$chromeHash='b0e30c8a3b531dee8f5688da8dac56c8d3beef311d45ad4f304830f47dfc6ce7'
    $node='C:\nvm4w\nodejs\node.exe';$nodeImage='C:\Users\sifat\AppData\Local\nvm\v24.16.0\node.exe';$hostScript=Join-Path $brokerHome 'Host.budget-v6.mjs'
    if((Hash $node) -cne 'b3094d0b49f9ad602262a9921551737bb97637c05dd357a06ae98188d7290aa3'){throw 'Pinned Node changed'}
    $chromeLock=[IO.File]::Open($chrome,[IO.FileMode]::Open,[IO.FileAccess]::Read,[IO.FileShare]::Read);$resources.Add($chromeLock)
    $browserItem=Get-Item -LiteralPath $chrome;$signature=Get-AuthenticodeSignature -LiteralPath $chrome
    $reader=New-Object IO.BinaryReader($chromeLock);$chromeLock.Position=60;$pe=$reader.ReadInt32();$chromeLock.Position=$pe+4;$machine=$reader.ReadUInt16()
    if($browserItem.Length -ne 4264600 -or $browserItem.VersionInfo.FileVersion -cne '158.0.8127.108' -or (Hash $chrome) -cne $chromeHash -or $machine -ne 0x8664 -or $signature.Status -ne 'Valid' -or $signature.SignerCertificate.Subject -notlike 'CN=Google LLC,*'){throw 'Approved browser identity changed; target review required'}
    $result.browser=[pscustomobject]@{path=$chrome;version=$browserItem.VersionInfo.FileVersion;bytes=$browserItem.Length;sha256=$chromeHash;machine=$machine;signature=[string]$signature.Status;signer=$signature.SignerCertificate.Subject}
    $result.reuse=& (Join-Path $here 'Verify-Workspace.candidate-v3.ps1') -CommandId 'browser-static-preflight'
    if($result.reuse.outcome -cne 'PASS'){throw ('Current static reuse failed: '+$result.reuse.failure)}
    $result.preflight=& (Join-Path $here 'Verify-Workspace.candidate-v3.ps1') -CommandId 'browser-native-preflight'
    if($result.preflight.outcome -cne 'PASS' -or -not $result.preflight.reuseEligible){throw ('Fresh ownership preflight failed: '+$result.preflight.failure)}
    foreach($guardPath in @($MyInvocation.MyCommand.Path,(Join-Path $here 'Job.repaired.cs'),(Join-Path $here 'SupervisorCleanup.repair-v1.ps1'),(Join-Path $here 'Deadline.cs'),(Join-Path $here 'Operator.cs'),(Join-Path $here 'SocketOwnership.cs'),(Join-Path $here 'Verify-Workspace.candidate-v3.ps1'))){$lease=[IO.File]::Open($guardPath,[IO.FileMode]::Open,[IO.FileAccess]::Read,[IO.FileShare]::Read);$resources.Add($lease)}
    $native=Join-Path $here 'Job.repaired.cs';$deadline=Join-Path $brokerHome 'Deadline.integrated-v5.cs';$operatorSource=Join-Path $here 'Operator.cs'
    if((Hash $native) -cne 'ca73f02b033066b05b4eeceded3d6acb51df84227a1b52e7281c310fd5dd8a04' -or (Hash $deadline) -cne '80a51b47808b3ba5709800b6abc63fde309fd31bac9806ad8185a87c5a6a2da2'){throw 'Accepted containment/deadline source changed'}
    if(-not ('WorkDeskBrowserOperator' -as [type])){Add-Type -Path @($native,$deadline,$operatorSource,(Join-Path $here 'SocketOwnership.cs')) -ReferencedAssemblies @('System.dll','System.Core.dll','System.Web.Extensions.dll','System.Windows.Forms.dll','System.Drawing.dll')}
    if((Hash (Join-Path $here 'SocketOwnership.cs')) -cne '4c42223953728f2a56a3db372d91a819e4abd84d4e43b769c6ef63a8fbc2c875'){throw 'Native listener source identity changed'}
    Open-CandidateSource 'C:\Users\sifat\AppData\Local\Temp\workdesk-m2-1b-browser-0af24d4f-aa30-4657-bfc1-134a9784efbf\probe\dist-host\shared\protocol.js' 'C:\Users\sifat\AppData\Local\Temp\workdesk-m2-1b-browser-0af24d4f-aa30-4657-bfc1-134a9784efbf\probe\dist-host\shared\protocol.js' '830795516023d452bae82db59af22fcbae14ec834124451fc56576b1e2b96568' $resources
    $allowed=[string[]](Cases);$result.allowedCases=$allowed.Count
        $marker=([ordered]@{runId=$run;purpose='workdesk-m2-1b-browser-control';allocation=@{version=5;runId=$run;controlBytes=2048;transientBytes=2048;totalMaximum=3054596;funded=$true}}|ConvertTo-Json -Depth 4 -Compress)
    if(Test-Path $control){throw 'Versioned control already exists; no overwrite or replay'}
    $Broker.ReserveControls([string[]]@('control-budget-v5\ownership.json','control-budget-v5\request.json','control-budget-v5\armed.json','control-budget-v5\completed.json','control-budget-v5\transient-write-slot'))
    if(-not (Test-Path -LiteralPath $control)){
        $null=New-Item -ItemType Directory -Path $control
        $Broker.WriteControl('control-budget-v5\transient-write-slot',[byte[]]@())
        $Broker.WriteControl('control-budget-v5\ownership.json',$utf8.GetBytes($marker))
        foreach($name in @('request.json','armed.json','completed.json')){$Broker.WriteControl(('control-budget-v5\'+$name),[byte[]]@())}
    }
    if((Get-Item -LiteralPath $control -Force).Attributes -band [IO.FileAttributes]::ReparsePoint -or (Get-Content -LiteralPath (Join-Path $control 'ownership.json') -Raw) -cne $marker -or (@(Get-ChildItem -LiteralPath $control -Force | Sort-Object Name | ForEach-Object {$_.Name}) -join '|') -cne 'armed.json|completed.json|ownership.json|request.json|transient-write-slot'){throw 'Prepared control directory identity/layout changed'}
    foreach($name in @('request.json','armed.json','completed.json')){if((Get-Item -LiteralPath (Join-Path $control $name)).Length -ne 0){throw 'Unexpected preexisting control operation'}}
    if($Mode -ceq 'Verify'){$result.outcome='PASS';$result.acceptance='READY FOR OWNED RUNTIME; BROWSER NOT RUN';$result.cleanup='NO RUNTIME STARTED'}else{
        if(Test-Path -LiteralPath (Join-Path $here 'browser-budget-v5-result.json')){throw 'One-shot browser result already exists'}
        $clock.Restart();$job=New-Object WorkDeskRepairJob;$job.VerifyLimits();$callbacks.Attach($job);Install-ControllerSidecarsV5 $Broker;$capturePipe=New-CapturePipeV5 $Broker
        $script:bridgeName='site';$script:bridge=[WorkDeskDeadlineBridge]::new($control,$run,$marker,$allowed,$job,$Broker.ControlWriter('control-budget-v5\'),[WorkDeskWriterCallbacksV5]::ResultWriter($Broker))
        $bridge.PrearmReadiness('host-initial-ready');$bridge.Start()
        $environment=[string[]]@('SystemRoot=C:\Windows','WINDIR=C:\Windows','PATH=C:\nvm4w\nodejs;C:\Windows\System32',('LOCALAPPDATA='+$root+'\config'),('APPDATA='+$root+'\config'),('USERPROFILE='+$profile),('TEMP='+$root+'\tmp'),('TMP='+$root+'\tmp'),'NO_COLOR=1')
        $helperPid=$job.Start($node,('"'+$hostScript+'"'),$probe,$environment)
        do {
            $null=Observe
            if($job.RootExited($helperPid)){throw 'Loopback helper exited before readiness'}
            $listenerPath=Join-Path $brokerHome 'host-budget-v5-listener.json'
            if(Test-Path -LiteralPath $listenerPath){
                if((Get-Item -LiteralPath $listenerPath -Force).Length -gt 2048){throw 'Listener record exceeds bound'}
                $listener=Get-Content -LiteralPath $listenerPath -Raw | ConvertFrom-Json
                if($listener.pid -ne $helperPid -or $listener.host -cne '127.0.0.1' -or $listener.port -lt 1024 -or $listener.port -gt 65535){throw 'Listener identity mismatch'}
                $port=[int]$listener.port;break
            }
            Start-Sleep -Milliseconds 10
        }while($true)
        $sockets=@([WorkDeskSocketOwnership]::ForPort($port))
        if($sockets.Count -ne 1 -or $sockets[0].Pid -ne $helperPid -or $sockets[0].Address -cne '127.0.0.1'){throw 'Actual helper listener is not exclusively owned loopback'}
        $httpClock=[Diagnostics.Stopwatch]::StartNew()
        $request=[Net.HttpWebRequest]::Create(('http://127.0.0.1:'+$port+'/page.html'))
        $request.Method='HEAD';$request.Proxy=$null;$request.AllowAutoRedirect=$false
        $request.Timeout=1000;$request.ReadWriteTimeout=1000;$request.KeepAlive=$false
        $response=$null
        try {
            $response=$request.GetResponse()
            $policy="default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; object-src 'none'; worker-src 'self'; connect-src 'none'; style-src 'self'; img-src 'none'; frame-src 'self'; base-uri 'none'; form-action 'none';"
            if([int]$response.StatusCode -ne 200 -or $response.ContentType -cne 'text/html; charset=utf-8' -or $response.Headers['X-Content-Type-Options'] -cne 'nosniff' -or $response.Headers['Content-Security-Policy'] -cne $policy -or $httpClock.ElapsedMilliseconds -ge 1000){throw 'Direct HTTP readiness status/MIME/nosniff/CSP/deadline failed'}
            $result['publicHttpReadiness']=[pscustomobject]@{method='HEAD';port=$port;pid=$helperPid;status=200;responseContract='exact-page-status-mime-nosniff-csp';requestMilliseconds=$httpClock.ElapsedMilliseconds;execution='same supervised PowerShell environment'}
        } finally {if($response){$response.Close()};$request.Abort()}
        $result['hostReadinessCheck']=Assert-WorkDeskHostReady -Port $port
        $completed=[ordered]@{version=1;runId=$run;sequence=1;kind='readiness';caseId='host-initial-ready';status='pass'} | ConvertTo-Json -Compress
        $Broker.WriteControl('control-budget-v5\completed.json',$utf8.GetBytes($completed))
        do {$null=Observe;if($bridge.Completed -eq 1){break};Start-Sleep -Milliseconds 5}while($true)
        $operator=[WorkDeskBrowserOperator]::new($job);$operator.Start($profile,$control)
        $chromeArgs='--user-data-dir="'+$profile+'" --no-first-run --no-default-browser-check chrome://extensions/ http://127.0.0.1:'+$port+'/page.html'
        $chromePid=$job.Start($chrome,$chromeArgs,$probe,$environment);$result.browserStarted=$true;$result.port=$port
        $null=Observe
        $ready=[ordered]@{runId=$run;commandId=$CommandId;profile=$profile;control=$control;page=('http://127.0.0.1:'+$port+'/page.html');normal=(Join-Path $probe 'extension-normal');noRng=(Join-Path $probe 'extension-no-rng');noWasm=(Join-Path $probe 'extension-no-wasm');sanitizedResults=$runtimeEvidence;normalCases=0;failureCases=0;cryptoStarted=$false}
        Save 'browser-budget-v5-ready.json' $ready
        Write-Host 'Owned runtime ready; detailed evidence is saved through the broker.'
        do {
            $null=Observe
            if($job.RootExited($helperPid)){throw 'Static helper exited during browser stage'}
            if($job.RootExited($chromePid)){throw 'Chrome root exited before operator closeout; descendant closure still required'}
            $command=$operator.Next()
            if($command -ceq 'abort'){throw 'Operator aborted the owned run'}
            if($command -ceq 'finish'){$bridge.VerifyIdle();$graceful=$true;break}
            if($command -in @('normal','no-rng','no-wasm')){Set-Variant $command}
            Start-Sleep -Milliseconds 20
        }while($true)
        $result.outcome='PARTIAL';$result.acceptance='AWAITING INDEPENDENT PUBLIC RESULTS / UI AND NETWORK EVIDENCE REVIEW'
    }
} catch {$Broker.Stop('runner-failure');$result.failure=$_.Exception.ToString();$result['runtimeNativeFailures']=@(Get-WorkDeskNativeFailure $_.Exception)}
if($job){
    if($capturePipe){$capturePipe.Dispose();if($capturePipe.Failure){$result.failure=$capturePipe.Failure;$Broker.Stop('capture-pipe')}}
    try{$Broker.WriteClosure('host-budget-v5-stop',$utf8.GetBytes('stop'))}catch{$result.failure=$_.Exception.ToString()}
    $shutdown=Complete-WorkDeskSupervisor -EvidenceBroker $Broker -Job $job -Result $result -Bridge $bridge -Operator $operator -BridgeName 'current'  -VerifyListeners {
        param($shared)
        if($port -ne 0){
            $listeners=@([WorkDeskSocketOwnership]::ForPort($port) | Where-Object {$_.Pid -eq $helperPid})
            if($listeners.Count -ne 0){throw 'Owned helper listener remains'}
        }
        $result.ownedListeners=0
    }
    foreach($pipe in $job.Output()) {if($pipe.Name -ceq 'stdout-0'){Receive-HostEvidenceV5 $Broker $pipe.Text $hostFrames}}
    $bridgeRuns+=@($shutdown.bridges)
    $result.members=$job.Members.ToArray();$result.peakJobPrivateCommitBytes=$job.PeakCommit
    $result.events=$job.Events.ToArray();$result.bridges=$bridgeRuns
    $result.nativeSecondaryErrors=$job.SecondaryErrors.ToArray()
}
foreach($lease in $candidateLeases){$resources.Add($lease)}
for($index=$resources.Count-1;$index -ge 0;$index--){try{$resources[$index].Dispose()}catch{$result.secondaryFailures+=,$_.Exception.ToString()}}
$result.elapsedMilliseconds=$clock.ElapsedMilliseconds
if($Mode -ceq 'Run'){Save 'browser-budget-v5-result.json' ([pscustomobject]$result)}else{Save 'browser-budget-v5-verify.json' ([pscustomobject]$result)}
Complete-WriterCloseoutV5 $Broker @{
    runId=$run;cleanup=$result.cleanup;handlesClosed=$result.handlesClosed;ownedListeners=$result.ownedListeners;
    scope='retained owned job and listener; independent root inspection remains required'
} @{runId=$run;entries=$Broker.EvidenceEntries()} @{
    runId=$run;rawBytesBeforeReceipt=[WorkDeskRawV5]::Measure();capBytes=100663296;reserveBytes=5242880;
    totalMaximum=3054596;remainingEnvelopeAtStart=2857988;pid15348Cause='UNRESOLVED'
}
$Broker.Dispose()
[pscustomobject]@{outcome=$result.outcome;cleanup=$result.cleanup;browserStarted=$result.browserStarted;pid15348Cause='UNRESOLVED'}
