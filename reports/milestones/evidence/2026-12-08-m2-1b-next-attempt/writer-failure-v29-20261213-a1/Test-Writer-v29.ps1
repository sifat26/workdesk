$ErrorActionPreference = 'Stop'
Set-StrictMode -Version 2.0
$base = Split-Path $PSScriptRoot -Parent
$slice = Join-Path $base 'guarded-integration-v28-20261212-a1/FiniteSlice-v28.ps1'
if ((Get-FileHash -LiteralPath $slice).Hash.ToLowerInvariant() -cne '8b974efadd59c005ad10b4d4801f630d04c54eba1ce405669dc233f267df3ce1') { throw 'slice-pin29' }
# Pinned function definitions only: no candidate, legacy writer or broker import.
. $slice
. (Join-Path $PSScriptRoot 'DiagnosticWriter-v29.ps1')
$script:passed29=0; $script:failed29=0; $script:hostile29=0
$script:checks29=[Collections.Generic.List[string]]::new()
$script:matrix29=0
$utf8=[Text.UTF8Encoding]::new($false,$true)
function Check29($Name,[scriptblock]$Body) {
    try { & $Body; $script:passed29++; $script:checks29.Add($Name) }
    catch { $script:failed29++; Write-Output ('FAIL '+$Name+': '+$_.Exception.Message+' at '+$_.ScriptStackTrace) }
}
function Eq29($Actual,$Expected) { if ($Actual -cne $Expected) { throw 'assert29' } }
function State29 { return ,([object[]]@($false,0,0,$false,0,0,$false,$false,0,$false,0,0)) }
function Primary29 {
    try { throw [Management.Automation.ErrorRecord]::new([InvalidOperationException]::new('synthetic-private-error29'), 'synthetic-id29', [Management.Automation.ErrorCategory]::InvalidData, 'synthetic-private-target29') }
    catch { return $_ }
}
function Invoke29($Sink,$State,$Primary) {
    $caught=$null
    try { Write-DiagnosticFailure29 $Sink $State $Primary }
    catch { $caught=$_ }
    if ($null -eq $caught) { throw 'primary-not-thrown29' }
    if (-not [object]::ReferenceEquals($Sink.PrimaryError,$Primary)) { throw 'primary-record-lost29' }
    if (-not [object]::ReferenceEquals($caught.Exception,$Primary.Exception)) { throw 'primary-exception-lost29' }
    Eq29 $caught.FullyQualifiedErrorId $Primary.FullyQualifiedErrorId
    Eq29 $caught.CategoryInfo.Category $Primary.CategoryInfo.Category
    Eq29 $caught.TargetObject $Primary.TargetObject
    return $caught
}
function Reject29([scriptblock]$Body,$Code) {
    $caught=$false
    try { $null=& $Body } catch { $caught=$true; Eq29 $_.Exception.Message $Code }
    if (-not $caught) { throw 'missing-rejection29' }
}

Check29 'valid failure emits finite JSON and retains exact primary record' {
    $p=Primary29; $s=[DiagnosticSink29]::new({},{})
    $state=State29
    $null=Invoke29 $s $state $p
    Eq29 $s.Reserved $true; Eq29 $s.Committed $true; Eq29 $s.Fallback $false
    Eq29 $s.OrdinaryUsed 1024; Eq29 $s.CleanupUsed 126
    Eq29 $s.StopAttempted $true; Eq29 $s.CleanupAttempted $true; Eq29 $s.SecondaryCount 0
    Eq29 $state[0] $false; Eq29 $s.State[0] $true
    $j=$utf8.GetString($s.Bytes)|ConvertFrom-Json
    Eq29 $j.failure 'primary-failure'; Eq29 $j.runtimeAuthorized $false; Eq29 $j.cleanup 'NOT_RUN'
}
Check29 'all serialization stop cleanup combinations rethrow original exception' {
    foreach ($serializeFails in @($false,$true)) {
        foreach ($stopFails in @($false,$true)) {
            foreach ($cleanupFails in @($false,$true)) {
                & {
                    if ($serializeFails) { function Convert-BoundedJson26 { throw 'synthetic-serialization29' } }
                    $stop=if($stopFails){{throw 'synthetic-stop29'}}else{{}}
                    $cleanup=if($cleanupFails){{throw 'synthetic-cleanup29'}}else{{}}
                    $sink=[DiagnosticSink29]::new($stop,$cleanup); $p=Primary29
                    $null=Invoke29 $sink (State29) $p
                    Eq29 $sink.SerializationFailed $serializeFails
                    Eq29 $sink.StopFailed $stopFails; Eq29 $sink.CleanupFailed $cleanupFails
                    Eq29 $sink.Committed $true; Eq29 $sink.Fallback $serializeFails
                    Eq29 $sink.StopAttempted $true; Eq29 $sink.CleanupAttempted $true
                    Eq29 $sink.SecondaryCount (([int]$serializeFails)+([int]$stopFails)+([int]$cleanupFails))
                    Eq29 $sink.State[0] $true
                    if ($cleanupFails) { Eq29 $sink.State[1] 2 }
                    $j=$utf8.GetString($sink.Bytes)|ConvertFrom-Json; Eq29 $j.outcome 'BLOCKED'
                    $script:matrix29++
                }
            }
        }
    }
}
Check29 'reservation failure occurs before state getters projection or encoding' {
    & {
        function Get-ValidatedState26 { $script:hostile29++; throw 'unexpected-state29' }
        function Convert-BoundedJson26 { $script:hostile29++; throw 'unexpected-json29' }
        function Get-BoundedFallback26 { $script:hostile29++; throw 'unexpected-fallback29' }
        foreach ($which in @('ordinary','cleanup','negative')) {
            $s=[DiagnosticSink29]::new({throw 'synthetic-stop29'},{throw 'synthetic-cleanup29'})
            if ($which -ceq 'ordinary') { $s.OrdinaryUsed=64513 }
            if ($which -ceq 'cleanup') { $s.CleanupUsed=16259 }
            if ($which -ceq 'negative') { $s.OrdinaryUsed=-1 }
            $null=Invoke29 $s ([pscustomobject]@{}) (Primary29)
            Eq29 $s.ReservationFailed $true; Eq29 $s.Reserved $false; Eq29 $s.Committed $false
            Eq29 $s.SecondaryCount 3; Eq29 $s.CleanupAttempted $true
        }
    }
}
Check29 'exact reservation endpoints are admitted without borrowing cleanup budget' {
    $s=[DiagnosticSink29]::new({},{})
    $s.OrdinaryUsed=64512; $s.CleanupUsed=16258
    $null=Invoke29 $s (State29) (Primary29)
    Eq29 $s.OrdinaryUsed 65536; Eq29 $s.CleanupUsed 16384
}
Check29 'invalid producer bags and getters yield fixed fallback without dispatch' {
    $hostile=New-Object psobject
    foreach ($name in @('Length','Count','Value','failure')) {
        Add-Member -InputObject $hostile -MemberType ScriptProperty -Name $name -Value {$script:hostile29++;throw 'getter29'} -Force
    }
    foreach ($name in @('GetType','ToString','GetEnumerator')) {
        Add-Member -InputObject $hostile -MemberType ScriptMethod -Name $name -Value {$script:hostile29++;throw 'method29'} -Force
    }
    foreach ($bad in @($hostile,@{failure='synthetic-secret29'},$null,'synthetic-secret29',[object[]]@(1))) {
        $s=[DiagnosticSink29]::new({},{})
        $null=Invoke29 $s $bad (Primary29)
        Eq29 $s.SerializationFailed $true; Eq29 $s.Fallback $true; Eq29 $s.Bytes.Length 126
        Eq29 $s.SecondaryCount 1
    }
}
Check29 'fallback encoding failure retains primary and still runs stop and cleanup' {
    & {
        function Convert-BoundedJson26 { throw 'synthetic-json29' }
        function Get-BoundedFallback26 { throw 'synthetic-fallback29' }
        $s=[DiagnosticSink29]::new({throw 'synthetic-stop29'},{throw 'synthetic-cleanup29'})
        $null=Invoke29 $s (State29) (Primary29)
        Eq29 $s.Committed $false; Eq29 $s.SecondaryCount 4
        Eq29 $s.StopFailed $true; Eq29 $s.CleanupFailed $true
    }
}
Check29 'nonterminating callback errors become bounded failures under Continue caller' {
    & {
        $ErrorActionPreference='Continue'
        $s=[DiagnosticSink29]::new({Write-Error 'synthetic-stop29'},{Write-Error 'synthetic-cleanup29'})
        $null=Invoke29 $s (State29) (Primary29)
        Eq29 $s.StopFailed $true; Eq29 $s.CleanupFailed $true; Eq29 $s.SecondaryCount 2
    }
}
Check29 'oversized encoder result rejects before receiver allocation and copy' {
    & {
        function Convert-BoundedJson26 { return ,([byte[]]::new(1025)) }
        $s=[DiagnosticSink29]::new({throw 'synthetic-stop29'},{throw 'synthetic-cleanup29'})
        $null=Invoke29 $s (State29) (Primary29)
        Eq29 $s.WriteFailed $true; Eq29 $s.Committed $false; Eq29 ($null -eq $s.Bytes) $true
        Eq29 $s.SecondaryCount 3
    }
}
Check29 'oversized fallback rejects its distinct reserved slot' {
    & {
        function Convert-BoundedJson26 { throw 'synthetic-json29' }
        function Get-BoundedFallback26 { return ,([byte[]]::new(127)) }
        $s=[DiagnosticSink29]::new({},{})
        $null=Invoke29 $s (State29) (Primary29)
        Eq29 $s.WriteFailed $true; Eq29 $s.Committed $false; Eq29 $s.SecondaryCount 2
    }
}
Check29 'one shot receiver refuses reuse without replacing primary or retained bytes' {
    $s=[DiagnosticSink29]::new({},{})
    $p=Primary29; $null=Invoke29 $s (State29) $p; $bytes=$s.Bytes
    Reject29 {Write-DiagnosticFailure29 $s (State29) (Primary29)} 'writer-consumed29'
    Eq29 ([object]::ReferenceEquals($p,$s.PrimaryError)) $true
    Eq29 ([object]::ReferenceEquals($bytes,$s.Bytes)) $true
    Eq29 $s.OrdinaryUsed 1024
}
Check29 'direct receiver copy isolates committed bytes and refuses repeat commit' {
    $s=[DiagnosticSink29]::new({},{})
    $s.Reserve(); $b=[byte[]]@(65,10); $s.Commit($b,$false); $b[0]=66
    Eq29 $s.Bytes[0] 65
    Reject29 {$s.Commit([byte[]]@(67),$false)} 'writer-commit29'
}
Check29 'invalid receiver or primary cannot cause producer getter dispatch' {
    Reject29 {Write-DiagnosticFailure29 $null $null 'synthetic-error29'} 'writer-primary29'
    Reject29 {Write-DiagnosticFailure29 ([pscustomobject]@{}) $null (Primary29)} 'writer-receiver29'
}
Check29 'finite output excludes original message target and secondary exception text' {
    & {
        function ConvertTo-Json { $script:hostile29++; throw 'generic-serializer29' }
        $s=[DiagnosticSink29]::new({throw 'synthetic-stop-secret29'},{throw 'synthetic-cleanup-secret29'})
        $null=Invoke29 $s (State29) (Primary29)
        $text=$utf8.GetString($s.Bytes)
        foreach ($canary in @('synthetic-private-error29','synthetic-private-target29','synthetic-stop-secret29','synthetic-cleanup-secret29')) {
            if ($text.Contains($canary)) { throw 'privacy29' }
        }
        if ($s.Bytes.Length -gt 1024) { throw 'payload29' }
    }
}
Check29 'maximum producer state stays bounded and retains post emission cleanup failure' {
    $state=[object[]]@($false,1,16,$false,84,9,$false,$false,128,$false,128,32)
    $s=[DiagnosticSink29]::new({throw 'synthetic-stop29'},{throw 'synthetic-cleanup29'})
    $null=Invoke29 $s $state (Primary29)
    Eq29 $s.Bytes.Length 718; Eq29 $s.Bytes[717] 10
    $j=$utf8.GetString($s.Bytes)|ConvertFrom-Json
    # Bytes are a pre-callback snapshot, not the final cleanup receipt.
    Eq29 $j.cleanup 'VERIFIED'; Eq29 $s.State[1] 2
    Eq29 $s.CleanupFailed $true; Eq29 $s.State[0] $true
}
Check29 'primary remains after saturated producer secondary count and cleanup failure' {
    $state=State29; $state[2]=16
    $s=[DiagnosticSink29]::new({throw 'synthetic-stop29'},{throw 'synthetic-cleanup29'})
    $null=Invoke29 $s $state (Primary29)
    Eq29 $s.State[0] $true; Eq29 $s.State[2] 16; Eq29 $s.State[3] $true
    Eq29 $s.State[1] 2; Eq29 $state[3] $false
}
Check29 'receiver and writer source has no filesystem native or generic serializer edge' {
    $tokens=$null; $errors=$null
    $ast=[Management.Automation.Language.Parser]::ParseFile((Join-Path $PSScriptRoot 'DiagnosticWriter-v29.ps1'),[ref]$tokens,[ref]$errors)
    Eq29 $errors.Count 0
    $commands=@($ast.FindAll({param($n) $n -is [Management.Automation.Language.CommandAst]},$true))
    foreach ($command in $commands) {
        if ($command.GetCommandName() -cnotin @('Get-ValidatedState26','Convert-BoundedJson26','Get-BoundedFallback26',$null)) { throw 'unexpected-command29' }
        if ($null -eq $command.GetCommandName() -and $command.Extent.Text -cnotin @('& $this.StopAction','& $this.CleanupAction')) { throw 'unexpected-callback29' }
    }
}
Check29 'producer receiver route matches exact sources and retains all runtime guards' {
    $route=Get-Content -LiteralPath (Join-Path $PSScriptRoot 'Route-v29.json') -Raw -Encoding UTF8|ConvertFrom-Json
    foreach ($source in $route.sources) {
        $path=Join-Path $PSScriptRoot $source.path
        Eq29 (Get-FileHash -LiteralPath $path).Hash.ToLowerInvariant() $source.sha256
        $text=[IO.File]::ReadAllText($path)
        foreach ($anchor in $source.anchors) { if (-not $text.Contains($anchor)) { throw 'source-anchor29' } }
    }
    foreach ($flag in @('fullSourceAttestation','allDiagnosticSinksBounded','runtimeAuthorized','runnableCandidate')) { Eq29 $route.$flag $false }
    Eq29 $route.historicalIds 'ob-01 through ob-15 remain REJECT_UNPROVED'
}
Check29 'zero hostile producer or generic serializer dispatch' { Eq29 $script:hostile29 0 }
[ordered]@{version=29;passed=$script:passed29;failed=$script:failed29;failureCombinations=$script:matrix29;hostileDispatch=$script:hostile29;checks=$script:checks29.ToArray();exactPrimaryRetained=$true;rethrownRecordIdentity='PowerShell wrapper; exception, ID, category and target preserved';receiver='in-memory diagnostic only';inheritedWriterReplaced=$false;fullSourceAttestation=$false;allDiagnosticSinksBounded=$false;runtimeAuthorized=$false;runnableCandidate=$false}|ConvertTo-Json -Depth 4 -Compress
if ($script:failed29) { exit 1 }
