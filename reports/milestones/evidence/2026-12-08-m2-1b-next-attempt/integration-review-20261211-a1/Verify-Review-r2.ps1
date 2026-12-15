param([Parameter(Mandatory=$true)][ValidatePattern('^preservation-review-[a-z0-9-]+\.json$')][string]$ResultName)
$ErrorActionPreference='Stop';Set-StrictMode -Version 2.0
$root=(Resolve-Path '.').Path;$utf8=New-Object Text.UTF8Encoding($false,$true)
function HashBytesReview([byte[]]$Bytes){$sha=[Security.Cryptography.SHA256]::Create();try{([BitConverter]::ToString($sha.ComputeHash($Bytes))).Replace('-','').ToLowerInvariant()}finally{$sha.Dispose()}}
function HashTextReview([string]$Text){HashBytesReview $utf8.GetBytes($Text)}
$baselinePath=Join-Path $PSScriptRoot 'baseline.json'
if((Get-FileHash $baselinePath).Hash.ToLowerInvariant() -cne '1c295fb016e38785035fb0b245d7a841ddc3620a7454c8c5ad89cc1a9da9f023'){throw 'baseline-pin'}
$b=$utf8.GetString([IO.File]::ReadAllBytes($baselinePath))|ConvertFrom-Json
$out=Join-Path $PSScriptRoot $ResultName;if(Test-Path -LiteralPath $out){throw 'result-exists'}
$allowed=@('docs/CURRENT_STATUS.md','reports/latest-session.md')
$prefixes=New-Object Collections.ArrayList;$mismatches=New-Object Collections.ArrayList;$unchanged=0
foreach($old in $b.originals){
 $path=Join-Path $root $old.path
 if(-not(Test-Path -LiteralPath $path -PathType Leaf)){$null=$mismatches.Add($old.path);continue}
 $bytes=[IO.File]::ReadAllBytes($path)
 if($old.path -cin $allowed){
  if($bytes.Length -le $old.bytes){throw 'document-not-appended'}
  $prefix=New-Object byte[] ([int]$old.bytes);[Array]::Copy($bytes,0,$prefix,0,$prefix.Length)
  if((HashBytesReview $prefix) -cne $old.sha256){throw 'document-prefix-changed'}
  $null=$prefixes.Add([ordered]@{path=$old.path;priorBytes=$old.bytes;preserved=$true;appendedBytes=$bytes.Length-$old.bytes})
 }elseif($bytes.Length -ne $old.bytes -or (HashBytesReview $bytes) -cne $old.sha256){$null=$mismatches.Add($old.path)}else{$unchanged++}
}
$head=(git rev-parse HEAD).Trim();if($LASTEXITCODE){throw 'git-head'}
$index=HashTextReview ((git ls-files --stage) -join "`n");if($LASTEXITCODE){throw 'git-index'}
$status=@(git status --porcelain=v1);if($LASTEXITCODE){throw 'git-status'}
$missing=@($b.status|Where-Object {$_ -cnotin $status});$added=@($status|Where-Object {$_ -cnotin $b.status})
$reportPath='reports/milestones/2026-12-11-m2-1b-no-browser-integration-preparation.md'
$reviewRelative=$PSScriptRoot.Substring($root.Length+1).Replace('\','/')
$allowedNewStatus=@("?? $reportPath","?? $reviewRelative/")
$unexpected=@($added|Where-Object {$_ -cnotin $allowedNewStatus})
if($mismatches.Count -or $missing.Count -or $unexpected.Count -or $head -cne $b.head -or $index -cne $b.indexSha256){throw 'preservation-failed'}
# Port only the two reviewed read-only accounting functions, not the historical script body.
$accounting='reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r3/Verify-Preservation-v21.ps1'
$oldAccounting=@($b.originals|Where-Object {$_.path -ceq $accounting})
if($oldAccounting.Count -ne 1 -or (Get-FileHash $accounting).Hash.ToLowerInvariant() -cne $oldAccounting[0].sha256){throw 'accounting-source-pin'}
$t=$null;$e=$null;$ast=[Management.Automation.Language.Parser]::ParseFile((Join-Path $root $accounting),[ref]$t,[ref]$e);if($e.Count){throw 'accounting-parse'}
foreach($name in @('Tree21','MeasureRaw21')){$fn=@($ast.FindAll({param($x)$x -is [Management.Automation.Language.FunctionDefinitionAst] -and $x.Name -ceq $name},$true));if($fn.Count -ne 1){throw 'accounting-function'};. ([scriptblock]::Create($fn[0].Extent.Text))}
$raw=MeasureRaw21
$evidence=Split-Path $PSScriptRoot -Parent
$prepDirs=@(Get-ChildItem -LiteralPath $evidence -Directory|Where-Object {$_.Name.StartsWith('integration-preparation-20261211-v21-6a93f2c8',[StringComparison]::Ordinal)})
$prepBytes=0L;foreach($dir in $prepDirs){$prepBytes+=Tree21 $dir.FullName}
# Validate every local link in the report and just the freshly appended text in the two old records.
$links=0;$passages=0
foreach($relative in @($reportPath)+$allowed){
 $path=Join-Path $root $relative;$bytes=[IO.File]::ReadAllBytes($path)
 if($relative -cin $allowed){$old=@($b.originals|Where-Object {$_.path -ceq $relative});$text=$utf8.GetString($bytes,[int]$old[0].bytes,$bytes.Length-[int]$old[0].bytes)}else{$text=$utf8.GetString($bytes)}
 foreach($match in [regex]::Matches($text,'\[[^\]]+\]\(<([^>]+)>\)')){
  $target=$match.Groups[1].Value;if($target -match '^https?://'){continue};$fragmentAt=$target.IndexOf('#');if($fragmentAt -lt 0){$split=@($target)}else{$split=@($target.Substring(0,$fragmentAt),$target.Substring($fragmentAt+1))}
  $full=[IO.Path]::GetFullPath((Join-Path (Split-Path $path -Parent) $split[0]))
  if(-not $full.StartsWith($root+[IO.Path]::DirectorySeparatorChar,[StringComparison]::OrdinalIgnoreCase) -or (-not(Test-Path -LiteralPath $full) -and $full -cne $out)){throw "link-target:$target"}
  if($split.Length -eq 2){if(-not $split[1].StartsWith('text=',[StringComparison]::Ordinal)){throw 'passage-link-format'};$needle=$split[1].Substring(5);if(-not [IO.File]::ReadAllText($full,$utf8).Contains($needle)){throw "passage-target:$target"};$passages++}
  elseif($split[0].EndsWith('.md',[StringComparison]::OrdinalIgnoreCase)){throw 'markdown-passage-missing'}
  $links++
 }
}
# Include this receipt itself in the final file inventory and raw measurement without overwriting.
$known=@{};foreach($old in $b.originals){$known[$old.path]=$true}
$current=@(git -c core.quotePath=false ls-files --cached --others --exclude-standard|Sort-Object -Unique);if($LASTEXITCODE){throw 'git-inventory'}
$newFiles=@($current|Where-Object {-not $known.ContainsKey($_) -and (Test-Path -LiteralPath (Join-Path $root $_) -PathType Leaf)})
$receiptRelative=$out.Substring($root.Length+1).Replace('\','/')
$r=[ordered]@{outcome='PASS';date=(Get-Date -Format o);head=$head;headUnchanged=$true;indexEntriesUnchanged=$true;indexSha256=$index;originalCount=$b.originals.Count;unchangedOriginalFiles=$unchanged;modifiedOnlyByAppend=@($prefixes.ToArray());mismatches=@($mismatches.ToArray());deletedFiles=@();baselineStatusEntries=$b.status.Count;currentStatusEntries=$status.Count;missingBaselineStatusEntries=$missing;newStatusEntries=$added;unexpectedStatusEntries=$unexpected;createdFiles=@($newFiles)+@($receiptRelative);linksChecked=$links;exactTextPassagesChecked=$passages;linkScope='Full new report and appended sections of two prior records; untouched historical links not rerun';rawBeforeReceipt=$raw;rawAfterReceipt=0L;receiptBytes=0;preparationBytes=$prepBytes;preparationCeiling=1048576;reviewArtifactsIncludedInRaw=$true;cap=109051904;reserve=5242880;envelope=2784260;headroomAfterReceipt=0L;runtimeAuthorized=$false;candidateEvaluated=$false;nativeCompiled=$false}
for($i=0;$i -lt 12;$i++){$bytes=$utf8.GetBytes(($r|ConvertTo-Json -Depth 10)+"`n");if($r.receiptBytes -eq $bytes.Length){break};$r.receiptBytes=$bytes.Length;$r.rawAfterReceipt=$raw+$bytes.Length;$r.headroomAfterReceipt=109051904L-$raw-$bytes.Length-5242880L-2784260L}
if($r.receiptBytes -ne $bytes.Length){throw 'receipt-stability'}
if($r.headroomAfterReceipt -lt 0 -or $prepBytes -gt 1048576){throw 'unfunded'}
$f=[IO.File]::Open($out,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None);try{$f.Write($bytes,0,$bytes.Length)}finally{$f.Dispose()}
$r|ConvertTo-Json -Depth 10
