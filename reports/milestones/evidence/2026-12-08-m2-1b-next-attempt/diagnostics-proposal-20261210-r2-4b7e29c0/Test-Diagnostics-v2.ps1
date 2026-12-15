$ErrorActionPreference='Stop';Set-StrictMode -Version 2.0
$log=Join-Path $PSScriptRoot 'test-result-r3-c57dea01.json';$script:caseId='setup';$passed=0
function Check([bool]$ok){if(-not $ok){throw 'Synthetic assertion failed'}}
function Ast($n){
 $t=$null;$e=$null;$s=[IO.File]::ReadAllText((Join-Path $PSScriptRoot $n))
 $a=[Management.Automation.Language.Parser]::ParseInput($s,[ref]$t,[ref]$e);Check ($e.Count -eq 0);$a
}
function FunctionText($a,$name){
 $ns=@($a.FindAll({param($x) $x -is [Management.Automation.Language.FunctionDefinitionAst] -and $x.Name -ceq $name},$true))
 Check ($ns.Count -eq 1);$ns[0].Extent.Text
}
function Hash($path){'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'}
function Get-AuthenticodeSignature {param($LiteralPath) [pscustomobject]@{Status=$script:signatureStatus;SignerCertificate=[pscustomobject]@{Subject=$script:signer}}}
function Member($id,$image,$parent,$created,[bool]$assigned=$true,$role='unclassified'){
 [pscustomobject]@{Pid=$id;Image=$image;ParentPid=$parent;Creation=[uint64]$created;AssignedBeforeResume=$assigned;Role=$role;Arguments=@('--CANARY_TOKEN_1=CANARY_SECRET_1','--CANARY_NAME_2=CANARY_VALUE_3','CANARY_POSITIONAL_4');CommandLine='CANARY_COMMAND_5'}
}
function Reset {
 Remove-Variable -Name classifyUnmatched,consoleObservations -Scope Script -ErrorAction SilentlyContinue
 . $script:initializers
 Check ($script:classifyUnmatched.Count -eq 0 -and $script:consoleObservations.Count -eq 0)
 $script:result=[ordered]@{unmatchedMembers=@();consoleImages=@();secondaryFailures=@();failure=$null;browserStarted=$false;diagnostics=@{}}
}
function Privacy {
 $s=$script:result|ConvertTo-Json -Depth 8 -Compress
 Check ($s -notmatch 'CANARY_|flagArguments|CommandLine"|Arguments"')
}
function Exercise($id,$members,$role,$errorText='',$unmatched=0,$console=0){
 $script:caseId=$id;Reset;$script:job=[pscustomobject]@{Members=@($members)};$caught=$null
 try{Classify}catch{
  $caught=$_;Check ($caught.Exception.Message -ceq $errorText)
  . $script:handler
  Check ([object]::ReferenceEquals($primaryError,$caught))
  Check ($result.failureType -ceq $caught.Exception.GetType().FullName)
  Check ($result.unmatchedMembers.Count -eq $unmatched -and $result.consoleImages.Count -eq $console)
 }
 Check (($null -ne $caught) -eq ($errorText -cne ''))
 Check ($job.Members[-1].Role -ceq $role)
 . $script:finalCopy
 Check ($result.unmatchedMembers.Count -eq $unmatched -and $result.consoleImages.Count -eq $console)
 Privacy;$script:passed++
}
try{
 Check (-not (Test-Path -LiteralPath $log))
 $m=Get-Content -LiteralPath (Join-Path $PSScriptRoot 'derivation.json') -Raw|ConvertFrom-Json
 Check ($m.state -ceq 'INTEGRATION_PENDING' -and -not $m.runnableCandidate -and -not $m.fullSourceAttestation)
 Check ($m.derived.Count -eq 2)
 foreach($d in $m.derived){Check ($d.name -cin @('Classify.v2.pending.txt','Browser.v2.pending.txt'));Check ((Get-FileHash -LiteralPath (Join-Path $PSScriptRoot $d.name) -Algorithm SHA256).Hash -ceq $d.sha256)}
 $c=Ast 'Classify.v2.pending.txt';$b=Ast 'Browser.v2.pending.txt'
 . ([scriptblock]::Create((FunctionText $c 'Classify')))
 . ([scriptblock]::Create((FunctionText $b 'Copy-ClassificationDiagnostics')))
 $inits=@($c.FindAll({param($x) $x -is [Management.Automation.Language.AssignmentStatementAst] -and $x.Left.Extent.Text -cin @('$script:classifyUnmatched','$script:consoleObservations')},$true))
 Check ($inits.Count -eq 2)
 $script:initializers=[scriptblock]::Create(($inits.Extent.Text -join "`n"))
 $tries=@($b.FindAll({param($x) $x -is [Management.Automation.Language.TryStatementAst] -and @($x.CatchClauses|Where-Object {$_.Extent.Text.Contains('Candidate prerequisite/runtime failure')}).Count -eq 1},$true))
 Check ($tries.Count -eq 1)
 $ct=@($tries[0].CatchClauses|Where-Object {$_.Extent.Text.Contains('Candidate prerequisite/runtime failure')})[0].Body.Extent.Text
 $script:handler=[scriptblock]::Create($ct.Substring(1,$ct.Length-2))
 $fc=$tries[0].Finally.Statements[0].Extent.Text;Check ($fc -ceq 'Copy-ClassificationDiagnostics')
 $script:finalCopy=[scriptblock]::Create($fc)
 $script:stageName='synthetic-host-start';$script:stageTrace=@()
 $node='C:\synthetic\node-link.exe';$nodeImage='C:\synthetic\node.exe';$hostScript='C:\synthetic\host.mjs'
 $helperPid=10;$chromePid=30;$chrome='C:\synthetic\chrome.exe';$chromeHash=Hash $chrome
 $profile='C:\synthetic\profile';$port=14795;$script:signer='CN=Microsoft Windows,O=Synthetic';$script:signatureStatus='Valid'
 $p=Member 10 $nodeImage 0 1 $true 'known'
 $h=Member 10 $nodeImage 0 1;$h.Arguments=@($node,$hostScript)
 Exercise 'clean-helper-strict-collections' @($h) 'declared-loopback-static-helper'
 $co={Member 20 'C:\Windows\System32\conhost.exe' 10 2 $false}
 $cr='natively-identified-owned-console';$err='Unidentified native console ownership/signer'
 Exercise 'signed-console-earlier-parent-unassigned' @($p,(& $co)) $cr '' 0 1
 $script:signatureStatus='NotSigned'
 Exercise 'invalid-signature-status' @($p,(& $co)) 'unclassified' $err 0 1
 $script:signatureStatus='Valid';$script:signer='CN=Other'
 Exercise 'bad-signer' @($p,(& $co)) 'unclassified' $err 0 1
 $script:signer='CN=Microsoft Windows,O=Synthetic'
 Exercise 'missing-parent' @((& $co)) 'unclassified' $err 0 1
 Exercise 'ambiguous-parent' @($p,$p,(& $co)) 'unclassified' $err 0 1
 $later=Member 10 $nodeImage 0 3 $true 'known'
 Exercise 'newer-parent' @($later,(& $co)) 'unclassified' $err 0 1
 $ur='unrecognised-owned-member'
 Exercise 'unknown-owned-privacy' @($p,(Member 21 'C:\synthetic\probe.exe' 10 2)) $ur '' 1 0
 Check ($result.unmatchedMembers[0].flagCount -eq 2)
 Exercise 'unknown-missing-parent' @((Member 21 'C:\synthetic\probe.exe' 10 2)) 'unclassified' 'Unowned native member shape' 1 0
 Exercise 'unknown-ambiguous-parent' @($p,$p,(Member 21 'C:\synthetic\probe.exe' 10 2)) 'unclassified' 'Unowned native member shape' 1 0
 Exercise 'unknown-newer-parent' @($later,(Member 21 'C:\synthetic\probe.exe' 10 2)) 'unclassified' 'Unowned native member shape' 1 0
 Exercise 'early-classification-throw' @($p,(Member 22 'C:\synthetic\probe.exe' 10 2 $false)) 'unclassified' 'Unowned native member shape' 1 0
 $many=@($p)+@(for($i=100;$i -lt 240;$i++){Member $i 'C:\synthetic\probe.exe' 10 2})
 Exercise 'bounded-records' $many $ur '' 128 0
 Check (@($job.Members|Where-Object Role -eq $ur).Count -eq 140)
 $consoles=@($p)+@(for($i=300;$i -lt 440;$i++){Member $i 'C:\Windows\System32\conhost.exe' 10 2 $false})
 Exercise 'bounded-console-records' $consoles $cr '' 0 128
 $script:caseId='copy-failure-preserves-primary';Reset
 $script:classifyUnmatched=$null;$h=Member 10 $nodeImage 0 1;$job=[pscustomobject]@{Members=@($h)};$caught=$null
 try{Classify}catch{$caught=$_;. $script:handler;Check ([object]::ReferenceEquals($primaryError,$caught));Check ($result.failureType -ceq $caught.Exception.GetType().FullName)}
 Check ($null -ne $caught);Check ($caught.Exception.Message -ceq 'HTTP root native argument mismatch')
 Check ($result.secondaryFailures -contains 'classification-diagnostic-copy-failed')
 . $script:finalCopy
 Privacy;$passed++
 $report=@{outcome='PASS';passed=$passed;nativeBrowser='UNVERIFIED';integration='PENDING'};$code=0
}catch{$report=@{outcome='FAIL';passed=$passed;caseId=$script:caseId;failureType=$_.Exception.GetType().FullName};$code=1}
try{
 $f=[IO.File]::Open($log,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None)
 try{$v=[Text.Encoding]::UTF8.GetBytes(($report|ConvertTo-Json -Depth 4));$f.Write($v,0,$v.Length)}finally{$f.Dispose()}
}catch{Write-Output 'পরীক্ষার ফল সংরক্ষণ ব্যর্থ।';exit 1}
if($code -eq 0){Write-Output 'Synthetic পরীক্ষা সফল; browser আচরণ অযাচাইকৃত।'}else{Write-Output 'Synthetic পরীক্ষা ব্যর্থ; বিস্তারিত error text সংরক্ষণ করা হয়নি।'}
exit $code
