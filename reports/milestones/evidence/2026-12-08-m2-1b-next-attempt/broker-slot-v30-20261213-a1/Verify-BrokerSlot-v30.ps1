param([ValidateSet('Baseline','Closeout')][string]$Mode = 'Baseline')
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version 2.0
$root = (Resolve-Path (Join-Path $PSScriptRoot '../../../../../')).Path
$base = 'reports/milestones/evidence/2026-12-08-m2-1b-next-attempt'
$dir = $base + '/broker-slot-v30-20261213-a1'
$priorDir = $base + '/writer-failure-v29-20261213-a1'
$report = 'reports/milestones/2026-12-13-m2-1b-broker-slot.md'
$encoding = [Text.UTF8Encoding]::new($false, $true)
function Assert30($Value, $Code) { if (-not $Value) { throw $Code } }
function Hash30($Path) { (Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash.ToLowerInvariant() }
function HashBytes30($Bytes) {
    $sha = [Security.Cryptography.SHA256]::Create()
    try { ([BitConverter]::ToString($sha.ComputeHash($Bytes))).Replace('-','').ToLowerInvariant() }
    finally { $sha.Dispose() }
}
function Tree30($Path, $Temporary, $Logs) {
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
function Measure30 {
    [long]$history = 0
    foreach ($p in [IO.Directory]::EnumerateFileSystemEntries('C:\Users\sifat\.copilot\session-state\50dd26c7-5f28-4fb3-a565-f2a5bdb6d674\files', 'm2-1b*')) { $history += Tree30 $p $false $false }
    $session = Tree30 'C:\Users\sifat\.copilot\session-state\03aea6ad-3a03-446d-af12-d2f2c3b78564\files' $false $false
    [long]$temporary = 0
    foreach ($p in [IO.Directory]::EnumerateDirectories([IO.Path]::GetTempPath(), 'workdesk-m2-1b-*')) { $temporary += Tree30 $p $true $false }
    [long]$repository = 0
    foreach ($relative in @('reports/milestones','reports/milestones/evidence')) {
        foreach ($p in [IO.Directory]::EnumerateFiles((Join-Path $root $relative), '*m2-1b*')) { $repository += Tree30 $p $false $false }
    }
    foreach ($relative in @('reports/milestones/evidence/2026-12-08-m2-1b-supervisor-repair', $base, 'docs/CURRENT_STATUS.md','docs/DECISIONS.md','docs/M2_IMPLEMENTATION_PLAN.md','reports/latest-session.md')) {
        $repository += Tree30 (Join-Path $root $relative) $false $false
    }
    foreach ($relative in @('apps','packages','.turbo')) {
        $p = Join-Path $root $relative
        if ([IO.Directory]::Exists($p)) { $repository += Tree30 $p $false $true }
    }
    return [ordered]@{ history=$history; session=$session; temporary=$temporary; repository=$repository; fixed=476350; raw=($history+$session+$temporary+$repository+476350) }
}
function SaveNew30($Name, $Object) {
    $bytes = $encoding.GetBytes(($Object | ConvertTo-Json -Depth 10 -Compress) + "`n")
    $path = Join-Path $PSScriptRoot $Name
    $stream = [IO.File]::Open($path, [IO.FileMode]::CreateNew, [IO.FileAccess]::Write, [IO.FileShare]::None)
    try { $stream.Write($bytes, 0, $bytes.Length) } finally { $stream.Dispose() }
    Assert30 (([IO.FileInfo]$path).Length -eq $bytes.Length) 'receipt-length30'
}
$head = git --no-optional-locks -C $root rev-parse HEAD
Assert30 ($LASTEXITCODE -eq 0) 'git-head30'
$index = Hash30 (Join-Path $root '.git/index')
$status = @(git --no-optional-locks -C $root status --porcelain=v1)
Assert30 ($LASTEXITCODE -eq 0) 'git-status30'
$originalStatus = @($status | Where-Object { $_ -cne ('?? '+$dir+'/') -and $_ -cne ('?? '+$report) })
$statusHash = HashBytes30 ($encoding.GetBytes(($originalStatus -join "`n")))
$priorPath = Join-Path $root ($priorDir+'/preservation-v29.json')
$prior = [IO.File]::ReadAllText($priorPath, $encoding) | ConvertFrom-Json
if ($Mode -eq 'Baseline') {
    Assert30 ($head -ceq '5b462263326ad50f54c37ecc8fc1057a9510d309') 'prior-head30'
    foreach ($row in $prior.inventory) {
        $p = Join-Path (Split-Path $priorPath -Parent) $row.name
        Assert30 (([IO.FileInfo]$p).Length -eq $row.bytes -and (Hash30 $p) -ceq $row.sha256) 'prior-artifact30'
    }
    $files = @(git --no-optional-locks -C $root ls-files --cached --others --exclude-standard)
    Assert30 ($LASTEXITCODE -eq 0) 'git-files30'
    $rows = @(foreach ($relative in ($files | Sort-Object -Unique)) {
        if ($relative.StartsWith($dir+'/') -or $relative -ceq $report) { continue }
        $path = Join-Path $root $relative
        Assert30 (-not (([IO.File]::GetAttributes($path)) -band [IO.FileAttributes]::ReparsePoint)) 'baseline-reparse30'
        $alias = if ($relative.StartsWith($base+'/')) { '@/'+$relative.Substring($base.Length+1) } else { $relative }
        ,@($alias, ([IO.FileInfo]$path).Length, (Hash30 $path))
    })
    $measurement = Measure30
    $initial = ([IO.FileInfo]$PSCommandPath).Length + ([IO.FileInfo](Join-Path $PSScriptRoot 'BrokerSlot-v30.ps1')).Length
    Assert30 ($measurement.raw - $prior.rawFinal -eq $initial) 'unexpected-growth30'
    $balance = $prior.taskRemaining - $initial
    Assert30 ($balance -ge 90000) 'task-funding30'
    SaveNew30 'baseline-v30.json' ([ordered]@{ version=30; head=$head; index=$index; statusHash=$statusHash; pathAlias=($base+'/'); files=$rows; priorReceiptHash=(Hash30 $priorPath); priorRaw=$prior.rawFinal; priorCharged=$prior.taskCharged; taskCeiling=1572864; allocation=90000; measurement=$measurement; initialBytes=$initial })
    [ordered]@{baseline='PASS'; originals=$rows.Count; carried=$balance; allocation=90000; initialBytes=$initial} | ConvertTo-Json -Compress
    return
}
$baseline = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'baseline-v30.json'), $encoding) | ConvertFrom-Json
Assert30 ($head -ceq $baseline.head -and $index -ceq $baseline.index -and $statusHash -ceq $baseline.statusHash) 'git-preservation30'
Assert30 ((Hash30 $priorPath) -ceq $baseline.priorReceiptHash) 'prior-receipt30'
$documentGrowth = 0; $originals = 0
foreach ($row in $baseline.files) {
    $relative = $row[0]; if ($relative.StartsWith('@/')) { $relative = $baseline.pathAlias + $relative.Substring(2) }
    $path = Join-Path $root $relative
    $bytes = [IO.File]::ReadAllBytes($path)
    if ($relative -cin @('docs/CURRENT_STATUS.md','reports/latest-session.md')) {
        Assert30 ($bytes.Length -ge $row[1]) 'document-length30'
        $prefix = [byte[]]::new($row[1]); [Array]::Copy($bytes, $prefix, $prefix.Length)
        $sha = [Security.Cryptography.SHA256]::Create()
        try { $actual = ([BitConverter]::ToString($sha.ComputeHash($prefix))).Replace('-','').ToLowerInvariant() } finally { $sha.Dispose() }
        Assert30 ($actual -ceq $row[2]) 'document-prefix30'
        $documentGrowth += $bytes.Length - $row[1]
    } else { Assert30 ($bytes.Length -eq $row[1] -and (Hash30 $path) -ceq $row[2]) ('original30 '+$relative) }
    $originals++
}
$syntax = 0
foreach ($path in [IO.Directory]::EnumerateFiles($PSScriptRoot, '*.ps1')) {
    $tokens=$null; $errors=$null
    $null = [Management.Automation.Language.Parser]::ParseFile($path, [ref]$tokens, [ref]$errors)
    Assert30 ($errors.Count -eq 0) 'syntax30'; $syntax++
}
$tests = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'tests-v30.json'), $encoding) | ConvertFrom-Json
Assert30 ($tests.failed -eq 0 -and $tests.passed -gt 0) 'test-result30'
$inventory = @(foreach ($path in [IO.Directory]::EnumerateFiles($PSScriptRoot)) { [ordered]@{name=[IO.Path]::GetFileName($path); bytes=([IO.FileInfo]$path).Length; sha256=(Hash30 $path)} })
$inventoryBytes = 0
foreach ($row in $inventory) { $inventoryBytes += $row.bytes }
$retained = $inventoryBytes + ([IO.FileInfo](Join-Path $root $report)).Length + $documentGrowth
$measurement = Measure30
Assert30 ($measurement.raw - $baseline.priorRaw -eq $retained) 'global-accounting-delta30'
$receipt = [ordered]@{version=30; status='PARTIAL'; originals=$originals; syntaxFiles=$syntax; head=$head; index=$index; inventory=$inventory; testsPassed=$tests.passed; testsFailed=$tests.failed; measurement=$measurement; retainedBeforeReceipt=$retained; receiptBytes=0; growth=0; rawFinal=0; taskCharged=0; taskRemaining=0; allocation=160000; protectedHeadroom=0; cap=109051904; reserve=5242880; envelope=2784260; candidateReceipt=4096; emergencySlot=16384; fullSourceAttestation=$false; allDiagnosticSinksBounded=$false; runtimeAuthorized=$false; runnableCandidate=$false; accounting='Sequential measurement, not atomic reservation'; selfHash='Excluded; receipt length included'}
for ($i=0; $i -lt 20; $i++) {
    $length = $encoding.GetByteCount(($receipt | ConvertTo-Json -Depth 10 -Compress)+"`n")
    if ($length -eq $receipt.receiptBytes) { break }
    $receipt.receiptBytes=$length; $receipt.growth=$retained+$length; $receipt.rawFinal=$measurement.raw+$length
    $receipt.taskCharged=$baseline.priorCharged+$receipt.growth; $receipt.taskRemaining=1572864-$receipt.taskCharged
    $receipt.protectedHeadroom=109051904-5242880-2784260-$receipt.rawFinal
}
Assert30 ($length -eq $receipt.receiptBytes -and $receipt.growth -le 160000 -and $receipt.taskRemaining -ge 0 -and $receipt.protectedHeadroom -ge 0) 'closeout-funding30'
SaveNew30 'preservation-v30.json' $receipt
Assert30 ((Measure30).raw -eq $receipt.rawFinal) 'post-receipt-accounting30'
[ordered]@{preservation='PASS'; originals=$originals; syntaxFiles=$syntax; growth=$receipt.growth; rawFinal=$receipt.rawFinal; taskRemaining=$receipt.taskRemaining; protectedHeadroom=$receipt.protectedHeadroom} | ConvertTo-Json -Compress
