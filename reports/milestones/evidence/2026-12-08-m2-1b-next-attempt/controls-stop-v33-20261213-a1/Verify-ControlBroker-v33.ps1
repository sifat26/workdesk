param([ValidateSet('Baseline','Closeout')][string]$Mode = 'Baseline')
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version 2.0
$root = (Resolve-Path (Join-Path $PSScriptRoot '../../../../../')).Path
$base = 'reports/milestones/evidence/2026-12-08-m2-1b-next-attempt'
$dir = $base + '/controls-stop-v33-20261213-a1'
$priorDir = $base + '/projection-broker-v32-20261213-a1'
$report = 'reports/milestones/2026-12-13-m2-1b-controls-stop.md'
$encoding = [Text.UTF8Encoding]::new($false, $true)
$documents = @('docs/CURRENT_STATUS.md', 'docs/DECISIONS.md', 'reports/latest-session.md')
$ceiling = 2150000
$carriedCharged = 1682041

function Assert33($Value, $Code) { if (-not $Value) { throw $Code } }
function Hash33($Path) { (Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash.ToLowerInvariant() }
function HashBytes33($Bytes) {
    $sha = [Security.Cryptography.SHA256]::Create()
    try { ([BitConverter]::ToString($sha.ComputeHash($Bytes))).Replace('-','').ToLowerInvariant() }
    finally { $sha.Dispose() }
}
function PrefixHash33($Path, $Length) {
    $bytes = [IO.File]::ReadAllBytes($Path)
    if ($bytes.Length -lt $Length) { return $null }
    $prefix = [byte[]]::new($Length); [Array]::Copy($bytes, $prefix, $Length)
    return HashBytes33 $prefix
}
function Tree33($Path, $Temporary, $Logs) {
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
function Measure33 {
    [long]$history = 0
    foreach ($p in [IO.Directory]::EnumerateFileSystemEntries('C:\Users\sifat\.copilot\session-state\50dd26c7-5f28-4fb3-a565-f2a5bdb6d674\files', 'm2-1b*')) { $history += Tree33 $p $false $false }
    $session = Tree33 'C:\Users\sifat\.copilot\session-state\03aea6ad-3a03-446d-af12-d2f2c3b78564\files' $false $false
    [long]$temporary = 0
    foreach ($p in [IO.Directory]::EnumerateDirectories([IO.Path]::GetTempPath(), 'workdesk-m2-1b-*')) { $temporary += Tree33 $p $true $false }
    [long]$repository = 0
    foreach ($relative in @('reports/milestones','reports/milestones/evidence')) {
        foreach ($p in [IO.Directory]::EnumerateFiles((Join-Path $root $relative), '*m2-1b*')) { $repository += Tree33 $p $false $false }
    }
    foreach ($relative in @('reports/milestones/evidence/2026-12-08-m2-1b-supervisor-repair', $base, 'docs/CURRENT_STATUS.md','docs/DECISIONS.md','docs/M2_IMPLEMENTATION_PLAN.md','reports/latest-session.md')) {
        $repository += Tree33 (Join-Path $root $relative) $false $false
    }
    # Volatile development logs are measured but never used to justify growth.
    [long]$logs = 0
    foreach ($relative in @('apps','packages','.turbo')) {
        $p = Join-Path $root $relative
        if ([IO.Directory]::Exists($p)) { $logs += Tree33 $p $false $true }
    }
    $repository += $logs
    return [ordered]@{ history=$history; session=$session; temporary=$temporary; logs=$logs; repository=$repository; fixed=476350; raw=($history+$session+$temporary+$repository+476350) }
}
function SaveNew33($Name, $Object) {
    $bytes = $encoding.GetBytes(($Object | ConvertTo-Json -Depth 10 -Compress) + "`n")
    $path = Join-Path $PSScriptRoot $Name
    $stream = [IO.File]::Open($path, [IO.FileMode]::CreateNew, [IO.FileAccess]::Write, [IO.FileShare]::None)
    try { $stream.Write($bytes, 0, $bytes.Length) } finally { $stream.Dispose() }
    Assert33 (([IO.FileInfo]$path).Length -eq $bytes.Length) 'receipt-length33'
}
function DirBytes33 { [long]$sum = 0; foreach ($f in [IO.Directory]::EnumerateFiles($PSScriptRoot)) { $sum += ([IO.FileInfo]$f).Length }; return $sum }
function DocLengths33 {
    $map = [ordered]@{}
    foreach ($relative in $documents) { $map[$relative] = ([IO.FileInfo](Join-Path $root $relative)).Length }
    return $map
}
function DocGrowth33($Snapshot) {
    [long]$sum = 0
    foreach ($relative in $documents) {
        $before = $Snapshot.PSObject.Properties[$relative].Value
        Assert33 ($null -ne $before) ('snapshot-missing33 '+$relative)
        $sum += ([IO.FileInfo](Join-Path $root $relative)).Length - [long]$before
    }
    return $sum
}

$head = git --no-optional-locks -C $root rev-parse HEAD
Assert33 ($LASTEXITCODE -eq 0) 'git-head33'
$index = Hash33 (Join-Path $root '.git/index')
$status = @(git --no-optional-locks -C $root status --porcelain=v1)
Assert33 ($LASTEXITCODE -eq 0) 'git-status33'
# Hash tracked status only; task evidence is untracked and accounted by bytes.
$trackedStatus = @($status | Where-Object { -not $_.StartsWith('?? ') })
$statusHash = HashBytes33 ($encoding.GetBytes(($trackedStatus -join "`n")))
$priorPath = Join-Path $root ($priorDir+'/preservation-v32.json')
$priorBasePath = Join-Path $root ($priorDir+'/baseline-v32.json')
$prior = [IO.File]::ReadAllText($priorPath, $encoding) | ConvertFrom-Json
$priorBase = [IO.File]::ReadAllText($priorBasePath, $encoding) | ConvertFrom-Json
$allocation = $ceiling - $carriedCharged

if ($Mode -eq 'Baseline') {
    Assert33 ($head -ceq '5b462263326ad50f54c37ecc8fc1057a9510d309') 'prior-head33'
    Assert33 ($priorBase.priorOriginalRows -eq 768) 'prior-baseline33'
    Assert33 (@($trackedStatus | Where-Object { $_.StartsWith('D ') -or $_.Substring(1,1) -eq 'D' }).Count -eq 0) 'tracked-deletion33'
    Assert33 ($prior.taskCharged -eq $carriedCharged -and $prior.rawFinal -gt 0) 'prior-funding33'
    foreach ($row in $prior.inventory) {
        $p = Join-Path (Split-Path $priorPath -Parent) $row.name
        Assert33 (([IO.FileInfo]$p).Length -eq $row.bytes -and (Hash33 $p) -ceq $row.sha256) 'prior-artifact33'
    }
    [long]$docGrowthBefore = 0
    foreach ($relative in $documents) {
        $docGrowthBefore += ([IO.FileInfo](Join-Path $root $relative)).Length - [long]$priorBase.docSnapshot.PSObject.Properties[$relative].Value
    }
    Assert33 ($docGrowthBefore -ge 0) 'document-growth33'
    $dirBytes = DirBytes33
    $reportBytes = ([IO.FileInfo](Join-Path $root $report)).Length
    $initial = $dirBytes + $docGrowthBefore + $reportBytes
    $measurement = Measure33
    Assert33 ((($measurement.raw - $measurement.logs) - ($prior.rawFinal - $prior.measurement.logs)) -eq $initial) 'unexpected-growth33'
    Assert33 ($allocation -gt ($initial + 40000)) 'task-funding33'
    SaveNew33 'baseline-v33.json' ([ordered]@{ version=33; head=$head; index=$index; statusHash=$statusHash; priorReceiptHash=(Hash33 $priorPath); priorBaselineHash=(Hash33 $priorBasePath); priorRaw=$prior.rawFinal; priorLogs=$prior.measurement.logs; priorCharged=$carriedCharged; ceiling=$ceiling; allocation=$allocation; priorOriginalRows=$priorBase.priorOriginalRows; measurement=$measurement; rawAtBaseline=$measurement.raw; logsAtBaseline=$measurement.logs; preBaselineBytes=$initial; dirBytesAtBaseline=$dirBytes; reportBytesAtBaseline=$reportBytes; documentGrowthBefore=$docGrowthBefore; docSnapshot=(DocLengths33) })
    [ordered]@{baseline='PASS'; priorOriginals=$priorBase.priorOriginalRows; carried=$carriedCharged; ceiling=$ceiling; allocation=$allocation; preBaseline=$initial; documentGrowthBefore=$docGrowthBefore} | ConvertTo-Json -Compress
    return
}

$baseline = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'baseline-v33.json'), $encoding) | ConvertFrom-Json
Assert33 ($head -ceq $baseline.head -and $index -ceq $baseline.index -and $statusHash -ceq $baseline.statusHash) 'git-preservation33'
Assert33 ((Hash33 $priorPath) -ceq $baseline.priorReceiptHash) 'prior-receipt33'
Assert33 ((Hash33 $priorBasePath) -ceq $baseline.priorBaselineHash) 'prior-baseline-hash33'
# Re-verify the v30 original manifest inherited through v31 and v32.
$v30BasePath = Join-Path $root ($base + '/broker-slot-v30-20261213-a1/baseline-v30.json')
$v30Base = [IO.File]::ReadAllText($v30BasePath, $encoding) | ConvertFrom-Json
$originals = 0
foreach ($row in $v30Base.files) {
    $relative = $row[0]; if ($relative.StartsWith('@/')) { $relative = $v30Base.pathAlias + $relative.Substring(2) }
    $path = Join-Path $root $relative
    Assert33 ([IO.File]::Exists($path)) ('original-missing33 '+$relative)
    if ($relative -cin $documents) {
        Assert33 (([IO.FileInfo]$path).Length -ge $row[1]) 'document-length33'
        Assert33 ((PrefixHash33 $path $row[1]) -ceq $row[2]) 'document-prefix33'
    } else {
        Assert33 (([IO.FileInfo]$path).Length -eq $row[1] -and (Hash33 $path) -ceq $row[2]) ('original33 '+$relative)
    }
    $originals++
}
$documentGrowth = DocGrowth33 $baseline.docSnapshot
Assert33 ($documentGrowth -ge 0) 'document-shrink33'
$reportGrowth = ([IO.FileInfo](Join-Path $root $report)).Length - [long]$baseline.reportBytesAtBaseline
Assert33 ($reportGrowth -ge 0) 'report-shrink33'
$syntax = 0
foreach ($path in [IO.Directory]::EnumerateFiles($PSScriptRoot, '*.ps1')) {
    $tokens=$null; $errors=$null
    $null = [Management.Automation.Language.Parser]::ParseFile($path, [ref]$tokens, [ref]$errors)
    Assert33 ($errors.Count -eq 0) 'syntax33'; $syntax++
}
$tests = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'tests-v33.json'), $encoding) | ConvertFrom-Json
Assert33 ($tests.failed -eq 0 -and $tests.passed -eq 21) 'test-result33'
$route = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'Route-v33.json'), $encoding) | ConvertFrom-Json
foreach ($source in $route.sources) {
    $path = Join-Path $PSScriptRoot $source.path
    Assert33 (([IO.FileInfo]$path).Length -gt 0 -and (Hash33 $path) -ceq $source.sha256) ('route-source33 '+$source.path)
    $text = [IO.File]::ReadAllText($path, $encoding)
    foreach ($anchor in $source.anchors) { Assert33 ($text.Contains($anchor)) ('route-anchor33 '+$anchor) }
}
Assert33 ($tests.sourceSha256 -ceq (Hash33 (Join-Path $PSScriptRoot 'ControlBroker-v33.cs'))) 'compiled-source33'
$inventory = @(foreach ($path in [IO.Directory]::EnumerateFiles($PSScriptRoot)) { [ordered]@{name=[IO.Path]::GetFileName($path); bytes=([IO.FileInfo]$path).Length; sha256=(Hash33 $path)} })
$newNames = @('baseline-v33.json')
$newBytes = 0
foreach ($row in $inventory) { if ($row.name -cin $newNames) { $newBytes += $row.bytes } }
$retained = $newBytes + $documentGrowth + $reportGrowth
$measurement = Measure33
Assert33 ((($measurement.raw - $measurement.logs) - ($baseline.rawAtBaseline - $baseline.logsAtBaseline)) -eq $retained) 'global-accounting-delta33'
$receipt = [ordered]@{version=33; status='PARTIAL'; chainedOriginals=$originals; syntaxFiles=$syntax; head=$head; index=$index; inventory=$inventory; testsPassed=$tests.passed; testsFailed=$tests.failed; compiledSourceSha256=$tests.sourceSha256; measurement=$measurement; rawAtBaseline=$baseline.rawAtBaseline; preBaselineBytes=$baseline.preBaselineBytes; retainedBeforeReceipt=$retained; reportGrowth=$reportGrowth; receiptBytes=0; growth=0; rawFinal=0; taskCharged=0; taskRemaining=0; allocation=$baseline.allocation; ceiling=$ceiling; protectedHeadroom=0; cap=109051904; reserve=5242880; envelope=2784260; candidateReceipt=4096; emergencySlot=16384; fullSourceAttestation=$false; allDiagnosticSinksBounded=$false; runtimeAuthorized=$false; runnableCandidate=$false; accounting='Sequential measurement, not atomic reservation'; selfHash='Excluded; receipt length included'}
for ($i = 0; $i -lt 20; $i++) {
    $length = $encoding.GetByteCount(($receipt | ConvertTo-Json -Depth 10 -Compress)+"`n")
    if ($length -eq $receipt.receiptBytes) { break }
    $receipt.receiptBytes=$length; $receipt.growth=$baseline.preBaselineBytes+$retained+$length; $receipt.rawFinal=$measurement.raw+$length
    $receipt.taskCharged=$baseline.priorCharged+$receipt.growth; $receipt.taskRemaining=$ceiling-$receipt.taskCharged
    $receipt.protectedHeadroom=109051904-5242880-2784260-$receipt.rawFinal
}
Assert33 ($length -eq $receipt.receiptBytes -and $receipt.growth -le $baseline.allocation -and $receipt.taskRemaining -ge 0 -and $receipt.protectedHeadroom -ge 0) 'closeout-funding33'
SaveNew33 'preservation-v33.json' $receipt
Assert33 ((Measure33).raw -eq $receipt.rawFinal) 'post-receipt-accounting33'
[ordered]@{preservation='PASS'; chainedOriginals=$originals; syntaxFiles=$syntax; growth=$receipt.growth; rawFinal=$receipt.rawFinal; taskCharged=$receipt.taskCharged; taskRemaining=$receipt.taskRemaining; protectedHeadroom=$receipt.protectedHeadroom} | ConvertTo-Json -Compress
