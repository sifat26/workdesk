$ErrorActionPreference = 'Stop'
Set-StrictMode -Version 2.0
$base = Split-Path $PSScriptRoot -Parent
$slice = Join-Path $base 'guarded-integration-v28-20261212-a1/FiniteSlice-v28.ps1'
if ((Get-FileHash -LiteralPath $slice).Hash.ToLowerInvariant() -cne '8b974efadd59c005ad10b4d4801f630d04c54eba1ce405669dc233f267df3ce1') { throw 'slice-pin30' }
# Pinned pure definitions only; no candidate, C# broker or filesystem writer.
. $slice
. (Join-Path $PSScriptRoot 'BrokerSlot-v30.ps1')
$script:passed30=0; $script:failed30=0; $script:hostile30=0
$script:checks30=[Collections.Generic.List[string]]::new()
$script:matrix30=0
$utf8=[Text.UTF8Encoding]::new($false,$true)
function Check30($Name,[scriptblock]$Body) {
    try { & $Body; $script:passed30++; $script:checks30.Add($Name) }
    catch { $script:failed30++; Write-Output ('FAIL '+$Name+': '+$_.Exception.Message+' at '+$_.ScriptStackTrace) }
}
function Eq30($Actual,$Expected) { if ($Actual -cne $Expected) { throw 'assert30' } }
function State30 { return ,([object[]]@($false,0,0,$false,0,0,$false,$false,0,$false,0,0)) }
function Primary30 {
    try { throw [Management.Automation.ErrorRecord]::new([InvalidOperationException]::new('synthetic-broker-error30'), 'synthetic-broker-id30', [Management.Automation.ErrorCategory]::InvalidData, 'synthetic-broker-target30') }
    catch { return $_ }
}
function Invoke30($Sink,$State,$Primary) {
    $caught=$null
    try { Write-BrokerFailure30 $Sink $State $Primary } catch { $caught=$_ }
    if ($null -eq $caught) { throw 'primary-not-thrown30' }
    if (-not [object]::ReferenceEquals($Sink.PrimaryError,$Primary)) { throw 'primary-record-lost30' }
    if (-not [object]::ReferenceEquals($caught.Exception,$Primary.Exception)) { throw 'primary-exception-lost30' }
    Eq30 $caught.FullyQualifiedErrorId $Primary.FullyQualifiedErrorId
    Eq30 $caught.CategoryInfo.Category $Primary.CategoryInfo.Category
    Eq30 $caught.TargetObject $Primary.TargetObject
    return $caught
}
function Reject30([scriptblock]$Body,$Code) {
    $caught=$false
    try { $null=& $Body } catch { $caught=$true; Eq30 $_.Exception.Message $Code }
    if (-not $caught) { throw 'missing-rejection30' }
}

Check30 'valid failure commits result and post-callback receipt' {
    $p=Primary30; $s=[BrokerSlot30]::new({},{})
    $null=Invoke30 $s (State30) $p
    Eq30 $s.Committed $true; Eq30 $s.ReceiptCommitted $true; Eq30 $s.ReceiptAttempted $true
    Eq30 $s.StopAttempted $true; Eq30 $s.CleanupAttempted $true
    Eq30 $s.SecondaryCount 0; Eq30 $s.OrdinaryLeft (65536-$s.Bytes.Length); Eq30 $s.CleanupLeft (16384-$s.Receipt.Length)
    $r=$utf8.GetString($s.Bytes)|ConvertFrom-Json; Eq30 $r.failure 'primary-failure'; Eq30 $r.cleanup 'NOT_RUN'
    $v=$utf8.GetString($s.Receipt)|ConvertFrom-Json; Eq30 $v.cleanup 'NOT_RUN'; Eq30 $v.secondaryCount 0
}
Check30 'receipt observes cleanup failure that result snapshot cannot' {
    $s=[BrokerSlot30]::new({},{throw 'synthetic-cleanup30'})
    $null=Invoke30 $s (State30) (Primary30)
    Eq30 $s.CleanupFailed $true; Eq30 $s.Committed $true; Eq30 $s.ReceiptCommitted $true
    Eq30 $s.SecondaryCount 1
    $r=$utf8.GetString($s.Bytes)|ConvertFrom-Json; Eq30 $r.cleanup 'NOT_RUN'
    $v=$utf8.GetString($s.Receipt)|ConvertFrom-Json
    Eq30 $v.cleanup 'FAILED'; Eq30 $v.secondaryCount 1; Eq30 $v.failure 'primary-failure'
}
Check30 'all stop and cleanup outcomes rethrow original exception with bounded receipt' {
    foreach ($stopFails in @($false,$true)) {
        foreach ($cleanupFails in @($false,$true)) {
            & {
                $stop=if($stopFails){{throw 'synthetic-stop30'}}else{{}}
                $cleanup=if($cleanupFails){{throw 'synthetic-cleanup30'}}else{{}}
                $sink=[BrokerSlot30]::new($stop,$cleanup)
                $null=Invoke30 $sink (State30) (Primary30)
                Eq30 $sink.StopFailed $stopFails; Eq30 $sink.CleanupFailed $cleanupFails
                Eq30 $sink.StopAttempted $true; Eq30 $sink.CleanupAttempted $true
                Eq30 $sink.Committed $true; Eq30 $sink.ReceiptCommitted $true
                Eq30 $sink.SecondaryCount (([int]$stopFails)+([int]$cleanupFails))
                $v=$utf8.GetString($sink.Receipt)|ConvertFrom-Json
                Eq30 $v.cleanup $(if($cleanupFails){'FAILED'}else{'NOT_RUN'})
                Eq30 $v.secondaryCount $sink.SecondaryCount
                $script:matrix30++
            }
        }
    }
}
Check30 'oversized input rejects before copy charge and allocation' {
    $s=[BrokerSlot30]::new({},{})
    $big=[byte[]]::new(1025)
    Reject30 {$s.Commit('result',$big,1024,$false)} 'broker-slot-size30'
    Eq30 $s.Copied $false; Eq30 $s.Committed $false; Eq30 $s.OrdinaryLeft 65536
    Reject30 {$s.Commit('result',[byte[]]::new(127),126,$false)} 'broker-slot-size30'
    Reject30 {$s.Commit('result',[byte[]]::new(0),1024,$false)} 'broker-slot-size30'
    Eq30 $s.OrdinaryLeft 65536
}
Check30 'aggregate reserve rejects before copy so slot capacity is not lost' {
    $s=[BrokerSlot30]::new({},{})
    $s.OrdinaryLeft=1023
    Reject30 {$s.Commit('result',[byte[]]::new(1024),1024,$false)} 'broker-slot-reserve30'
    Eq30 $s.Copied $false; Eq30 $s.Committed $false; Eq30 $s.OrdinaryLeft 1023
    $s.CleanupLeft=125
    Reject30 {$s.Commit('verify',[byte[]]::new(126),126,$true)} 'broker-slot-reserve30'
    Eq30 $s.CleanupLeft 125
}
Check30 'slot name limit and mode are bound before any copy' {
    foreach ($bad in @('other','RESULT','')) { Reject30 {([BrokerSlot30]::new({},{}).Commit($bad,[byte[]]@(65),1024,$false))} 'broker-slot-name30' }
    Reject30 {([BrokerSlot30]::new({},{}).Commit('result',[byte[]]@(65),2048,$false))} 'broker-slot-limit30'
    Reject30 {([BrokerSlot30]::new({},{}).Commit('result',$null,1024,$false))} 'broker-input30'
    Reject30 {([BrokerSlot30]::new({},{}).Commit('result',[object[]]@(65),1024,$false))} 'broker-input30'
}
Check30 'result and receipt use separate independent slot budgets' {
    $s=[BrokerSlot30]::new({},{})
    $s.OrdinaryLeft=718
    $null=Invoke30 $s (State30) (Primary30)
    Eq30 $s.Committed $true; Eq30 $s.ReceiptCommitted $true
    Eq30 $s.OrdinaryLeft (718-$s.Bytes.Length); Eq30 $s.CleanupLeft (16384-$s.Receipt.Length)
    $s2=[BrokerSlot30]::new({},{})
    $s2.CleanupLeft=125
    $null=Invoke30 $s2 (State30) (Primary30)
    Eq30 $s2.Committed $true; Eq30 $s2.ReceiptAttempted $true
    Eq30 $s2.ReceiptCommitted $false; Eq30 $s2.ReceiptFailed $true; Eq30 $s2.CleanupLeft 125
}
Check30 'invalid producer state still runs callbacks and retains primary' {
    $p=Primary30; $s=[BrokerSlot30]::new({},{throw 'synthetic-cleanup30'})
    $null=Invoke30 $s ([pscustomobject]@{}) $p
    Eq30 $s.Committed $false; Eq30 $s.ReceiptAttempted $false
    Eq30 $s.StopAttempted $true; Eq30 $s.CleanupFailed $true
    Eq30 $s.SecondaryCount 2; Eq30 $s.OrdinaryLeft 65536
}
Check30 'hostile producer getters are never dispatched' {
    $hostile=New-Object psobject
    foreach ($name in @('Length','Count','Value')) { Add-Member -InputObject $hostile -MemberType ScriptProperty -Name $name -Value {$script:hostile30++;throw 'getter30'} -Force }
    foreach ($name in @('GetType','ToString','GetEnumerator')) { Add-Member -InputObject $hostile -MemberType ScriptMethod -Name $name -Value {$script:hostile30++;throw 'method30'} -Force }
    $s=[BrokerSlot30]::new({},{})
    $null=Invoke30 $s $hostile (Primary30)
    Eq30 $s.Committed $false; Eq30 $s.SecondaryCount 1
}
Check30 'fallback result keeps receipt generation and cleanup observation' {
    & {
        $original = ${function:Convert-BoundedJson26}
        $script:jsonCalls30 = 0
        function Convert-BoundedJson26 { $script:jsonCalls30++; if ($script:jsonCalls30 -eq 1) { throw 'synthetic-json30' }; & $original @args }
        $s=[BrokerSlot30]::new({},{throw 'synthetic-cleanup30'})
        $null=Invoke30 $s (State30) (Primary30)
        Eq30 $s.Committed $true; Eq30 $s.Bytes.Length 126
        Eq30 $s.ReceiptCommitted $true; Eq30 $s.CleanupFailed $true
        Eq30 $s.SecondaryCount 2
        $r=$utf8.GetString($s.Bytes)|ConvertFrom-Json; Eq30 $r.failure 'serialization-failure'
        $v=$utf8.GetString($s.Receipt)|ConvertFrom-Json; Eq30 $v.cleanup 'FAILED'; Eq30 $v.secondaryCount 2
    }
}
Check30 'one shot receiver refuses reuse and preserves retained bytes' {
    $s=[BrokerSlot30]::new({},{})
    $p=Primary30; $null=Invoke30 $s (State30) $p
    $bytes=$s.Bytes; $receipt=$s.Receipt; $left=$s.OrdinaryLeft
    Reject30 {Write-BrokerFailure30 $s (State30) (Primary30)} 'broker-consumed30'
    Eq30 ([object]::ReferenceEquals($p,$s.PrimaryError)) $true
    Eq30 ([object]::ReferenceEquals($bytes,$s.Bytes)) $true
    Eq30 ([object]::ReferenceEquals($receipt,$s.Receipt)) $true
    Eq30 $s.OrdinaryLeft $left
}
Check30 'committed copies isolate later caller mutation' {
    $s=[BrokerSlot30]::new({},{})
    $b=[byte[]]@(65,66,10); $s.Commit('result',$b,1024,$false); $b[0]=67
    Eq30 $s.Bytes[0] 65
    Reject30 {$s.Stop();$s.Stop()} 'broker-stop-repeated30'
    Reject30 {$s.Cleanup();$s.Cleanup()} 'broker-cleanup-repeated30'
}
Check30 'primary message and callback detail never enter either JSON slot' {
    & {
        function ConvertTo-Json { $script:hostile30++; throw 'generic30' }
        $s=[BrokerSlot30]::new({throw 'synthetic-stop-secret30'},{throw 'synthetic-cleanup-secret30'})
        $null=Invoke30 $s (State30) (Primary30)
        foreach ($slot in @($s.Bytes,$s.Receipt)) {
            $text=$utf8.GetString($slot)
            foreach ($canary in @('synthetic-broker-error30','synthetic-broker-target30','synthetic-stop-secret30','synthetic-cleanup-secret30')) {
                if ($text.Contains($canary)) { throw 'privacy30' }
            }
            if ($slot.Length -gt 1024) { throw 'payload30' }
        }
    }
}
Check30 'nonterminating callback errors are captured under Continue caller' {
    & {
        $ErrorActionPreference='Continue'
        $s=[BrokerSlot30]::new({Write-Error 'synthetic-stop30'},{Write-Error 'synthetic-cleanup30'})
        $null=Invoke30 $s (State30) (Primary30)
        Eq30 $s.StopFailed $true; Eq30 $s.CleanupFailed $true; Eq30 $s.SecondaryCount 2
        $v=$utf8.GetString($s.Receipt)|ConvertFrom-Json; Eq30 $v.cleanup 'FAILED'
    }
}
Check30 'maximum producer state stays bounded and receipt carries cleanup failure' {
    $state=[object[]]@($false,1,16,$false,84,9,$false,$false,128,$false,128,32)
    $s=[BrokerSlot30]::new({},{throw 'synthetic-cleanup30'})
    $null=Invoke30 $s $state (Primary30)
    Eq30 $s.ReceiptCommitted $true
    # Secondary labels are replaced by the observed count, so the real worst
    # case is far below the 16-label 718-byte state maximum.
    if ($s.Receipt.Length -gt 1024) { throw 'receipt-bound30' }
    Eq30 $s.Receipt[$s.Receipt.Length-1] 10
    $v=$utf8.GetString($s.Receipt)|ConvertFrom-Json
    Eq30 $v.cleanup 'FAILED'; Eq30 $v.secondaryCount 1; Eq30 $v.failure 'primary-failure'
    Eq30 $v.secondaryOverflow $false; Eq30 $v.normalCases 84; Eq30 $v.memberCount 128
}
Check30 'invalid primary or receiver cannot dispatch producer input' {
    Reject30 {Write-BrokerFailure30 $null $null 'synthetic'} 'broker-primary30'
    Reject30 {Write-BrokerFailure30 ([pscustomobject]@{}) $null (Primary30)} 'broker-receiver30'
}
Check30 'receiver source has no filesystem native or generic serializer edge' {
    $tokens=$null; $errors=$null
    $ast=[Management.Automation.Language.Parser]::ParseFile((Join-Path $PSScriptRoot 'BrokerSlot-v30.ps1'),[ref]$tokens,[ref]$errors)
    Eq30 $errors.Count 0
    foreach ($command in @($ast.FindAll({param($n) $n -is [Management.Automation.Language.CommandAst]},$true))) {
        $name=$command.GetCommandName()
        if ($name -cnotin @('Get-ValidatedState26','Convert-BoundedJson26','Get-BoundedFallback26',$null)) { throw 'unexpected-command30' }
        if ($null -eq $name -and $command.Extent.Text -cnotin @('& $this.StopAction','& $this.CleanupAction')) { throw 'unexpected-callback30' }
    }
}
Check30 'route binds exact inherited broker anchors and keeps runtime guards' {
    $route=Get-Content -LiteralPath (Join-Path $PSScriptRoot 'Route-v30.json') -Raw -Encoding UTF8|ConvertFrom-Json
    foreach ($source in $route.sources) {
        $path=Join-Path $PSScriptRoot $source.path
        Eq30 (Get-FileHash -LiteralPath $path).Hash.ToLowerInvariant() $source.sha256
        $text=[IO.File]::ReadAllText($path)
        foreach ($anchor in $source.anchors) { if (-not $text.Contains($anchor)) { throw 'source-anchor30' } }
    }
    foreach ($flag in @('fullSourceAttestation','allDiagnosticSinksBounded','runtimeAuthorized','runnableCandidate')) { Eq30 $route.$flag $false }
    Eq30 $route.historicalIds 'ob-01 through ob-15 remain REJECT_UNPROVED'
}
Check30 'zero hostile producer or generic serializer dispatch' { Eq30 $script:hostile30 0 }
[ordered]@{version=30;passed=$script:passed30;failed=$script:failed30;failureCombinations=$script:matrix30;hostileDispatch=$script:hostile30;checks=$script:checks30.ToArray();exactPrimaryRetained=$true;receipt='post-callback snapshot';inheritedBrokerReplaced=$false;compiledBrokerExecuted=$false;fullSourceAttestation=$false;allDiagnosticSinksBounded=$false;runtimeAuthorized=$false;runnableCandidate=$false}|ConvertTo-Json -Depth 4 -Compress
if ($script:failed30) { exit 1 }
