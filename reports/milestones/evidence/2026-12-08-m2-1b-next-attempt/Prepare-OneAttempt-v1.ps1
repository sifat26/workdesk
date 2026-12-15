param([Parameter(Mandatory=$true)][guid]$RunId)
$ErrorActionPreference='Stop'
Set-StrictMode -Version 2.0
$taskRoot=Split-Path -Parent $MyInvocation.MyCommand.Path
$workspace='G:\WorkDesk_Project'
$sourceRun='942debd9-391f-45ac-966b-7c93921c1445'
$priorRun='f4bead4a-3a86-4e81-97a8-1897d3cb141f'
$sourceRoot=Join-Path $env:TEMP ('workdesk-m2-1b-agent-'+$sourceRun)
$repair=Join-Path (Split-Path -Parent $taskRoot) '2026-12-08-m2-1b-supervisor-repair'
$sourceHelper=Join-Path (Join-Path $env:LOCALAPPDATA 'Temp\workdesk-m2-1b-completion-hCAXQ7') ('reopen-runner-'+$priorRun)
$assetManifestHelper=Join-Path (Join-Path $env:LOCALAPPDATA 'Temp\workdesk-m2-1b-completion-hCAXQ7') ('agent-runner-'+$sourceRun)
# This actual historical helper is named reopen-runner-<id>.
$root=Join-Path $env:TEMP ('workdesk-m2-1b-browser-'+$RunId.ToString())
$helper=Join-Path $taskRoot ('runner-'+$RunId.ToString())
$utf8=New-Object Text.UTF8Encoding($false,$true)
function Hash([string]$path){(Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash.ToLowerInvariant()}
function Save([string]$path,$value){
    $bytes=$utf8.GetBytes(($value|ConvertTo-Json -Depth 14 -Compress)+"`n")
    $stream=[IO.File]::Open($path,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None)
    try{$stream.Write($bytes,0,$bytes.Length)}finally{$stream.Dispose()}
}
if($RunId.ToString() -ceq $priorRun -or $RunId.ToString() -ceq $sourceRun){throw 'Run identity reuse refused'}
if((Test-Path -LiteralPath $root) -or (Test-Path -LiteralPath $helper)){throw 'Fresh run path already exists'}
$sourceManifest=Get-Content -LiteralPath (Join-Path $assetManifestHelper 'WorkspaceManifest.json') -Raw|ConvertFrom-Json
if($sourceManifest.runId -cne $sourceRun -or [IO.Path]::GetFullPath($sourceManifest.root) -ine [IO.Path]::GetFullPath($sourceRoot)){throw 'Retained source manifest identity mismatch'}
if((Hash (Join-Path $sourceRoot 'ownership.json')) -cne $sourceManifest.ownerSha256){throw 'Retained source marker changed'}
$priorResult=Get-Content -LiteralPath (Join-Path $sourceHelper 'browser-reopen-live-01-result.json') -Raw|ConvertFrom-Json
if($priorResult.cleanup -cne 'FAILED / RETAIN EXACT ROOT' -or $priorResult.handlesClosed){throw 'Historical failure record changed; preserve the old root'}
$approvedAssets=@($sourceManifest.entries|Where-Object {$_.kind -ceq 'file' -and ([string]$_.path).Replace('\','/') -match '^probe/(site|extension-normal|extension-no-rng|extension-no-wasm)/'})
if($approvedAssets.Count -ne 27){throw ('Expected 27 hash-verified site/extension assets, got '+$approvedAssets.Count)}
$approvedAssetBytes=[long](($approvedAssets|Measure-Object bytes -Sum).Sum)
if($approvedAssetBytes -ne 5335919){throw ('Source asset byte total changed: '+$approvedAssetBytes)}
foreach($entry in $approvedAssets){
    $path=Join-Path $sourceRoot $entry.path
    $item=Get-Item -LiteralPath $path -Force
    if($item.Attributes -band [IO.FileAttributes]::ReparsePoint -or $item.Length -ne $entry.bytes -or (Hash $path) -cne $entry.sha256){throw ('Retained asset identity changed: '+$entry.path)}
}
$repairInventory=Get-Content -LiteralPath (Join-Path $repair 'inventory.json') -Raw|ConvertFrom-Json
foreach($entry in $repairInventory.files){
    $path=Join-Path $repair $entry.name
    if((Get-Item -LiteralPath $path).Length -ne $entry.bytes -or (Hash $path) -cne $entry.sha256){throw ('Approved repair evidence changed: '+$entry.name)}
}
$browserTemplate=Join-Path $repair 'Browser.repaired-review-v3.ps1'
if((Hash $browserTemplate) -cne '79809cdde4f4348d773e2b2800f3cadcaf5f08cb5d20829aff147bd03f09caa9'){throw 'Repaired browser template identity changed'}
$reserve=5335919L+5242880L
$budget=& (Join-Path $taskRoot 'Measure-Budget96.ps1') -ReserveBytes $reserve
$priorControl=Get-Content -LiteralPath (Join-Path $sourceHelper 'runner-controls-v2.json') -Raw|ConvertFrom-Json
foreach($source in $priorControl.sources){
    if($source.name -in @('Job.cs','Deadline.cs','Operator.cs','SocketOwnership.cs','ReadOnlyProcess.cs','NoFollow.cs','Test-Runner.ps1')){
        $path=Join-Path $sourceHelper $source.name
        if((Hash $path) -cne $source.sha256){throw ('Retained runner companion changed: '+$source.name)}
    }
}
$sourceServer=Join-Path $root 'probe\dist-host\host\server.js'
$sourceProtocol=Join-Path $root 'probe\dist-host\shared\protocol.js'
$null=New-Item -ItemType Directory -Path $root
$null=New-Item -ItemType Directory -Path $helper
foreach($name in @('profile','config','tmp','evidence','probe\control','probe\site','probe\extension-normal','probe\extension-no-rng','probe\extension-no-wasm','probe\dist-host\host','probe\dist-host\shared')){$null=New-Item -ItemType Directory -Path (Join-Path $root $name) -Force}
$control=Join-Path $root 'probe\control'
$owner=[ordered]@{runId=$RunId.ToString();root=$root;createdAt=[DateTime]::UtcNow.ToString('o');sourceRunId=$sourceRun;task='One fresh M2.1b attempt under approved 96 MiB total evidence cap';children=@('profile','config','tmp','evidence','probe')}
Save (Join-Path $root 'ownership.json') $owner
[IO.File]::WriteAllText((Join-Path $control 'ownership.json'),('{"runId":"'+$RunId.ToString()+'","purpose":"workdesk-m2-1b-browser-control"}'),$utf8)
foreach($name in @('request.json','armed.json','completed.json')){[IO.File]::WriteAllText((Join-Path $control $name),'',$utf8)}
$assetOriginalHashes=[ordered]@{}
foreach($entry in $approvedAssets){
    $relative=[string]$entry.path
    $source=Join-Path $sourceRoot $relative
    $destination=Join-Path $root $relative
    $bytes=[IO.File]::ReadAllBytes($source)
    $name=[IO.Path]::GetFileName($destination)
    if([IO.Path]::GetExtension($destination) -in @('.html','.js')){
        $text=$utf8.GetString($bytes)
        $text=$text.Replace($sourceRun,$RunId.ToString())
        $bytes=$utf8.GetBytes($text)
    }
    $stream=[IO.File]::Open($destination,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None)
    try{$stream.Write($bytes,0,$bytes.Length)}finally{$stream.Dispose()}
    $assetOriginalHashes[$relative]=$entry.sha256
}
$assetHashes=[ordered]@{}
foreach($entry in $approvedAssets|Where-Object {$_.path -match '^probe/site/'}){$assetHashes[[IO.Path]::GetFileName($entry.path)]=$entry.sha256}
Save (Join-Path $root 'probe\asset-manifest.json') $assetHashes
$priorManifest=Get-Content -LiteralPath (Join-Path $sourceHelper 'WorkspaceManifest.json') -Raw|ConvertFrom-Json
if($priorManifest.runId -cne $priorRun -or [IO.Path]::GetFullPath($priorManifest.root) -ine [IO.Path]::GetFullPath((Join-Path $env:TEMP ('workdesk-m2-1b-reopen-'+$priorRun)))){throw 'Prior runner manifest identity mismatch'}
if((Hash (Join-Path $priorManifest.root 'ownership.json')) -cne $priorManifest.ownerSha256){throw 'Prior run owner marker changed'}
$hostEntry=@($priorManifest.entries|Where-Object path -ceq 'probe/dist-host/host/server.js')
$protocolEntry=@($priorManifest.entries|Where-Object path -ceq 'probe/dist-host/shared/protocol.js')
if($hostEntry.Count -ne 1 -or $protocolEntry.Count -ne 1){throw 'Retained static server source entries are ambiguous'}
$sourceHost=Join-Path $priorManifest.root 'probe\dist-host\host\server.js'
$sourceShared=Join-Path $priorManifest.root 'probe\dist-host\shared\protocol.js'
if((Hash $sourceHost) -cne $hostEntry[0].sha256 -or (Hash $sourceShared) -cne $protocolEntry[0].sha256){throw 'Retained host/protocol bytes changed'}
$serverText=[IO.File]::ReadAllText($sourceHost).Replace($sourceRun,$RunId.ToString()).Replace($priorRun,$RunId.ToString())
$hostPattern='const root = dirname\(probe\), site = ".*?";'
if([regex]::Matches($serverText,$hostPattern).Count -ne 1){throw 'Static server site-root anchor mismatch'}
$serverText=[regex]::Replace($serverText,$hostPattern,"const root = dirname(probe), site = join(probe, 'site');",1)
if(-not $serverText.Contains("join(probe, 'asset-manifest.json')")){throw 'Static asset-hash verification is absent'}
[IO.File]::WriteAllText($sourceServer,$serverText,$utf8)
[IO.File]::WriteAllBytes($sourceProtocol,[IO.File]::ReadAllBytes($sourceShared))
$runnerSourceNames=@('Deadline.cs','Operator.cs','SocketOwnership.cs','ReadOnlyProcess.cs','NoFollow.cs','Test-Runner.ps1')
foreach($name in $runnerSourceNames){[IO.File]::WriteAllBytes((Join-Path $helper $name),[IO.File]::ReadAllBytes((Join-Path $sourceHelper $name)))}
$nativeBytes=[IO.File]::ReadAllBytes((Join-Path $repair 'Job.repaired.cs'))
[IO.File]::WriteAllBytes((Join-Path $helper 'Job.repaired.cs'),$nativeBytes)
[IO.File]::WriteAllBytes((Join-Path $helper 'Job.cs'),$nativeBytes)
$verify=[IO.File]::ReadAllText((Join-Path $sourceHelper 'Verify-Workspace-v2.ps1')).Replace($sourceRoot,$root).Replace($sourceRun,$RunId.ToString())
[IO.File]::WriteAllText((Join-Path $helper 'Verify-Workspace-v2.ps1'),$verify,$utf8)
[IO.File]::WriteAllText((Join-Path $helper 'Verify-Workspace.ps1'),$verify,$utf8)
$browserText=[IO.File]::ReadAllText($browserTemplate)
$guard="throw 'Review candidate only: prepare a fresh owned root and rebase/reverify all companions before execution.'"
if(([regex]::Matches($browserText,[regex]::Escape($guard))).Count -ne 1){throw 'Exact review-only guard not found'}
$browserText=$browserText.Replace($guard,'')
$browserText=$browserText.Replace($priorRun,$RunId.ToString()).Replace([string]$sourceManifest.root,$root)
$browserText=$browserText.Replace('browser-reopen-live-01','browser-one-attempt-v1')
$browserText=$browserText.Replace('browser-reopen-verify.json','browser-one-attempt-v1-verify.json')
$browserText=$browserText.Replace('canonical-browser-reopen-verify','canonical-browser-one-attempt-v1')
$browserText=$browserText.Replace('m2-1b-browser-reopen-live-01','m2-1b-browser-one-attempt-v1')
if($browserText.Contains($priorRun) -or $browserText.Contains([string]$sourceManifest.root) -or $browserText.Contains('Review candidate only')){throw 'Browser runner rebase incomplete'}
[IO.File]::WriteAllText((Join-Path $helper 'Browser.ps1'),$browserText,$utf8)
$entries=@();$stack=New-Object 'Collections.Generic.Stack[string]';$stack.Push($root)
while($stack.Count){
    $path=$stack.Pop();$relative=if($path -ieq $root){''}else{$path.Substring($root.Length+1).Replace('\','/')}
    if($relative -ceq 'evidence'){continue}
    $item=Get-Item -LiteralPath $path -Force
    if($item.Attributes -band [IO.FileAttributes]::ReparsePoint){throw ('Unexpected fresh-root reparse point: '+$relative)}
    $kind=if($item.PSIsContainer){'directory'}else{'file'};$length=0L;$digest=''
    if($kind -ceq 'file'){$length=$item.Length;$digest=Hash $path}else{foreach($child in Get-ChildItem -LiteralPath $path -Force){$stack.Push($child.FullName)}}
    $entries+=,[pscustomobject]@{path=$relative;kind=$kind;bytes=$length;sha256=$digest;target=''}
}
$identities=@($sourceManifest.processes)+@($priorResult.members|ForEach-Object {[pscustomobject]@{pid=$_.Pid;creation=$_.Creation}})
Save (Join-Path $helper 'WorkspaceManifest.json') ([ordered]@{version=1;runId=$RunId.ToString();root=$root;ownerSha256=(Hash (Join-Path $root 'ownership.json'));entries=$entries;processes=$identities})
$tokens=$null;$errors=$null;$null=[Management.Automation.Language.Parser]::ParseFile((Join-Path $helper 'Browser.ps1'),[ref]$tokens,[ref]$errors)
if($errors.Count){throw ('Rebased browser syntax failed: '+$errors[0].Message)}
$null=[Management.Automation.Language.Parser]::ParseFile((Join-Path $helper 'Verify-Workspace-v2.ps1'),[ref]$tokens,[ref]$errors)
if($errors.Count){throw ('Rebased verifier syntax failed: '+$errors[0].Message)}
$node='C:\nvm4w\nodejs\node.exe'
if((Hash $node) -cne 'b3094d0b49f9ad602262a9921551737bb97637c05dd357a06ae98188d7290aa3'){throw 'Pinned Node identity changed'}
& $node --check $sourceServer
if($LASTEXITCODE -ne 0){throw 'Rebased static server syntax failed'}
$plan=[ordered]@{outcome='PASS';runId=$RunId.ToString();root=$root;helper=$helper;control=$control;sourceRun=$sourceRun;assetFiles=$approvedAssets.Count;assetBytes=$approvedAssetBytes;sourceAssetHashes=$assetOriginalHashes;copiedAssetHashes=@($approvedAssets|ForEach-Object {[pscustomobject]@{path=$_.path;sha256=(Hash (Join-Path $root $_.path))}});entries=$entries.Count;historicalIdentities=$identities.Count;budget=$budget;browserStarted=$false;cryptoExecuted=$false;noHistoricalWrites=$true}
Save (Join-Path $helper 'preparation.json') $plan
[pscustomobject]@{outcome='PASS';runId=$RunId.ToString();root=$root;helper=$helper;control=$control;assets=$approvedAssets.Count;assetBytes=$approvedAssetBytes;rootEntries=$entries.Count;historicalIdentities=$identities.Count;budgetCurrent=$budget.currentBytes;budgetReserved=$budget.projectedBytes;remaining=$budget.remainingBytes;browserStarted=$false}|ConvertTo-Json -Compress
