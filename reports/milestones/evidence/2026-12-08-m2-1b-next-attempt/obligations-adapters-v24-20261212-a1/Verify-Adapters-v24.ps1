# Reviewed accounting/preservation closeout only. No tests, candidate evaluation,
# native compilation, signaling, deletion, or profile/session creation.
# External read authority was explicitly granted for unchanged accounting roots.
$ErrorActionPreference='Stop'
Set-StrictMode -Version 2.0
$env:GIT_OPTIONAL_LOCKS='0'
$root=(Resolve-Path '.').Path
$home24=$PSScriptRoot
$baseline=Get-Content (Join-Path $home24 'baseline-v24.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$utf8=New-Object Text.UTF8Encoding($false,$true)
function Hash24([byte[]]$Bytes){
 $sha=[Security.Cryptography.SHA256]::Create()
 try{([BitConverter]::ToString($sha.ComputeHash($Bytes))).Replace('-','').ToLowerInvariant()}finally{$sha.Dispose()}
}
function Tree24([string]$Path,[bool]$Temporary=$false,[bool]$Logs=$false){
 $stack=New-Object 'Collections.Generic.Stack[string]';$stack.Push($Path);$total=0L;$count=0
 while($stack.Count){
  $next=$stack.Pop();$a=[IO.File]::GetAttributes($next)
  if($a -band [IO.FileAttributes]::ReparsePoint){continue}
  if($a -band [IO.FileAttributes]::Directory){
   $name=[IO.Path]::GetFileName($next)
   if($Temporary -and $name -cin @('profile','node_modules','store','cache','config','tmp')){continue}
   if($Logs -and $name -cin @('node_modules','cache')){continue}
   foreach($child in [IO.Directory]::EnumerateFileSystemEntries($next)){$stack.Push($child)}
  }elseif(-not $Logs -or $next.EndsWith('.log',[StringComparison]::OrdinalIgnoreCase)){
   $total+=(Get-Item -LiteralPath $next -Force).Length;$count++
  }
 }
 [pscustomobject]@{bytes=$total;files=$count}
}
function Accounting24 {
 $parts=[ordered]@{};$total=0L
 $history='C:\Users\sifat\.copilot\session-state\50dd26c7-5f28-4fb3-a565-f2a5bdb6d674\files'
 $n=0L;foreach($p in [IO.Directory]::EnumerateFileSystemEntries($history,'m2-1b*')){$n+=(Tree24 $p).bytes};$parts.history=$n
 $parts.session=(Tree24 'C:\Users\sifat\.copilot\session-state\03aea6ad-3a03-446d-af12-d2f2c3b78564\files').bytes
 $n=0L;foreach($p in [IO.Directory]::EnumerateDirectories([IO.Path]::GetTempPath(),'workdesk-m2-1b-*')){$n+=(Tree24 $p $true).bytes};$parts.temporary=$n
 $n=0L
 foreach($r in @('reports\milestones','reports\milestones\evidence')){foreach($p in [IO.Directory]::EnumerateFiles((Join-Path $root $r),'*m2-1b*')){$n+=(Tree24 $p).bytes}}
 foreach($r in @('reports\milestones\evidence\2026-12-08-m2-1b-supervisor-repair','reports\milestones\evidence\2026-12-08-m2-1b-next-attempt','docs\CURRENT_STATUS.md','docs\DECISIONS.md','docs\M2_IMPLEMENTATION_PLAN.md','reports\latest-session.md')){$n+=(Tree24 (Join-Path $root $r)).bytes}
 foreach($r in @('apps','packages','.turbo')){$p=Join-Path $root $r;if([IO.Directory]::Exists($p)){$n+=(Tree24 $p $false $true).bytes}}
 $parts.repository=$n;$parts.fixed=476350L
 foreach($v in $parts.Values){$total+=$v}
 [pscustomobject]@{total=$total;components=$parts}
}
$modified=@('docs/CURRENT_STATUS.md','reports/latest-session.md')
$whole=0;$prefixes=@()
foreach($old in $baseline.files){
 $p=Join-Path $root $old.path
 if(-not [IO.File]::Exists($p)){throw 'original-missing'}
 if($old.path -cin $modified){
  $bytes=[IO.File]::ReadAllBytes($p)
  if($bytes.Length -le $old.bytes){throw 'document-not-appended'}
  $prefix=New-Object byte[] $old.bytes;[Array]::Copy($bytes,$prefix,$old.bytes)
  if((Hash24 $prefix) -cne $old.sha256){throw 'document-prefix-changed'}
  $prefixes+=,[ordered]@{path=$old.path;prefixBytes=$old.bytes;prefixSha256=$old.sha256;appendBytes=$bytes.Length-$old.bytes;finalSha256=(Hash24 $bytes)}
 }else{
  if((Get-Item -LiteralPath $p).Length -ne $old.bytes -or (Get-FileHash -LiteralPath $p).Hash.ToLowerInvariant() -cne $old.sha256){throw ('original-changed: '+$old.path)}
  $whole++
 }
}
if((git --no-optional-locks rev-parse HEAD) -cne $baseline.head){throw 'head-changed'}
if((Get-FileHash -LiteralPath '.git/index').Hash.ToLowerInvariant() -cne $baseline.indexRawSha256){throw 'index-changed'}
$dirRelative=$home24.Substring($root.Length+1).Replace('\','/')
$reportPath='reports/milestones/2026-12-12-m2-1b-bounded-adapters.md'
$expected=@('AdapterPrealloc-v24.ps1','baseline-v24.json','Obligations-v24.json','Test-Adapters-v24.ps1','Test-AdapterEdges-v24.ps1','tests-v24.json','edges-v24.json','Verify-Adapters-v24.ps1')
$receiptPath=Join-Path $home24 'preservation-v24.json'
if(Test-Path -LiteralPath $receiptPath){throw 'receipt-exists-no-overwrite'}
$files=@(Get-ChildItem -LiteralPath $home24 -File)
if($files.Count -ne $expected.Count){throw 'unexpected-artifact-count'}
$inventory=@(foreach($name in $expected){
 $p=Join-Path $home24 $name
 if(-not [IO.File]::Exists($p)){throw 'artifact-missing'}
 [ordered]@{path=$dirRelative+'/'+$name;bytes=(Get-Item -LiteralPath $p).Length;sha256=(Get-FileHash -LiteralPath $p).Hash.ToLowerInvariant()}
})
$inventory+=,[ordered]@{path=$reportPath;bytes=(Get-Item -LiteralPath $reportPath).Length;sha256=(Get-FileHash -LiteralPath $reportPath).Hash.ToLowerInvariant()}
# Pure parse/format validation; no import/execution, including the Verify helper.
$parsed=0
foreach($name in @('AdapterPrealloc-v24.ps1','Test-Adapters-v24.ps1','Test-AdapterEdges-v24.ps1','Verify-Adapters-v24.ps1')){
 $tok=$null;$err=$null;$null=[Management.Automation.Language.Parser]::ParseFile((Join-Path $home24 $name),[ref]$tok,[ref]$err)
 if($err.Count){throw 'parser-error'};$parsed++
}
foreach($name in @('baseline-v24.json','Obligations-v24.json','tests-v24.json','edges-v24.json')){$null=Get-Content (Join-Path $home24 $name) -Raw -Encoding UTF8 | ConvertFrom-Json}
# Verify new source hashes and reject-only obligation status, not semantic closure.
$m=Get-Content (Join-Path $home24 'Obligations-v24.json') -Raw -Encoding UTF8 | ConvertFrom-Json
foreach($anchor in $m.inspectedSourceAnchors){if((Get-FileHash -LiteralPath $anchor.path).Hash.ToLowerInvariant() -cne $anchor.sha256 -or (Get-Item -LiteralPath $anchor.path).Length -ne $anchor.bytes){throw 'source-anchor-changed'}}
if(@($m.historicalObligations | Where-Object {$_.property -cne 'REJECT_UNPROVED'}).Count -or @($m.embeddedHistoricalRows | Where-Object {$_.property -cne 'REJECT_UNPROVED'}).Count){throw 'unproved-promoted'}
$test=Get-Content (Join-Path $home24 'tests-v24.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$edge=Get-Content (Join-Path $home24 'edges-v24.json') -Raw -Encoding UTF8 | ConvertFrom-Json
if($test.passed -ne 33 -or $test.failed -ne 0 -or $edge.passed -ne 12 -or $edge.failed -ne 0){throw 'test-receipt-invalid'}
# New local links and Markdown text anchors must resolve exactly. Existing content
# is preserved, not reinterpreted or remotely followed.
$linkCount=0
$reportBytes=[IO.File]::ReadAllBytes((Join-Path $root $reportPath))
$docs=@([pscustomobject]@{path=$reportPath;text=$utf8.GetString($reportBytes)})
foreach($prefix in $prefixes){$b=[IO.File]::ReadAllBytes((Join-Path $root $prefix.path));$docs+=,[pscustomobject]@{path=$prefix.path;text=$utf8.GetString($b,[int]$prefix.prefixBytes,[int]$prefix.appendBytes)}}
foreach($doc in $docs){
 foreach($match in [regex]::Matches($doc.text,'\]\(<([^>]+)>\)')){
  $target=$match.Groups[1].Value;$split=$target.Split([char[]]@('#'),[int]2,[StringSplitOptions]::None)
  $p=[IO.Path]::GetFullPath((Join-Path (Split-Path (Join-Path $root $doc.path) -Parent) $split[0]))
  if(-not [IO.File]::Exists($p) -and -not ($p -ceq $receiptPath -and $split.Length -eq 1)){throw 'new-link-missing'}
  if($split.Length -eq 2 -and $split[1].StartsWith('text=')){
   $text=[IO.File]::ReadAllText($p,$utf8)
   if(-not $text.Contains($split[1].Substring(5))){throw 'new-anchor-missing'}
  }
  $linkCount++
 }
}
$growth=0L;foreach($f in $inventory){$growth+=$f.bytes};foreach($p in $prefixes){$growth+=$p.appendBytes}
$status=@(git --no-optional-locks status --porcelain=v1)
$missing=@($baseline.status | Where-Object {$_ -cnotin $status})
$added=@($status | Where-Object {$_ -cnotin $baseline.status})
if($missing.Count){throw 'baseline-status-missing'}
foreach($s in $added){if($s -cne ('?? '+$reportPath) -and $s -cne ('?? '+$dirRelative+'/')){throw 'unexpected-new-status'}}
$raw=Accounting24
if($raw.total -ne $baseline.raw+$growth){throw 'accounting-delta-mismatch-concurrent-growth-or-missing-charge'}
$r=[ordered]@{date='2026-12-12';result='PASS';wholeOriginalsUnchanged=$whole;originalDocumentPrefixes=$prefixes;baselineFiles=$baseline.files.Count;headUnchanged=$true;indexRawUnchanged=$true;indexRawSha256=$baseline.indexRawSha256;baselineStatusEntries=$baseline.status.Count;finalStatusEntries=$status.Count;newStatusEntries=$added;parsedScripts=$parsed;newLinksVerified=$linkCount;canonicalRowsReject=$m.historicalObligations.Count;embeddedRowsReject=$m.embeddedHistoricalRows.Count;sourceAnchorsVerified=$m.inspectedSourceAnchors.Count;testsPassed=45;testsFailed=0;rawBefore=$baseline.raw;rawBeforeReceipt=$raw.total;componentsBeforeReceipt=$raw.components;artifactGrowthBeforeReceipt=$growth;receiptBytes=0;artifactGrowthIncludingReceipt=0;rawFinal=0;cap=109051904;protectedReserve=5242880;candidateEnvelope=2784260;candidateReceiptIncludedOnce=4096;emergencySlotUnchanged=16384;priorChargesIncludingDraftsOnce=541477;priorDraftBytesIncludedOnce=18253;taskCeiling=1572864;totalTaskCharged=0;taskRemaining=0;protectedHeadroom=0;files=$inventory;createdFilesIncludingReceipt=10;modifiedFiles=$modified;deletedFiles=@();selfHashExcluded=$true;fullSourceAttestation=$false;allDiagnosticSinksBounded=$false;runtimeAuthorized=$false;runnableCandidate=$false;notRun=@('Product unit/integration','lint','formatter','typecheck','build','database','Historical suites','Candidate import/evaluation/Run/Verify','Chrome/host/Node/native/crypto','Listeners/signals/profiles/sessions/install/delete/policy/Git mutation/publication/next milestone')}
for($i=0;$i -lt 12;$i++){
 $r.artifactGrowthIncludingReceipt=$growth+$r.receiptBytes
 $r.rawFinal=$raw.total+$r.receiptBytes
 $r.totalTaskCharged=541477L+$r.artifactGrowthIncludingReceipt
 $r.taskRemaining=1572864L-$r.totalTaskCharged
 $r.protectedHeadroom=109051904L-$r.rawFinal-5242880L-2784260L
 $bytes=$utf8.GetBytes(($r | ConvertTo-Json -Depth 8 -Compress)+"`n")
 if($bytes.Length -eq $r.receiptBytes){break};$r.receiptBytes=$bytes.Length
}
if($bytes.Length -ne $r.receiptBytes){throw 'receipt-size-not-stable'}
if($r.taskRemaining -lt 0 -or $r.protectedHeadroom -lt 0){throw 'unfunded'}
$f=[IO.File]::Open($receiptPath,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None)
try{$f.Write($bytes,0,$bytes.Length)}finally{$f.Dispose()}
$post=Accounting24
if($post.total -ne $r.rawFinal){throw 'post-write-global-accounting-mismatch-receipt-retained'}
[ordered]@{result='PASS';wholeOriginals=$whole;prefixes=$prefixes.Count;tests=45;parseScripts=$parsed;links=$linkCount;receiptBytes=$r.receiptBytes;newGrowth=$r.artifactGrowthIncludingReceipt;rawFinal=$r.rawFinal;totalTaskCharged=$r.totalTaskCharged;taskRemaining=$r.taskRemaining;protectedHeadroom=$r.protectedHeadroom;receiptSha256=(Get-FileHash -LiteralPath $receiptPath).Hash.ToLowerInvariant()} | ConvertTo-Json -Compress
