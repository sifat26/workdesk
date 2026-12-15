# Builds candidate 20 from candidate 19 by applying the approved option-2 fix:
#
#   The exact-hash gate on the owned WINDOWS CONSOLE image is demoted from a hard
#   gate to a RECORDED OBSERVATION. Identity is still enforced by two checks that
#   do not drift across Windows servicing:
#       * Authenticode signature == Valid and signer CN=Microsoft Windows
#       * exactly one creation-ordered parent inside the owned job
#   The observed hash and file version are retained in the result so drift stays
#   visible for review.
#
# Rationale (measured, see 2026-12-10-m2-1b-console-hash-stale.md):
#   C:\Windows\System32\conhost.exe on this machine is
#     sha256 64a39be6e0c45db821a6670a2f842b26ffb07f95134e97e61e88dc0c988f03b3
#     fileVersion 10.0.26100.10248, signature Valid, CN=Microsoft Windows
#   but the harness pinned 0afce92d… . A byte-equality gate on an OS binary
#   re-breaks on every Windows update while adding no assurance the signature
#   does not already provide.
#
# Nothing is executed here: no port, no Chrome, no one-shot identity consumed.
$ErrorActionPreference='Stop';Set-StrictMode -Version 2.0
$scriptHome=Split-Path -Parent $MyInvocation.MyCommand.Path
$utf8=New-Object Text.UTF8Encoding($false)
$stalePin='0afce92d925a7ef2ae27c088e9416c52c762979c9ceb8dfca46371afa8c6bd83'

function Replace-One {
    param([string]$Text,[string]$Before,[string]$After,[string]$Label)
    $n=([regex]::Matches($Text,[regex]::Escape($Before))).Count
    if($n -ne 1){throw ('Boundary changed: '+$Label+' (count='+$n+')')}
    return $Text.Replace($Before,$After)
}

# ---------- 0. one-shot leaves must be new --------------------------------
$v19=Get-Content (Join-Path $scriptHome 'browser104-v19-selection.json') -Raw|ConvertFrom-Json
$profile20=($v19.profile -replace 'browser104-v19$','browser104-v20')
$session20=($v19.session -replace 'browser104-v19$','browser104-v20')
if(Test-Path $profile20){throw 'v20 profile already exists; a retry is not allowed'}
if(Test-Path $session20){throw 'v20 session already exists; a retry is not allowed'}
if($profile20 -ceq $v19.profile){throw 'Profile leaf not versioned'}

# ---------- 1. derive the v20 Classify segment from the v19 segment -------
$segmentSource=Join-Path $scriptHome 'Classify.integrated-v19.ps1'
$sourceHash=(Get-FileHash -LiteralPath $segmentSource -Algorithm SHA256).Hash.ToLowerInvariant()
if($sourceHash -cne 'c4a7c2737fad15f6dec05187bf9bfa525571388a969d1664c7be8342c83fb055'){
    throw 'v19 derived segment changed; refusing to derive from it'
}
$segment=[IO.File]::ReadAllText($segmentSource)

# Locate the hash gate by content, never by re-typing it.
$segmentLines=[IO.File]::ReadAllLines($segmentSource)
$gateHits=@(for($i=0;$i -lt $segmentLines.Count;$i++){
    if($segmentLines[$i] -match 'Owned console image changed' -and $segmentLines[$i] -match $stalePin){ $i }
})
if($gateHits.Count -ne 1){throw ('Console hash gate not uniquely located (count='+$gateHits.Count+')')}
$gateLine=$segmentLines[$gateHits[0]]
if($gateLine -notmatch 'throw'){throw 'Located console gate line does not throw; refusing to rewrite'}

$newGate=@'
            # v20 (approved option 2): the exact image hash is a RECORDED
            # OBSERVATION, not a gate. A Windows servicing update rewrites
            # conhost.exe, so byte-equality on an OS binary re-breaks every run
            # without adding assurance the signature check below does not give.
            # Identity remains enforced by: signature == Valid with signer
            # CN=Microsoft Windows, and exactly one creation-ordered owned parent.
            $consoleHash = 'hash-unreadable'
            try { if($member.Image){ $consoleHash = (Hash $member.Image) } } catch { }
            $consoleVersion = ''
            try { if($member.Image){ $consoleVersion = [string]([IO.FileVersionInfo]::GetVersionInfo([string]$member.Image)).FileVersion } } catch { }
            $consoleRecord = [ordered]@{
                pid            = $member.Pid
                imageName      = (Split-Path -Leaf ([string]$member.Image))
                imageHash      = $consoleHash
                imageVersion   = $consoleVersion
                expectedHash   = 'STALE_PIN_PLACEHOLDER'
                hashMatchesPin = ($consoleHash -ceq 'STALE_PIN_PLACEHOLDER')
                gate           = 'signature-and-single-parent'
            }
            if(-not $script:consoleObservations){ $script:consoleObservations = New-Object 'Collections.ArrayList' }
            $null = $script:consoleObservations.Add($consoleRecord)
'@
$newGate=$newGate.Replace('STALE_PIN_PLACEHOLDER',$stalePin)
$segment=Replace-One $segment $gateLine $newGate 'console-hash-gate'

$segmentDerived=Join-Path $scriptHome 'Classify.integrated-v20.ps1'
[IO.File]::WriteAllText($segmentDerived,$segment,$utf8)

# ---------- 2. candidate 20 from candidate 19 -----------------------------
$text=[IO.File]::ReadAllText((Join-Path $scriptHome 'Browser104-v19.ps1'))
$text=Replace-One $text "[string]`$CommandId='browser104-v19-review'" "[string]`$CommandId='browser104-v20-review'" 'command-default'
$text=Replace-One $text "(Join-Path `$brokerHome 'browser104-v19-selection.json')" "(Join-Path `$brokerHome 'browser104-v20-selection.json')" 'selection-read'
$text=Replace-One $text "(Join-Path `$brokerHome 'browser104-v19-sources.json')" "(Join-Path `$brokerHome 'browser104-v20-sources.json')" 'sources-read'
$text=Replace-One $text "`$hostScript=Join-Path `$brokerHome 'Host.browser104-v19.mjs'" "`$hostScript=Join-Path `$brokerHome 'Host.browser104-v20.mjs'" 'host-script'
$text=Replace-One $text "if(`$CommandId -cne 'm2-1b-browser104-v19-one-attempt')" "if(`$CommandId -cne 'm2-1b-browser104-v20-one-attempt')" 'command-gate'
$text=Replace-One $text "(Join-Path `$brokerHome 'Classify.integrated-v19.ps1')" "(Join-Path `$brokerHome 'Classify.integrated-v20.ps1')" 'segment-splice'
$text=Replace-One $text "# --- v19 stage accounting" "# --- v20 stage accounting" 'stage-banner'

# Result schema: retain the console observations too.
$text=Replace-One $text "unmatchedMembers=@();" "unmatchedMembers=@();consoleImages=@();" 'result-schema'

# Surface the console observations next to the unmatched-member structure.
$surfaceBefore=@'
  if($script:classifyUnmatched -and @($script:classifyUnmatched).Count){ $result.unmatchedMembers=@($script:classifyUnmatched) }
'@
$surfaceAfter=@'
  if($script:classifyUnmatched -and @($script:classifyUnmatched).Count){ $result.unmatchedMembers=@($script:classifyUnmatched) }
  if($script:consoleObservations -and @($script:consoleObservations).Count){ $result.consoleImages=@($script:consoleObservations) }
'@
$text=Replace-One $text $surfaceBefore $surfaceAfter 'console-surface'

$candidatePath=Join-Path $scriptHome 'Browser104-v20.ps1'
[IO.File]::WriteAllText($candidatePath,$text,$utf8)

# ---------- 3. host wrapper and selection ---------------------------------
$host20=[IO.File]::ReadAllText((Join-Path $scriptHome 'Host.browser104-v19.mjs')).Replace("join(home,'browser104-v19-selection.json')","join(home,'browser104-v20-selection.json')")
[IO.File]::WriteAllText((Join-Path $scriptHome 'Host.browser104-v20.mjs'),$host20,$utf8)

$selection20=[ordered]@{runId=$v19.runId;profile=$profile20;session=$session20;fixtures=$v19.fixtures;sidecars=$v19.sidecars}
[IO.File]::WriteAllText((Join-Path $scriptHome 'browser104-v20-selection.json'),($selection20|ConvertTo-Json -Depth 12 -Compress),$utf8)

# ---------- 4. attestation ------------------------------------------------
$old=Get-Content (Join-Path $scriptHome 'browser104-v19-sources.json') -Raw|ConvertFrom-Json
$superseded=@('Browser104-v19.ps1','Host.browser104-v19.mjs','browser104-v19-selection.json','Classify.integrated-v19.ps1')
$files=@($old.files|Where-Object { $superseded -notcontains $_.name })
foreach($name in @('Browser104-v20.ps1','Host.browser104-v20.mjs','browser104-v20-selection.json','Classify.integrated-v20.ps1')){
    $p=Join-Path $scriptHome $name
    $files+=,[pscustomobject]@{name=$name;bytes=(Get-Item $p).Length;sha256=(Get-FileHash $p -Algorithm SHA256).Hash.ToLowerInvariant()}
}
$attestation=[ordered]@{
    runId=$old.runId
    derivedFrom=[ordered]@{
        segment='Classify.integrated-v19.ps1'
        segmentSha256=$sourceHash
        fixes=@('console-hash-demoted-to-observation','signature-and-single-parent-retained')
        stalePin=$stalePin
        observedConsoleHash='64a39be6e0c45db821a6670a2f842b26ffb07f95134e97e61e88dc0c988f03b3'
        observedConsoleVersion='10.0.26100.10248'
    }
    files=$files
}
[IO.File]::WriteAllText((Join-Path $scriptHome 'browser104-v20-sources.json'),($attestation|ConvertTo-Json -Depth 6 -Compress),$utf8)

# Independent re-read of the derived segment, for the summary below.
$segmentFinal=[IO.File]::ReadAllText($segmentDerived)
$gateStillPresent=($segmentFinal.Contains('Owned console image changed'))
$signatureCheckPresent=($segmentFinal.Contains('CN=Microsoft Windows'))

[pscustomobject]@{
    candidate='Browser104-v20.ps1'
    bytes=(Get-Item $candidatePath).Length
    sha256=(Get-FileHash $candidatePath -Algorithm SHA256).Hash.ToLowerInvariant()
    segmentV20Sha256=(Get-FileHash $segmentDerived -Algorithm SHA256).Hash.ToLowerInvariant()
    segmentV19Sha256=$sourceHash
    attestedFiles=@($files).Count
    hashGateRemoved=(-not $gateStillPresent)
    signatureCheckRetained=$signatureCheckPresent
    profile=$profile20
    session=$session20
}|ConvertTo-Json -Compress
