# Read-only preservation/static/accounting checks; writes one new receipt only.
$ErrorActionPreference='Stop';Set-StrictMode -Version 2.0
$root=(Get-Location).Path;$base='reports/milestones/evidence/2026-12-08-m2-1b-next-attempt';$dir=$base+'/guarded-integration-v28-20261212-a1';$report='reports/milestones/2026-12-12-m2-1b-guarded-integration.md'
$enc=New-Object Text.UTF8Encoding($false,$true)
function HashBytes28([byte[]]$Bytes){$h=[Security.Cryptography.SHA256]::Create();try{([BitConverter]::ToString($h.ComputeHash($Bytes))).Replace('-','').ToLowerInvariant()}finally{$h.Dispose()}}
function HashFile28([string]$Path){(Get-FileHash -LiteralPath $Path).Hash.ToLowerInvariant()}
function Assert28([bool]$Value,[string]$Code){if(-not $Value){throw $Code}}
$bl=Get-Content ($dir+'/baseline-v28.json') -Raw -Encoding UTF8|ConvertFrom-Json
$whole=0;$prefix=0;$docGrowth=0;$appends=@{}
foreach($row in $bl.files){$p=[string]$row[0];if($p.StartsWith('@/')){$p=$bl.pathAlias+$p.Substring(2)};$bytes=[IO.File]::ReadAllBytes((Join-Path $root $p));if($p -cin @('docs/CURRENT_STATUS.md','reports/latest-session.md')){
    Assert28 ($bytes.Length -ge $row[1]) 'prefix-size28';$first=New-Object byte[] ([int]$row[1]);[Array]::Copy($bytes,$first,$first.Length);Assert28 ((HashBytes28 $first) -ceq $row[2]) ('prefix28 '+$p);$prefix++;$docGrowth+=$bytes.Length-$row[1];$appends[$p]=$enc.GetString($bytes,[int]$row[1],$bytes.Length-[int]$row[1])
}else{Assert28 ($bytes.Length -eq $row[1] -and (HashBytes28 $bytes) -ceq $row[2]) ('original28 '+$p);$whole++}}
Assert28 ($whole -eq 742 -and $prefix -eq 2) 'baseline-count28'
$head=(git --no-optional-locks rev-parse HEAD);Assert28 ($LASTEXITCODE -eq 0 -and $head -ceq $bl.head) 'head28'
Assert28 ((HashFile28 '.git/index') -ceq $bl.index) 'index28'
$status=@(git --no-optional-locks status --porcelain=v1);Assert28 ($LASTEXITCODE -eq 0) 'status-command28'
$oldStatus=@($status|Where-Object {$_ -cne ('?? '+$dir+'/') -and $_ -cne ('?? '+$report)})
$statusHash=HashBytes28 ($enc.GetBytes(($oldStatus -join "`n")))
Assert28 ($oldStatus.Count -eq $bl.statusCount -and $statusHash -ceq $bl.statusSha256) 'status28'
$recipe=Get-Content ($base+'/integration-closure-20261211-v22-a1/Recipe-v22.json') -Raw -Encoding UTF8|ConvertFrom-Json
$roots=@{evidence=(Join-Path $root $base);preparation=(Join-Path $root ($base+'/integration-preparation-20261211-v21-6a93f2c8-r3'));retained='C:\Users\sifat\AppData\Local\Temp\workdesk-m2-1b-browser-0af24d4f-aa30-4657-bfc1-134a9784efbf'}
$recipeCount=0
foreach($s in $recipe.sources){$p=$s.key.Split('|');Assert28 ($p.Length -eq 2 -and $roots.ContainsKey($p[0]) -and $p[1] -notmatch '(^[\\/]|:|(^|[\\/])\.\.([\\/]|$))') 'recipe-path28';$file=Join-Path $roots[$p[0]] $p[1];$item=Get-Item -LiteralPath $file -Force;Assert28 ($item.Length -eq $s.bytes -and (HashFile28 $file) -ceq $s.sha256) 'recipe-preserve28';$walk=$item;while($null -ne $walk){Assert28 (-not ($walk.Attributes -band [IO.FileAttributes]::ReparsePoint)) 'recipe-reparse28';$walk=if($walk -is [IO.FileInfo]){$walk.Directory}else{$walk.Parent}};$recipeCount++}
Assert28 ($recipeCount -eq 114) 'recipe-count28'
$syntax=0;foreach($file in Get-ChildItem -LiteralPath $dir -Filter '*.ps1'){$t=$null;$e=$null;$null=[Management.Automation.Language.Parser]::ParseFile($file.FullName,[ref]$t,[ref]$e);Assert28 ($e.Count -eq 0) 'syntax28';$syntax++}
$candidate=[IO.File]::ReadAllText((Join-Path $root ($dir+'/Browser104-v28.pending.txt')));$t=$null;$e=$null;$ast=[Management.Automation.Language.Parser]::ParseInput($candidate,[ref]$t,[ref]$e);Assert28 ($e.Count -eq 0 -and $ast.EndBlock.Statements[0].Extent.Text -ceq "throw 'Integration pending: execution prohibited'") 'candidate-guard28'
$links=0;$docs=@{};$docs[$report]=[IO.File]::ReadAllText((Join-Path $root $report));foreach($key in $appends.Keys){$docs[$key]=$appends[$key]}
foreach($key in $docs.Keys){foreach($m in [regex]::Matches($docs[$key],'\]\(<([^>]+)>\)')){$parts=$m.Groups[1].Value.Split(@('#text='),[StringSplitOptions]::None);$path=[IO.Path]::GetFullPath((Join-Path (Split-Path (Join-Path $root $key) -Parent) $parts[0]));if($path -ceq [IO.Path]::GetFullPath((Join-Path $root ($dir+'/preservation-v28.json')))){$links++;continue};Assert28 ([IO.File]::Exists($path)) ('link28 '+$parts[0]);if($parts.Length -eq 2){Assert28 ([IO.File]::ReadAllText($path).Contains($parts[1])) 'locator28'};$links++}}
# Exact read-only port of RawAccounting-v5.cs, no compilation/import.
function MeasureTree28([string]$Path,[bool]$Temporary,[bool]$Logs){[long]$sum=0;$stack=New-Object 'Collections.Generic.Stack[string]';$stack.Push($Path);while($stack.Count){$next=$stack.Pop();$a=[IO.File]::GetAttributes($next);if($a -band [IO.FileAttributes]::ReparsePoint){continue};if($a -band [IO.FileAttributes]::Directory){$name=[IO.Path]::GetFileName($next);if($Temporary -and $name -cin @('profile','node_modules','store','cache','config','tmp')){continue};if($Logs -and $name -cin @('node_modules','cache')){continue};foreach($child in [IO.Directory]::EnumerateFileSystemEntries($next)){$stack.Push($child)}}elseif(-not $Logs -or $next.EndsWith('.log',[StringComparison]::OrdinalIgnoreCase)){$sum+=([IO.FileInfo]$next).Length}};return $sum}
[long]$history=0;foreach($p in [IO.Directory]::EnumerateFileSystemEntries('C:\Users\sifat\.copilot\session-state\50dd26c7-5f28-4fb3-a565-f2a5bdb6d674\files','m2-1b*')){$history+=MeasureTree28 $p $false $false}
$session=MeasureTree28 'C:\Users\sifat\.copilot\session-state\03aea6ad-3a03-446d-af12-d2f2c3b78564\files' $false $false
[long]$temporary=0;foreach($p in [IO.Directory]::EnumerateDirectories([IO.Path]::GetTempPath(),'workdesk-m2-1b-*')){$temporary+=MeasureTree28 $p $true $false}
[long]$repository=0;foreach($rel in @('reports/milestones','reports/milestones/evidence')){foreach($p in [IO.Directory]::EnumerateFiles((Join-Path $root $rel),'*m2-1b*')){$repository+=MeasureTree28 $p $false $false}}
foreach($rel in @('reports/milestones/evidence/2026-12-08-m2-1b-supervisor-repair',$base,'docs/CURRENT_STATUS.md','docs/DECISIONS.md','docs/M2_IMPLEMENTATION_PLAN.md','reports/latest-session.md')){$repository+=MeasureTree28 (Join-Path $root $rel) $false $false}
foreach($rel in @('apps','packages','.turbo')){$p=Join-Path $root $rel;if([IO.Directory]::Exists($p)){$repository+=MeasureTree28 $p $false $true}}
[long]$fixed=347682+25446+44315+29582+29325
$files=@(Get-ChildItem -LiteralPath $dir -File);$inventory=@(foreach($file in $files){[ordered]@{name=$file.Name;bytes=$file.Length;sha256=(HashFile28 $file.FullName)}})
[long]$retainedBeforeReceipt=($files|Measure-Object Length -Sum).Sum+(Get-Item $report).Length+$docGrowth
Assert28 ($repository-$bl.repositoryBefore -eq $retainedBeforeReceipt) 'repository-delta28'
$raw=$history+$session+$temporary+$repository+$fixed
$r=[ordered]@{version=28;status='PARTIAL';at=(Get-Date -Format o);wholeOriginals=$whole;documentPrefixes=$prefix;recipeSources=$recipeCount;head=$head;index=$bl.index;originalStatusSha256=$bl.statusSha256;syntaxFiles=$syntax;candidateSyntax='PASS_FIRST_BODY_THROW';links=$links;baselineSha256=(HashFile28 ($dir+'/baseline-v28.json'));inventory=$inventory;report=@{bytes=(Get-Item $report).Length;sha256=(HashFile28 $report)};documents=@(foreach($p in $appends.Keys){@{path=$p;bytes=(Get-Item $p).Length;sha256=(HashFile28 $p)}});history=$history;session=$session;temporary=$temporary;repositoryBeforeReceipt=$repository;fixed=$fixed;rawBefore=99509750;rawBeforeReceipt=$raw;receiptBytes=0;retainedGrowth=0;rawFinal=0;taskChargedBefore=1092884;taskChargedFinal=0;taskRemaining=0;taskCeiling=1572864;allocation=200000;allocationRemaining=0;cap=109051904;reserve=5242880;envelope=2784260;candidateReceipt=4096;emergencySlot=16384;protectedHeadroom=0;draftChargedOnce=18253;priorDiscardedDraftCharge=5000;newDiscardedFilesystemDraftCharge=0;staticGroups=10;finiteGroups=27;finiteFailed=0;hostileDispatch=0;fullSourceAttestation=$false;allDiagnosticSinksBounded=$false;runtimeAuthorized=$false;runnableCandidate=$false;selfHash='EXCLUDED to avoid circular digest; receipt length included';measurement='Sequential, not atomic reservation'}
for($i=0;$i -lt 20;$i++){$text=($r|ConvertTo-Json -Depth 10 -Compress)+"`n";$length=$enc.GetByteCount($text);if($length -eq $r.receiptBytes){break};$r.receiptBytes=$length;$r.retainedGrowth=$retainedBeforeReceipt+$length;$r.rawFinal=$raw+$length;$r.taskChargedFinal=$r.taskChargedBefore+$r.retainedGrowth;$r.taskRemaining=$r.taskCeiling-$r.taskChargedFinal;$r.allocationRemaining=$r.allocation-$r.retainedGrowth;$r.protectedHeadroom=$r.cap-$r.reserve-$r.envelope-$r.rawFinal}
Assert28 ($length -eq $r.receiptBytes -and $r.allocationRemaining -ge 0 -and $r.taskRemaining -ge 0 -and $r.protectedHeadroom -ge 0) 'funding28'
$receipt=Join-Path $root ($dir+'/preservation-v28.json');$bytes=$enc.GetBytes($text);$f=[IO.File]::Open($receipt,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None);try{$f.Write($bytes,0,$bytes.Length)}finally{$f.Dispose()};Assert28 ((Get-Item $receipt).Length -eq $r.receiptBytes -and [IO.File]::ReadAllText($receipt) -ceq $text) 'receipt-readback28'
$r|ConvertTo-Json -Depth 10 -Compress
