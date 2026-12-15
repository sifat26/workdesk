$ErrorActionPreference='Stop';Set-StrictMode -Version 2.0
$here=Split-Path -Parent $MyInvocation.MyCommand.Path
function Budget {
    $p=Join-Path $here 'Measure-Budget96-v3.ps1'
    if((Get-FileHash $p).Hash.ToLowerInvariant() -cne '87159abc5f73e3f034dca5ef4f192559d8d166249d14f583e6476e2337388f37'){throw 'Budget source changed'}
    $null=& $p -ReserveBytes (5242880+29582+131072)
}
function ReadPinned([string]$Name,[string]$Hash){$p=Join-Path $here $Name;if((Get-FileHash $p).Hash.ToLowerInvariant() -cne $Hash){throw ('Source changed '+$Name)};return [IO.File]::ReadAllText($p)}
function ReplaceOnce([string]$Text,[string]$Old,[string]$New){if(([regex]::Matches($Text,[regex]::Escape($Old))).Count -ne 1){throw ('Source target changed: '+$Old)};return $Text.Replace($Old,$New)}
function Save([string]$Name,[string]$Text){
    Budget
    $bytes=(New-Object Text.UTF8Encoding($false)).GetBytes($Text)
    if($bytes.Length -gt 16384){throw 'Versioned source exceeds its slot'}
    $s=[IO.File]::Open((Join-Path $here $Name),[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None)
    try{$s.Write($bytes,0,$bytes.Length)}finally{$s.Dispose()}
}
$text=ReadPinned 'Write-BoundedEvidence-v1.ps1' 'b89b86ae93b25185f06c5f314b35243906199e0844f35015e504acbbf4abcb30'
$text=$text.Replace('WorkDeskOutputBudgetV1','WorkDeskOutputBudgetV2').Replace('Get-WorkDeskOutputPolicyV1','Get-WorkDeskOutputPolicyV2').Replace('Get-WorkDeskRawBytesV1','Get-WorkDeskRawBytesV2')
$text=ReplaceOnce $text '    long used, externalGrowth;' "    readonly FileStream emergencyLease;`n    long used, externalGrowth;"
$text=ReplaceOnce $text '        baseline=baselineBytes; cleanup=stopOwnedWork;' @'
        baseline=baselineBytes; cleanup=stopOwnedWork;
        if(checked(baseline+emergencyMaximum+ProtectedReserve) > ApprovedCap)
            throw new IOException("No budget even for reserved cleanup; runtime must not start");
        // The empty receipt is also an exclusive, persistent one-shot lease. All
        // candidate producers must use this single broker, never independent counters.
        emergencyLease=new FileStream(Resolve(emergency),FileMode.CreateNew,FileAccess.ReadWrite,FileShare.None);
'@
$text=ReplaceOnce $text '            string path=Resolve(emergency);' @'
            if(emergencyLease.Length != 0)
                throw new IOException("Partial cleanup receipt retained; refusing overwrite");
'@
$old=@'
            using(var stream=new FileStream(path,FileMode.CreateNew,FileAccess.Write,FileShare.None)) {
                stream.Write(bytes,0,bytes.Length);stream.Flush(true);
            }
'@
$new=@'
            emergencyLease.Write(bytes,0,bytes.Length);emergencyLease.Flush(true);
'@
$text=ReplaceOnce $text $old $new
$text=ReplaceOnce $text '            disposed=true;' "            emergencyLease.Dispose();`n            disposed=true;"
$text=ReplaceOnce $text '$policy.Add([string]$row.proposedRelativePath,[long]$row.maximumBytes)' '$policy.Add(([string]$row.proposedRelativePath).Replace("-v1","-v2"),[long]$row.maximumBytes)'
Save 'Write-BoundedEvidence-v2.ps1' $text
$newHash=(Get-FileHash (Join-Path $here 'Write-BoundedEvidence-v2.ps1')).Hash.ToLowerInvariant()
$browser=ReadPinned 'Browser.budget-v1.ps1' 'c04441f419104d24c42fdb6e0659bdbe30697bf95b304a34957d9bd6a65a1c09'
$browser=$browser.Replace('Write-BoundedEvidence-v1.ps1','Write-BoundedEvidence-v2.ps1').Replace('b89b86ae93b25185f06c5f314b35243906199e0844f35015e504acbbf4abcb30',$newHash).Replace('WorkDeskOutputBudgetV1','WorkDeskOutputBudgetV2').Replace('Get-WorkDeskOutputPolicyV1','Get-WorkDeskOutputPolicyV2').Replace('Get-WorkDeskRawBytesV1','Get-WorkDeskRawBytesV2').Replace('emergency-stop-v1.json','emergency-stop-v2.json')
Save 'Browser.budget-v2.ps1' $browser
$test=ReadPinned 'Test-EvidenceCaps-v1.ps1' '395df67a30a251f8a15f9108cca56df0118fd3838b2bcdf33ec44ea93342d8cc'
$test=$test.Replace('Write-BoundedEvidence-v1.ps1','Write-BoundedEvidence-v2.ps1').Replace('b89b86ae93b25185f06c5f314b35243906199e0844f35015e504acbbf4abcb30',$newHash).Replace('WorkDeskOutputBudgetV1','WorkDeskOutputBudgetV2').Replace('WorkDeskCapsControlsV1','WorkDeskCapsControlsV2').Replace('Get-WorkDeskOutputPolicyV1','Get-WorkDeskOutputPolicyV2').Replace('Get-WorkDeskRawBytesV1','Get-WorkDeskRawBytesV2').Replace('caps-controls-v1.json','caps-controls-v2.json').Replace('caps-v1-','caps-v2-')
$test=ReplaceOnce $test "    `$s=Store 'over'" @'
    $duplicatePolicy=New-Object 'Collections.Generic.Dictionary[string,long]' ([StringComparer]::OrdinalIgnoreCase)
    $duplicatePolicy.Add('caps-v2-utf8-data.json',8L);$duplicatePolicy.Add('caps-v2-utf8-stop.json',1024L)
    $raw=Get-WorkDeskRawBytesV2
    Assert (Reject {$duplicate=[WorkDeskOutputBudgetV2]::new($here,$duplicatePolicy,1032L,$raw,'caps-v2-utf8-stop.json',[WorkDeskCapsControlsV2]::IdleCleanup());$duplicate.Dispose()}) 'second-broker-refused-by-exclusive-persistent-output-lease'
    $s=Store 'over'
'@
Save 'Test-EvidenceCaps-v2.ps1' $test
[pscustomobject]@{writerSha256=$newHash;sourcesCreated=3;browserStarted=$false}|ConvertTo-Json -Compress
