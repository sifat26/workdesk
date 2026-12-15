$ErrorActionPreference='Stop';Set-StrictMode -Version 2.0
$here=Split-Path -Parent $MyInvocation.MyCommand.Path
. (Join-Path $here 'WriterBindings-v5.ps1')
function Once([string]$Text,[string]$Old,[string]$New){if(([regex]::Matches($Text,[regex]::Escape($Old))).Count -ne 1){throw ('Source match changed: '+$Old)};$Text.Replace($Old,$New)}
$policy=New-Object 'Collections.Generic.Dictionary[string,long]' ([StringComparer]::OrdinalIgnoreCase)
foreach($x in @(@('OutputBroker-integrated-v6.cs',16384),@('WriterRuntime-v6.ps1',16384),@('Browser.integrated-v6.ps1',32768),@('Host.budget-v6.mjs',8192),@('controller-ordinary-budget-v6.js',24576),@('controller-mv3-normal-budget-v6.js',24576),@('controller-mv3-no-rng-budget-v6.js',24576),@('controller-mv3-no-wasm-budget-v6.js',24576),@('writer-integrated-sources-v6.json',8192),@('writer-seal-stop-v7.json',1024))){$policy.Add($x[0],[long]$x[1])}
$writer=[WorkDeskBrokerV5]::new($here,$policy,181248L,'writer-seal-stop-v7.json',[string[]]@(),[WorkDeskRawV5]::Reader(),[Func[string]]{return 'NO RUNTIME STARTED'})
$sources=@()
function Save([string]$Name,[string]$Text){$writer.WriteUtf8($Name,$Text);$script:sources+=,[pscustomobject]@{name=$Name;bytes=(Get-Item (Join-Path $here $Name)).Length;sha256=(Get-FileHash (Join-Path $here $Name)).Hash.ToLowerInvariant()}}
try {
    $writer.RequireFullReservation()
    $core=[IO.File]::ReadAllText((Join-Path $here 'OutputBroker-integrated-v5.cs'))
    $core=Once $core 'const string root="C:\Users\sifat\AppData\Local\Temp\workdesk-m2-1b-browser-0af24d4f-aa30-4657-bfc1-134a9784efbf\probe";' 'const string root=@"C:\Users\sifat\AppData\Local\Temp\workdesk-m2-1b-browser-0af24d4f-aa30-4657-bfc1-134a9784efbf\probe";'
    $core=Once $core '    public void Dispose() {' @'
    public object[] EvidenceEntries() {
        lock(sync) {
            var entries=new List<object>();
            foreach(var entry in charged) {
                string path=Resolve(entry.Key);
                using(var stream=new FileStream(path,FileMode.Open,FileAccess.Read,FileShare.Read))
                using(var sha=System.Security.Cryptography.SHA256.Create())
                    entries.Add(new Dictionary<string,object>{{"name",entry.Key},{"bytes",stream.Length},{"sha256",BitConverter.ToString(sha.ComputeHash(stream)).Replace("-","").ToLowerInvariant()}});
            }
            return entries.ToArray();
        }
    }
    public void Dispose() {
'@
    Save 'OutputBroker-integrated-v6.cs' $core
    foreach($variant in @('ordinary','mv3-normal','mv3-no-rng','mv3-no-wasm')) {
        $page=[IO.File]::ReadAllText((Join-Path $here ('controller-'+$variant+'-budget-v5.js')))
        $page=Once $page @'
    const text = JSON.stringify(value);
    requireGate(new TextEncoder().encode(text).length <= 2048, "control-record-size");
'@ ''
        $page=Once $page '        requireGate(new TextEncoder().encode(JSON.stringify(value)).length <= 262144, "result-size");' ''
        Save ('controller-'+$variant+'-budget-v6.js') $page
    }
    $hostText=[IO.File]::ReadAllText((Join-Path $here 'Host.budget-v5.mjs')).Replace('controller-ordinary-budget-v5.js','controller-ordinary-budget-v6.js')
    Save 'Host.budget-v6.mjs' $hostText
    $runtime=[IO.File]::ReadAllText((Join-Path $here 'WriterRuntime-v5.ps1')).Replace('OutputBroker-integrated-v5.cs','OutputBroker-integrated-v6.cs').Replace('writer-integrated-sources-v5.json','writer-integrated-sources-v6.json')
    $runtime=Once $runtime '$Broker.Write($name,[IO.File]::ReadAllBytes((Join-Path $script:RuntimeHome $name)))' '$Broker.Write($name,[IO.File]::ReadAllBytes((Join-Path $script:RuntimeHome $name.Replace("-budget-v5.js","-budget-v6.js"))))'
    Save 'WriterRuntime-v6.ps1' $runtime
    $browser=[IO.File]::ReadAllText((Join-Path $here 'Browser.integrated-v5.ps1')).Replace('WriterRuntime-v5.ps1','WriterRuntime-v6.ps1').Replace("`$hostScript=Join-Path `$brokerHome 'Host.budget-v5.mjs'","`$hostScript=Join-Path `$brokerHome 'Host.budget-v6.mjs'")
    $last=$browser.LastIndexOf('$Broker.Dispose()')
    if($last -lt 0){throw 'Runner closure boundary changed'}
    $browser=$browser.Substring(0,$last)+@'
Complete-WriterCloseoutV5 $Broker @{
    runId=$run;cleanup=$result.cleanup;handlesClosed=$result.handlesClosed;ownedListeners=$result.ownedListeners;
    scope='retained owned job and listener; independent root inspection remains required'
} @{runId=$run;entries=$Broker.EvidenceEntries()} @{
    runId=$run;rawBytesBeforeReceipt=[WorkDeskRawV5]::Measure();capBytes=100663296;reserveBytes=5242880;
    totalMaximum=3054596;remainingEnvelopeAtStart=2857988;pid15348Cause='UNRESOLVED'
}
'@+"`n"+$browser.Substring($last)
    Save 'Browser.integrated-v6.ps1' $browser
    foreach($name in @('RawAccounting-v5.cs','NativeBindings-v5.cs','CapturePipe-v5.cs','WriterBindings-v5.ps1','SupervisorCleanup.budget-v5.ps1','Deadline.integrated-v5.cs')){$sources+=,[pscustomobject]@{name=$name;bytes=(Get-Item (Join-Path $here $name)).Length;sha256=(Get-FileHash (Join-Path $here $name)).Hash.ToLowerInvariant()}}
    Save 'writer-integrated-sources-v6.json' (([ordered]@{runId='0af24d4f-aa30-4657-bfc1-134a9784efbf';sources=$sources;remainingEnvelope=2857988;browserModeEnabled=$false;jobCopy=$false;policyCopy=$false}|ConvertTo-Json -Depth 5 -Compress)+"`n")
} finally {$writer.Dispose()}
