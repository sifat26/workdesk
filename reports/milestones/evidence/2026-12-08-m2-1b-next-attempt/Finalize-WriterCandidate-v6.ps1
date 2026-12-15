$ErrorActionPreference='Stop';Set-StrictMode -Version 2.0
$here=Split-Path -Parent $MyInvocation.MyCommand.Path
. (Join-Path $here 'WriterBindings-v5.ps1')
function Once([string]$Text,[string]$Old,[string]$New){if(([regex]::Matches($Text,[regex]::Escape($Old))).Count -ne 1){throw ('Source match changed: '+$Old)};$Text.Replace($Old,$New)}
$limits=New-Object 'Collections.Generic.Dictionary[string,long]' ([StringComparer]::OrdinalIgnoreCase)
foreach($x in @(@('OutputBroker-integrated-v5.cs',16384),@('Deadline.integrated-v5.cs',16384),@('Browser.integrated-v5.ps1',32768),@('WriterRuntime-v5.ps1',16384),@('writer-integrated-sources-v5.json',8192),@('writer-finalize-stop-v6.json',1024))){$limits.Add($x[0],[long]$x[1])}
$writer=[WorkDeskBrokerV5]::new($here,$limits,91136L,'writer-finalize-stop-v6.json',[string[]]@(),[WorkDeskRawV5]::Reader(),[Func[string]]{return 'NO RUNTIME STARTED'})
$sources=@()
function Save([string]$Name,[string]$Text){$writer.WriteUtf8($Name,$Text);$script:sources+=,[pscustomobject]@{name=$Name;bytes=(Get-Item (Join-Path $here $Name)).Length;sha256=(Get-FileHash (Join-Path $here $Name)).Hash.ToLowerInvariant()}}
try {
    $writer.RequireFullReservation()
    $core=[IO.File]::ReadAllText((Join-Path $here 'OutputBroker-v5.cs'))
    $core=Once $core '    readonly object sync=new object();' @'
    readonly object sync=new object();
    readonly Dictionary<string,string> sidecars=new Dictionary<string,string>(StringComparer.OrdinalIgnoreCase);
    public void BindControllerSidecars() {
        lock(sync) {
            Normal();
            if(filePrefix.Length!=0) throw new IOException("Runtime assets forbidden in test namespaces");
            const string root="C:\Users\sifat\AppData\Local\Temp\workdesk-m2-1b-browser-0af24d4f-aa30-4657-bfc1-134a9784efbf\probe";
            foreach(string variant in new[]{"normal","no-rng","no-wasm"}) {
                string directory=Path.Combine(root,"extension-"+variant);Parents(directory);
                if(!Directory.Exists(directory)) throw new IOException("Existing extension directory required");
                foreach(string extension in new[]{"js","html"}) {
                    string name="controller-mv3-"+variant+"-budget-v5."+extension;
                    if(!limits.ContainsKey(name) || charged.ContainsKey(name)) throw new IOException("Sidecar allocation absent or consumed");
                    string path=Path.Combine(directory,extension=="js"?"page-budget-v5.js":"mv3-budget-v5.html");
                    if(File.Exists(path)) throw new IOException("Existing controller evidence preserved");
                    sidecars.Add(name,path);
                }
            }
        }
    }
'@
    $core=Once $core '        string path=Path.GetFullPath(Path.Combine(directory,filePrefix.Length==0?name:filePrefix+name.Replace("\\","--")));' @'
        string mapped;
        if(sidecars.TryGetValue(name,out mapped)) {Parents(Path.GetDirectoryName(mapped));return mapped;}
        string path=Path.GetFullPath(Path.Combine(directory,filePrefix.Length==0?name:filePrefix+name.Replace("\\","--")));
'@
    Save 'OutputBroker-integrated-v5.cs' $core
    $deadline=[IO.File]::ReadAllText((Join-Path $here 'Deadline.budget-v5.cs'))
    $deadline=Once $deadline 'if(index==evidenceIndex) return true;' @'
if(evidenceName!=null && !evidenceFinal && clock.ElapsedMilliseconds>=evidenceDue) throw new TimeoutException("Evidence chunk deadline");
if(index==evidenceIndex) return true;
if(!events.Exists(e => e.CaseId=="bridge-handshake" && e.Name=="completion-before-deadline")) throw new IOException("Evidence requires native handshake");
'@
    $deadline=Once $deadline 'evidenceBuffer.Write(bytes,0,bytes.Length);evidenceIndex=index;' 'evidenceBuffer.Write(bytes,0,bytes.Length);evidenceIndex=index;evidenceDue=clock.ElapsedMilliseconds+5000;'
    Save 'Deadline.integrated-v5.cs' $deadline
    $runtime=@'
$ErrorActionPreference='Stop';Set-StrictMode -Version 2.0
$script:RuntimeHome=Split-Path -Parent $MyInvocation.MyCommand.Path
if(-not ('WorkDeskBrokerV5' -as [type])) {
    Add-Type -Path @((Join-Path $script:RuntimeHome 'OutputBroker-integrated-v5.cs'),(Join-Path $script:RuntimeHome 'RawAccounting-v5.cs'),(Join-Path $script:RuntimeHome 'NativeBindings-v5.cs'),(Join-Path $script:RuntimeHome 'CapturePipe-v5.cs')) -ReferencedAssemblies @('System.dll','System.Core.dll','System.Web.Extensions.dll')
}
. (Join-Path $script:RuntimeHome 'WriterBindings-v5.ps1')
function Get-IntegratedPolicyV5 {
    $p=Get-WriterPolicyV5
    foreach($name in @('Browser.budget-v5.ps1','Write-BoundedEvidence-v5.ps1','Host.budget-v5.mjs','Deadline.budget-v5.cs','source-attestation-budget-v5.json','Test-EvidenceCaps-v5.ps1','caps-controls-v5.json','controller-ordinary-budget-v5.js')){if(-not $p.Remove($name)){throw ('Missing reusable source slot '+$name)}}
    foreach($variant in @('normal','no-rng','no-wasm')) {
        $p['controller-mv3-'+$variant+'-budget-v5.js']=23552
        $p.Add(('controller-mv3-'+$variant+'-budget-v5.html'),1024)
    }
    if(($p.Values|Measure-Object -Sum).Sum -ne 2857988){throw 'Integrated remaining envelope changed'}
    return ,$p
}
function New-IntegratedSessionV5([Func[string]]$Cleanup) {
    $p=Get-IntegratedPolicyV5
    $closure=[string[]]@('browser-budget-v5-verify.json','browser-budget-v5-result.json','host-budget-v5-stop','host-budget-v5-closed.json','ownership-closeout-v5.json','evidence-write-ledger-v5.json','browser-budget-v5-closeout-receipt.json','closeout-report-and-status-growth-v5')
    [WorkDeskBrokerV5]::new($script:RuntimeHome,$p,2857988L,'emergency-stop-v5.json',$closure,[WorkDeskRawV5]::Reader(),$Cleanup)
}
function Open-IntegratedSourcesV5($Leases) {
    $manifest=Get-Content (Join-Path $script:RuntimeHome 'writer-integrated-sources-v5.json') -Raw|ConvertFrom-Json
    foreach($source in $manifest.sources) {
        $path=Join-Path $script:RuntimeHome $source.name
        if((Get-Item $path -Force).Attributes -band [IO.FileAttributes]::ReparsePoint){throw 'Versioned source reparse refused'}
        $lease=[IO.File]::Open($path,[IO.FileMode]::Open,[IO.FileAccess]::Read,[IO.FileShare]::Read);$Leases.Add($lease)
        if((Get-FileHash $path).Hash.ToLowerInvariant() -cne $source.sha256){throw ('Versioned source changed: '+$source.name)}
    }
}
function Install-ControllerSidecarsV5([WorkDeskBrokerV5]$Broker) {
    $Broker.BindControllerSidecars()
    $root='C:\Users\sifat\AppData\Local\Temp\workdesk-m2-1b-browser-0af24d4f-aa30-4657-bfc1-134a9784efbf\probe'
    foreach($variant in @('normal','no-rng','no-wasm')) {
        $name='controller-mv3-'+$variant+'-budget-v5.js'
        $Broker.Write($name,[IO.File]::ReadAllBytes((Join-Path $script:RuntimeHome $name)))
        $html=[IO.File]::ReadAllText((Join-Path $root ('extension-'+$variant+'\mv3.html')))
        if(-not $html.Contains('src="./page.js"')){throw 'Controller HTML entry changed'}
        $html=$html.Replace('src="./page.js"','src="./page-budget-v5.js"').Replace('Display sanitized evidence for manual save','Save evidence through broker')
        $Broker.Write(('controller-mv3-'+$variant+'-budget-v5.html'),[Text.Encoding]::UTF8.GetBytes($html))
    }
}
function New-CapturePipeV5([WorkDeskBrokerV5]$Broker) {
    $names=[string[]]@('observer-browser-extensions-v5.json','observer-lifecycle-v5.json','observer-network-csp-v5.json','observer-ui-captures-v5.bundle','tool-capture-budget-v5.txt')
    [WorkDeskCapturePipeV5]::new($Broker,'workdesk-output-0af24d4f-aa30-4657-bfc1-134a9784efbf-v5',$names)
}
'@
    Save 'WriterRuntime-v5.ps1' $runtime

    $browser=[IO.File]::ReadAllText((Join-Path $here 'Browser.budget-v5.ps1'))
    $browser=Once $browser "throw 'Versioned output bindings require source/asset guard reconciliation; browser execution disabled'" "# Chrome remains unavailable through this no-browser entry point."
    $browser=Once $browser "[ValidateSet('Verify','Run')]" "[ValidateSet('Verify')]"
    $browser=Once $browser ". (Join-Path `$brokerHome 'WriterBindings-v5.ps1')" ". (Join-Path `$brokerHome 'WriterRuntime-v5.ps1')"
    $browser=Once $browser "`$Broker=New-WriterSessionV5 ([Func[string]]{if(`$script:job){`$script:job.Force();return 'FAILED'};return 'NO RUNTIME STARTED'})" @'
$callbacks=New-Object WorkDeskWriterCallbacksV5
$Broker=New-IntegratedSessionV5 $callbacks.StopOwned()
trap {if($Broker){$Broker.Stop('runner-failure');$Broker.Dispose()};throw}
'@
    $browser=$browser.Replace("-Closure:(`$name -ceq 'browser-budget-v5-result.json')","-Closure:(`$name -cin @('browser-budget-v5-result.json','browser-budget-v5-verify.json'))")
    $browser=$browser.Replace("[Action[string,byte[]]]{param(`$n,`$b) `$Broker.Write(`$n,`$b)}","[WorkDeskWriterCallbacksV5]::ResultWriter(`$Broker)")
    $browser=Once $browser '$candidateLeases=New-Object ''Collections.Generic.List[IDisposable]''' "`$candidateLeases=New-Object 'Collections.Generic.List[IDisposable]'`nOpen-IntegratedSourcesV5 `$candidateLeases"
    $browser=$browser.Replace(". (Join-Path `$here 'SupervisorCleanup.repair-v1.ps1')",". (Join-Path `$brokerHome 'SupervisorCleanup.budget-v5.ps1')")
    $browser=$browser.Replace("`$hostScript=Join-Path `$here 'server.fixed-v1.mjs'","`$hostScript=Join-Path `$brokerHome 'Host.budget-v5.mjs'")
    $browser=$browser.Replace("`$deadline=Join-Path `$here 'Deadline.cs'","`$deadline=Join-Path `$brokerHome 'Deadline.integrated-v5.cs'")
    $oldDeadlineHash='5dc50ab9499949202b2ce735bf99672abddec10efea609f727ff4507f4dfdbdf'
    $newDeadlineHash=(Get-FileHash (Join-Path $here 'Deadline.integrated-v5.cs')).Hash.ToLowerInvariant()
    $browser=$browser.Replace("(Hash `$deadline) -cne '$oldDeadlineHash'","(Hash `$deadline) -cne '$newDeadlineHash'")
    $browser=$browser.Replace("Assert-CandidateControl `$control (Join-Path `$here 'control-candidate-v3') `$run","if(Test-Path `$control){throw 'Versioned control already exists; no overwrite or replay'}")
    $browser=$browser.Replace("`$marker='{`"runId`":`"'+`$run+'`",`"purpose`":`"workdesk-m2-1b-browser-control`"}'",@'
    $marker=([ordered]@{runId=$run;purpose='workdesk-m2-1b-browser-control';allocation=@{version=5;runId=$run;controlBytes=2048;transientBytes=2048;totalMaximum=3054596;funded=$true}}|ConvertTo-Json -Depth 4 -Compress)
'@)
    $browser=Once $browser '    if(-not (Test-Path -LiteralPath $control)){' @'
    $Broker.ReserveControls([string[]]@('control-budget-v5\ownership.json','control-budget-v5\request.json','control-budget-v5\armed.json','control-budget-v5\completed.json','control-budget-v5\transient-write-slot'))
    if(-not (Test-Path -LiteralPath $control)){
'@
    $browser=Once $browser '        $null=New-Item -ItemType Directory -Path $control' "        `$null=New-Item -ItemType Directory -Path `$control`n        `$Broker.WriteControl('control-budget-v5\transient-write-slot',[byte[]]@())"
    $browser=$browser.Replace("'armed.json|completed.json|ownership.json|request.json'","'armed.json|completed.json|ownership.json|request.json|transient-write-slot'")
    $browser=Once $browser '$clock.Restart();$job=New-Object WorkDeskRepairJob;$job.VerifyLimits()' '$clock.Restart();$job=New-Object WorkDeskRepairJob;$job.VerifyLimits();$callbacks.Attach($job);Install-ControllerSidecarsV5 $Broker;$capturePipe=New-CapturePipeV5 $Broker'
    $browser=$browser.Replace('opening mv3.html','opening mv3-budget-v5.html')
    $browser=$browser.Replace('} catch {$result.failure=$_.Exception.ToString();$result[''runtimeNativeFailures'']',"} catch {`$Broker.Stop('runner-failure');`$result.failure=`$_.Exception.ToString();`$result['runtimeNativeFailures']")
    $browser=$browser.Replace('Write-Host ($ready | ConvertTo-Json -Compress)',"Write-Host 'Owned runtime ready; detailed evidence is saved through the broker.'")
    $browser=Once $browser 'if($job){' "if(`$job){`n    if(`$capturePipe){`$capturePipe.Dispose();if(`$capturePipe.Failure){`$result.failure=`$capturePipe.Failure;`$Broker.Stop('capture-pipe')}}"
    $browser=Once $browser '    $bridgeRuns+=@($shutdown.bridges)' @'
    foreach($pipe in $job.Output()) {if($pipe.Name -ceq 'stdout-0'){Receive-HostEvidenceV5 $Broker $pipe.Text $hostFrames}}
    $bridgeRuns+=@($shutdown.bridges)
'@
    # The final object must not become an unbounded duplicate tool transcript.
    $last=$browser.LastIndexOf('[pscustomobject]$result')
    $browser=$browser.Substring(0,$last)+@'
$Broker.Dispose()
[pscustomobject]@{outcome=$result.outcome;cleanup=$result.cleanup;browserStarted=$result.browserStarted;pid15348Cause='UNRESOLVED'}
'@+$browser.Substring($last+'[pscustomobject]$result'.Length)
    Save 'Browser.integrated-v5.ps1' $browser
    foreach($name in @('RawAccounting-v5.cs','NativeBindings-v5.cs','CapturePipe-v5.cs','WriterBindings-v5.ps1','SupervisorCleanup.budget-v5.ps1','Host.budget-v5.mjs','controller-ordinary-budget-v5.js','controller-mv3-normal-budget-v5.js','controller-mv3-no-rng-budget-v5.js','controller-mv3-no-wasm-budget-v5.js')) {
        $sources+=,[pscustomobject]@{name=$name;bytes=(Get-Item (Join-Path $here $name)).Length;sha256=(Get-FileHash (Join-Path $here $name)).Hash.ToLowerInvariant()}
    }
    Save 'writer-integrated-sources-v5.json' (([ordered]@{runId='0af24d4f-aa30-4657-bfc1-134a9784efbf';sources=$sources;remainingEnvelope=2857988;browserModeEnabled=$false;jobCopy=$false;policyCopy=$false}|ConvertTo-Json -Depth 5 -Compress)+"`n")
} finally {$writer.Dispose()}
