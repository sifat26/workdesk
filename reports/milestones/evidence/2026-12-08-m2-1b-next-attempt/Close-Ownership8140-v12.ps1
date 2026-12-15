$ErrorActionPreference='Stop';Set-StrictMode -Version 2.0
$home8140=Split-Path -Parent $MyInvocation.MyCommand.Path
. (Join-Path $home8140 'Runtime104-v10.ps1')
$policy8140=New-Object 'Collections.Generic.Dictionary[string,long]'
$policy8140.Add('ownership8140-v12-closeout.json',16384);$policy8140.Add('ownership8140-v12-closeout-stop.json',1024)
$broker8140=[WorkDeskBrokerV5]::new($home8140,$policy8140,17408L,'ownership8140-v12-closeout-stop.json',[string[]]@('ownership8140-v12-closeout.json'),[WorkDeskRawV5]::Reader(),[Func[string]]{return 'NO RUNTIME STARTED'})
try {
 $broker8140.RequireFullReservation()
 $retained8140=Get-Content (Join-Path $home8140 'browser104-v11-sources.json') -Raw|ConvertFrom-Json
 foreach($f8140 in $retained8140.files){if((Get-FileHash (Join-Path $home8140 $f8140.name)).Hash.ToLowerInvariant() -cne $f8140.sha256){throw 'Retained connected candidate changed'}}
 $files8140=@('Browser104.ownership-v12.ps1','Test-Ownership8140-v12.ps1','Inspect-Ownership8140-v12.ps1','Close-Ownership8140-v12.ps1','ownership8140-v12-observations.json','ownership8140-v12-verify.txt','ownership8140-v12-verify-final.txt')
 $identities8140=@($files8140|ForEach-Object {[ordered]@{name=$_;bytes=(Get-Item (Join-Path $home8140 $_)).Length;sha256=(Get-FileHash (Join-Path $home8140 $_)).Hash.ToLowerInvariant()}})
 $before8140=[WorkDeskRawV5]::Measure();$size8140=0
 for($iteration8140=0;$iteration8140 -lt 12;$iteration8140++) {
  $record8140=[ordered]@{runId='0af24d4f-aa30-4657-bfc1-134a9784efbf';outcome='OWNERSHIP BLOCKED';savedPid=8140;savedCreation='134411402049043360';nativeError=5;freshCimCount=0;historicalExit='NOT PROVEN';affectedOwnershipCases=7;affectedTests='PASS';verifyExit=1;cleanup='NO RUNTIME STARTED';browserStarted=$false;signals=0;deletions=0;administrator=$false;retainedSourcesUnchanged=$retained8140.files.Count;capBytes=109051904;rawAfterReceipt=($before8140+$size8140);receiptBytes=$size8140;reserveBytes=5242880;remainingRuntimeEnvelope=2784260;futureRuntimeReceiptAllowance=4096;futureReceiptIncludedOnce=$true;requiredCap=($before8140+$size8140+5242880+2784260);headroom=(109051904-$before8140-$size8140-5242880-2784260);pid15348Cause='UNRESOLVED';sourcesAndResults=$identities8140}
  $text8140=($record8140|ConvertTo-Json -Depth 7 -Compress)+"`n";$next8140=[Text.Encoding]::UTF8.GetByteCount($text8140)
  if($next8140 -eq $size8140){break};$size8140=$next8140
 }
 if($record8140.headroom -lt 0 -or $next8140 -ne $size8140){throw 'Closeout budget cannot settle'}
 $broker8140.WriteClosure('ownership8140-v12-closeout.json',[Text.Encoding]::UTF8.GetBytes($text8140))
 if([WorkDeskRawV5]::Measure() -ne $record8140.rawAfterReceipt){throw 'Raw accounting changed during closeout'}
 [pscustomobject]@{rawAfterReceipt=$record8140.rawAfterReceipt;receiptBytes=$size8140;requiredCap=$record8140.requiredCap;headroom=$record8140.headroom;reserve=$record8140.reserveBytes;outcome=$record8140.outcome}|ConvertTo-Json -Compress
}finally{$broker8140.Dispose()}
