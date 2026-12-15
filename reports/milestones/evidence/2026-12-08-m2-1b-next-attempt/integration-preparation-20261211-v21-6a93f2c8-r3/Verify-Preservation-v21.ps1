param([Parameter(Mandatory=$true)][ValidatePattern('^preservation-[a-z0-9-]+\.json$')][string]$ResultName)
$ErrorActionPreference='Stop';Set-StrictMode -Version 2.0
$prep=$PSScriptRoot;$evidence=Split-Path $prep -Parent
$root=(Resolve-Path '.').Path
$baselinePath=Join-Path $evidence 'integration-preparation-20261211-v21-6a93f2c8\preservation-baseline.json'
if((Get-FileHash $baselinePath).Hash.ToLowerInvariant() -cne '3a9e4b6fd1ec67af21fe177b5e5ec97f2077c62799b44db2051235381062890e'){throw 'baseline-anchor'}
$baseline=Get-Content $baselinePath -Raw -Encoding UTF8|ConvertFrom-Json
$utf8=New-Object Text.UTF8Encoding($false,$true)
function HashText21([string]$Text){$sha=[Security.Cryptography.SHA256]::Create();try{([BitConverter]::ToString($sha.ComputeHash($utf8.GetBytes($Text)))).Replace('-','').ToLowerInvariant()}finally{$sha.Dispose()}}
# Read-only port of the inspected RawAccounting-v5.cs. No source is compiled.
function Tree21([string]$Path,[bool]$Temporary=$false,[bool]$Logs=$false) {
 $stack=New-Object 'Collections.Generic.Stack[string]';$stack.Push($Path);$total=0L
 while($stack.Count){
  $next=$stack.Pop();$attributes=[IO.File]::GetAttributes($next)
  if($attributes -band [IO.FileAttributes]::ReparsePoint){continue}
  if($attributes -band [IO.FileAttributes]::Directory){
   $name=[IO.Path]::GetFileName($next)
   if($Temporary -and $name -cin @('profile','node_modules','store','cache','config','tmp')){continue}
   if($Logs -and $name -cin @('node_modules','cache')){continue}
   foreach($child in [IO.Directory]::EnumerateFileSystemEntries($next)){$stack.Push($child)}
  }elseif(-not $Logs -or $next.EndsWith('.log',[StringComparison]::OrdinalIgnoreCase)){$total+=(Get-Item -LiteralPath $next -Force).Length}
 }
 $total
}
function MeasureRaw21 {
 $total=347682L+25446L+44315L+29582L+29325L
 $history='C:\Users\sifat\.copilot\session-state\50dd26c7-5f28-4fb3-a565-f2a5bdb6d674\files'
 foreach($path in [IO.Directory]::EnumerateFileSystemEntries($history,'m2-1b*')){$total+=Tree21 $path}
 $total+=Tree21 'C:\Users\sifat\.copilot\session-state\03aea6ad-3a03-446d-af12-d2f2c3b78564\files'
 foreach($path in [IO.Directory]::EnumerateDirectories([IO.Path]::GetTempPath(),'workdesk-m2-1b-*')){$total+=Tree21 $path $true}
 foreach($relative in @('reports\milestones','reports\milestones\evidence')){foreach($path in [IO.Directory]::EnumerateFiles((Join-Path $root $relative),'*m2-1b*')){$total+=Tree21 $path}}
 foreach($relative in @('reports\milestones\evidence\2026-12-08-m2-1b-supervisor-repair','reports\milestones\evidence\2026-12-08-m2-1b-next-attempt')){$total+=Tree21 (Join-Path $root $relative)}
 foreach($relative in @('docs\CURRENT_STATUS.md','docs\DECISIONS.md','docs\M2_IMPLEMENTATION_PLAN.md','reports\latest-session.md')){$total+=Tree21 (Join-Path $root $relative)}
 foreach($relative in @('apps','packages','.turbo')){$path=Join-Path $root $relative;if([IO.Directory]::Exists($path)){$total+=Tree21 $path $false $true}}
 $total
}
$originalMismatches=New-Object Collections.ArrayList
foreach($old in $baseline.originals){
 $path=Join-Path $root $old.path
 if(-not(Test-Path -LiteralPath $path -PathType Leaf)){$null=$originalMismatches.Add(@{path=$old.path;category='missing'});continue}
 if((Get-Item -LiteralPath $path).Length -ne $old.bytes -or (Get-FileHash -LiteralPath $path).Hash.ToLowerInvariant() -cne $old.sha256){$null=$originalMismatches.Add(@{path=$old.path;category='changed'})}
}
$index=HashText21 ((git ls-files --stage) -join "`n")
$diff=HashText21 ((git diff --no-ext-diff --binary) -join "`n")
$head=(git rev-parse HEAD).Trim()
$status=@(git status --porcelain=v1)
$missingStatus=@($baseline.status|Where-Object {$_ -cnotin $status})
$addedStatus=@($status|Where-Object {$_ -cnotin $baseline.status})
$expectedPrefix='?? reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8'
$unexpectedStatus=@($addedStatus|Where-Object {-not $_.StartsWith($expectedPrefix,[StringComparison]::Ordinal)})
$dirs=@(Get-ChildItem -LiteralPath $evidence -Directory|Where-Object {$_.Name.StartsWith('integration-preparation-20261211-v21-6a93f2c8',[StringComparison]::Ordinal)})
$created=@($dirs|Get-ChildItem -Recurse -File|Sort-Object FullName)
$preparationBytes=[long]($created|Measure-Object Length -Sum).Sum
$raw=MeasureRaw21
$report=[ordered]@{
 date='2026-12-11';head=$head;headUnchanged=($head -ceq $baseline.head)
 indexEntrySha256=$index;indexEntriesUnchanged=($index -ceq $baseline.indexSha256)
 unstagedDiffSha256=$diff;unstagedDiffUnchanged=($diff -ceq $baseline.unstagedDiffSha256)
 originalCount=$baseline.originals.Count;originalMismatches=@($originalMismatches.ToArray())
 baselineStatusEntries=$baseline.status.Count;currentStatusEntries=$status.Count
 missingOrChangedBaselineStatusEntries=$missingStatus;newStatusEntries=$addedStatus;unexpectedNewStatusEntries=$unexpectedStatus
 historicalRecoveryStillAbsent=(-not(Test-Path (Join-Path $evidence 'integration-recovery-20261210-r3-9c42d6e1')))
 rawBeforePreparation=[long]$baseline.rawBeforePreparation;rawMeasuredBeforeThisReceipt=$raw
 preparationBytesBeforeThisReceipt=$preparationBytes;preparationCeiling=1048576
 cap=109051904;reserve=5242880;envelope=2784260
 headroomBeforeThisReceipt=(109051904L-$raw-5242880L-2784260L)
 createdFilesBeforeThisReceipt=@($created|ForEach-Object {$_.FullName.Substring($root.Length+1).Replace('\','/')})
 modifiedPreexistingFiles=@();deletedFiles=@();runtimeAuthorized=$false;runnableCandidate=$false
}
$bytes=$utf8.GetBytes(($report|ConvertTo-Json -Depth 8)+"`n")
$report['receiptBytes']=$bytes.Length
# Stabilize the self-size field; no filesystem write occurs until it stabilizes.
for($i=0;$i -lt 8;$i++){
 $bytes=$utf8.GetBytes(($report|ConvertTo-Json -Depth 8)+"`n")
 if($report.receiptBytes -eq $bytes.Length){break};$report.receiptBytes=$bytes.Length
}
if($report.receiptBytes -ne $bytes.Length){throw 'receipt-size-stability'}
if($originalMismatches.Count -or -not $report.headUnchanged -or -not $report.indexEntriesUnchanged -or -not $report.unstagedDiffUnchanged -or $missingStatus.Count -or $unexpectedStatus.Count){throw 'preservation-check-failed'}
if($preparationBytes+$bytes.Length -gt 1048576 -or $raw+$bytes.Length+5242880L+2784260L -gt 109051904L){throw 'preparation-unfunded'}
$f=[IO.File]::Open((Join-Path $prep $ResultName),[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None)
try{$f.Write($bytes,0,$bytes.Length)}finally{$f.Dispose()}
[pscustomobject]@{preservation='PASS';originals=$baseline.originals.Count;preparationBytesAfterThisReceipt=$preparationBytes+$bytes.Length;rawAfterThisReceipt=$raw+$bytes.Length;headroomAfterThisReceipt=109051904L-$raw-$bytes.Length-5242880L-2784260L;receiptBytes=$bytes.Length}|ConvertTo-Json
