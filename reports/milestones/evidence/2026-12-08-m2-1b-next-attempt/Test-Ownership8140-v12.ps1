$ErrorActionPreference='Stop';Set-StrictMode -Version 2.0
$here8140=Split-Path -Parent $MyInvocation.MyCommand.Path
. (Join-Path $here8140 'Browser104.ownership-v12.ps1') -LoadOnly
$preflight8140=Get-OwnershipPreflight8140 $here8140
if($preflight8140.Contains('processSnapshot')){throw 'Cached snapshot remains'}
$verifier8140=Update-OwnershipFailure8140 ([IO.File]::ReadAllText((Join-Path $here8140 'runner-0af24d4f-aa30-4657-bfc1-134a9784efbf\Verify-Workspace.candidate-v3.ps1')))
$start8140=$verifier8140.IndexOf('    foreach($identity in $m.processes)')
$end8140=$verifier8140.IndexOf('    $references=', $start8140)
if($start8140 -lt 0 -or $end8140 -le $start8140){throw 'Ownership loop boundary changed'}
$loop8140=[scriptblock]::Create($verifier8140.Substring($start8140,$end8140-$start8140))
$saved8140='134411402049043360';$savedDate8140=[DateTime]::FromFileTimeUtc([long]$saved8140)
$tests8140=@(
 @{name='empty fresh CIM refuses denial';found=@();pass=$false;diagnostic=$true},
 @{name='same creation refuses denial';found=@([pscustomobject]@{CreationDate=$savedDate8140});pass=$false;diagnostic=$false},
 @{name='within rounding margin refuses';found=@([pscustomobject]@{CreationDate=$savedDate8140.AddMilliseconds(500)});pass=$false;diagnostic=$false},
 @{name='distinct current creation proves reuse';found=@([pscustomobject]@{CreationDate=$savedDate8140.AddSeconds(2)});pass=$true;diagnostic=$false},
 @{name='duplicate fresh results refuse';found=@([pscustomobject]@{CreationDate=$savedDate8140.AddSeconds(2)},[pscustomobject]@{CreationDate=$savedDate8140.AddSeconds(3)});pass=$false;diagnostic=$true},
 @{name='missing creation refuses';found=@([pscustomobject]@{CreationDate=$null});pass=$false;diagnostic=$true},
 @{name='CIM failure refuses';found=@();pass=$false;diagnostic=$false;queryFailure=$true}
)
$results8140=@()
foreach($case8140 in $tests8140) {
 $script:NativeObserved8140=$false;$queryCount8140=0
 $session=New-Object psobject
 $session|Add-Member ScriptMethod Probe {param($pidValue,$creationValue) $script:NativeObserved8140=$true;return [pscustomobject]@{Pid=$pidValue;State='inspection-failed';FailureApi='OpenProcess';NativeError=5;Eligible=$false}}
 function Get-CimInstance {
  param($ClassName,$Filter,$Property,$OperationTimeoutSec,$ErrorAction)
  if(-not $script:NativeObserved8140 -or $Filter -cne 'ProcessId = 8140' -or $OperationTimeoutSec -ne 3){throw 'Query was not a fresh bounded PID lookup after native inspection'}
  $script:Queries8140++
  if($case8140.ContainsKey('queryFailure')){throw 'Synthetic CIM provider failure'}
  return $case8140.found
 }
 $script:Queries8140=0
 $m=[pscustomobject]@{processes=@([pscustomobject]@{pid=8140;creation=$saved8140})}
 $r=[ordered]@{processes=0;processStates=@{}}
 $failed8140=$false
 try{. $loop8140}catch{$failed8140=$true}
 if($failed8140 -eq $case8140.pass -or $script:Queries8140 -ne 1){throw ('Ownership case failed: '+$case8140.name)}
 if($case8140.diagnostic -and (-not $r.Contains('ownershipBlocker') -or $r.ownershipBlocker.pid -ne 8140)){throw 'Precise denial diagnostic missing'}
 $results8140+=,[pscustomobject]@{name=$case8140.name;outcome='PASS';freshQueries=$script:Queries8140}
}
[pscustomobject]@{outcome='PASS';affectedCases=$results8140.Count;cases=$results8140;browserStarted=$false;pid15348Cause='UNRESOLVED'}|ConvertTo-Json -Depth 6 -Compress
