$ErrorActionPreference='Stop';Set-StrictMode -Version 2.0
$base=Split-Path $PSScriptRoot -Parent
$log=Join-Path $PSScriptRoot 'build-result.json'
function Put($path,[string]$text){
 $f=[IO.File]::Open($path,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None)
 try{$bytes=[Text.Encoding]::UTF8.GetBytes($text);$f.Write($bytes,0,$bytes.Length)}finally{$f.Dispose()}
}
function Pinned($name,$expected){
 $bytes=[IO.File]::ReadAllBytes((Join-Path $base $name));$h=[Security.Cryptography.SHA256]::Create()
 try{$actual=([BitConverter]::ToString($h.ComputeHash($bytes))).Replace('-','')}finally{$h.Dispose()}
 if($actual -cne $expected){throw 'Source hash mismatch'}
 ([Text.Encoding]::UTF8.GetString($bytes)).TrimStart([char]0xfeff).Replace("`r`n","`n")
}
function One([ref]$s,[string]$old,[string]$new){
 if([regex]::Matches($s.Value,[regex]::Escape($old)).Count -ne 1){throw 'Replacement count mismatch'}
 $s.Value=$s.Value.Replace($old,$new)
}
function Parse([string]$s){
 $t=$null;$e=$null;$a=[Management.Automation.Language.Parser]::ParseInput($s,[ref]$t,[ref]$e)
 if($e.Count){throw 'Parse failed'};$a
}
try{
 $names=@('Classify.diagnostics-v1.pending.txt','Browser104.diagnostics-v1.pending.txt','derivation-v1.json','build-result.json','test-result.json')
 foreach($n in $names){if(Test-Path -LiteralPath (Join-Path $PSScriptRoot $n)){throw 'Output already exists'}}
 $ch='3A74CACB2F734F24E372FCC8747868CAD4B4F3E5FA89338BEFCD83075F57FCF9'
 $bh='A504B95A731BE77F8CE54CA192C2B718B807934F24CCB12420F0F591D88FC212'
 $c=Pinned 'Classify.integrated-v20.ps1' $ch;$b=Pinned 'Browser104-v20.ps1' $bh
 $init=@'
$script:classifyUnmatched = New-Object 'Collections.ArrayList'
$script:consoleObservations = New-Object 'Collections.ArrayList'
'@
 $copy=@'
function Copy-ClassificationDiagnostics {
 try {
  $result.unmatchedMembers=@($script:classifyUnmatched.ToArray() | Select-Object -First 128)
  $result.consoleImages=@($script:consoleObservations.ToArray() | Select-Object -First 128)
 } catch {
  try {if(@($result.secondaryFailures).Count -lt 16){$result.secondaryFailures+=,'classification-diagnostic-copy-failed'}} catch {}
 }
}
'@
 One ([ref]$c) 'function Classify {' ($init+"`nfunction Classify {")
 One ([ref]$c) 'if(-not $script:consoleObservations){ $script:consoleObservations = New-Object ''Collections.ArrayList'' }' ''
 One ([ref]$c) '$null = $script:consoleObservations.Add($consoleRecord)' 'if($script:consoleObservations.Count -lt 128){$null = $script:consoleObservations.Add($consoleRecord)}'
 One ([ref]$c) '$flagArguments = @($member.Arguments | Where-Object { $_ -match ''^--'' } | Select-Object -First 4)' '$flagCount = @($member.Arguments | Where-Object { $_ -match ''^--'' }).Count'
 One ([ref]$c) 'flagArguments        = @($flagArguments)' 'flagCount            = $flagCount'
 One ([ref]$c) 'if(-not $script:classifyUnmatched){ $script:classifyUnmatched = New-Object ''Collections.ArrayList'' }' ''
 One ([ref]$c) '$null = $script:classifyUnmatched.Add($record)' 'if($script:classifyUnmatched.Count -lt 128){$null = $script:classifyUnmatched.Add($record)}'
 One ([ref]$b) '$ErrorActionPreference=''Stop'';Set-StrictMode -Version 2.0' ("throw 'Integration pending: execution prohibited'`n"+'$ErrorActionPreference=''Stop'';Set-StrictMode -Version 2.0'+"`n"+$init+"`n"+$copy)
 One ([ref]$b) 'Classify.integrated-v20.ps1' 'Classify.diagnostics-v1.pending.txt'
 One ([ref]$b) 'if($script:classifyUnmatched -and @($script:classifyUnmatched).Count){ $result.unmatchedMembers=@($script:classifyUnmatched) }' 'Copy-ClassificationDiagnostics'
 One ([ref]$b) 'if($script:consoleObservations -and @($script:consoleObservations).Count){ $result.consoleImages=@($script:consoleObservations) }' ''
 $a=Parse $b
 $catches=@($a.FindAll({param($n) $n -is [Management.Automation.Language.CatchClauseAst] -and $n.Extent.Text.Contains('Candidate prerequisite/runtime failure')},$true))
 if($catches.Count -ne 1){throw 'Catch boundary mismatch'}
 $old=$catches[0].Extent.Text;$new=$old
 if([regex]::Matches($new,[regex]::Escape('$_.Exception')).Count -ne 4){throw 'Exception reference count mismatch'}
 $new=$new.Replace('$_.Exception','$primaryError.Exception')
 One ([ref]$new) 'catch {' "catch {`n `$primaryError=`$_;Copy-ClassificationDiagnostics"
 One ([ref]$b) $old $new
 One ([ref]$b) "} finally {`n `$token=`$null;`$environment=`$null" "} finally {`n Copy-ClassificationDiagnostics`n `$token=`$null;`$environment=`$null"
 $null=Parse $c;$null=Parse $b
 Put (Join-Path $PSScriptRoot $names[0]) $c
 Put (Join-Path $PSScriptRoot $names[1]) $b
 $derived=@();foreach($n in $names[0..1]){$derived+=@{name=$n;sha256=(Get-FileHash -LiteralPath (Join-Path $PSScriptRoot $n) -Algorithm SHA256).Hash}}
 Put (Join-Path $PSScriptRoot $names[2]) (@{state='INTEGRATION_PENDING';runnableCandidate=$false;fullSourceAttestation=$false;originalHashes=@($ch,$bh);derived=$derived}|ConvertTo-Json -Depth 5)
 Put $log (@{outcome='PASS';parseErrors=0;integration='PENDING';browserStarted=$false}|ConvertTo-Json)
 Write-Output 'প্রস্তুতি সফল; integration অসম্পূর্ণ।';exit 0
}catch{
 if(-not (Test-Path -LiteralPath $log)){try{Put $log (@{outcome='FAIL';failureType=$_.Exception.GetType().FullName}|ConvertTo-Json)}catch{}}
 Write-Output 'প্রস্তুতি ব্যর্থ; বিস্তারিত error text সংরক্ষণ করা হয়নি।';exit 1
}
