param([ValidateSet('Preflight')][string]$Mode='Preflight')
$ErrorActionPreference='Stop'
Set-StrictMode -Version 2.0
$here=Split-Path -Parent $MyInvocation.MyCommand.Path
$writer=Join-Path $here 'Write-BoundedEvidence-v2.ps1'
if((Get-FileHash $writer).Hash.ToLowerInvariant() -cne 'f63747577f9544aed3c665cae8c16b333009958ae3e60b2942f3408285e8ba22'){throw 'Bounded writer identity changed'}
. $writer
$policy=Get-WorkDeskOutputPolicyV2
$raw=Get-WorkDeskRawBytesV2
$maximum=[WorkDeskOutputBudgetV2]::Sum($policy)
$root='C:\Users\sifat\AppData\Local\Temp\workdesk-m2-1b-browser-0af24d4f-aa30-4657-bfc1-134a9784efbf'
if((Get-FileHash (Join-Path $root 'ownership.json')).Hash.ToLowerInvariant() -cne 'dcf12d0761db75d18f687e261510a10e5454e3c6732e6c2de7bf38d39fbf880e'){throw 'Existing run marker changed'}
$noop=[Func[string]]{return 'NO RUNTIME STARTED'}
$store=[WorkDeskOutputBudgetV2]::new($here,$policy,$maximum,$raw,'emergency-stop-v2.json',$noop)
try{
    $store.RequireFullReservation()
    # This candidate deliberately exposes no browser launch mode. A byte reservation
    # is not permission or proof that legacy browser producers use this writer.
    [pscustomobject]@{outcome='OUTPUT RESERVATION ONLY';maximumBytes=$maximum;browserStarted=$false;producerIntegration='NOT COMPLETE'}|ConvertTo-Json -Compress
}catch{
    if(-not $store.EmergencySaved){throw}
    [pscustomobject]@{outcome='BLOCKED';reason='full-output-reservation';rawBytes=$raw;maximumBytes=$maximum;requiredCap=[WorkDeskOutputBudgetV2]::RequiredCap($raw,$maximum);approvedCap=100663296;cleanup=$store.CleanupStatus;emergencySaved=$store.EmergencySaved;browserStarted=$false}|ConvertTo-Json -Compress
    exit 2
}finally{$store.Dispose()}
