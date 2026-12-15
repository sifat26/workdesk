param([switch]$Preview)
$ErrorActionPreference='Stop'
$root=$PWD.Path
$base='reports/milestones/evidence/2026-12-08-m2-1b-next-attempt'
$folder="$base/authority-v48-20261214-a1"
$receipt="$folder/preservation-v48.json"
$utf8=[Text.UTF8Encoding]::new($false,$true)
function Get-Digest48([byte[]]$bytes,[int]$length=$bytes.Length) {
    $sha=[Security.Cryptography.SHA256]::Create()
    try { [BitConverter]::ToString($sha.ComputeHash($bytes,0,$length)).Replace('-','') } finally { $sha.Dispose() }
}
$prior="$base/freshness-v47-20261214-a1/preservation-v47.json"
$priorHash=(Get-FileHash $prior).Hash
if ($priorHash -ne 'A1C6034612E37FAB358A176EE30FBBD966A053F133F0ADC9C75884C3E5B88A6A') { throw 'Prior receipt' }
$old=[IO.File]::ReadAllText($prior)|ConvertFrom-Json
$reports=@('reports/milestones/2026-12-14-m2-1b-authority-review.md','reports/milestones/2026-12-14-m2-1b-authority-protocol.md')
$exclude=@("?? $folder/","?? $($reports[0])","?? $($reports[1])")
$rows=@(git --no-optional-locks status --porcelain=v1 | Where-Object { $exclude -cnotcontains $_ })
$statusHash=Get-Digest48 ($utf8.GetBytes(($rows|Out-String)))
if ($rows.Count -ne 498 -or $statusHash -ne '36538FF604BF728D6E2157C5577D76823FEBDDBBA4BD3244F040E1758D26D201' -or (git rev-parse HEAD) -ne $old.head -or (Get-FileHash .git/index).Hash -ne $old.index) { throw 'Git baseline' }
if ((Get-FileHash docs/DECISIONS.md).Hash -ne 'E20B0C3DD40614E9833862EF4F8BF1669E839C2C0AE5DAA41D04B9D2C982D5E4') { throw 'Decisions' }
$prefixes=[ordered]@{
    'docs/CURRENT_STATUS.md'=@(161056,'D0B2651A644E1642FD85A69B743BB3B40C85ACA17E70E6973399082738A04165')
    'reports/latest-session.md'=@(99591,'812D574C76755D00BD410580404415108514E8CB33076DCEA67C1166983409D7')
}
$inventory=@()
$appends=@()
$before=0
foreach ($path in ($reports + @($prefixes.Keys) + "$folder/Verify-Preservation-v48.ps1" + "$folder/Test-Admission-v48.ps1")) {
    $bytes=[IO.File]::ReadAllBytes($path)
    $offset=0
    if ($prefixes.Contains($path)) {
        $offset,$hash=$prefixes[$path]
        if ((Get-Digest48 $bytes $offset) -ne $hash) { throw 'Document prefix' }
        $appends+=[ordered]@{path=$path;original=$offset;prefixSha256=$hash;added=$bytes.Length-$offset;sha256=Get-Digest48 $bytes}
    } else { $inventory+=[ordered]@{name=[IO.Path]::GetFileName($path);bytes=$bytes.Length;sha256=Get-Digest48 $bytes} }
    $before+=$bytes.Length-$offset
    $part=$utf8.GetString($bytes,$offset,$bytes.Length-$offset)
    if (!$part.EndsWith("`n") -or $part -match '(?m)[ \t]+\r?$') { throw "Whitespace $path" }
    if ($path.EndsWith('.md')) {
        foreach ($link in [regex]::Matches($part,'\]\(([^)]+)\)')) {
            $target=Join-Path (Split-Path $path) $link.Groups[1].Value
            if (![IO.File]::Exists($target) -and !($Preview -and $target.EndsWith('preservation-v48.json'))) { throw "Missing $target" }
        }
    }
}
# Use only the repository portion of the pinned meter. External totals remain unknown.
$checker="$base/controls-stop-v33-20261213-a1/Verify-ControlBroker-v33.ps1"
if ((Get-FileHash $checker).Hash -ne '2F79B7723B3853368BDC9AFC64D2B756E200FB29A8B0A1584DCF2BEB04CC6A80') { throw 'Meter' }
$source=[IO.File]::ReadAllText($checker)
$start=$source.IndexOf('function Tree33')
$repoStart=$source.IndexOf('[long]$repository = 0',$start)
. ([scriptblock]::Create($source.Substring($start,$source.IndexOf('function Measure33')-$start)+"`n"+$source.Substring($repoStart,$source.IndexOf('# Volatile',$repoStart)-$repoStart)))
$size=0
do {
    $growth=$before+$size
    $record=[ordered]@{version=48;status='PARTIAL';head=$old.head;index=$old.index;priorStatusRows=498;priorStatusSha256=$statusHash;priorReceiptSha256=$priorHash;inventory=$inventory;appends=$appends;v47Regression=55;newProtocolTests=0;priorObservedRaw=48070590;priorRepositoryWithoutLogs=9283575;repositoryWithoutLogs=9283575+$growth;rawFinal=$null;missing=@('history','session','browserFixture');priorConservativeRaw=$old.conservativeRaw;beforeReceipt=$before;receiptBytes=$size;growth=$growth;conservativeRaw=$old.conservativeRaw+$growth;taskCharged=$old.taskCharged+$growth;taskRemaining=$old.taskRemaining-$growth;ceiling=$old.ceiling;cap=$old.cap;reserve=$old.reserve;envelope=$old.envelope;protectedHeadroom=$old.protectedHeadroom-$growth;constructionAllowance=$old.constructionAllowance;constructionHeadroom=$old.constructionHeadroom-$growth;fullSourceAttestation=$false;allDiagnosticSinksBounded=$false;runtimeAuthorized=$false;runnableCandidate=$false}
    $record.newProtocolTests=2
    $json=($record|ConvertTo-Json -Compress -Depth 5)+"`n"
    $size=$utf8.GetByteCount($json)
} while ($size -ne $record.receiptBytes)
if ($record.taskRemaining -lt 0 -or $record.constructionHeadroom -lt 0) { throw 'Budget' }
if ($Preview) {
    if ([IO.File]::Exists($receipt)) { $repository-=([IO.FileInfo]$receipt).Length }
    if ($repository -ne 9283575+$before) { throw "Preview repository $repository growth $before" }
    $json
} else {
    if ($repository -ne $record.repositoryWithoutLogs -or (Get-FileHash $receipt).Hash -ne (Get-Digest48 ($utf8.GetBytes($json)))) { throw 'Receipt or repository mismatch' }
    "Verified $growth bytes of growth, $repository repository bytes excluding logs"
}
