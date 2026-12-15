param([ValidateSet('Baseline','Closeout')][string]$Mode = 'Baseline')
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version 2.0
$root = (Resolve-Path (Join-Path $PSScriptRoot '../../../../../')).Path
$base = 'reports/milestones/evidence/2026-12-08-m2-1b-next-attempt'
$dir = $base + '/compiled-broker-v31-20261213-a1'
$priorDir = $base + '/broker-slot-v30-20261213-a1'
$priorReport = 'reports/milestones/2026-12-13-m2-1b-broker-slot.md'
$report = 'reports/milestones/2026-12-13-m2-1b-compiled-broker.md'
$encoding = [Text.UTF8Encoding]::new($false, $true)
$documents = @('docs/CURRENT_STATUS.md', 'docs/DECISIONS.md', 'reports/latest-session.md')
$ceiling = 1638400
$carriedCharged = 1570757
function Assert31($Value, $Code) { if (-not $Value) { throw $Code } }
function Hash31($Path) { (Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash.ToLowerInvariant() }
function HashBytes31($Bytes) {
    $sha = [Security.Cryptography.SHA256]::Create()
    try { ([BitConverter]::ToString($sha.ComputeHash($Bytes))).Replace('-','').ToLowerInvariant() }
    finally { $sha.Dispose() }
}
function PrefixHash31($Path, $Length) {
    $bytes = [IO.File]::ReadAllBytes($Path)
    if ($bytes.Length -lt $Length) { return $null }
    $prefix = [byte[]]::new($Length); [Array]::Copy($bytes, $prefix, $Length)
    return HashBytes31 $prefix
}
function Tree31($Path, $Temporary, $Logs) {
    [long]$sum = 0
    $stack = [Collections.Generic.Stack[string]]::new(); $stack.Push($Path)
    while ($stack.Count) {
        $next = $stack.Pop(); $attributes = [IO.File]::GetAttributes($next)
        if ($attributes -band [IO.FileAttributes]::ReparsePoint) { continue }
        if ($attributes -band [IO.FileAttributes]::Directory) {
            $name = [IO.Path]::GetFileName($next)
            if ($Temporary -and $name -cin @('profile','node_modules','store','cache','config','tmp')) { continue }
            if ($Logs -and $name -cin @('node_modules','cache')) { continue }
            foreach ($child in [IO.Directory]::EnumerateFileSystemEntries($next)) { $stack.Push($child) }
        } elseif (-not $Logs -or $next.EndsWith('.log', [StringComparison]::OrdinalIgnoreCase)) {
            $sum += ([IO.FileInfo]$next).Length
        }
    }
    return $sum
}
function Measure31 {
    [long]$history = 0
    foreach ($p in [IO.Directory]::EnumerateFileSystemEntries('C:\Users\sifat\.copilot\session-state\50dd26c7-5f28-4fb3-a565-f2a5bdb6d674\files', 'm2-1b*')) { $history += Tree31 $p $false $false }
    $session = Tree31 'C:\Users\sifat\.copilot\session-state\03aea6ad-3a03-446d-af12-d2f2c3b78564\files' $false $false
    [long]$temporary = 0
    foreach ($p in [IO.Directory]::EnumerateDirectories([IO.Path]::GetTempPath(), 'workdesk-m2-1b-*')) { $temporary += Tree31 $p $true $false }
    [long]$repository = 0
    foreach ($relative in @('reports/milestones','reports/milestones/evidence')) {
        foreach ($p in [IO.Directory]::EnumerateFiles((Join-Path $root $relative), '*m2-1b*')) { $repository += Tree31 $p $false $false }
    }
    foreach ($relative in @('reports/milestones/evidence/2026-12-08-m2-1b-supervisor-repair', $base, 'docs/CURRENT_STATUS.md','docs/DECISIONS.md','docs/M2_IMPLEMENTATION_PLAN.md','reports/latest-session.md')) {
        $repository += Tree31 (Join-Path $root $relative) $false $false
    }
    # Development-server logs are volatile and can be written by processes outside
    # this task, so they are measured separately and never used to justify growth.
    [long]$logs = 0
    foreach ($relative in @('apps','packages','.turbo')) {
        $p = Join-Path $root $relative
        if ([IO.Directory]::Exists($p)) { $logs += Tree31 $p $false $true }
    }
    $repository += $logs
    return [ordered]@{ history=$history; session=$session; temporary=$temporary; logs=$logs; repository=$repository; fixed=476350; raw=($history+$session+$temporary+$repository+476350) }
}
function EvidenceRaw31($Measurement) { return [long]$Measurement.raw - [long]$Measurement.logs }
function SaveNew31($Name, $Object) {
    $bytes = $encoding.GetBytes(($Object | ConvertTo-Json -Depth 10 -Compress) + "`n")
    $path = Join-Path $PSScriptRoot $Name
    $stream = [IO.File]::Open($path, [IO.FileMode]::CreateNew, [IO.FileAccess]::Write, [IO.FileShare]::None)
    try { $stream.Write($bytes, 0, $bytes.Length) } finally { $stream.Dispose() }
    Assert31 (([IO.FileInfo]$path).Length -eq $bytes.Length) 'receipt-length31'
}
function DirBytes31 { [long]$sum = 0; foreach ($f in [IO.Directory]::EnumerateFiles($PSScriptRoot)) { $sum += ([IO.FileInfo]$f).Length }; return $sum }
function DocLengths31 {
    $map = [ordered]@{}
    foreach ($relative in $documents) { $map[$relative] = ([IO.FileInfo](Join-Path $root $relative)).Length }
    return $map
}
function DocGrowth31($Snapshot) {
    [long]$sum = 0
    foreach ($relative in $documents) {
        $before = $Snapshot.PSObject.Properties[$relative].Value
        Assert31 ($null -ne $before) ('snapshot-missing31 '+$relative)
        $sum += ([IO.FileInfo](Join-Path $root $relative)).Length - [long]$before
    }
    return $sum
}
$head = git --no-optional-locks -C $root rev-parse HEAD
Assert31 ($LASTEXITCODE -eq 0) 'git-head31'
$index = Hash31 (Join-Path $root '.git/index')
$status = @(git --no-optional-locks -C $root status --porcelain=v1)
Assert31 ($LASTEXITCODE -eq 0) 'git-status31'
# The prior v30 task's own untracked artifacts are prior work, recorded with
# exact hashes in preservation-v30.json; like this task's directory they are
# excluded from the status delta and verified by hash instead.
$priorStatus = @($status | Where-Object { $_ -cne ('?? '+$priorDir+'/') -and $_ -cne ('?? '+$priorReport) })
$originalStatus = @($priorStatus | Where-Object { $_ -cne ('?? '+$dir+'/') -and $_ -cne ('?? '+$report) })
$statusHash = HashBytes31 ($encoding.GetBytes(($originalStatus -join "`n")))
$priorPath = Join-Path $root ($priorDir+'/preservation-v30.json')
$priorBasePath = Join-Path $root ($priorDir+'/baseline-v30.json')
$prior = [IO.File]::ReadAllText($priorPath, $encoding) | ConvertFrom-Json
$priorBase = [IO.File]::ReadAllText($priorBasePath, $encoding) | ConvertFrom-Json
$allocation = $ceiling - $carriedCharged
if ($Mode -eq 'Baseline') {
    Assert31 ($head -ceq '5b462263326ad50f54c37ecc8fc1057a9510d309') 'prior-head31'
    Assert31 ($priorBase.files.Count -eq 768 -and $priorBase.statusHash -ceq $statusHash) 'prior-baseline31'
    Assert31 ($prior.taskCharged -eq $carriedCharged -and $prior.rawFinal -gt 0) 'prior-funding31'
    foreach ($row in $prior.inventory) {
        $p = Join-Path (Split-Path $priorPath -Parent) $row.name
        Assert31 (([IO.FileInfo]$p).Length -eq $row.bytes -and (Hash31 $p) -ceq $row.sha256) 'prior-artifact31'
    }
    $measurement = Measure31
    # The v30 baseline rows captured document lengths BEFORE v30 appended its own
    # sections, and those appends were already charged inside v30's growth. The
    # v30 append total is recovered exactly from its receipt rather than guessed.
    [long]$v30Inventory = 0
    foreach ($row in $prior.inventory) { $v30Inventory += [long]$row.bytes }
    $v30ReportBytes = ([IO.FileInfo](Join-Path $root $priorReport)).Length
    [long]$v30DocumentGrowth = [long]$prior.retainedBeforeReceipt - $v30Inventory - $v30ReportBytes
    Assert31 ($v30DocumentGrowth -ge 0) 'v30-document-growth31'
    $dirBytes = DirBytes31
    [long]$docGrowthBefore = 0
    foreach ($row in $priorBase.files) {
        $relative = $row[0]; if ($relative.StartsWith('@/')) { $relative = $priorBase.pathAlias + $relative.Substring(2) }
        if ($relative -notin $documents) { continue }
        $docGrowthBefore += ([IO.FileInfo](Join-Path $root $relative)).Length - [long]$row[1]
    }
    $docGrowthBefore -= $v30DocumentGrowth
    Assert31 ($docGrowthBefore -ge 0) 'document-growth31'
    # The dated report is inside the accounting scope and is written before the
    # baseline, so its bytes are part of the measured pre-baseline growth.
    [long]$reportBytes = 0
    $reportPath = Join-Path $root $report
    if ([IO.File]::Exists($reportPath)) { $reportBytes = ([IO.FileInfo]$reportPath).Length }
    $initial = $dirBytes + $docGrowthBefore + $reportBytes
    # Point-in-time check against the prior receipt, which did not record the
    # volatile log component separately, so this comparison stays raw-level.
    Assert31 (($measurement.raw - $prior.rawFinal) -eq $initial) 'unexpected-growth31'
    Assert31 ($allocation -gt ($initial + 5000)) 'task-funding31'
    SaveNew31 'baseline-v31.json' ([ordered]@{ version=31; head=$head; index=$index; statusHash=$statusHash; priorReceiptHash=(Hash31 $priorPath); priorBaselineHash=(Hash31 $priorBasePath); priorRaw=$prior.rawFinal; priorCharged=$carriedCharged; ceiling=$ceiling; allocation=$allocation; priorOriginalRows=$priorBase.files.Count; measurement=$measurement; rawAtBaseline=$measurement.raw; logsAtBaseline=$measurement.logs; dirBytesAtBaseline=$dirBytes; documentGrowthBefore=$docGrowthBefore; docSnapshot=(DocLengths31); initialBytes=$initial })
    [ordered]@{baseline='PASS'; chainedOriginals=$priorBase.files.Count; carried=$carriedCharged; ceiling=$ceiling; allocation=$allocation; dirBytes=$dirBytes; docGrowthBefore=$docGrowthBefore; initialBytes=$initial} | ConvertTo-Json -Compress
    return
}
$baseline = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'baseline-v31.json'), $encoding) | ConvertFrom-Json
Assert31 ($head -ceq $baseline.head -and $index -ceq $baseline.index -and $statusHash -ceq $baseline.statusHash) 'git-preservation31'
Assert31 ((Hash31 $priorPath) -ceq $baseline.priorReceiptHash) 'prior-receipt31'
Assert31 ((Hash31 $priorBasePath) -ceq $baseline.priorBaselineHash) 'prior-baseline-hash31'
$originals = 0
foreach ($row in $priorBase.files) {
    $relative = $row[0]; if ($relative.StartsWith('@/')) { $relative = $priorBase.pathAlias + $relative.Substring(2) }
    $path = Join-Path $root $relative
    Assert31 ([IO.File]::Exists($path)) ('original-missing31 '+$relative)
    if ($relative -cin $documents) {
        Assert31 (([IO.FileInfo]$path).Length -ge $row[1]) 'document-length31'
        Assert31 ((PrefixHash31 $path $row[1]) -ceq $row[2]) 'document-prefix31'
    } else {
        Assert31 (([IO.FileInfo]$path).Length -eq $row[1] -and (Hash31 $path) -ceq $row[2]) ('original31 '+$relative)
    }
    $originals++
}
$documentGrowth = DocGrowth31 $baseline.docSnapshot
Assert31 ($documentGrowth -ge 0) 'document-shrink31'
$syntax = 0
foreach ($path in [IO.Directory]::EnumerateFiles($PSScriptRoot, '*.ps1')) {
    $tokens=$null; $errors=$null
    $null = [Management.Automation.Language.Parser]::ParseFile($path, [ref]$tokens, [ref]$errors)
    Assert31 ($errors.Count -eq 0) 'syntax31'; $syntax++
}
$tests = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'tests-v31.json'), $encoding) | ConvertFrom-Json
Assert31 ($tests.failed -eq 0 -and $tests.passed -gt 0) 'test-result31'
$route = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'Route-v31.json'), $encoding) | ConvertFrom-Json
foreach ($source in $route.sources) {
    $path = Join-Path $PSScriptRoot $source.path
    Assert31 (([IO.FileInfo]$path).Length -gt 0 -and (Hash31 $path) -ceq $source.sha256) ('route-source31 '+$source.path)
    $text = [IO.File]::ReadAllText($path, $encoding)
    foreach ($anchor in $source.anchors) { Assert31 ($text.Contains($anchor)) ('route-anchor31 '+$anchor) }
}
Assert31 ($tests.sourceSha256 -ceq (Hash31 (Join-Path $PSScriptRoot 'SlotBroker-v31.cs'))) 'compiled-source31'
$inventory = @(foreach ($path in [IO.Directory]::EnumerateFiles($PSScriptRoot)) { [ordered]@{name=[IO.Path]::GetFileName($path); bytes=([IO.FileInfo]$path).Length; sha256=(Hash31 $path)} })
# Only artifacts written after the baseline measurement are new growth, and the
# preservation receipt does not exist yet at measurement time, so it is excluded
# here and counted as its own length in the growth figure below.
$newNames = @('baseline-v31.json')
$newBytes = 0
foreach ($row in $inventory) { if ($row.name -cin $newNames) { $newBytes += $row.bytes } }
$retained = $newBytes + $documentGrowth
$measurement = Measure31
# Logs are excluded by subtracting the baseline-captured log bytes from both
# sides, so only deterministic evidence growth can satisfy this equality.
Assert31 ((($measurement.raw - $measurement.logs) - ($baseline.rawAtBaseline - $baseline.logsAtBaseline)) -eq $retained) 'global-accounting-delta31'
$receipt = [ordered]@{version=31; status='PARTIAL'; chainedOriginals=$originals; syntaxFiles=$syntax; head=$head; index=$index; inventory=$inventory; testsPassed=$tests.passed; testsFailed=$tests.failed; compiledSourceSha256=$tests.sourceSha256; measurement=$measurement; rawAtBaseline=$baseline.rawAtBaseline; preBaselineBytes=$baseline.initialBytes; retainedBeforeReceipt=$retained; receiptBytes=0; growth=0; rawFinal=0; taskCharged=0; taskRemaining=0; allocation=$baseline.allocation; ceiling=$ceiling; protectedHeadroom=0; cap=109051904; reserve=5242880; envelope=2784260; candidateReceipt=4096; emergencySlot=16384; fullSourceAttestation=$false; allDiagnosticSinksBounded=$false; runtimeAuthorized=$false; runnableCandidate=$false; accounting='Sequential measurement, not atomic reservation'; selfHash='Excluded; receipt length included'}
for ($i=0; $i -lt 20; $i++) {
    $length = $encoding.GetByteCount(($receipt | ConvertTo-Json -Depth 10 -Compress)+"`n")
    if ($length -eq $receipt.receiptBytes) { break }
    $receipt.receiptBytes=$length; $receipt.growth=$baseline.initialBytes+$retained+$length; $receipt.rawFinal=$measurement.raw+$length
    $receipt.taskCharged=$baseline.priorCharged+$receipt.growth; $receipt.taskRemaining=$ceiling-$receipt.taskCharged
    $receipt.protectedHeadroom=109051904-5242880-2784260-$receipt.rawFinal
}
Assert31 ($length -eq $receipt.receiptBytes -and $receipt.growth -le $baseline.allocation -and $receipt.taskRemaining -ge 0 -and $receipt.protectedHeadroom -ge 0) 'closeout-funding31'
SaveNew31 'preservation-v31.json' $receipt
Assert31 ((Measure31).raw -eq $receipt.rawFinal) 'post-receipt-accounting31'
[ordered]@{preservation='PASS'; chainedOriginals=$originals; syntaxFiles=$syntax; growth=$receipt.growth; rawFinal=$receipt.rawFinal; taskCharged=$receipt.taskCharged; taskRemaining=$receipt.taskRemaining; protectedHeadroom=$receipt.protectedHeadroom} | ConvertTo-Json -Compress
