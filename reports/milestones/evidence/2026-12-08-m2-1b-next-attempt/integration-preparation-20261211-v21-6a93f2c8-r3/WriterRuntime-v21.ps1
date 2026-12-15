$ErrorActionPreference='Stop';Set-StrictMode -Version 2.0
$script:RuntimeHome='G:\WorkDesk_Project\reports\milestones\evidence\2026-12-08-m2-1b-next-attempt'
if(-not ('WorkDeskBrokerV5' -as [type])) {
    Add-Type -Path @((Join-Path $script:RuntimeHome 'OutputBroker-integrated-v6.cs'),(Join-Path $script:RuntimeHome 'RawAccounting-v5.cs'),(Join-Path $script:RuntimeHome 'NativeBindings-v5.cs'),(Join-Path $script:RuntimeHome 'CapturePipe-v5.cs')) -ReferencedAssemblies @('System.dll','System.Core.dll','System.Web.Extensions.dll')
}
. (Join-Path $PSScriptRoot 'WriterBindings-v21.ps1')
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
    $manifest=Get-Content (Join-Path $script:RuntimeHome 'writer-integrated-sources-v6.json') -Raw|ConvertFrom-Json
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
        $Broker.Write($name,[IO.File]::ReadAllBytes((Join-Path $script:RuntimeHome $name.Replace("-budget-v5.js","-budget-v6.js"))))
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