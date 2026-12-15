# Supplemental pure boundary tests; actual v24 functions only, no historical reads.
$ErrorActionPreference='Stop'
Set-StrictMode -Version 2.0
. (Join-Path $PSScriptRoot 'AdapterPrealloc-v24.ps1')
$script:dispatch=0;$pass=0
function RejectEdge24([scriptblock]$Body,[string]$Expected){
    $caught=$false
    try{$null=& $Body}catch{$caught=$true;if($_.Exception.Message -cne $Expected){throw 'unexpected-rejection'}}
    if(-not $caught){throw 'missing-rejection'}
}
# Real IDictionary object with hostile ETS methods; neither method may execute.
$d=@{failure='synthetic-secret'}
Add-Member -InputObject $d -MemberType ScriptMethod -Name Contains -Value {$script:dispatch++;throw 'dictionary-dispatch'} -Force
Add-Member -InputObject $d -MemberType ScriptMethod -Name GetEnumerator -Value {$script:dispatch++;throw 'enumeration-dispatch'} -Force
RejectEdge24 {Get-BoundedArray24 $d} 'adapter-array-type';$pass++
RejectEdge24 {Convert-BoundedJson24 $d} 'adapter-array-type';$pass++
# String wrapper carrying overridden metadata. Never execute its getter/method.
$s=Add-Member -InputObject ([string]::Concat('synthetic-','text')) -MemberType ScriptProperty -Name Length -Value {$script:dispatch++;throw 'string-length-dispatch'} -Force -PassThru
RejectEdge24 {Get-BoundedString24 $s} 'adapter-extended-member';$pass++
$t=Add-Member -InputObject ([string]::Concat('synthetic-','other')) -MemberType ScriptMethod -Name Substring -Value {$script:dispatch++;throw 'substring-dispatch'} -Force -PassThru
RejectEdge24 {Get-BoundedString24 $t 1 $true} 'adapter-extended-member';$pass++
# Multi-dimensional CLR arrays, primitive value arrays and arbitrary enumerables
# are outside the accepted reference SZ array schema.
RejectEdge24 {Get-BoundedArray24 ([Array]::CreateInstance([object],2,2))} 'adapter-array-type';$pass++
RejectEdge24 {Get-BoundedArray24 ([int[]]@(1,2))} 'adapter-array-type';$pass++
$list=New-Object Collections.ArrayList
$null=$list.Add('synthetic-secret')
RejectEdge24 {Get-BoundedArray24 $list} 'adapter-array-type';$pass++
# Temporarily shadow the encoder factory AFTER all fixture allocation. Invalid
# inputs must reject before even constructing UTF8Encoding. No global mutation.
function New-Object { $script:dispatch++; throw 'encoding-factory-dispatch' }
RejectEdge24 {Convert-BoundedJson24 ([object[]]@($true,$false,0)) 499} 'adapter-json-reserve';$pass++
RejectEdge24 {Get-BoundedFallback24 125} 'adapter-fallback-reserve';$pass++
RejectEdge24 {Assert-BoundedAllocation24 ('x'*1048576) 4096} 'adapter-string-input-limit';$pass++
RejectEdge24 {Get-BoundedString24 ('x'*4097) 4096 $true} 'adapter-string-input-limit';$pass++
RejectEdge24 {Convert-BoundedJson24 ([object[]]@($true,$false,17)) 500} 'adapter-secondary-limit';$pass++
if($script:dispatch -ne 0){throw 'unexpected-hostile-dispatch'}
[ordered]@{version=24;passed=$pass;failed=0;dispatchInvocations=$script:dispatch;encoderFactoryInvocationsOnRejectedPaths=0;runtimeAuthorized=$false;runnableCandidate=$false} | ConvertTo-Json -Compress
