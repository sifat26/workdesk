# v17: bounded, no-Chrome control of the deadline/completion state machine.
# Compiles the SAME Deadline.integrated-v5.cs with the SHIPPED v11 handshake gate
# applied, against a stub owned-job that only exposes Closed/Force(). This
# exercises completion accounting, sequence ordering, scope rules and every
# deadline classification WITHOUT spawning a process, opening a socket, loading
# Chrome or touching the consumed one-shot evidence directory.
#
# Explicitly NOT exercised: the real WorkDeskRepairJob (job object creation,
# native termination, pipe closure) and anything in Chrome.
param([string]$ResultName='bridge-completion-v17.json')
$ErrorActionPreference='Stop'
Set-StrictMode -Version 2.0
$scriptHome=Split-Path -Parent $MyInvocation.MyCommand.Path
$identity='0af24d4f-aa30-4657-bfc1-134a9784efbf'
$marker='{"runId":"0af24d4f-aa30-4657-bfc1-134a9784efbf","profile":"stub"}'
$cases=@('bridge-handshake','crypto-kat','preflight','group-end','fault-end')

# --- build the shipped (gated) bridge source in memory -----------------------
$source=[IO.File]::ReadAllText((Join-Path $scriptHome 'Deadline.integrated-v5.cs'))
$before='int bound = Bound(kind);'
if($source.Split([string[]]@($before),[StringSplitOptions]::None).Count -ne 2){throw 'Native handshake gate boundary changed'}
$gate=@'
if(caseId!="bridge-handshake" && !events.Exists(e=>e.CaseId=="bridge-handshake" && e.Name=="completion-before-deadline"))
throw new IOException("Real native browser handshake required before dispatch");
int bound = Bound(kind);
'@
$source=$source.Replace($before,$gate)

# Stub owned job: the bridge only ever reads Closed and calls Force().
# The writer callbacks are declared as C# delegates and implemented in C#, because
# the bridge's watchdog is a plain .NET thread that has no PowerShell runspace and
# therefore cannot invoke a ScriptBlock.
$stub=@'
public sealed class WorkDeskRepairJob : IDisposable {
    public static int Forced;
    public bool Closed { get { return false; } }
    public void Force() { Forced++; }
    public void Dispose() { }
}
public sealed class WorkDeskWriterStub {
    public readonly string Dir;
    public System.Collections.Generic.List<string> Results =
        new System.Collections.Generic.List<string>();
    public WorkDeskWriterStub(string dir) { Dir = dir; }
    public void Evidence(string name, byte[] bytes) {
        System.IO.File.WriteAllBytes(System.IO.Path.Combine(Dir, name), bytes);
    }
    public void Result(string name, byte[] bytes) {
        lock (Results) { Results.Add(name + ":" + bytes.Length); }
    }
}
'@
$factory=@'
// Binds the stub writers in C#: PowerShell cannot convert a method group to a
// System.Action delegate, and the bridge thread has no runspace anyway.
public static class WorkDeskBridgeFactory {
    public static WorkDeskDeadlineBridge Create(string dir, string identity,
        string marker, string[] cases, out WorkDeskWriterStub writers) {
        writers = new WorkDeskWriterStub(dir);
        return new WorkDeskDeadlineBridge(dir, identity, marker, cases,
            new WorkDeskRepairJob(), writers.Evidence, writers.Result);
    }
}
'@
$anchor='public sealed class WorkDeskDeadlineBridge'
$at=$source.IndexOf($anchor)
if($at -lt 0){throw 'Bridge class boundary changed'}
$compiled=$source.Substring(0,$at)+$stub+"`n"+$source.Substring($at)+"`n"+$factory
$utf8=New-Object Text.UTF8Encoding($false)
$tmpCs=Join-Path $env:TEMP ('workdesk-bridge-v17-'+[guid]::NewGuid().ToString('N').Substring(0,6)+'.cs')
[IO.File]::WriteAllText($tmpCs,$compiled,$utf8)
try{
  Add-Type -TypeDefinition $compiled -ReferencedAssemblies @('System.dll','System.Core.dll','System.Web.Extensions.dll')
} finally {
  Remove-Item -LiteralPath $tmpCs -Force -ErrorAction SilentlyContinue
}
if(-not ('WorkDeskDeadlineBridge' -as [type])){throw 'Bridge type unavailable'}

# --- helpers -----------------------------------------------------------------
# The compiler reference above does not load the assembly into this runspace.
Add-Type -AssemblyName 'System.Web.Extensions'
$json=[System.Web.Script.Serialization.JavaScriptSerializer]::new()
$json.MaxJsonLength=4096; $json.RecursionLimit=4

function New-ControlDir {
  $d=Join-Path $env:TEMP ('workdesk-bridge-v17-'+[guid]::NewGuid().ToString('N').Substring(0,8))
  $null=New-Item -ItemType Directory -Path $d
  [IO.File]::WriteAllText((Join-Path $d 'ownership.json'),$marker,$utf8)
  return $d
}
function Write-Record {
  param([string]$Dir,[string]$Name,[int]$Seq,[string]$Kind,[string]$Case,[string]$Status)
  $rec=[ordered]@{version=1;runId=$identity;sequence=$Seq;kind=$Kind;caseId=$Case;status=$Status}
  [IO.File]::WriteAllText((Join-Path $Dir $Name),$json.Serialize($rec),$utf8)
}
function New-Bridge {
  param([string]$Dir)
  [WorkDeskRepairJob]::Forced=0
  $writers=$null
  $bridge=[WorkDeskBridgeFactory]::Create($Dir,$identity,$marker,[string[]]$cases,[ref]$writers)
  $script:lastWriters=$writers
  return $bridge
}
function Wait-Settled {
  param($Bridge,[int]$Milliseconds)
  $sw=[Diagnostics.Stopwatch]::StartNew()
  while(-not $Bridge.Settled -and $sw.ElapsedMilliseconds -lt $Milliseconds){ Start-Sleep -Milliseconds 25 }
  return $Bridge.Settled
}
function Close-Bridge {
  param($Bridge)
  try{ $Bridge.StopWithin([Diagnostics.Stopwatch]::StartNew()) } catch { }
  try{ $Bridge.Dispose() } catch { }
}
function Assert-Failure {
  param($Bridge,[string]$Expect,[string]$Test,[string]$Note)
  $f=[string]$Bridge.Failure
  $ok = $f -like ('*'+$Expect+'*')
  [pscustomobject]@{test=$Test;result=$(if($ok){'PASS'}else{'FAIL'});expected=$Expect;actual=$(($f -replace '\s+',' ').Trim().Substring(0,[Math]::Min(220,($f -replace '\s+',' ').Trim().Length)));note=$Note}
}

$results=New-Object Collections.ArrayList
$t=[Diagnostics.Stopwatch]::StartNew()

# --- T1: readiness prearm is armed, then a matching completion is counted ----
$dir=New-ControlDir
$b=New-Bridge -Dir $dir
try{
  $b.PrearmReadiness('bridge-handshake'); $b.Start()
  $armed=Get-Content (Join-Path $dir 'armed.json') -Raw|ConvertFrom-Json
  $null=$results.Add([pscustomobject]@{test='T1a-prearm-arms';result=$(if($armed.status -ceq 'armed' -and $b.Acknowledged -eq 1){'PASS'}else{'FAIL'});expected='armed.json status=armed, acknowledged=1';actual=('status='+$armed.status+' ack='+$b.Acknowledged);note='prearm before the owned target'})
  Write-Record -Dir $dir -Name 'completed.json' -Seq 1 -Kind 'readiness' -Case 'bridge-handshake' -Status 'pass'
  $settled=Wait-Settled -Bridge $b -Milliseconds 3000
  $null=$results.Add([pscustomobject]@{test='T1b-completion-counted';result=$(if($b.Completed -eq 1 -and -not $b.Failure){'PASS'}else{'FAIL'});expected='completed=1, no failure';actual=('completed='+$b.Completed+' failure='+([string]$b.Failure));note='completion-before-deadline recorded'})
  $acc=Get-Content (Join-Path $dir 'armed.json') -Raw|ConvertFrom-Json
  $null=$results.Add([pscustomobject]@{test='T1c-completion-accepted';result=$(if($acc.status -ceq 'accepted' -and $acc.sequence -eq 1){'PASS'}else{'FAIL'});expected='armed.json rewritten status=accepted';actual=('status='+$acc.status+' seq='+$acc.sequence);note='closed-file observation acknowledged'})
  $b.VerifyIdle()
  $null=$results.Add([pscustomobject]@{test='T1d-idle-clean';result='PASS';expected='VerifyIdle passes';actual='no pending work';note='idle state has no active sequence or scope'})
} catch {
  $null=$results.Add([pscustomobject]@{test='T1-exception';result='FAIL';expected='none';actual=($_.Exception.Message);note='unexpected'})
} finally { Close-Bridge $b }

# --- T2: the shipped phase gate refuses dispatch before the handshake --------
$dir=New-ControlDir
$b=New-Bridge -Dir $dir
try{
  $b.PrearmReadiness('crypto-kat'); $b.Start()
  Write-Record -Dir $dir -Name 'completed.json' -Seq 1 -Kind 'readiness' -Case 'crypto-kat' -Status 'pass'
  $null=Wait-Settled -Bridge $b -Milliseconds 2000
  Write-Record -Dir $dir -Name 'request.json' -Seq 2 -Kind 'operation' -Case 'crypto-kat' -Status 'request'
  $null=Wait-Settled -Bridge $b -Milliseconds 3000
  $null=$results.Add((Assert-Failure -Bridge $b -Expect 'Real native browser handshake required before dispatch' -Test 'T2-gate-blocks-dispatch' -Note 'v11 gate: no bridge-handshake completion yet'))
} catch {
  $null=$results.Add([pscustomobject]@{test='T2-exception';result='FAIL';expected='none';actual=($_.Exception.Message);note='unexpected'})
} finally { Close-Bridge $b }

# --- T3: dispatch after the handshake succeeds -------------------------------
$dir=New-ControlDir
$b=New-Bridge -Dir $dir
try{
  $b.PrearmReadiness('bridge-handshake'); $b.Start()
  Write-Record -Dir $dir -Name 'completed.json' -Seq 1 -Kind 'readiness' -Case 'bridge-handshake' -Status 'pass'
  $null=Wait-Settled -Bridge $b -Milliseconds 3000
  Write-Record -Dir $dir -Name 'request.json' -Seq 2 -Kind 'operation' -Case 'crypto-kat' -Status 'request'
  $sw=[Diagnostics.Stopwatch]::StartNew()
  while($b.Acknowledged -lt 2 -and -not $b.Failure -and $sw.ElapsedMilliseconds -lt 3000){ Start-Sleep -Milliseconds 20 }
  $null=$results.Add([pscustomobject]@{test='T3-dispatch-after-handshake';result=$(if($b.Acknowledged -ge 2 -and -not $b.Failure){'PASS'}else{'FAIL'});expected='operation armed after gate satisfied';actual=('ack='+$b.Acknowledged+' failure='+([string]$b.Failure));note='phase gate opens once handshake completion is recorded'})
  Write-Record -Dir $dir -Name 'completed.json' -Seq 2 -Kind 'operation' -Case 'crypto-kat' -Status 'pass'
  $null=Wait-Settled -Bridge $b -Milliseconds 3000
  $null=$results.Add([pscustomobject]@{test='T3b-operation-counted';result=$(if($b.Completed -eq 2 -and -not $b.Failure){'PASS'}else{'FAIL'});expected='completed=2';actual=('completed='+$b.Completed+' failure='+([string]$b.Failure));note='second completion advances the counter'})
} catch {
  $null=$results.Add([pscustomobject]@{test='T3-exception';result='FAIL';expected='none';actual=($_.Exception.Message);note='unexpected'})
} finally { Close-Bridge $b }

# --- T4: out-of-order request sequence is refused ----------------------------
$dir=New-ControlDir
$b=New-Bridge -Dir $dir
try{
  $b.PrearmReadiness('bridge-handshake'); $b.Start()
  Write-Record -Dir $dir -Name 'completed.json' -Seq 1 -Kind 'readiness' -Case 'bridge-handshake' -Status 'pass'
  $null=Wait-Settled -Bridge $b -Milliseconds 3000
  Write-Record -Dir $dir -Name 'request.json' -Seq 3 -Kind 'operation' -Case 'crypto-kat' -Status 'request'
  $null=Wait-Settled -Bridge $b -Milliseconds 3000
  $null=$results.Add((Assert-Failure -Bridge $b -Expect 'Out-of-order or concurrent control request' -Test 'T4-sequence-gap-refused' -Note 'seq 3 after seq 1'))
} catch {
  $null=$results.Add([pscustomobject]@{test='T4-exception';result='FAIL';expected='none';actual=($_.Exception.Message);note='unexpected'})
} finally { Close-Bridge $b }

# --- T5: completion identity mismatch is refused -----------------------------
$dir=New-ControlDir
$b=New-Bridge -Dir $dir
try{
  $b.PrearmReadiness('bridge-handshake'); $b.Start()
  Write-Record -Dir $dir -Name 'completed.json' -Seq 1 -Kind 'readiness' -Case 'crypto-kat' -Status 'pass'
  $null=Wait-Settled -Bridge $b -Milliseconds 3000
  $null=$results.Add((Assert-Failure -Bridge $b -Expect 'Completion identity or sequence mismatch' -Test 'T5-identity-mismatch-refused' -Note 'completed caseId differs from armed caseId'))
} catch {
  $null=$results.Add([pscustomobject]@{test='T5-exception';result='FAIL';expected='none';actual=($_.Exception.Message);note='unexpected'})
} finally { Close-Bridge $b }

# --- T6: an explicit controller failure stops the owned run ------------------
$dir=New-ControlDir
$b=New-Bridge -Dir $dir
try{
  $b.PrearmReadiness('bridge-handshake'); $b.Start()
  Write-Record -Dir $dir -Name 'completed.json' -Seq 1 -Kind 'readiness' -Case 'bridge-handshake' -Status 'fail'
  $null=Wait-Settled -Bridge $b -Milliseconds 3000
  $null=$results.Add((Assert-Failure -Bridge $b -Expect 'Controller explicitly stopped the owned run' -Test 'T6-explicit-fail-refused' -Note 'status=fail is a hard stop'))
} catch {
  $null=$results.Add([pscustomobject]@{test='T6-exception';result='FAIL';expected='none';actual=($_.Exception.Message);note='unexpected'})
} finally { Close-Bridge $b }

# --- T7: the readiness deadline expires and the watchdog fires ---------------
# This is the classification that matches the 2026-12-10 signature: the bridge
# was armed (6 ms) and acknowledged (312 ms) but recorded completed=0.
$dir=New-ControlDir
$b=New-Bridge -Dir $dir
try{
  $b.PrearmReadiness('bridge-handshake'); $b.Start()
  $null=Wait-Settled -Bridge $b -Milliseconds 14000
  $r=Assert-Failure -Bridge $b -Expect 'Native readiness deadline expired;sequence=1;case=bridge-handshake' -Test 'T7-readiness-deadline' -Note '10 s bound; completed must remain 0'
  $null=$results.Add($r)
  $null=$results.Add([pscustomobject]@{test='T7b-watchdog-forced';result=$(if([WorkDeskRepairJob]::Forced -ge 1){'PASS'}else{'FAIL'});expected='Force() called at least once';actual=('forced='+[WorkDeskRepairJob]::Forced);note='owned-job termination requested on deadline'})
  $null=$results.Add([pscustomobject]@{test='T7c-completed-zero';result=$(if($b.Completed -eq 0){'PASS'}else{'FAIL'});expected='completed=0';actual=('completed='+$b.Completed);note='matches the observed run signature'})
} catch {
  $null=$results.Add([pscustomobject]@{test='T7-exception';result='FAIL';expected='none';actual=($_.Exception.Message);note='unexpected'})
} finally { Close-Bridge $b }

# --- T8: the operation (5 s) class is shorter than readiness ----------------
$dir=New-ControlDir
$b=New-Bridge -Dir $dir
try{
  $b.PrearmReadiness('bridge-handshake'); $b.Start()
  Write-Record -Dir $dir -Name 'completed.json' -Seq 1 -Kind 'readiness' -Case 'bridge-handshake' -Status 'pass'
  $null=Wait-Settled -Bridge $b -Milliseconds 3000
  Write-Record -Dir $dir -Name 'request.json' -Seq 2 -Kind 'operation' -Case 'crypto-kat' -Status 'request'
  $sw=[Diagnostics.Stopwatch]::StartNew()
  while($b.Acknowledged -lt 2 -and -not $b.Failure -and $sw.ElapsedMilliseconds -lt 3000){ Start-Sleep -Milliseconds 20 }
  $armedAt=$sw.ElapsedMilliseconds
  $null=Wait-Settled -Bridge $b -Milliseconds 9000
  $null=$results.Add((Assert-Failure -Bridge $b -Expect 'Native operation deadline expired;sequence=2;case=crypto-kat' -Test 'T8-operation-deadline' -Note ('5 s bound; armed after '+$armedAt+' ms')))
} catch {
  $null=$results.Add([pscustomobject]@{test='T8-exception';result='FAIL';expected='none';actual=($_.Exception.Message);note='unexpected'})
} finally { Close-Bridge $b }

# --- T9: a foreign entry in the control directory is refused ----------------
$dir=New-ControlDir
$b=New-Bridge -Dir $dir
try{
  [IO.File]::WriteAllText((Join-Path $dir 'unexpected.txt'),'x',$utf8)
  $failed=$false
  try{ $b.PrearmReadiness('bridge-handshake') } catch { $failed=$true }
  $null=$results.Add([pscustomobject]@{test='T9-foreign-entry-refused';result=$(if($failed){'PASS'}else{'FAIL'});expected='PrearmReadiness throws';actual=$(if($failed){'refused'}else{'accepted'});note='VerifyFiles refuses unknown control entries'})
} catch {
  $null=$results.Add([pscustomobject]@{test='T9-exception';result='PASS';expected='refused';actual=($_.Exception.Message);note='refused at construction or prearm'})
} finally { Close-Bridge $b }

# --- T10: a mismatched ownership marker is refused -------------------------
$dir=Join-Path $env:TEMP ('workdesk-bridge-v17-'+[guid]::NewGuid().ToString('N').Substring(0,8))
$null=New-Item -ItemType Directory -Path $dir
[IO.File]::WriteAllText((Join-Path $dir 'ownership.json'),'{"runId":"someone-else"}',$utf8)
$failed=$false
try{ $null=New-Bridge -Dir $dir } catch { $failed=$true }
$null=$results.Add([pscustomobject]@{test='T10-marker-mismatch-refused';result=$(if($failed){'PASS'}else{'FAIL'});expected='construction throws';actual=$(if($failed){'refused'}else{'accepted'});note='exact owned control marker required'})
Remove-Item -LiteralPath $dir -Recurse -Force -ErrorAction SilentlyContinue

$t.Stop()
$failedCount=@($results|Where-Object {$_.result -eq 'FAIL'}).Count
$report=[ordered]@{
  mode='bridge-completion-control-v17'
  source='Deadline.integrated-v5.cs + shipped v11 handshake gate'
  ownedJob='STUB (Closed/Force only) - real job object NOT exercised'
  browserStarted=$false
  portUsed=$false
  processSpawned=$false
  elapsedMilliseconds=$t.ElapsedMilliseconds
  cases=$results
  failed=$failedCount
  outcome=$(if($failedCount -eq 0){'BRIDGE-ASSERTIONS-PASS'}else{'BRIDGE-ASSERTION-FAILED'})
}
[IO.File]::WriteAllText((Join-Path $scriptHome $ResultName),($report|ConvertTo-Json -Depth 8),$utf8)
$report|ConvertTo-Json -Depth 8 -Compress
