param([Parameter(Mandatory=$true)][string]$ExpectedManifestSha256)
$ErrorActionPreference='Stop';Set-StrictMode -Version 2.0
$prep=$PSScriptRoot
$pin='b0';$sha=[Security.Cryptography.SHA256]::Create()
try{$pin=([BitConverter]::ToString($sha.ComputeHash([IO.File]::ReadAllBytes((Join-Path $prep 'integration-v21-sources.json'))))).Replace('-','').ToLowerInvariant()}finally{$sha.Dispose()}
if($pin -cne $ExpectedManifestSha256){throw 'manifest-anchor'}
$manifest=Get-Content (Join-Path $prep 'integration-v21-sources.json') -Raw -Encoding UTF8|ConvertFrom-Json
function ReadPinned21([string]$Name){
 $node=@($manifest.nodes|Where-Object {$_.root -ceq 'preparation' -and $_.path -ceq $Name})
 if($node.Count -ne 1){throw 'binding-source-node'}
 $path=Join-Path $prep $Name
 if((Get-Item -LiteralPath $path).Length -ne $node[0].bytes -or (Get-FileHash -LiteralPath $path).Hash.ToLowerInvariant() -cne $node[0].sha256){throw 'binding-source-bytes'}
 [IO.File]::ReadAllText($path)
}
function Assert-BindingSet21([string]$Candidate,[string]$Preflight,[string]$HostText){
 if($Candidate -match 'browser104-v(?:11|20)-selection\.json|Preflight-Browser104-v11\.ps1|Runtime104-v10\.ps1|Classify\.integrated-v20\.ps1|Host\.browser104-v20\.mjs'){throw 'candidate-binding'}
 foreach($literal in @('browser104-v21-selection.json','Preflight-Browser104-v21.ps1','Runtime104-v21.ps1','Classify.integrated-v21.pending.txt','Host.browser104-v21.mjs')){if(-not $Candidate.Contains($literal)){throw 'candidate-binding-missing'}}
 if($Preflight -match 'browser104-v(?:11|20)-selection\.json|Verify-Workspace\.candidate-v3\.ps1|browser104-v11-native-preflight' -or [regex]::Matches($Preflight,'browser104-v21-selection.json').Count -ne 2 -or -not $Preflight.Contains('Verify-Workspace-v21.pending.txt')){throw 'preflight-binding'}
 if(-not $HostText.StartsWith("throw new Error('Integration pending: execution prohibited');") -or $HostText -match 'browser104-v(?:11|20)-selection\.json' -or -not $HostText.Contains('browser104-v21-selection.json') -or -not $HostText.Contains("source=source.replaceAll('dirname(fileURLToPath(import.meta.url))',JSON.stringify(home));")){throw 'host-binding'}
}
$candidate=ReadPinned21 'Browser104-v21.pending.txt';$preflight=ReadPinned21 'Preflight-Browser104-v21.ps1';$hostText=ReadPinned21 'Host.browser104-v21.mjs'
Assert-BindingSet21 $candidate $preflight $hostText
$checks=New-Object Collections.ArrayList
$null=$checks.Add(@{name='pinned-current-binding-set';result='PASS'})
function RejectBinding21([string]$Name,[string]$C,[string]$P,[string]$H){$caught=$false;try{Assert-BindingSet21 $C $P $H}catch{$caught=$true};if(-not $caught){throw 'binding-mutant-accepted'};$null=$checks.Add(@{name=$Name;result='PASS'})}
RejectBinding21 'candidate-stale-selection-rejected' ($candidate.Replace('browser104-v21-selection.json','browser104-v20-selection.json')) $preflight $hostText
RejectBinding21 'candidate-stale-adapter-rejected' ($candidate.Replace('Runtime104-v21.ps1','Runtime104-v10.ps1')) $preflight $hostText
RejectBinding21 'preflight-stale-inner-selection-rejected' $candidate ($preflight.Replace('browser104-v21-selection.json','browser104-v11-selection.json')) $hostText
RejectBinding21 'preflight-stale-verifier-rejected' $candidate ($preflight.Replace('Verify-Workspace-v21.pending.txt','Verify-Workspace.candidate-v3.ps1')) $hostText
RejectBinding21 'host-stale-selection-rejected' $candidate $preflight ($hostText.Replace('browser104-v21-selection.json','browser104-v20-selection.json'))
RejectBinding21 'host-inner-root-fix-omission-rejected' $candidate $preflight ($hostText.Replace("source=source.replaceAll('dirname(fileURLToPath(import.meta.url))',JSON.stringify(home));",''))
$result=[ordered]@{outcome='PASS';checks=@($checks.ToArray());passed=$checks.Count;method='text-only mutation checks; no generated source evaluated';runtimeAuthorized=$false;runnableCandidate=$false}
$bytes=(New-Object Text.UTF8Encoding($false,$true)).GetBytes(($result|ConvertTo-Json -Depth 5)+"`n")
$f=[IO.File]::Open((Join-Path $prep 'binding-rejections-a1.json'),[IO.FileMode]::CreateNew)
try{$f.Write($bytes,0,$bytes.Length)}finally{$f.Dispose()}
$result|ConvertTo-Json -Depth 5
