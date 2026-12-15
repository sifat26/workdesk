param([ValidateRange(5242880,100663296)][long]$ReserveBytes=5242880)
$ErrorActionPreference='Stop'
Set-StrictMode -Version 2.0
$here=Split-Path -Parent $MyInvocation.MyCommand.Path
$baseDir='C:\Users\sifat\.copilot\session-state\03aea6ad-3a03-446d-af12-d2f2c3b78564\files'
$legacy=Join-Path $baseDir 'check-84mib-budget-v1.ps1'
$wrapper=Join-Path $here 'Measure-Budget96-v2.ps1'
if((Get-FileHash $legacy).Hash.ToLowerInvariant() -cne 'd772563ba8154220599033b3899ece5bc256270b7e8a6acb5580bd3d72706138'){throw 'Legacy accounting identity changed'}
if((Get-FileHash $wrapper).Hash.ToLowerInvariant() -cne '3aa78fc333c8e3ed376a0cc540402f187b9353915a9217551fe3caa7316c9f24'){throw 'Version 2 accounting identity changed'}
$records=@(
    @{name='1796714136916-copilot-tool-output-8148-745957a5-b56a-44ff-b5a8-af478e2d218e.txt';bytes=313672L;sha256=$null},
    @{name='1796714254299-copilot-tool-output-8148-124f9370-cff7-4078-a785-ae20945dfa4a.txt';bytes=34010L;sha256=$null},
    @{name='1796743849171-copilot-tool-output-8148-7bc2cd14-7002-40b0-aeca-988f465a7ea0.txt';bytes=25446L;sha256='3847cbb3a6c36038a2d71f13edbdac9742435ec8055e0ce73c6da91b058ca389'},
    @{name='1796746477968-copilot-tool-output-8148-125853f7-876e-453b-947e-43fb240e4105.txt';bytes=44315L;sha256='275719448381ebd709b68839b6743ad78025716ebf4de4263c2fc00aa37b8105'}
)
$missing=0L
foreach($record in $records){
    $path=Join-Path 'C:\Users\sifat\AppData\Local\Temp' $record.name
    if(Test-Path -LiteralPath $path){
        $item=Get-Item -LiteralPath $path -Force
        if($item.Attributes -band [IO.FileAttributes]::ReparsePoint -or $item.Length -ne $record.bytes){throw ('Recorded output identity changed: '+$path)}
        if($record.sha256 -and (Get-FileHash -LiteralPath $path).Hash.ToLowerInvariant() -cne $record.sha256){throw ('Recorded output hash changed: '+$path)}
    }else{$missing+=$record.bytes}
}
# Keep the exact historically measured bytes charged even when temporary output is absent.
$text=[IO.File]::ReadAllText($legacy)
$target=@(($text -split '\r?\n') | Where-Object {$_ -like "foreach(`$p in @('1796714136916*"})
if($target.Count -ne 1){throw 'Explicit historical output list changed'}
$text=$text.Replace($target[0],'').Replace('$total=0L;$files=0','$total=347682L;$files=2')
$text=$text.Replace('$base=Split-Path -Parent $MyInvocation.MyCommand.Path',("`$base='"+$baseDir+"'")).Replace('88080384','100663296')
$reconciledBase=& ([scriptblock]::Create($text)) -NextBytes 0 -ClosureReserve 0
$w=[IO.File]::ReadAllText($wrapper)
$old='$base=& ([scriptblock]::Create($legacyText)) -NextBytes 0 -ClosureReserve 0'
if(-not $w.Contains($old)){throw 'Version 2 invocation changed'}
$w=$w.Replace($old,'$base=$reconciledBase')
$b=& ([scriptblock]::Create($w)) -ReserveBytes ($ReserveBytes+25446+44315)
[pscustomobject]@{
    currentBytes=($b.currentBytes+25446+44315)
    currentlyMissingBytesStillCharged=$missing
    reserveBytes=$ReserveBytes
    projectedBytes=$b.projectedBytes
    capBytes=$b.capBytes
    remainingBytes=$b.remainingBytes
    accounting='Raw retained evidence plus recorded missing-output charges; no deduplication'
}
