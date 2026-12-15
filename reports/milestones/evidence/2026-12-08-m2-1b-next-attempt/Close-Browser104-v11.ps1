$ErrorActionPreference='Stop';Set-StrictMode -Version 2.0
$here=Split-Path -Parent $MyInvocation.MyCommand.Path
. (Join-Path $here 'Runtime104-v10.ps1')
$policy=New-Object 'Collections.Generic.Dictionary[string,long]';$policy.Add('browser104-v11-closeout.json',4096);$policy.Add('browser104-v11-closeout-stop.json',1024)
$broker=[WorkDeskBrokerV5]::new($here,$policy,5120L,'browser104-v11-closeout-stop.json',[string[]]@('browser104-v11-closeout.json'),[WorkDeskRawV5]::Reader(),[Func[string]]{return 'NO RUNTIME STARTED'})
try {
 $broker.RequireFullReservation();$before=[WorkDeskRawV5]::Measure();$size=0
 for($i=0;$i -lt 12;$i++){
  $record=[ordered]@{runId='0af24d4f-aa30-4657-bfc1-134a9784efbf';candidate='Browser104-v11.ps1';outcome='CONNECTED CANDIDATE / OWNERSHIP GATE BLOCKED';browserStarted=$false;capBytes=109051904;rawAfterReceipt=($before+$size);receiptBytes=$size;reserveBytes=5242880;remainingRuntimeEnvelope=2784260;futureRuntimeReceiptAllowance=4096;futureReceiptIncludedOnce=$true;requiredCap=($before+$size+5242880+2784260);headroom=(109051904-$before-$size-5242880-2784260);pid15348Cause='UNRESOLVED';browserIdentity='PENDING BROWSER';extensionLoading='PENDING BROWSER';lifecycleAcceptance='PENDING BROWSER'}
  $text=($record|ConvertTo-Json -Compress)+"`n";$next=[Text.Encoding]::UTF8.GetByteCount($text)
  if($next -eq $size){break};$size=$next
 }
 if($record.headroom -lt 0 -or $next -ne $size){throw 'Closeout budget cannot settle'}
 $broker.WriteClosure('browser104-v11-closeout.json',[Text.Encoding]::UTF8.GetBytes($text))
 if([WorkDeskRawV5]::Measure() -ne $record.rawAfterReceipt){throw 'Raw evidence changed during closeout'}
 $record|ConvertTo-Json -Compress
} finally {$broker.Dispose()}
