# PS5.1 read-only preservation/accounting plus one CreateNew derivative receipt.
# Never evaluates any candidate, imports JS, compiles native code or sends process signals.
$ErrorActionPreference='Stop';Set-StrictMode -Version 2.0
$dir=$PSScriptRoot;$root=(Get-Location).Path;$utf8=New-Object Text.UTF8Encoding($false,$true)
function HashBytes22([byte[]]$Bytes){$sha=[Security.Cryptography.SHA256]::Create();try{([BitConverter]::ToString($sha.ComputeHash($Bytes))).Replace('-','').ToLowerInvariant()}finally{$sha.Dispose()}}
function HashText22([string]$Text){HashBytes22 ($utf8.GetBytes($Text))}
function ReadJson22([string]$Path){$bytes=[IO.File]::ReadAllBytes($Path);if($bytes.Length -ge 3 -and $bytes[0] -eq 239 -and $bytes[1] -eq 187 -and $bytes[2] -eq 191){throw 'unexpected-bom'};$utf8.GetString($bytes)|ConvertFrom-Json}
$baselinePath=Join-Path $dir 'baseline-v22.json'
if((Get-FileHash $baselinePath).Hash.ToLowerInvariant() -cne '175b3967b21b4556195e5d163a2e9e84a7812342b9620ec776522c3d09028a0b'){throw 'baseline-pin'}
$baseline=ReadJson22 $baselinePath
# Only these previously inspected read-only function definitions are extracted, never the script body.
$accountingPath=Join-Path (Split-Path $dir -Parent) 'integration-preparation-20261211-v21-6a93f2c8-r3/Verify-Preservation-v21.ps1'
if((Get-FileHash $accountingPath).Hash.ToLowerInvariant() -cne '2e6ada0fe2654437ce09e38977a634b536d60b1b5f3345c6c8cef42be1581302'){throw 'accounting-pin'}
$tokens=$null;$errors=$null;$ast=[Management.Automation.Language.Parser]::ParseFile($accountingPath,[ref]$tokens,[ref]$errors)
if($errors.Count){throw 'accounting-parser'}
$functions=@($ast.EndBlock.Statements|Where-Object {$_ -is [Management.Automation.Language.FunctionDefinitionAst] -and $_.Name -cin @('Tree21','MeasureRaw21')})
if($functions.Count -ne 2){throw 'accounting-functions'}
. ([scriptblock]::Create(($functions|ForEach-Object {$_.Extent.Text}) -join "`n"))
if($baseline.originals.Count -ne 2088){throw 'baseline-flat-triples'}
$count=0
for($i=0;$i -lt $baseline.originals.Count;$i+=3){
 $path=Join-Path $root ([string]$baseline.originals[$i]);$length=[long]$baseline.originals[$i+1];$hash=[string]$baseline.originals[$i+2]
 if(-not(Test-Path -LiteralPath $path -PathType Leaf)){throw 'original-missing'}
 if((Get-Item -LiteralPath $path).Length -ne $length -or (Get-FileHash -LiteralPath $path).Hash.ToLowerInvariant() -cne $hash){throw 'original-changed'}
 $count++
}
$head=(git rev-parse HEAD).Trim();if($LASTEXITCODE){throw 'git-head'}
$index=HashText22 ((git ls-files --stage) -join "`n");if($LASTEXITCODE){throw 'git-index'}
$diff=HashText22 ((git diff --no-ext-diff --binary) -join "`n");if($LASTEXITCODE){throw 'git-diff'}
$status=@(git status --porcelain=v1);if($LASTEXITCODE){throw 'git-status'}
$missing=@($baseline.status|Where-Object {$_ -cnotin $status})
$added=@($status|Where-Object {$_ -cnotin $baseline.status})
$relative=$dir.Substring($root.Length+1).Replace('\','/')
$unexpected=@($added|Where-Object {-not $_.StartsWith('?? '+$relative,[StringComparison]::Ordinal)})
if($head -cne $baseline.head -or $index -cne $baseline.indexSha256 -or $diff -cne $baseline.unstagedDiffSha256 -or $missing.Count -or $unexpected.Count){throw 'git-preservation'}
$indexRaw=(Get-FileHash -LiteralPath (Join-Path $root '.git/index')).Hash.ToLowerInvariant()
# The baseline index hash is the normalized ls-files --stage output, not raw index bytes.
# Raw bytes are recorded now only; there was no initial raw-byte baseline.
$closure=ReadJson22 (Join-Path $dir 'checks-v22.json')
$sinks=ReadJson22 (Join-Path $dir 'sink-checks-v22.json')
if($closure.passed -ne 26 -or $closure.failed -ne 0 -or $sinks.passed -ne 10 -or $sinks.failed -ne 0){throw 'checks-receipts'}
if((Get-FileHash (Join-Path $dir 'Sinks-v22.json')).Hash.ToLowerInvariant() -cne $sinks.inventorySha256){throw 'sink-inventory-changed-after-checks'}
$created=@(Get-ChildItem -LiteralPath $dir -File|Sort-Object Name)
foreach($file in $created){if($file.Attributes -band [IO.FileAttributes]::ReparsePoint){throw 'new-reparse'};$raw=[IO.File]::ReadAllBytes($file.FullName);$null=$utf8.GetString($raw);if($raw.Length -ge 3 -and $raw[0] -eq 239 -and $raw[1] -eq 187 -and $raw[2] -eq 191){throw 'new-file-bom'}}
$newBefore=[long]($created|Measure-Object Length -Sum).Sum
$rawBeforeReceipt=MeasureRaw21
if($rawBeforeReceipt -ne [long]$baseline.rawBefore+$newBefore){throw 'unexplained-raw-growth'}
$report=[ordered]@{version=22;date='2026-12-11';preservation='PASS';originalFiles=$count;originalMismatches=0;head=$head;headUnchanged=$true;indexEntrySha256=$index;indexEntriesUnchanged=$true;indexRawSha256=$indexRaw;indexRawBaselineAvailable=$false;unstagedDiffSha256=$diff;unstagedDiffUnchanged=$true;baselineStatusEntries=$baseline.status.Count;currentStatusEntries=$status.Count;newStatusEntries=$added;unexpectedStatusEntries=@();modifiedPreexistingFiles=@();deletedFiles=@();baselineRaw=[long]$baseline.rawBefore;rawBeforeReceipt=$rawBeforeReceipt;rawAfterReceipt=0L;newBytesIncludingReceipt=0L;receiptBytes=0;cap=109051904;reserve=5242880;envelope=2784260;envelopeIncludesCloseoutReceipt4096=$true;headroomAfterReceipt=0L;newWorkCeiling=524288;remainingReviewAndDocumentationAllowance=0L;minimumReviewRoomPreserved=131072;allNewFilesUtf8NoBom=$true;closureRegressionsPassed=26;sinkStaticChecksPassed=10;fullSourceAttestation=$false;allDiagnosticSinksBounded=$false;runtimeAuthorized=$false;runnableCandidate=$false;fileHashesExcludeThisSelfInclusiveReceipt=$true;files=@($created|ForEach-Object {[ordered]@{name=$_.Name;bytes=$_.Length;sha256=(Get-FileHash -LiteralPath $_.FullName).Hash.ToLowerInvariant()}});notRun=@('product unit/integration tests','lint','typecheck','build','candidate/browser/Node/JS/native/runtime/race tests');historicalSuites='49/49 and11/11 retained, not rerun';commands=@('git rev-parse HEAD','git ls-files --stage','git diff --no-ext-diff --binary','git status --porcelain=v1','Get-FileHash original696 and new files','PS5.1 AST extraction of pinned read-only Tree21/MeasureRaw21','Test-Closure-v22.ps1:26/26','Test-Sinks-v22.ps1:10/10 after timeout receipt-absence inspection','Verify-Preservation-v22.ps1');limitations=@('No semantic reachability proof from hashes/AST/regex census','No complete inherited sink allocation/privacy proof','Supplemental validator not integrated into unchanged r3 candidate','Semantic index baseline verified; initial raw index bytes were not captured')}
for($i=0;$i -lt 12;$i++){
 $report.rawAfterReceipt=$rawBeforeReceipt+[long]$report.receiptBytes
 $report.newBytesIncludingReceipt=$newBefore+[long]$report.receiptBytes
 $report.headroomAfterReceipt=109051904L-$report.rawAfterReceipt-5242880L-2784260L
 $report.remainingReviewAndDocumentationAllowance=524288L-$report.newBytesIncludingReceipt
 $bytes=$utf8.GetBytes(($report|ConvertTo-Json -Depth 10 -Compress)+"`n")
 if($bytes.Length -eq $report.receiptBytes){break};$report.receiptBytes=$bytes.Length
}
if($bytes.Length -ne $report.receiptBytes){throw 'self-size-unstable'}
if($report.headroomAfterReceipt -lt 0 -or $report.remainingReviewAndDocumentationAllowance -lt 131072){throw 'budget-review-room'}
$out=Join-Path $dir 'preservation-v22.json'
$f=[IO.File]::Open($out,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None)
try{$f.Write($bytes,0,$bytes.Length)}finally{$f.Dispose()}
$actualRaw=MeasureRaw21;$actualNew=Tree21 $dir
if($actualRaw -ne $report.rawAfterReceipt -or $actualNew -ne $report.newBytesIncludingReceipt){throw 'postwrite-self-inclusive-accounting'}
[pscustomobject]@{preservation='PASS';originals=$count;headAndIndexUnchanged=$true;rawAfter=$actualRaw;newBytes=$actualNew;headroom=$report.headroomAfterReceipt;reviewAllowance=$report.remainingReviewAndDocumentationAllowance;receiptBytes=$bytes.Length;runtimeAuthorized=$false;runnableCandidate=$false}|ConvertTo-Json
