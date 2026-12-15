$ErrorActionPreference='Stop';Set-StrictMode -Version 2.0
$script:ControlHome='G:\WorkDesk_Project\reports\milestones\evidence\2026-12-08-m2-1b-next-attempt'
. (Join-Path $PSScriptRoot 'WriterRuntime-v21.ps1')
function Initialize-ControlPipeV8 {
    if('WorkDeskControlPipeV8' -as [type]){return}
    $source=[IO.File]::ReadAllText((Join-Path $script:ControlHome 'CapturePipe-v5.cs'))
    $source=$source.Replace('WorkDeskCapturePipeV5','WorkDeskControlPipeV8').Replace('262144','2048')
    $source=$source.Replace('GetMethod("Write").Invoke(broker,new object[]{name,bytes})','GetMethod("WriteControl").Invoke(broker,new object[]{"control-budget-v5\\"+name,bytes})')
    if(-not $source.Contains('GetMethod("WriteControl")')){throw 'Native control binding failed'}
    Add-Type -TypeDefinition $source -ReferencedAssemblies @('System.dll','System.Core.dll')
}
function New-ControlPipeV8([WorkDeskBrokerV5]$Broker) {
    Initialize-ControlPipeV8
    [WorkDeskControlPipeV8]::new($Broker,'workdesk-control-0af24d4f-v8',[string[]]@('request.json','completed.json'))
}
function Convert-ControllerV8([string]$Source,[string]$BrowserTransport) {
    $start=$Source.IndexOf('  async commit(name, bytes) {')
    $end=$Source.IndexOf('  async exportResult(kind, value) {',$start)
    if($start -lt 0 -or $end -le $start){throw 'Controller writer boundaries changed'}
    $Source=$Source.Substring(0,$start)+$Source.Substring($end)
    $insert=$Source.IndexOf('var evidenceLease;')
    if($insert -lt 0){throw 'Controller initialization boundary changed'}
    $binding=@'
const connection = new URLSearchParams(location.hash.slice(1));
installControlTransport(ControllerBrokerV5, connection.get('broker'), connection.get('capability'), '0af24d4f-aa30-4657-bfc1-134a9784efbf');
history.replaceState(null, '', location.pathname);
'@
    $Source=$Source.Insert($insert,($BrowserTransport.Replace('export function','function')+"`n"+$binding+"`n"))
    if($Source -match 'createWritable|createSyncAccessHandle|\.truncate\('){throw 'Browser filesystem write bypass remains'}
    return $Source
}
