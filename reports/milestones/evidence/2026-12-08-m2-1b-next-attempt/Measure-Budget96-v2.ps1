param([ValidateRange(5242880,100663296)][long]$ReserveBytes=5242880)
$ErrorActionPreference='Stop'
Set-StrictMode -Version 2.0
$limit=100663296L
$legacy='C:\Users\sifat\.copilot\session-state\03aea6ad-3a03-446d-af12-d2f2c3b78564\files\check-84mib-budget-v1.ps1'
if((Get-FileHash -LiteralPath $legacy -Algorithm SHA256).Hash.ToLowerInvariant() -cne 'd772563ba8154220599033b3899ece5bc256270b7e8a6acb5580bd3d72706138'){
    throw 'Legacy accounting source identity changed'
}
# Preserve the original scanner and its scope; adapt only invocation context and the approved cap in memory.
$legacyText=[IO.File]::ReadAllText($legacy)
$legacyText=$legacyText.Replace('$base=Split-Path -Parent $MyInvocation.MyCommand.Path',"`$base='C:\Users\sifat\.copilot\session-state\03aea6ad-3a03-446d-af12-d2f2c3b78564\files'")
$legacyText=$legacyText.Replace('88080384','100663296')
$base=& ([scriptblock]::Create($legacyText)) -NextBytes 0 -ClosureReserve 0
$workspace='G:\WorkDesk_Project'
$extraDirs=@(
    (Join-Path $workspace 'reports\milestones\evidence\2026-12-08-m2-1b-supervisor-repair'),
    (Join-Path $workspace 'reports\milestones\evidence\2026-12-08-m2-1b-next-attempt')
)
$extra=0L;$extraFiles=0
foreach($directory in $extraDirs){
    if(Test-Path -LiteralPath $directory){
        foreach($file in Get-ChildItem -LiteralPath $directory -File -Recurse -Force){$extra+=$file.Length;$extraFiles++}
    }
}
$docPaths=@('docs\CURRENT_STATUS.md','docs\DECISIONS.md','docs\M2_IMPLEMENTATION_PLAN.md','reports\latest-session.md')
$docBytes=0L
foreach($relative in $docPaths){$docBytes+=(Get-Item -LiteralPath (Join-Path $workspace $relative)).Length}
$logBytes=0L;$logFiles=0
foreach($relative in @('apps','packages','.turbo')){
    $directory=Join-Path $workspace $relative
    if(Test-Path -LiteralPath $directory){
        foreach($file in Get-ChildItem -LiteralPath $directory -File -Recurse -Force -Filter '*.log' | Where-Object FullName -NotMatch '\\node_modules\\|\\cache\\'){$logBytes+=$file.Length;$logFiles++}
    }
}
$current=[long]$base.rawBytes+$extra+$docBytes+$logBytes
$projected=$current+$ReserveBytes
if($projected -gt $limit){throw ('96 MiB evidence cap exceeded: current='+$current+' reserve='+$ReserveBytes+' projected='+$projected+' cap='+$limit)}
[pscustomobject]@{currentBytes=$current;legacyBytes=$base.rawBytes;workspaceEvidenceBytes=$extra;workspaceEvidenceFiles=$extraFiles;fullStatusDocumentBytes=$docBytes;workspaceLogFiles=$logFiles;workspaceLogBytes=$logBytes;reserveBytes=$ReserveBytes;projectedBytes=$projected;capBytes=$limit;remainingBytes=($limit-$projected)}
