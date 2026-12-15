$ErrorActionPreference='Stop';Set-StrictMode -Version 2.0
$here=Split-Path -Parent $MyInvocation.MyCommand.Path
$runner=Join-Path $here 'runner-0af24d4f-aa30-4657-bfc1-134a9784efbf'
$root='C:\Users\sifat\AppData\Local\Temp\workdesk-m2-1b-browser-0af24d4f-aa30-4657-bfc1-134a9784efbf'
. (Join-Path $here 'WriterBindings-v5.ps1')
function Once([string]$Text,[string]$Old,[string]$New) {
    if(([regex]::Matches($Text,[regex]::Escape($Old))).Count -ne 1){throw ('Non-unique source match: '+$Old)}
    $Text.Replace($Old,$New)
}
function ReadPinned([string]$Path,[string]$Hash) {
    if((Get-FileHash $Path).Hash.ToLowerInvariant() -cne $Hash){throw ('Source changed: '+$Path)}
    [IO.File]::ReadAllText($Path)
}
$policy=New-Object 'Collections.Generic.Dictionary[string,long]' ([StringComparer]::OrdinalIgnoreCase)
foreach($entry in @(@('Browser.budget-v5.ps1',32768),@('Host.budget-v5.mjs',8192),@('Deadline.budget-v5.cs',16384),
    @('SupervisorCleanup.budget-v5.ps1',8192),@('controller-ordinary-budget-v5.js',24576),@('controller-mv3-normal-budget-v5.js',24576),
    @('controller-mv3-no-rng-budget-v5.js',24576),@('controller-mv3-no-wasm-budget-v5.js',24576),@('writer-candidate-sources-v5.json',8192),@('writer-build-stop-v5.json',1024))) {
    $policy.Add($entry[0],[long]$entry[1])
}
$store=[WorkDeskBrokerV5]::new($here,$policy,173056L,'writer-build-stop-v5.json',[string[]]@(),[WorkDeskRawV5]::Reader(),[Func[string]]{return 'NO RUNTIME STARTED'})
$sources=@()
function Save([string]$Name,[string]$Text) {
    $store.WriteUtf8($Name,$Text)
    $script:sources+=,[pscustomobject]@{name=$Name;bytes=(Get-Item (Join-Path $here $Name)).Length;sha256=(Get-FileHash (Join-Path $here $Name)).Hash.ToLowerInvariant()}
}
try {
    $store.RequireFullReservation()
    $deadline=ReadPinned (Join-Path $here 'Deadline.budget-v3.cs') 'f1612be25334bae0f9179ca052a55bcad6ba61ec7cab0d3f0fb4b1ed57ca8525'
    $deadline=Once $deadline 'readonly Action<string,byte[]> evidenceWriter;' @'
readonly Action<string,byte[]> evidenceWriter, resultWriter;
readonly MemoryStream evidenceBuffer=new MemoryStream();
string evidenceName; int evidenceIndex=-1; bool evidenceFinal; long evidenceDue;
'@
    $deadline=Once $deadline 'Action<string,byte[]> writeEvidence)' 'Action<string,byte[]> writeEvidence, Action<string,byte[]> writeResult)'
    $deadline=Once $deadline '        evidenceWriter=writeEvidence;' '        evidenceWriter=writeEvidence; resultWriter=writeResult ?? throw new ArgumentNullException("writeResult");'
    $deadline=$deadline.Replace('resultWriter=writeResult ?? throw new ArgumentNullException("writeResult");','if(writeResult==null) throw new ArgumentNullException("writeResult"); resultWriter=writeResult;')
    $deadline=$deadline.Replace('"output-write-lock"','"transient-write-slot"')
    $deadline=Once $deadline '    void Poll() {' @'
    bool PollEvidence() {
        string text=ReadBounded(Path.Combine(directory,"request.json"),true);
        if(String.IsNullOrEmpty(text)) return false;
        Dictionary<string,object> value;
        try {value=json.DeserializeObject(text) as Dictionary<string,object>;} catch(ArgumentException) {return false;}
        if(value==null || !value.ContainsKey("kind") || !Object.Equals(value["kind"],"evidence")) return false;
        if(value.Count!=7 || !value.ContainsKey("version") || !Object.Equals(value["version"],5) ||
            !value.ContainsKey("runId") || !Object.Equals(value["runId"],runId) || !value.ContainsKey("name") || !(value["name"] is string) ||
            !value.ContainsKey("index") || !(value["index"] is int) || !value.ContainsKey("final") || !(value["final"] is bool) ||
            !value.ContainsKey("payload") || !(value["payload"] is string)) throw new IOException("Invalid evidence frame");
        string name=(string)value["name"];
        if(name!="public-ordinary-budget-v5.json" && name!="public-mv3-normal-budget-v5.json" && name!="public-mv3-no-rng-budget-v5.json" && name!="public-mv3-no-wasm-budget-v5.json") throw new IOException("Evidence slot refused");
        if(activeSequence!=0 || scope!=null || (evidenceName!=null && evidenceName!=name)) throw new IOException("Evidence transfer overlaps operation");
        int index=(int)value["index"];
        if(index==evidenceIndex) return true;
        if(evidenceFinal || index!=evidenceIndex+1 || index>255) throw new IOException("Evidence sequence refused");
        if(evidenceName==null) {evidenceName=name;evidenceDue=clock.ElapsedMilliseconds+5000;}
        if(clock.ElapsedMilliseconds>=evidenceDue) throw new TimeoutException("Evidence transfer deadline");
        byte[] bytes=Convert.FromBase64String((string)value["payload"]);
        if(bytes.Length>1024 || evidenceBuffer.Length+bytes.Length>262144) throw new IOException("Evidence byte limit");
        evidenceBuffer.Write(bytes,0,bytes.Length);evidenceIndex=index;
        if((bool)value["final"]) {resultWriter(name,evidenceBuffer.ToArray());evidenceFinal=true;}
        var ack=new Dictionary<string,object>{{"version",5},{"runId",runId},{"name",name},{"index",index},{"status","accepted"}};
        evidenceWriter("armed.json",new UTF8Encoding(false,true).GetBytes(json.Serialize(ack)));
        return true;
    }
    void Poll() {
        if(PollEvidence()) {CheckDeadline();return;}
'@
    # Compact whitespace/comments only; retain every statement and existing deadline.
    $deadline=(($deadline -split '\r?\n' | Where-Object {$_ -notmatch '^\s*//' -and $_.Trim().Length} | ForEach-Object {$_.Trim()}) -join "`n")+"`n"
    Save 'Deadline.budget-v5.cs' $deadline

    $supervisor=ReadPinned (Join-Path $runner 'SupervisorCleanup.repair-v1.ps1') 'edf1504dfa4d93a820a94924ab118f38bd4be8eef3ac6f8479dac8b98855e7f4'
    $supervisor=Once $supervisor "        [string]`$RuntimeEvidence = ''," "        [string]`$RuntimeEvidence = '',`n        [Parameter(Mandatory=`$true)][WorkDeskBrokerV5]`$EvidenceBroker,"
    $supervisor=Once $supervisor "[IO.File]::WriteAllText((Join-Path `$RuntimeEvidence 'stop-server'), 'stop', (New-Object Text.UTF8Encoding(`$false)))" "`$EvidenceBroker.WriteClosure('host-budget-v5-stop',[Text.Encoding]::UTF8.GetBytes('stop'))"
    Save 'SupervisorCleanup.budget-v5.ps1' $supervisor

    $transport=[IO.File]::ReadAllText((Join-Path $here 'Evidence.HostTransport-v3.mjs')).Replace('export function','function').Replace('budget-v3','budget-v5').Replace('evidenceVersion: 3','evidenceVersion: 5')
    $hostText=[IO.File]::ReadAllText((Join-Path $here 'Host.budget-v3.mjs'))
    $hostText=Once $hostText "import { publishHostEvidence } from './Evidence.HostTransport-v3.mjs';" $transport
    $hostText=$hostText.Replace('host-budget-v3','host-budget-v5')
    $hostText=Once $hostText '    routes.set(`/${name}`, { bytes, mime:' @'
    if (name === 'page.js') bytes = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'controller-ordinary-budget-v5.js'));
    routes.set(`/${name}`, { bytes, mime:
'@
    Save 'Host.budget-v5.mjs' $hostText

    $page=ReadPinned (Join-Path $root 'probe\site\page.js') '6459d547109f0fb04355605fb219e6d8449b2ac5f51a32d2d11e0c19cb6c6411'
    $client=[IO.File]::ReadAllText((Join-Path $here 'ControllerBroker-v5.mjs')).Replace('export class','class')
    $page=$client+"`nvar evidenceLease;`n"+$page
    $page=Once $page 'Object.keys(parsed).length === 2' 'Object.keys(parsed).length === 3'
    $page=Once $page '    const bridge2 = new _Bridge(candidate, expectedRun);' "    evidenceLease = new ControllerBrokerV5(candidate, parsed.allocation, expectedRun);`n    const bridge2 = new _Bridge(candidate, expectedRun);"
    $page=Once $page @'
    const writer = await (await this.directory.getFileHandle(name)).createWritable();
    await writer.write(text);
    await writer.close();
'@ '    await evidenceLease.writeControl(name, value);'
    $page=Once $page '        display(value);' @'
        const kind = location.protocol === 'chrome-extension:' ? 'mv3-'+variant : 'ordinary';
        output.textContent = await evidenceLease.exportResult(kind, value);
'@
    foreach($name in @('ordinary','mv3-normal','mv3-no-rng','mv3-no-wasm')) {Save ('controller-'+$name+'-budget-v5.js') $page}

    $browser=ReadPinned (Join-Path $runner 'Browser.candidate-v3.ps1') ((Get-FileHash (Join-Path $runner 'Browser.candidate-v3.ps1')).Hash.ToLowerInvariant())
    $start=$browser.IndexOf('function Save(');$end=$browser.IndexOf('function Cases {',$start)
    if($start -lt 0 -or $end -le $start){throw 'Runner writer boundaries changed'}
    $browser=$browser.Substring(0,$start)+@'
function Save([string]$name,$value) {
    Write-WriterJsonV5 -Broker $Broker -Name $name -Value $value -Closure:($name -ceq 'browser-budget-v5-result.json')
}
'@+"`n"+$browser.Substring($end)
    $browser=$browser.Replace('browser-candidate-v3','browser-budget-v5').Replace('host-runtime-v2','host-budget-v5')
    $browser=$browser.Replace('canonical-browser-budget-v5','canonical-browser-budget-v5')
    $browser=Once $browser "`$here=Split-Path -Parent `$MyInvocation.MyCommand.Path; `$session=Split-Path -Parent `$here" @'
$brokerHome=Split-Path -Parent $MyInvocation.MyCommand.Path
$here=Join-Path $brokerHome 'runner-0af24d4f-aa30-4657-bfc1-134a9784efbf'
$session=$brokerHome
. (Join-Path $brokerHome 'WriterBindings-v5.ps1')
$Broker=New-WriterSessionV5 ([Func[string]]{if($script:job){$script:job.Force();return 'FAILED'};return 'NO RUNTIME STARTED'})
$Broker.RequireFullReservation()
$hostFrames=@{offset=0}
'@
    $browser=$browser.Replace("`$control=Join-Path `$here 'control-candidate-v3'","`$control=Join-Path `$brokerHome 'control-budget-v5'")
    $browser=$browser.Replace("[IO.File]::WriteAllText((Join-Path `$control `$name),'',`$utf8)","`$Broker.WriteControl(('control-budget-v5\'+`$name),[byte[]]@())")
    $browser=$browser.Replace("[IO.File]::WriteAllText((Join-Path `$control 'ownership.json'),`$marker,`$utf8)","`$Broker.WriteControl('control-budget-v5\ownership.json',`$utf8.GetBytes(`$marker))")
    $browser=$browser.Replace("[IO.File]::WriteAllText((Join-Path `$control 'completed.json'),`$completed,`$utf8)","`$Broker.WriteControl('control-budget-v5\completed.json',`$utf8.GetBytes(`$completed))")
    $browser=$browser.Replace("[IO.File]::WriteAllText((Join-Path `$here 'host-budget-v5-stop'),'stop',`$utf8)","`$Broker.WriteClosure('host-budget-v5-stop',`$utf8.GetBytes('stop'))")
    $browser=$browser.Replace(',$job)',",`$job,`$Broker.ControlWriter('control-budget-v5\'),[Action[string,byte[]]]{param(`$n,`$b) `$Broker.Write(`$n,`$b)})")
    $browser=Once $browser 'function Observe {' @'
function Observe {
    foreach($pipe in $job.Output()) {if($pipe.Name -ceq 'stdout-0'){Receive-HostEvidenceV5 $Broker $pipe.Text $hostFrames}}
'@
    $browser=$browser.Replace("`$listenerPath=Join-Path `$here 'host-budget-v5-listener.json'","`$listenerPath=Join-Path `$brokerHome 'host-budget-v5-listener.json'")
    $browser=$browser.Replace('Complete-WorkDeskSupervisor -Job $job','Complete-WorkDeskSupervisor -EvidenceBroker $Broker -Job $job')
    # Keep this generated runner non-executable until its source/asset guards are
    # reconciled. This is a deliberate gate, not a claim of complete integration.
    $browser=$browser.Replace("`$ErrorActionPreference='Stop'; Set-StrictMode -Version 2.0","`$ErrorActionPreference='Stop'; Set-StrictMode -Version 2.0`nthrow 'Versioned output bindings require source/asset guard reconciliation; browser execution disabled'")
    Save 'Browser.budget-v5.ps1' $browser
    Save 'writer-candidate-sources-v5.json' (([ordered]@{runId='0af24d4f-aa30-4657-bfc1-134a9784efbf';sources=$sources;integration='BLOCKED AT SOURCE/ASSET GUARDS';browserStarted=$false;nativeJobCopyCreated=$false;policyCopyCreated=$false}|ConvertTo-Json -Depth 5 -Compress)+"`n")
} finally {$store.Dispose()}
