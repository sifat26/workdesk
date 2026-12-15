$ErrorActionPreference='Stop';Set-StrictMode -Version 2.0
$base=Split-Path $PSScriptRoot -Parent;$log=Join-Path $PSScriptRoot 'build-result.json'
function Put($p,[string]$s){
 $f=[IO.File]::Open($p,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None)
 try{$v=[Text.Encoding]::UTF8.GetBytes($s);$f.Write($v,0,$v.Length)}finally{$f.Dispose()}
}
function Pinned($n,$h){
 $v=[IO.File]::ReadAllBytes((Join-Path $base $n));$sha=[Security.Cryptography.SHA256]::Create()
 try{$actual=([BitConverter]::ToString($sha.ComputeHash($v))).Replace('-','')}finally{$sha.Dispose()}
 if($actual -cne $h){throw 'Source hash mismatch'}
 ([Text.Encoding]::UTF8.GetString($v)).TrimStart([char]0xfeff).Replace("`r`n","`n")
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
 $names=@('Classify.v2.pending.txt','Browser.v2.pending.txt','derivation.json','build-result.json','test-result-r3-c57dea01.json')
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
 One ([ref]$b) 'Classify.integrated-v20.ps1' 'Classify.v2.pending.txt'
 One ([ref]$b) 'if($script:classifyUnmatched -and @($script:classifyUnmatched).Count){ $result.unmatchedMembers=@($script:classifyUnmatched) }' 'Copy-ClassificationDiagnostics'
 One ([ref]$b) 'if($script:consoleObservations -and @($script:consoleObservations).Count){ $result.consoleImages=@($script:consoleObservations) }' ''
 $a=Parse $b
 $cs=@($a.FindAll({param($x) $x -is [Management.Automation.Language.CatchClauseAst] -and $x.Extent.Text.Contains('Candidate prerequisite/runtime failure')},$true))
 if($cs.Count -ne 1){throw 'Catch boundary mismatch'}
 $old=$cs[0].Extent.Text;$new=$old
 if([regex]::Matches($new,[regex]::Escape('$_.Exception')).Count -ne 4){throw 'Exception reference count mismatch'}
 $new=$new.Replace('$_.Exception','$primaryError.Exception')
 One ([ref]$new) 'catch {' "catch {`n `$primaryError=`$_;Copy-ClassificationDiagnostics"
 $final=$cs[0].Parent.Finally.Extent.Text
 if(-not $final.StartsWith('{')){throw 'Finally boundary mismatch'}
 One ([ref]$b) $old $new
 One ([ref]$b) $final ($final.Insert(1,"`n Copy-ClassificationDiagnostics`n"))
 $null=Parse $c;$null=Parse $b
 Put (Join-Path $PSScriptRoot $names[0]) $c;Put (Join-Path $PSScriptRoot $names[1]) $b
 $ds=@();foreach($n in $names[0..1]){$ds+=@{name=$n;sha256=(Get-FileHash -LiteralPath (Join-Path $PSScriptRoot $n) -Algorithm SHA256).Hash}}
 Put (Join-Path $PSScriptRoot $names[2]) (@{state='INTEGRATION_PENDING';runnableCandidate=$false;fullSourceAttestation=$false;originalHashes=@($ch,$bh);derived=$ds}|ConvertTo-Json -Depth 5)
 Put $log (@{outcome='PASS';parseErrors=0;integration='PENDING';browserStarted=$false}|ConvertTo-Json)
 Write-Output 'Build PASS; integration PENDING.';exit 0
}catch{
 if(-not (Test-Path -LiteralPath $log)){try{Put $log (@{outcome='FAIL';failureType=$_.Exception.GetType().FullName}|ConvertTo-Json)}catch{}}
 Write-Output 'Build FAIL; error text omitted.';exit 1
}
