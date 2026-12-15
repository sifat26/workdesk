param([ValidateSet('Baseline','Closeout')][string]$Mode = 'Baseline')
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version 2.0
$root = (Resolve-Path (Join-Path $PSScriptRoot '../../../../../')).Path
$base = 'reports/milestones/evidence/2026-12-08-m2-1b-next-attempt'
$dir = $base + '/writer-failure-v29-20261213-a1'
$report = 'reports/milestones/2026-12-13-m2-1b-writer-failure.md'
$encoding = [Text.UTF8Encoding]::new($false, $true)
function Assert29($Value, $Code) { if (-not $Value) { throw $Code } }
function Hash29($Path) { (Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash.ToLowerInvariant() }
function HashBytes29($Bytes) {
    $sha = [Security.Cryptography.SHA256]::Create()
    try { ([BitConverter]::ToString($sha.ComputeHash($Bytes))).Replace('-', '').ToLowerInvariant() }
    finally { $sha.Dispose() }
}
function Tree29($Path, $Temporary, $Logs) {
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
function Measure29 {
    [long]$history = 0
    foreach ($p in [IO.Directory]::EnumerateFileSystemEntries('C:\Users\sifat\.copilot\session-state\50dd26c7-5f28-4fb3-a565-f2a5bdb6d674\files', 'm2-1b*')) { $history += Tree29 $p $false $false }
    $session = Tree29 'C:\Users\sifat\.copilot\session-state\03aea6ad-3a03-446d-af12-d2f2c3b78564\files' $false $false
    [long]$temporary = 0
    foreach ($p in [IO.Directory]::EnumerateDirectories([IO.Path]::GetTempPath(), 'workdesk-m2-1b-*')) { $temporary += Tree29 $p $true $false }
    [long]$repository = 0
    foreach ($relative in @('reports/milestones','reports/milestones/evidence')) {
        foreach ($p in [IO.Directory]::EnumerateFiles((Join-Path $root $relative), '*m2-1b*')) { $repository += Tree29 $p $false $false }
    }
    foreach ($relative in @('reports/milestones/evidence/2026-12-08-m2-1b-supervisor-repair', $base, 'docs/CURRENT_STATUS.md','docs/DECISIONS.md','docs/M2_IMPLEMENTATION_PLAN.md','reports/latest-session.md')) {
        $repository += Tree29 (Join-Path $root $relative) $false $false
    }
    foreach ($relative in @('apps','packages','.turbo')) {
        $p = Join-Path $root $relative
        if ([IO.Directory]::Exists($p)) { $repository += Tree29 $p $false $true }
    }
    return [ordered]@{ history=$history; session=$session; temporary=$temporary; repository=$repository; fixed=476350; raw=($history+$session+$temporary+$repository+476350) }
}
function SaveNew29($Name, $Object) {
    $bytes = $encoding.GetBytes(($Object | ConvertTo-Json -Depth 10 -Compress) + "`n")
    $path = Join-Path $PSScriptRoot $Name
    $stream = [IO.File]::Open($path, [IO.FileMode]::CreateNew, [IO.FileAccess]::Write, [IO.FileShare]::None)
    try { $stream.Write($bytes, 0, $bytes.Length) } finally { $stream.Dispose() }
    Assert29 (([IO.FileInfo]$path).Length -eq $bytes.Length) 'receipt-length29'
}
$head = git --no-optional-locks -C $root rev-parse HEAD
Assert29 ($LASTEXITCODE -eq 0) 'git-head29'
$index = Hash29 (Join-Path $root '.git/index')
$status = @(git --no-optional-locks -C $root status --porcelain=v1)
Assert29 ($LASTEXITCODE -eq 0) 'git-status29'
$originalStatus = @($status | Where-Object { $_ -cne ('?? '+$dir+'/') -and $_ -cne ('?? '+$report) })
$statusHash = HashBytes29 ($encoding.GetBytes(($originalStatus -join "`n")))
$priorPath = Join-Path $root ($base+'/guarded-integration-v28-20261212-a1/preservation-v28.json')
$prior = [IO.File]::ReadAllText($priorPath, $encoding) | ConvertFrom-Json
if ($Mode -eq 'Baseline') {
    Assert29 ($head -ceq $prior.head -and $index -ceq $prior.index) 'prior-git29'
    foreach ($row in $prior.inventory) {
        $p = Join-Path (Split-Path $priorPath -Parent) $row.name
        Assert29 (([IO.FileInfo]$p).Length -eq $row.bytes -and (Hash29 $p) -ceq $row.sha256) 'prior-artifact29'
    }
    foreach ($row in $prior.documents) { Assert29 ((Hash29 (Join-Path $root $row.path)) -ceq $row.sha256) 'prior-document29' }
    Assert29 ((Hash29 (Join-Path $root 'reports/milestones/2026-12-12-m2-1b-guarded-integration.md')) -ceq $prior.report.sha256) 'prior-report29'
    $oldBaseline = [IO.File]::ReadAllText((Join-Path (Split-Path $priorPath -Parent) 'baseline-v28.json'), $encoding) | ConvertFrom-Json
    foreach ($row in $oldBaseline.files) {
        $relative = $row[0]; if ($relative.StartsWith('@/')) { $relative = $oldBaseline.pathAlias + $relative.Substring(2) }
        if ($relative -cin @('docs/CURRENT_STATUS.md','reports/latest-session.md')) { continue }
        Assert29 ((Hash29 (Join-Path $root $relative)) -ceq $row[2]) 'prior-original29'
    }
    $files = @(git --no-optional-locks -C $root ls-files --cached --others --exclude-standard)
    Assert29 ($LASTEXITCODE -eq 0) 'git-files29'
    $rows = @(foreach ($relative in ($files | Sort-Object -Unique)) {
        if ($relative.StartsWith($dir+'/') -or $relative -ceq $report) { continue }
        $path = Join-Path $root $relative
        Assert29 (-not (([IO.File]::GetAttributes($path)) -band [IO.FileAttributes]::ReparsePoint)) 'baseline-reparse29'
        $alias = if ($relative.StartsWith($base+'/')) { '@/'+$relative.Substring($base.Length+1) } else { $relative }
        ,@($alias, ([IO.FileInfo]$path).Length, (Hash29 $path))
    })
    $measurement = Measure29
    # Charge the verifier written before this baseline, rather than resetting funding.
    $initialBytes = ([IO.FileInfo]$PSCommandPath).Length
    Assert29 ($measurement.raw - $prior.rawFinal -eq $initialBytes) 'unexpected-accounting-growth29'
    $balance = $prior.taskRemaining - $initialBytes
    Assert29 ($balance -ge 160000) 'task-funding29'
    $baseline = [ordered]@{ version=29; head=$head; index=$index; statusHash=$statusHash; pathAlias=($base+'/'); files=$rows; priorReceiptHash=(Hash29 $priorPath); priorRaw=$prior.rawFinal; priorCharged=$prior.taskChargedFinal; taskCeiling=1572864; allocation=160000; measurement=$measurement; initialBytes=$initialBytes }
    SaveNew29 'baseline-v29.json' $baseline
    [ordered]@{baseline='PASS'; originals=$rows.Count; rawBeforeBaseline=$measurement.raw; carriedTaskRemaining=$balance; localAllocation=160000} | ConvertTo-Json -Compress
    return
}
$baseline = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'baseline-v29.json'), $encoding) | ConvertFrom-Json
Assert29 ($head -ceq $baseline.head -and $index -ceq $baseline.index -and $statusHash -ceq $baseline.statusHash) 'git-preservation29'
Assert29 ((Hash29 $priorPath) -ceq $baseline.priorReceiptHash) 'prior-receipt29'
$documentGrowth = 0; $originals = 0
foreach ($row in $baseline.files) {
    $relative = $row[0]; if ($relative.StartsWith('@/')) { $relative = $baseline.pathAlias + $relative.Substring(2) }
    $bytes = [IO.File]::ReadAllBytes((Join-Path $root $relative))
    if ($relative -cin @('docs/CURRENT_STATUS.md','reports/latest-session.md')) {
        Assert29 ($bytes.Length -ge $row[1]) 'document-length29'
        $prefix = [byte[]]::new($row[1]); [Array]::Copy($bytes, $prefix, $prefix.Length)
        Assert29 ((HashBytes29 $prefix) -ceq $row[2]) 'document-prefix29'
        $documentGrowth += $bytes.Length - $row[1]
    } else { Assert29 ($bytes.Length -eq $row[1] -and (HashBytes29 $bytes) -ceq $row[2]) ('original29 '+$relative) }
    $originals++
}
$syntax = 0
foreach ($path in [IO.Directory]::EnumerateFiles($PSScriptRoot, '*.ps1')) {
    $tokens=$null; $errors=$null
    $null = [Management.Automation.Language.Parser]::ParseFile($path, [ref]$tokens, [ref]$errors)
    Assert29 ($errors.Count -eq 0) 'syntax29'; $syntax++
}
$tests = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'tests-v29.json'), $encoding) | ConvertFrom-Json
Assert29 ($tests.failed -eq 0 -and $tests.passed -gt 0) 'test-result29'
$inventory = @(foreach ($path in [IO.Directory]::EnumerateFiles($PSScriptRoot)) { [ordered]@{name=[IO.Path]::GetFileName($path); bytes=([IO.FileInfo]$path).Length; sha256=(Hash29 $path)} })
$inventoryBytes = 0
foreach ($row in $inventory) { $inventoryBytes += $row.bytes }
$retained = $inventoryBytes + ([IO.FileInfo](Join-Path $root $report)).Length + $documentGrowth
$measurement = Measure29
Assert29 ($measurement.raw - $baseline.priorRaw -eq $retained) 'global-accounting-delta29'
$receipt = [ordered]@{version=29; status='PARTIAL'; originals=$originals; syntaxFiles=$syntax; head=$head; index=$index; inventory=$inventory; testsPassed=$tests.passed; testsFailed=$tests.failed; measurement=$measurement; retainedBeforeReceipt=$retained; receiptBytes=0; growth=0; rawFinal=0; taskCharged=0; taskRemaining=0; allocation=160000; protectedHeadroom=0; cap=109051904; reserve=5242880; envelope=2784260; candidateReceipt=4096; emergencySlot=16384; fullSourceAttestation=$false; allDiagnosticSinksBounded=$false; runtimeAuthorized=$false; runnableCandidate=$false; accounting='Sequential measurement, not atomic reservation'; selfHash='Excluded; receipt length included'}
for ($i=0; $i -lt 20; $i++) {
    $length = $encoding.GetByteCount(($receipt | ConvertTo-Json -Depth 10 -Compress)+"`n")
    if ($length -eq $receipt.receiptBytes) { break }
    $receipt.receiptBytes=$length; $receipt.growth=$retained+$length; $receipt.rawFinal=$measurement.raw+$length
    $receipt.taskCharged=$baseline.priorCharged+$receipt.growth; $receipt.taskRemaining=1572864-$receipt.taskCharged
    $receipt.protectedHeadroom=109051904-5242880-2784260-$receipt.rawFinal
}
Assert29 ($length -eq $receipt.receiptBytes -and $receipt.growth -le 160000 -and $receipt.taskRemaining -ge 0 -and $receipt.protectedHeadroom -ge 0) 'closeout-funding29'
SaveNew29 'preservation-v29.json' $receipt
Assert29 ((Measure29).raw -eq $receipt.rawFinal) 'post-receipt-accounting29'
[ordered]@{preservation='PASS'; originals=$originals; syntaxFiles=$syntax; growth=$receipt.growth; rawFinal=$receipt.rawFinal; taskRemaining=$receipt.taskRemaining; protectedHeadroom=$receipt.protectedHeadroom} | ConvertTo-Json -Compress
