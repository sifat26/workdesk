$ErrorActionPreference='Stop';Set-StrictMode -Version 2.0
$script:Runtime104Home='G:\WorkDesk_Project\reports\milestones\evidence\2026-12-08-m2-1b-next-attempt'
if('WorkDeskBrokerV5' -as [type]){throw 'Use a fresh process for the run-specific 104 MiB policy'}
$source=[IO.File]::ReadAllText((Join-Path $script:Runtime104Home 'OutputBroker-integrated-v6.cs'))
$old='public const long Cap=100663296, Reserve=5242880, Maximum=3054596;'
if(([regex]::Matches($source,[regex]::Escape($old))).Count -ne 1){throw 'Approved cap declaration changed'}
$source=$source.Replace($old,'public const long Cap=109051904, Reserve=5242880, Maximum=3054596;')
Add-Type -TypeDefinition $source -ReferencedAssemblies @('System.dll','System.Core.dll','System.Web.Extensions.dll')
Add-Type -Path @((Join-Path $script:Runtime104Home 'RawAccounting-v5.cs'),(Join-Path $script:Runtime104Home 'NativeBindings-v5.cs'),(Join-Path $script:Runtime104Home 'CapturePipe-v5.cs')) -ReferencedAssemblies @('System.dll','System.Core.dll')
. (Join-Path $PSScriptRoot 'ControlRouting-v21.ps1')
function Assert-Run104 {
    $marker='C:\Users\sifat\AppData\Local\Temp\workdesk-m2-1b-browser-0af24d4f-aa30-4657-bfc1-134a9784efbf\ownership.json'
    if((Get-FileHash $marker).Hash.ToLowerInvariant() -cne 'dcf12d0761db75d18f687e261510a10e5454e3c6732e6c2de7bf38d39fbf880e'){throw 'Approved existing run identity changed'}
    if([WorkDeskRawV5]::Measure()+5242880+3054596 -gt 109051904){throw 'Full construction allowance cannot fit protected reserve'}
}
Assert-Run104
