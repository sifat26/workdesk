$ErrorActionPreference='Stop';Set-StrictMode -Version 2.0
$here=Split-Path -Parent $MyInvocation.MyCommand.Path
$budget=Join-Path $here 'Measure-Budget96-v3.ps1'
if((Get-FileHash $budget).Hash.ToLowerInvariant() -cne '87159abc5f73e3f034dca5ef4f192559d8d166249d14f583e6476e2337388f37'){throw 'Budget source changed'}
$null=& $budget -ReserveBytes (5242880+29582+262144)
$original=Join-Path $here 'Prepare-WriterBindings-v3.ps1'
if((Get-FileHash $original).Hash.ToLowerInvariant() -cne '610c577b5271fff14a99a431188d2d8f8ae49a9db8813f2aadf79972c43db405'){throw 'Original generator changed'}
foreach($item in @(
    @('Write-BoundedEvidence-v3.ps1','fb16e822e64b165aadb80ac6a8e1f78e1004047adcd496b54936c27a61bf4279'),
    @('Deadline.budget-v3.cs','f1612be25334bae0f9179ca052a55bcad6ba61ec7cab0d3f0fb4b1ed57ca8525')
)){if((Get-FileHash (Join-Path $here $item[0])).Hash.ToLowerInvariant() -cne $item[1]){throw 'Partial generated source changed'}}
$text=[IO.File]::ReadAllText($original)
$text=$text.Replace("Save 'Write-BoundedEvidence-v3.ps1' `$broker 24576",'')
$text=$text.Replace("Save 'Deadline.budget-v3.cs' `$deadline 16384",'')
$text=$text.Replace('$host','$hostText')
# Bind the original generator's path explicitly; it is not an executable disk retry.
$text=$text.Replace('$here=Split-Path -Parent $MyInvocation.MyCommand.Path',("`$here='"+$here+"'"))
& ([scriptblock]::Create($text))
