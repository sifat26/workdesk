$ErrorActionPreference='Stop';Set-StrictMode -Version 2.0
$here=Split-Path -Parent $MyInvocation.MyCommand.Path
$runner=Join-Path $here 'runner-0af24d4f-aa30-4657-bfc1-134a9784efbf'
$root='C:\Users\sifat\AppData\Local\Temp\workdesk-m2-1b-browser-0af24d4f-aa30-4657-bfc1-134a9784efbf'
function Gate {
    $p=Join-Path $here 'Measure-Budget96-v3.ps1'
    if((Get-FileHash $p).Hash.ToLowerInvariant() -cne '87159abc5f73e3f034dca5ef4f192559d8d166249d14f583e6476e2337388f37'){throw 'Budget identity changed'}
    $null=& $p -ReserveBytes (5242880+29582+262144)
}
function ReadPinned([string]$Path,[string]$Hash){if((Get-FileHash $Path).Hash.ToLowerInvariant() -cne $Hash){throw ('Source changed '+$Path)};return [IO.File]::ReadAllText($Path)}
function ReplaceOnce([string]$Text,[string]$Old,[string]$New){if(([regex]::Matches($Text,[regex]::Escape($Old))).Count -ne 1){throw ('Source match is not unique: '+$Old)};return $Text.Replace($Old,$New)}
function Save([string]$Name,[string]$Text,[int]$Maximum){
    Gate
    $bytes=(New-Object Text.UTF8Encoding($false)).GetBytes($Text)
    if($bytes.Length -gt $Maximum){throw ('Versioned source slot exceeded '+$Name)}
    $s=[IO.File]::Open((Join-Path $here $Name),[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None)
    try{$s.Write($bytes,0,$bytes.Length)}finally{$s.Dispose()}
}
$broker=ReadPinned (Join-Path $here 'Write-BoundedEvidence-v2.ps1') 'f63747577f9544aed3c665cae8c16b333009958ae3e60b2942f3408285e8ba22'
$broker=$broker.Replace('WorkDeskOutputBudgetV2','WorkDeskOutputBudgetV3').Replace('Get-WorkDeskOutputPolicyV2','Get-WorkDeskOutputPolicyV3').Replace('Get-WorkDeskRawBytesV2','Get-WorkDeskRawBytesV3').Replace('.Replace("-v1","-v2")','.Replace("-v1","-v3")')
$broker=ReplaceOnce $broker '    long used, externalGrowth;' @'
    readonly HashSet<string> delegated = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
    readonly HashSet<string> mutableCreated = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
    long delegatedReservation;
    long used, externalGrowth;
'@
$broker=ReplaceOnce $broker '            if(measuredRaw < baseline+used)' '            if(measuredRaw < baseline+used-delegatedReservation)'
$broker=ReplaceOnce $broker 'measuredRaw-baseline-used);' 'measuredRaw-baseline-used+delegatedReservation);'
$broker=ReplaceOnce $broker '    public Entry[] Entries()' @'
    public void ReserveControlLease() {
        string prefix="control-budget-v3\\";
        string[] names={prefix+"ownership.json",prefix+"request.json",prefix+"armed.json",prefix+"completed.json",prefix+"transient-write-slot"};
        Exception failure=null;
        lock(sync) {
            EnsureOpen();
            long reservation=0;
            foreach(string name in names) {
                if(!limits.ContainsKey(name) || limits[name] != 2048 || delegated.Contains(name) || File.Exists(Resolve(name)))
                    throw new IOException("Control lease requires new exact owned slots");
                reservation=checked(reservation+limits[name]);
            }
            if(RequiredCap(baseline+externalGrowth,aggregateMaximum) > ApprovedCap ||
               checked(used+reservation+emergencyMaximum) > aggregateMaximum)
                failure=FailLocked("control-lease-funding");
            else {
                foreach(string name in names) delegated.Add(name);
                used=checked(used+reservation);delegatedReservation=reservation;
            }
        }
        if(failure != null) {StopAndSave();throw failure;}
    }
    public void WriteMutable(string name,byte[] input) {
        if(input == null) {Stop("null-control");throw new ArgumentNullException("input");}
        byte[] bytes=(byte[])input.Clone();Exception failure=null;
        lock(sync) {
            EnsureOpen();
            try {
                if(!delegated.Contains(name) || name.EndsWith("transient-write-slot",StringComparison.OrdinalIgnoreCase) || bytes.Length > 2048)
                    failure=FailLocked("control-slot-or-bytes");
                else {
                    string path=Resolve(name);
                    if(!mutableCreated.Contains(name) && File.Exists(path)) failure=FailLocked("historical-control-preserved");
                    else {
                        if(File.Exists(path) && (File.GetAttributes(path) & FileAttributes.ReparsePoint) != 0)
                            throw new IOException("Control reparse refused");
                        using(var stream=new FileStream(path,mutableCreated.Contains(name)?FileMode.Create:FileMode.CreateNew,FileAccess.Write,FileShare.Read)) {
                            stream.Write(bytes,0,bytes.Length);stream.Flush(true);
                        }
                        mutableCreated.Add(name);
                    }
                }
            }catch(Exception error){if(failure == null){FailLocked(FailureCode(error));failure=error;}}
        }
        if(failure != null){StopAndSave();throw failure;}
    }
    public Action<string,byte[]> ControlWriter() {
        return delegate(string name,byte[] bytes){WriteMutable("control-budget-v3\\"+name,bytes);};
    }
    public Entry[] Entries()
'@
$broker=ReplaceOnce $broker 'else if(written.ContainsKey(name))' 'else if(delegated.Contains(name) || written.ContainsKey(name))'
Save 'Write-BoundedEvidence-v3.ps1' $broker 24576

$deadline=ReadPinned (Join-Path $runner 'Deadline.cs') '5dc50ab9499949202b2ce735bf99672abddec10efea609f727ff4507f4dfdbdf'
$deadline=ReplaceOnce $deadline '    readonly Action terminateOwnedJob;' "    readonly Action terminateOwnedJob;`n    readonly Action<string,byte[]> evidenceWriter;"
$deadline=ReplaceOnce $deadline 'string[] allowedCases, WorkDeskRepairJob ownedJob)' 'string[] allowedCases, WorkDeskRepairJob ownedJob, Action<string,byte[]> writeEvidence)'
$deadline=ReplaceOnce $deadline '        directory = Path.GetFullPath(path);' @'
        if(writeEvidence == null) throw new ArgumentNullException("writeEvidence");
        evidenceWriter=writeEvidence;
        directory = Path.GetFullPath(path);
'@
$old=@'
        using (FileStream output = new FileStream(Path.Combine(directory, "armed.json"), FileMode.Create, FileAccess.Write, FileShare.Read)) {
            output.Write(bytes, 0, bytes.Length); output.Flush(true);
        }
'@
$deadline=ReplaceOnce $deadline $old '        evidenceWriter("armed.json", bytes);'
$deadline=ReplaceOnce $deadline 'name != "completed.json")' 'name != "completed.json" && name != "output-write-lock")'
$deadline=ReplaceOnce $deadline '        int resultSequence = (int)result["sequence"];' @'
        if((string)result["status"] == "fail") throw new IOException("Controller explicitly stopped the owned run");
        int resultSequence = (int)result["sequence"];
'@
Save 'Deadline.budget-v3.cs' $deadline 16384

$host=ReadPinned (Join-Path $runner 'server.fixed-v1.mjs') 'eaa3081cc350a0cf7a7a248b1562106f9f5c2e497f2382a3892adacd41d0a6b0'
$host=ReplaceOnce $host "import { createServer } from 'node:http';" "import { createServer } from 'node:http';`nimport { publishHostEvidence } from './Evidence.HostTransport-v3.mjs';"
$host=$host.Replace('lstatSync, writeFileSync, existsSync','lstatSync, existsSync')
$host=$host.Replace("'asset-manifest.fixed-v1.json'","'runner-0af24d4f-aa30-4657-bfc1-134a9784efbf/asset-manifest.fixed-v1.json'")
$host=ReplaceOnce $host "const diagnostic = process.argv[2] === '--diagnostic';" "const diagnostic = false;"
$host=ReplaceOnce $host "const evidencePrefix = diagnostic ? 'host-fixed-v1' : 'host-runtime-v2';" "const evidencePrefix = 'host-budget-v3';"
$host=ReplaceOnce $host "    writeFileSync(join(evidence, evidencePrefix + '-listener.json'), JSON.stringify({ pid: process.pid, host: address.address, port: address.port }), { flag: 'wx' });" "    publishHostEvidence(evidencePrefix + '-listener.json', { pid: process.pid, host: address.address, port: address.port });"
$host=ReplaceOnce $host '    console.log(JSON.stringify({ ready: true, pid: process.pid, host: address.address, port: address.port }));' ''
$host=ReplaceOnce $host "        writeFileSync(join(evidence, evidencePrefix + '-closed.json'), JSON.stringify({ pid: process.pid, closed: !error, requests }), { flag: 'wx' });" "        publishHostEvidence(evidencePrefix + '-closed.json', { pid: process.pid, closed: !error, requests });"
Save 'Host.budget-v3.mjs' $host 8192

$page=ReadPinned (Join-Path $root 'probe\site\page.js') '6459d547109f0fb04355605fb219e6d8449b2ac5f51a32d2d11e0c19cb6c6411'
$library=[IO.File]::ReadAllText((Join-Path $here 'Evidence.browser-v3.mjs'))
$library=$library.Replace("export const runId = '0af24d4f-aa30-4657-bfc1-134a9784efbf';",'').Replace('export class BrowserEvidenceLease','class BrowserEvidenceLease')
$page=$library+"`nvar evidenceLease;`n"+$page
$page=ReplaceOnce $page 'Object.keys(parsed).length === 2' 'Object.keys(parsed).length === 3'
$page=ReplaceOnce $page '    const bridge2 = new _Bridge(candidate, expectedRun);' @'
    evidenceLease = new BrowserEvidenceLease(candidate, parsed["allocation"], () => {
      void evidenceLease.signalFailure().catch(() => { output.textContent=JSON.stringify({outcome:"BLOCKED",reason:"stop-signal-write-failed"}); });
    });
    const bridge2 = new _Bridge(candidate, expectedRun);
'@
$old=@'
    const writer = await (await this.directory.getFileHandle(name)).createWritable();
    await writer.write(text);
    await writer.close();
'@
$page=ReplaceOnce $page $old '    await evidenceLease.writeControl(name, value);'
$page=ReplaceOnce $page '        display(value);' @'
        const exportKind = location.protocol === "chrome-extension:" ? "mv3-"+variant : "ordinary";
        output.textContent = evidenceLease.exportText(exportKind, value);
'@
foreach($name in @('ordinary','mv3-normal','mv3-no-rng','mv3-no-wasm')){Save ('controller-'+$name+'-budget-v3.js') $page 28672}
[pscustomobject]@{sourcesCreated=7;browserStarted=$false;rootCreated=$false}|ConvertTo-Json -Compress
