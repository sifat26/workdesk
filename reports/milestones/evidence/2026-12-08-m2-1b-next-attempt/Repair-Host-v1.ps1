$ErrorActionPreference='Stop';Set-StrictMode -Version 2.0
$here=Split-Path -Parent $MyInvocation.MyCommand.Path
$runner=Join-Path $here 'runner-0af24d4f-aa30-4657-bfc1-134a9784efbf'
function Hash([string]$p){(Get-FileHash -LiteralPath $p).Hash.ToLowerInvariant()}
$budget=Join-Path $here 'Measure-Budget96-v3.ps1'
if((Hash $budget) -cne '87159abc5f73e3f034dca5ef4f192559d8d166249d14f583e6476e2337388f37'){throw 'Budget identity changed'}
$null=& $budget -ReserveBytes (5242880+131072)
$m=Get-Content (Join-Path $runner 'WorkspaceManifest.json') -Raw|ConvertFrom-Json
if((Hash (Join-Path $runner 'WorkspaceManifest.json')) -cne '5c63b249fe244fb2d49e777fc44de44e6aa78eaa4ea961e9871830a6b29a02cc'){throw 'Manifest changed'}
$root=$m.root;$probe=Join-Path $root 'probe'
$owner=Get-Content (Join-Path $root 'ownership.json') -Raw|ConvertFrom-Json
if((Hash (Join-Path $root 'ownership.json')) -cne $m.ownerSha256){throw 'Owner changed'}
$old=Get-Content (Join-Path $probe 'asset-manifest.json') -Raw|ConvertFrom-Json
$utf8=New-Object Text.UTF8Encoding($false,$true)
$hashes=[ordered]@{};$proof=@();$sha=[Security.Cryptography.SHA256]::Create()
try{
    foreach($property in $old.PSObject.Properties){
        $path=Join-Path (Join-Path $probe 'site') $property.Name
        $entry=@($m.entries|Where-Object path -ceq ('probe/site/'+$property.Name))
        if($entry.Count -ne 1 -or (Hash $path) -cne $entry[0].sha256){throw ('Current asset not attested: '+$property.Name)}
        $bytes=[IO.File]::ReadAllBytes($path);$original=$bytes
        if([IO.Path]::GetExtension($path) -in @('.js','.html')){$original=$utf8.GetBytes($utf8.GetString($bytes).Replace($m.runId,$owner.sourceRunId))}
        $originalHash=([BitConverter]::ToString($sha.ComputeHash($original))).Replace('-','').ToLowerInvariant()
        if($originalHash -cne $property.Value){throw ('Change not explained by approved run-ID substitution: '+$property.Name)}
        $hashes[$property.Name]=$entry[0].sha256
        $proof+=,[pscustomobject]@{name=$property.Name;originalSha256=$originalHash;currentSha256=$entry[0].sha256;changed=($originalHash -cne $entry[0].sha256)}
    }
}finally{$sha.Dispose()}
if($hashes.Count -ne 12){throw 'Expected twelve site assets'}
$hostPath=Join-Path $probe 'dist-host\host\server.js'
if((Hash $hostPath) -cne 'a1b6b81af0e5051ad8ef29139480d028456d372a34204476979533859f6d94a3'){throw 'Original host changed'}
$server=[IO.File]::ReadAllText($hostPath)
function Replace-Once([string]$text,[string]$old,[string]$new){
    if(([regex]::Matches($text,[regex]::Escape($old))).Count -ne 1){throw ('Expected source anchor: '+$old)}
    $text.Replace($old,$new)
}
$protocolUri=([Uri](Join-Path $probe 'dist-host\shared\protocol.js')).AbsoluteUri
$server=Replace-Once $server "'../shared/protocol.js'" ($protocolUri|ConvertTo-Json -Compress)
$server=Replace-Once $server "const probe = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');" ('const probe = '+($probe|ConvertTo-Json -Compress)+';')
$server=Replace-Once $server "join(probe, 'asset-manifest.json')" "join(dirname(fileURLToPath(import.meta.url)), 'asset-manifest.fixed-v1.json')"
$prefix="const evidence = dirname(fileURLToPath(import.meta.url));`nconst diagnostic = process.argv[2] === '--diagnostic';`nrequireGate(process.argv.length === 2 || (process.argv.length === 3 && diagnostic), 'host-arguments');`nconst evidencePrefix = diagnostic ? 'host-fixed-v1' : 'host-runtime-v2';`n"
$server=Replace-Once $server 'let active = 0, count = 0, closing = false;' ($prefix+'let active = 0, count = 0, closing = false;')
$server=$server.Replace("join(root, 'evidence', 'listener.json')","join(evidence, evidencePrefix + '-listener.json')").Replace("join(root, 'evidence', 'stop-server')","join(evidence, evidencePrefix + '-stop')").Replace("join(root, 'evidence', 'http-closed.json')","join(evidence, evidencePrefix + '-closed.json')")
$browserPath=Join-Path $runner 'Browser.repair-v1.ps1'
if((Hash $browserPath) -cne '1ca5cfbf16fd52dd79730a49629c49b8502aa4bdcdc550c0e0117574b61d30cc'){throw 'Browser source changed'}
$browser=[IO.File]::ReadAllText($browserPath)
$browser=Replace-Once $browser ". (Join-Path `$here 'SupervisorCleanup.repair-v1.ps1')" (". (Join-Path `$here 'SupervisorCleanup.repair-v1.ps1')`n. (Join-Path `$here 'Assert-HostReady-v1.ps1')`nif(Test-Path (Join-Path `$here 'browser-one-attempt-v1-result.json')){throw 'Consumed browser attempt: this candidate requires separate authorization and one-shot integration; do not retry.'}")
$browser=Replace-Once $browser "`$hostScript=Join-Path `$probe 'dist-host\host\server.js'" "`$hostScript=Join-Path `$here 'server.fixed-v1.mjs'"
$browser=Replace-Once $browser "`$listenerPath=Join-Path `$runtimeEvidence 'listener.json'" "`$listenerPath=Join-Path `$here 'host-runtime-v2-listener.json'"
$browser=Replace-Once $browser "`$completed=[ordered]@{version=1;runId=`$run;sequence=1;kind='readiness'" "`$result['hostReadinessCheck']=Assert-WorkDeskHostReady -Port `$port`n        `$completed=[ordered]@{version=1;runId=`$run;sequence=1;kind='readiness'"
$browser=Replace-Once $browser 'if($job){' "if(`$job){`n    try{[IO.File]::WriteAllText((Join-Path `$here 'host-runtime-v2-stop'),'stop',`$utf8)}catch{`$result.failure=`$_.Exception.ToString()}"
$outputs=[ordered]@{'asset-manifest.fixed-v1.json'=($hashes|ConvertTo-Json);'server.fixed-v1.mjs'=$server;'Browser.host-fixed-review-v2.ps1'=$browser}
foreach($name in @($outputs.Keys)+@('host-fix-v1.json')){if(Test-Path (Join-Path $runner $name)){throw ('Versioned output exists: '+$name)}}
$tokens=$null;$errors=$null;$null=[Management.Automation.Language.Parser]::ParseInput($browser,[ref]$tokens,[ref]$errors)
if($errors.Count){throw 'Browser review candidate syntax failed'}
foreach($name in $outputs.Keys){[IO.File]::WriteAllText((Join-Path $runner $name),$outputs[$name],$utf8)}
$sources=@();foreach($name in @($outputs.Keys)+@('Assert-HostReady-v1.ps1')){$p=Join-Path $runner $name;$sources+=,[pscustomobject]@{name=$name;sha256=(Hash $p);bytes=(Get-Item $p).Length}}
[IO.File]::WriteAllText((Join-Path $runner 'host-fix-v1.json'),([pscustomobject]@{outcome='PASS';derivation='Reverse only approved run-ID substitution and compare original hashes';assets=$proof;sources=$sources;browserExecuted=$false;fixtureChanged=$false}|ConvertTo-Json -Depth 7),$utf8)
[pscustomobject]@{outcome='PASS';assets=$proof.Count;explainedChangedAssets=@($proof|Where-Object changed).Count;browserExecuted=$false;fixtureChanged=$false}|ConvertTo-Json -Compress
