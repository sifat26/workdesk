# Read-only preservation/static accounting; writes one CreateNew self-inclusive receipt.
# Only inspected/pinned Tree21 and MeasureRaw21 definitions are loaded; no candidate/runtime evaluation.
$ErrorActionPreference='Stop';Set-StrictMode -Version 2
$root=(Get-Location).Path;$dir=$PSScriptRoot;$utf8=New-Object Text.UTF8Encoding($false,$true)
function HashAudit([byte[]]$Bytes){$sha=[Security.Cryptography.SHA256]::Create();try{([BitConverter]::ToString($sha.ComputeHash($Bytes))).Replace('-','').ToLowerInvariant()}finally{$sha.Dispose()}}
function TextHashAudit([string]$Text){HashAudit ($utf8.GetBytes($Text))}
function JsonAudit([string]$Path){$utf8.GetString([IO.File]::ReadAllBytes($Path))|ConvertFrom-Json}
$baseline=JsonAudit (Join-Path $dir 'baseline-audit.json')
if((Get-FileHash -LiteralPath $baseline.originalBaseline).Hash.ToLowerInvariant() -cne $baseline.originalBaselineSha256){throw 'baseline-pin'}
$original=JsonAudit $baseline.originalBaseline
$helper=Join-Path (Split-Path $dir -Parent) 'integration-preparation-20261211-v21-6a93f2c8-r3/Verify-Preservation-v21.ps1'
if((Get-FileHash -LiteralPath $helper).Hash.ToLowerInvariant() -cne '2e6ada0fe2654437ce09e38977a634b536d60b1b5f3345c6c8cef42be1581302'){throw 'accounting-pin'}
$t=$null;$e=$null;$ast=[Management.Automation.Language.Parser]::ParseFile($helper,[ref]$t,[ref]$e)
$functions=@($ast.EndBlock.Statements|Where-Object {$_ -is [Management.Automation.Language.FunctionDefinitionAst] -and $_.Name -cin @('Tree21','MeasureRaw21')})
if($e.Count -or $functions.Count -ne 2){throw 'accounting-ast'}
. ([scriptblock]::Create(($functions|ForEach-Object {$_.Extent.Text}) -join "`n"))
$modified=@('docs/CURRENT_STATUS.md','reports/latest-session.md');$prefixes=New-Object Collections.ArrayList;$whole=0;$appendTotal=0L
if($original.originals.Count -ne 2088){throw 'original-count'}
for($i=0;$i -lt $original.originals.Count;$i+=3){
 $rel=[string]$original.originals[$i];$path=Join-Path $root $rel;$len=[int]$original.originals[$i+1];$hash=[string]$original.originals[$i+2]
 if(-not [IO.File]::Exists($path)){throw 'original-missing'}
 if($rel -cin $modified){
  $raw=[IO.File]::ReadAllBytes($path);if($raw.Length -le $len){throw 'append-absent'}
  $prefix=New-Object byte[] $len;[Array]::Copy($raw,$prefix,$len)
  if((HashAudit $prefix) -cne $hash){throw 'prefix-changed'}
  $suffix=New-Object byte[] ($raw.Length-$len);[Array]::Copy($raw,$len,$suffix,0,$suffix.Length)
  $text=$utf8.GetString($suffix);if(-not $text.StartsWith("`n`n## M2.1b supplemental closure and sink audit (2026-12-11)")){throw 'append-marker'}
  $null=$prefixes.Add([ordered]@{path=$rel;prefixBytes=$len;prefixSha256=$hash;appendBytes=$suffix.Length;appendSha256=HashAudit $suffix;finalSha256=HashAudit $raw})
  $appendTotal+=$suffix.Length
 }else{
  if((Get-Item -LiteralPath $path).Length -ne $len -or (Get-FileHash -LiteralPath $path).Hash.ToLowerInvariant() -cne $hash){throw 'original-changed'};$whole++
 }
}
foreach($file in $baseline.extraOriginals){if((Get-Item -LiteralPath $file.path).Length -ne $file.bytes -or (Get-FileHash -LiteralPath $file.path).Hash.ToLowerInvariant() -cne $file.sha256){throw 'correction-changed'};$whole++}
$head=(git rev-parse HEAD).Trim();if($LASTEXITCODE){throw 'git-head'}
$index=TextHashAudit ((git ls-files --stage) -join "`n");if($LASTEXITCODE){throw 'git-index'}
$rawIndex=(Get-FileHash -LiteralPath (Join-Path $root '.git/index')).Hash.ToLowerInvariant()
$status=@(git --no-optional-locks status --porcelain=v1);if($LASTEXITCODE){throw 'git-status'}
$added=@($status|Where-Object {$_ -cnotin $baseline.status});$missing=@($baseline.status|Where-Object {$_ -cnotin $status})
$report='reports/milestones/2026-12-11-m2-1b-closure-sink-audit.md';$relative=$dir.Substring($root.Length+1).Replace('\','/')
$allowed=@(('?? '+$relative+'/'),('?? '+$report))
if($head -cne $baseline.head -or $index -cne $baseline.indexEntriesSha256 -or $rawIndex -cne $baseline.indexRawSha256 -or $missing.Count -or @($added|Where-Object {$_ -cnotin $allowed}).Count){throw 'git-preservation'}
$passed=@();foreach($pair in @(@('closure-fresh.json',26),@('sinks-fresh.json',10),@('oracle-fresh.json',21))){$receipt=JsonAudit (Join-Path $dir $pair[0]);if($receipt.passed -ne $pair[1] -or $receipt.failed -ne 0){throw 'fresh-checks'};$passed+=([string]$pair[1]+'/0')}
$files=@(Get-ChildItem -LiteralPath $dir -File|Sort-Object Name);$fresh=@($files)+@(Get-Item -LiteralPath $report)
if($files.Count -ne 9){throw 'fresh-file-count-before-receipt'}
$fileRows=@($fresh|ForEach-Object {
 if($_.Attributes -band [IO.FileAttributes]::ReparsePoint){throw 'fresh-reparse'}
 $raw=[IO.File]::ReadAllBytes($_.FullName);$null=$utf8.GetString($raw)
 if($raw.Length -ge 3 -and $raw[0] -eq 239 -and $raw[1] -eq 187 -and $raw[2] -eq 191){throw 'fresh-bom'}
 [ordered]@{path=$_.FullName.Substring($root.Length+1).Replace('\','/');bytes=$raw.Length;sha256=HashAudit $raw}
})
$linkCount=0;$passageCount=0
foreach($md in @($report)+$modified){
 $full=Join-Path $root $md;$text=[IO.File]::ReadAllText($full,$utf8)
 if($md -cin $modified){$text=$text.Substring($text.IndexOf('## M2.1b supplemental closure and sink audit (2026-12-11)'))}
 foreach($match in [regex]::Matches($text,'\]\(<([^>]+)>\)')){
  $parts=$match.Groups[1].Value -split '#text=',2;$target=[IO.Path]::GetFullPath((Join-Path (Split-Path $full -Parent) $parts[0]))
  if(-not [IO.File]::Exists($target) -and $target -cne (Join-Path $dir 'preservation-audit.json')){throw 'link-missing'};$linkCount++
  if($parts.Count -eq 2){if(-not [IO.File]::ReadAllText($target,$utf8).Contains($parts[1])){throw 'passage-missing'};$passageCount++}
 }
}
# The final receipt link is checked for its exact expected CreateNew path before it exists.
# Link resolution above allows this one forward reference only after path comparison.
$newBefore=Tree21 $dir;$reportBytes=(Get-Item -LiteralPath $report).Length;$rawBefore=MeasureRaw21
$reviewBefore=$newBefore+$reportBytes+$appendTotal
if($rawBefore -ne [long]$baseline.rawBefore+$reviewBefore){throw 'unexplained-growth'}
$r=[ordered]@{date='2026-12-11';result='PASS';wholeOriginalsUnchanged=$whole;originalDocumentPrefixesUnchanged=$prefixes.Count;originalFiles=709;correctionFilesUnchanged=13;prefixes=@($prefixes.ToArray());head=$head;headUnchanged=$true;indexEntriesUnchanged=$true;indexRawUnchanged=$true;indexRawSha256=$rawIndex;initialStatusEntries=$baseline.status.Count;finalStatusEntries=$status.Count;newStatusEntries=$added;priorUnstagedEditsPreserved=$true;overallDiffUnchanged=$false;overallDiffReason='Two authorized append-only document edits';newFilesIncludingThisReceipt=11;modifiedFiles=$modified;deletedFiles=@();linksVerified=$linkCount;passagesVerified=$passageCount;strictUtf8NoBom=$true;freshSuites=$passed;rawBeforeCorrection=98421866L;correctionBytes=311825;rawBeforeReview=98733691L;rawFinal=0L;reviewBytesIncludingReceipt=0L;combinedBytes=0L;cap=109051904;reserve=5242880;envelope=2784260;closeoutReceiptIncluded=4096;headroom=0L;combinedCeiling=524288;remainingCombinedAllowance=0L;receiptBytes=0;files=$fileRows;selfHashExcluded=$true;fullSourceAttestation=$false;allDiagnosticSinksBounded=$false;runtimeAuthorized=$false;runnableCandidate=$false;notRun=@('Product unit/integration','lint','formatter','typecheck','build','database','Chrome/browser/Node/JS/native/runtime','candidate Run/Verify/import/evaluation','consumed replay/signals/install/deploy');limitations=@('Selected source integrity/oracle only; no semantic completeness','No complete inherited sink allocation/privacy proof','Original candidate retains original attestor','Policy raw accounting excludes designated profile/cache/store/reparse trees','No backward raw-index claim for the preceding correction interval')}
for($i=0;$i -lt 12;$i++){
 $r.reviewBytesIncludingReceipt=$reviewBefore+[long]$r.receiptBytes;$r.combinedBytes=311825L+$r.reviewBytesIncludingReceipt
 $r.rawFinal=$rawBefore+[long]$r.receiptBytes;$r.headroom=109051904L-$r.rawFinal-5242880L-2784260L
 $r.remainingCombinedAllowance=524288L-$r.combinedBytes
 $bytes=$utf8.GetBytes(($r|ConvertTo-Json -Depth 12 -Compress)+"`n")
 if($bytes.Length -eq $r.receiptBytes){break};$r.receiptBytes=$bytes.Length
}
if($bytes.Length -ne $r.receiptBytes -or $r.remainingCombinedAllowance -lt 0 -or $r.headroom -lt 0){throw 'final-budget'}
$out=Join-Path $dir 'preservation-audit.json';$stream=[IO.File]::Open($out,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None)
try{$stream.Write($bytes,0,$bytes.Length)}finally{$stream.Dispose()}
if(-not [IO.File]::Exists($out)){throw 'receipt-link-unresolved'}
if((MeasureRaw21) -ne $r.rawFinal -or (Tree21 $dir)+$reportBytes+$appendTotal -ne $r.reviewBytesIncludingReceipt){throw 'postwrite-accounting'}
[pscustomobject]@{preservation=$r.result;wholeOriginals=$whole;prefixes=$prefixes.Count;rawFinal=$r.rawFinal;reviewBytes=$r.reviewBytesIncludingReceipt;combinedBytes=$r.combinedBytes;headroom=$r.headroom;remainingAllowance=$r.remainingCombinedAllowance;receiptBytes=$r.receiptBytes;links=$linkCount;passages=$passageCount}|ConvertTo-Json
