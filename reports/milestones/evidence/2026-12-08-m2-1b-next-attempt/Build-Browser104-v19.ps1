# Builds candidate 19 from candidate 18 by applying the three approved fixes:
#   (1) replace the bare-string throw for an unmatched owned member with a
#       categorised failure that records bounded structural facts ONLY
#       (no command line, no argv text, no capability);
#   (2) widen the owned-console branch and classify an *owned, creation-verified*
#       member as 'unrecognised-owned-member' instead of aborting the run;
#   (3) surface the retained unmatched-member structure in the result file.
#
# Fixes (1) and (2) live in the shared Classify segment that Browser104-v18.ps1
# splices at run time from Browser.integrated-v6.ps1. That shared file is a
# retained, attested artifact and is NOT modified. Instead this build produces a
# derived segment file plus a candidate whose splice path points at it, so every
# other attested source stays byte-identical and the derivation is explicit.
#
# Nothing is executed here. No port, no Chrome, no one-shot identity.
$ErrorActionPreference='Stop';Set-StrictMode -Version 2.0
$scriptHome=Split-Path -Parent $MyInvocation.MyCommand.Path
$utf8=New-Object Text.UTF8Encoding($false)

function Replace-One {
    param([string]$Text,[string]$Before,[string]$After,[string]$Label)
    $n=([regex]::Matches($Text,[regex]::Escape($Before))).Count
    if($n -ne 1){throw ('Boundary changed: '+$Label+' (count='+$n+')')}
    return $Text.Replace($Before,$After)
}

# ---------- 0. one-shot leaves must be new -------------------------------
$v18=Get-Content (Join-Path $scriptHome 'browser104-v18-selection.json') -Raw|ConvertFrom-Json
$profile19=($v18.profile -replace 'browser104-v18$','browser104-v19')
$session19=($v18.session -replace 'browser104-v18$','browser104-v19')
if(Test-Path $profile19){throw 'v19 profile already exists; a retry is not allowed'}
if(Test-Path $session19){throw 'v19 session already exists; a retry is not allowed'}
if($profile19 -ceq $v18.profile){throw 'Profile leaf not versioned'}

# ---------- 1. derived Classify segment ----------------------------------
$segmentSource=Join-Path $scriptHome 'Browser.integrated-v6.ps1'
$segmentOriginalHash=(Get-FileHash -LiteralPath $segmentSource -Algorithm SHA256).Hash.ToLowerInvariant()
if($segmentOriginalHash -cne '41586df7fef5b3824315ff45fea01805fe239e1defbad65dc2f965306ae191a4'){
    throw 'Retained Classify segment changed; refusing to derive from it'
}
$segment=[IO.File]::ReadAllText($segmentSource)

# Derive the exact source lines from the file itself. Re-typing a line that
# contains nested regex backslashes is a known source of silent mismatch.
$segmentLines=[IO.File]::ReadAllLines($segmentSource)
$consoleHits=@(for($i=0;$i -lt $segmentLines.Count;$i++){ if($segmentLines[$i] -match "conhost\.exe" -and $segmentLines[$i] -match "0x4"){ $i } })
$elseHits=@(for($i=0;$i -lt $segmentLines.Count;$i++){ if($segmentLines[$i] -match 'Unidentified owned native member'){ $i } })
if($consoleHits.Count -ne 1){throw ('Console branch not uniquely located (count='+$consoleHits.Count+')')}
if($elseHits.Count -ne 1){throw ('Unmatched-member branch not uniquely located (count='+$elseHits.Count+')')}
$consoleLine=$segmentLines[$consoleHits[0]]
$elseLine=$segmentLines[$elseHits[0]]

# (2) widen the console branch to the image check only.
$newConsole = "        } elseif(`$member.Image -ieq 'C:\Windows\System32\conhost.exe'){"
$segment=Replace-One $segment $consoleLine $newConsole 'console-branch'

# (1) unmatched member: categorised diagnostic, ownership-based decision.
$newElse = @'
        } else {
            # v19 fix: no bare-string throw and no member dump (a command line can
            # carry operator data). Record bounded structure, then decide by
            # ownership: an owned, creation-verified member is classified and
            # retained for review; only an unowned shape aborts the run.
            $imageHash = 'hash-unreadable'
            try { if($member.Image){ $imageHash = (Hash $member.Image) } } catch { }
            $flagArguments = @($member.Arguments | Where-Object { $_ -match '^--' } | Select-Object -First 4)
            $record = [ordered]@{
                pid                  = $member.Pid
                parentPid            = $member.ParentPid
                imageName            = (Split-Path -Leaf ([string]$member.Image))
                imageHash            = $imageHash
                argumentCount        = @($member.Arguments).Count
                flagArguments        = @($flagArguments)
                commandLineChars     = ([string]$member.CommandLine).Length
                assignedBeforeResume = [bool]$member.AssignedBeforeResume
            }
            if(-not $script:classifyUnmatched){ $script:classifyUnmatched = New-Object 'Collections.ArrayList' }
            $null = $script:classifyUnmatched.Add($record)
            $parents = @($job.Members | Where-Object { $_.Pid -eq $member.ParentPid -and [uint64]$_.Creation -le [uint64]$member.Creation })
            if(-not $member.AssignedBeforeResume -or $parents.Count -ne 1){ throw 'Unowned native member shape' }
            $member.Role = 'unrecognised-owned-member'
        }
'@
$segment=Replace-One $segment $elseLine $newElse 'unmatched-member'

$segmentDerived=Join-Path $scriptHome 'Classify.integrated-v19.ps1'
[IO.File]::WriteAllText($segmentDerived,$segment,$utf8)

# ---------- 2. candidate 19 from candidate 18 ----------------------------
$text=[IO.File]::ReadAllText((Join-Path $scriptHome 'Browser104-v18.ps1'))
$text=Replace-One $text "[string]`$CommandId='browser104-v18-review'" "[string]`$CommandId='browser104-v19-review'" 'command-default'
$text=Replace-One $text "(Join-Path `$brokerHome 'browser104-v18-selection.json')" "(Join-Path `$brokerHome 'browser104-v19-selection.json')" 'selection-read'
$text=Replace-One $text "(Join-Path `$brokerHome 'browser104-v18-sources.json')" "(Join-Path `$brokerHome 'browser104-v19-sources.json')" 'sources-read'
$text=Replace-One $text "`$hostScript=Join-Path `$brokerHome 'Host.browser104-v18.mjs'" "`$hostScript=Join-Path `$brokerHome 'Host.browser104-v19.mjs'" 'host-script'
$text=Replace-One $text "if(`$CommandId -cne 'm2-1b-browser104-v18-one-attempt')" "if(`$CommandId -cne 'm2-1b-browser104-v19-one-attempt')" 'command-gate'
$text=Replace-One $text "(Join-Path `$brokerHome 'Browser.integrated-v6.ps1')" "(Join-Path `$brokerHome 'Classify.integrated-v19.ps1')" 'segment-splice'

# Cosmetic: the inherited stage-accounting banner still names v18.
$text=Replace-One $text "# --- v18 stage accounting" "# --- v19 stage accounting" 'stage-banner'

# Result schema: retain the unmatched-member structure for review.
$text=Replace-One $text "outcome='BLOCKED';failure=`$null;failureClass=`$null;" "outcome='BLOCKED';failure=`$null;failureClass=`$null;unmatchedMembers=@();" 'result-schema'

# (3) surface the structure once the listener frame is read.
$windowBefore=@'
  Mark 'listener-frame-read'
$listener=Get-Content (Join-Path $session 'host-budget-v5-listener.json') -Raw|ConvertFrom-Json
'@
$windowAfter=@'
  Mark 'listener-frame-read'
  if($script:classifyUnmatched -and @($script:classifyUnmatched).Count){ $result.unmatchedMembers=@($script:classifyUnmatched) }
$listener=Get-Content (Join-Path $session 'host-budget-v5-listener.json') -Raw|ConvertFrom-Json
'@
$text=Replace-One $text $windowBefore $windowAfter 'unmatched-surface'

$candidatePath=Join-Path $scriptHome 'Browser104-v19.ps1'
[IO.File]::WriteAllText($candidatePath,$text,$utf8)

# ---------- 3. host wrapper and selection --------------------------------
$host19=[IO.File]::ReadAllText((Join-Path $scriptHome 'Host.browser104-v18.mjs')).Replace("join(home,'browser104-v18-selection.json')","join(home,'browser104-v19-selection.json')")
[IO.File]::WriteAllText((Join-Path $scriptHome 'Host.browser104-v19.mjs'),$host19,$utf8)

$selection19=[ordered]@{runId=$v18.runId;profile=$profile19;session=$session19;fixtures=$v18.fixtures;sidecars=$v18.sidecars}
[IO.File]::WriteAllText((Join-Path $scriptHome 'browser104-v19-selection.json'),($selection19|ConvertTo-Json -Depth 12 -Compress),$utf8)

# ---------- 4. attestation ----------------------------------------------
$old=Get-Content (Join-Path $scriptHome 'browser104-v18-sources.json') -Raw|ConvertFrom-Json
$superseded=@('Browser104-v18.ps1','Host.browser104-v18.mjs','browser104-v18-selection.json')
$files=@($old.files|Where-Object { $superseded -notcontains $_.name })
foreach($name in @('Browser104-v19.ps1','Host.browser104-v19.mjs','browser104-v19-selection.json','Classify.integrated-v19.ps1')){
    $p=Join-Path $scriptHome $name
    $files+=,[pscustomobject]@{name=$name;bytes=(Get-Item $p).Length;sha256=(Get-FileHash $p -Algorithm SHA256).Hash.ToLowerInvariant()}
}
$attestation=[ordered]@{
    runId=$old.runId
    derivedFrom=[ordered]@{segment='Browser.integrated-v6.ps1';segmentSha256=$segmentOriginalHash;fixes=@('console-branch-widened','unmatched-member-categorised','unmatched-member-surface')}
    files=$files
}
[IO.File]::WriteAllText((Join-Path $scriptHome 'browser104-v19-sources.json'),($attestation|ConvertTo-Json -Depth 6 -Compress),$utf8)

[pscustomobject]@{
    candidate='Browser104-v19.ps1'
    bytes=(Get-Item $candidatePath).Length
    sha256=(Get-FileHash $candidatePath -Algorithm SHA256).Hash.ToLowerInvariant()
    segmentDerivedSha256=(Get-FileHash $segmentDerived -Algorithm SHA256).Hash.ToLowerInvariant()
    segmentOriginalSha256=$segmentOriginalHash
    attestedFiles=@($files).Count
    profile=$profile19
    session=$session19
}|ConvertTo-Json -Compress
