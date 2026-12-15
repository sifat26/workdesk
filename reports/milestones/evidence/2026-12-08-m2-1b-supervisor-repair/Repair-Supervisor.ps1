param(
    [Parameter(Mandatory=$true)][string]$SourcePath,
    [Parameter(Mandatory=$true)][string]$DestinationPath
)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version 2.0
$expected = 'f32f19cdc2929ca941d965aed125bb4947d3f839b371d2e941cf1ebb7eb52266'
if ((Get-FileHash -LiteralPath $SourcePath).Hash.ToLowerInvariant() -cne $expected) { throw 'Unrecognized supervisor source; preserve and inspect it' }
if (Test-Path -LiteralPath $DestinationPath) { throw 'Versioned destination already exists' }
$text = [IO.File]::ReadAllText($SourcePath)
$start = $text.IndexOf("if(`$job){")
$end = $text.IndexOf('for($index=$resources.Count-1;', $start)
if ($start -lt 0 -or $end -lt $start -or $text.IndexOf("if(`$job){", $start + 1) -ge 0) { throw 'Unique cleanup anchors missing' }
$replacement = @'
if($job){
    $shutdown=Complete-WorkDeskSupervisor -Job $job -Result $result -Bridge $bridge -Operator $operator -BridgeName $script:bridgeName -RuntimeEvidence $runtimeEvidence -VerifyListeners {
        param($shared)
        if($port -ne 0){
            $listeners=@([WorkDeskSocketOwnership]::ForPort($port) | Where-Object {$_.Pid -eq $helperPid})
            if($listeners.Count -ne 0){throw 'Owned helper listener remains'}
        }
        $result.ownedListeners=0
    }
    $bridgeRuns+=@($shutdown.bridges)
    $result.members=$job.Members.ToArray();$result.peakJobPrivateCommitBytes=$job.PeakCommit
    $result.events=$job.Events.ToArray();$result.bridges=$bridgeRuns
    $result.nativeSecondaryErrors=$job.SecondaryErrors.ToArray()
}

'@
$text = $text.Substring(0, $start) + $replacement + $text.Substring($end)
$anchor = '$utf8=New-Object Text.UTF8Encoding($false);'
if (-not $text.Contains($anchor)) { throw 'Initialization anchor missing' }
$text = $text.Replace($anchor, ". (Join-Path `$here 'SupervisorCleanup.ps1')`r`n" + $anchor)
$text = $text.Replace("'Job.cs'", "'Job.repaired.cs'")
$text = $text.Replace('7f460de72ae79316f3d42060cff41d94c61d260a7b373cac2d73fc63227ebc08', 'ca73f02b033066b05b4eeceded3d6acb51df84227a1b52e7281c310fd5dd8a04')
$text = $text.Replace("(Join-Path `$here 'Deadline.cs'),", "(Join-Path `$here 'SupervisorCleanup.ps1'),(Join-Path `$here 'Deadline.cs'),")
$text = $text.Replace("-BridgeName `$script:bridgeName", "-BridgeName 'current'")
$oldCatch = '} catch {$result.failure=$_.Exception.ToString()}'
if (-not $text.Contains($oldCatch)) { throw 'Runtime failure anchor missing' }
$text = $text.Replace($oldCatch, '} catch {$result.failure=$_.Exception.ToString();$result[''runtimeNativeFailures'']=@(Get-WorkDeskNativeFailure $_.Exception)}')
# This review artifact deliberately refuses execution against a consumed historical root.
$guard = "`r`nthrow 'Review candidate only: prepare a fresh owned root and rebase/reverify all companions before execution.'`r`n"
$paramEnd = $text.IndexOf("`n") + 1
$text = $text.Insert($paramEnd, $guard)
$tokens = $null; $errors = $null
$null = [Management.Automation.Language.Parser]::ParseInput($text, [ref]$tokens, [ref]$errors)
if ($errors.Count) { throw 'Repaired supervisor syntax invalid' }
$stream = [IO.File]::Open($DestinationPath, [IO.FileMode]::CreateNew, [IO.FileAccess]::Write, [IO.FileShare]::None)
try { $bytes=(New-Object Text.UTF8Encoding($false)).GetBytes($text);$stream.Write($bytes,0,$bytes.Length) } finally { $stream.Dispose() }
[pscustomobject]@{ sourceSha256=$expected; candidateSha256=(Get-FileHash -LiteralPath $DestinationPath).Hash.ToLowerInvariant(); browserStarted=$false; freshRebaseRequired=$true }
