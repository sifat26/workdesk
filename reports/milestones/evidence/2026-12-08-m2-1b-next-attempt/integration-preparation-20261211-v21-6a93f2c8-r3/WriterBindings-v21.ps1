$ErrorActionPreference='Stop'
Set-StrictMode -Version 2.0
$script:WriterHome='G:\WorkDesk_Project\reports\milestones\evidence\2026-12-08-m2-1b-next-attempt'
if(-not ('WorkDeskBrokerV5' -as [type])) {
    Add-Type -Path @((Join-Path $script:WriterHome 'OutputBroker-v5.cs'),(Join-Path $script:WriterHome 'RawAccounting-v5.cs')) -ReferencedAssemblies @('System.dll','System.Core.dll','System.Web.Extensions.dll')
}
function Get-WriterPolicyV5 {
    $path=Join-Path $script:WriterHome 'full-output-envelope-v1.json'
    if((Get-FileHash $path).Hash.ToLowerInvariant() -cne '9e115867da4bbb864af36e2bef87c60f4baa4b0af4e1e540375584f45cf808a0'){throw 'Policy identity changed'}
    $policy=New-Object 'Collections.Generic.Dictionary[string,long]' ([StringComparer]::OrdinalIgnoreCase)
    foreach($row in (Get-Content $path -Raw|ConvertFrom-Json).proposedFiles){
        if($row.proposedRelativePath -in @('Job.budget-v1.cs','cap-policy-v1.json')){continue}
        $policy.Add($row.proposedRelativePath.Replace('-v1','-v5'),[long]$row.maximumBytes)
    }
    if(($policy.Values|Measure-Object -Sum).Sum -ne 2997252){throw 'Remaining envelope changed'}
    return ,$policy
}
function New-WriterSessionV5([Func[string]]$Cleanup) {
    $policy=Get-WriterPolicyV5
    $closure=[string[]]@('host-budget-v5-stop','host-budget-v5-closed.json','ownership-closeout-v5.json','evidence-write-ledger-v5.json','browser-budget-v5-closeout-receipt.json')
    $store=[WorkDeskBrokerV5]::new($script:WriterHome,$policy,2997252L,'emergency-stop-v5.json',$closure,[WorkDeskRawV5]::Reader(),$Cleanup)
    return $store
}
function Write-WriterEvidenceV5 {
    param([Parameter(Mandatory=$true)][WorkDeskBrokerV5]$Broker,[Parameter(Mandatory=$true)][string]$Name,
        [Parameter(Mandatory=$true)][AllowEmptyCollection()][byte[]]$Bytes,[switch]$Closure)
    if($Closure){$Broker.WriteClosure($Name,$Bytes)}else{$Broker.Write($Name,$Bytes)}
}
function Write-WriterJsonV5([WorkDeskBrokerV5]$Broker,[string]$Name,$Value,[switch]$Closure) {
    try {
        if($Name -cin @('browser-budget-v5-result.json','browser-budget-v5-verify.json')) {
            try {$bytes=Convert-IntegrationJsonBytes21 $Value}
            catch {$serializationError=$_;$bytes=Get-IntegrationFallbackBytes21;try{$Broker.Stop('serialization')}catch{} }
        } else {$bytes=(New-Object Text.UTF8Encoding($false,$true)).GetBytes(($Value|ConvertTo-Json -Depth 24 -Compress)+"`n")}
    }
    catch {$Broker.Stop('serialization');throw}
    Write-WriterEvidenceV5 -Broker $Broker -Name $Name -Bytes $bytes -Closure:$Closure
}
function Import-WriterCaptureV5([WorkDeskBrokerV5]$Broker,[string]$Name,[byte[]]$Bytes) {
    $allowed=@('public-ordinary-budget-v5.json','public-mv3-normal-budget-v5.json','public-mv3-no-rng-budget-v5.json','public-mv3-no-wasm-budget-v5.json',
        'observer-browser-extensions-v5.json','observer-lifecycle-v5.json','observer-network-csp-v5.json','observer-ui-captures-v5.bundle','tool-capture-budget-v5.txt',
        'closeout-report-and-status-growth-v5','caps-controls-v5.json')
    if($Name -cnotin $allowed){$Broker.Stop('capture-name');throw 'Capture has no allocated slot'}
    Write-WriterEvidenceV5 $Broker $Name $Bytes
}
function Receive-HostEvidenceV5([WorkDeskBrokerV5]$Broker,[string]$Snapshot,[hashtable]$State) {
    try {
        if($Snapshot.Length -gt 524288 -or $Snapshot.Length -lt $State.offset){throw 'Host transport bound or snapshot regression'}
        $tail=$Snapshot.Substring($State.offset)
        $last=$tail.LastIndexOf("`n")
        if($last -lt 0){return}
        foreach($line in $tail.Substring(0,$last).Split("`n")) {
            $frame=$line|ConvertFrom-Json
            if(@($frame.PSObject.Properties).Count -ne 3 -or $frame.evidenceVersion -ne 5 -or $frame.text -isnot [string]){throw 'Host frame shape'}
            if($frame.name -cnotin @('host-budget-v5-listener.json','host-budget-v5-closed.json')){throw 'Host frame name'}
            $bytes=(New-Object Text.UTF8Encoding($false,$true)).GetBytes($frame.text)
            Write-WriterEvidenceV5 -Broker $Broker -Name $frame.name -Bytes $bytes -Closure:($frame.name -ceq 'host-budget-v5-closed.json')
        }
        $State.offset+=$last+1
    } catch {$Broker.Stop('host-frame');throw}
}
function Complete-WriterCloseoutV5([WorkDeskBrokerV5]$Broker,$Ownership,$Ledger,$Receipt) {
    Write-WriterJsonV5 $Broker 'ownership-closeout-v5.json' $Ownership -Closure
    Write-WriterJsonV5 $Broker 'evidence-write-ledger-v5.json' $Ledger -Closure
    Write-WriterJsonV5 $Broker 'browser-budget-v5-closeout-receipt.json' $Receipt -Closure
}
